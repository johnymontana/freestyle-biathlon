import * as T from 'three'
import { canopyMask, randomFrom } from './botany.js'
import { cover, clamp } from './terrain.js'

// Linear, north-first maps. A zero weight is transparent to the underlying
// simulation, including across the edge of a mip footprint.
function field(data, w, h, depth = 0, format = T.RGBAFormat) {
  const map = depth ? new T.DataArrayTexture(data, w, h, depth) : new T.DataTexture(data, w, h, format)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Flight streams the mask a few rows at a time. Static course scenes fill it at load.
export function classMap(origin, land, layers = {}) {
  const size = 1024
  const pixels = new Uint8Array(size * size * 4)
  const tile = layers.texture
  const classes = field(pixels, size, size)
  let row = 0
  function fill(rows = size) {
    const end = Math.min(row + rows, size)
    for (let r = row; r < end; r++) {
      const z = origin.y + r * 10 + 5
      for (let c = 0; c < size; c++) {
        const x = origin.x + c * 10 + 5
        const type = land(x, z)
        const i = r * size + c
        pixels[i * 4] = Math.round(255 * canopyMask(layers.canopy, x, z, Number(type === 1)))
        pixels[i * 4 + 1] = type === 3 ? 255 : 0
        if (tile?.valid?.[i]) {
          pixels[i * 4 + 2] = tile.bands.roughness[i]
          pixels[i * 4 + 3] = tile.bands.vegetation[i]
        }
      }
    }
    row = end
    return row === size
  }
  return { classes, fill }
}

function seasons(tile) {
  // Pack the existing repeating noise in the spare channel of this
  // same-size map. Only noise is used beyond the edge fade.
  const random = randomFrom(4869)
  const data = new Uint8Array(512 * 512 * 4)
  for (let i = 0; i < 512 * 512; i++) {
    data[4 * i] = random() * 256
    if (!tile?.valid?.[i]) continue
    const { confidence, retention, glacier } = tile.bands
    data[4 * i + 1] = Math.round((retention[i] * confidence[i]) / 255)
    data[4 * i + 2] = confidence[i]
    // Historical margin and two late-summer snow/ice detections.
    data[4 * i + 3] = glacier[i] * 85
  }
  const map = field(data, 512, 512)
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

function families(tile) {
  if (!tile?.valid) return field(new Uint8Array(4), 1, 1)
  // One-hot weights interpolate across contacts without inventing units.
  const data = new Uint8Array(tile.valid.length * 4)
  for (let i = 0; i < tile.valid.length; i++) {
    const unit = tile.bands.family[i]
    if (tile.valid[i] && unit >= 1 && unit <= 4) data[4 * i + unit - 1] = 255
  }
  return field(data, tile.w, tile.h)
}

function shores(tile) {
  if (!tile?.valid) return field(new Uint8Array(2), 1, 1, 0, T.RGFormat)
  const data = new Uint8Array(tile.valid.length * 2)
  for (let i = 0; i < tile.valid.length; i++) {
    if (!tile.valid[i]) continue
    data[2 * i] = tile.bands.shore[i] + 128
    data[2 * i + 1] = 255
  }
  return field(data, tile.w, tile.h, 0, T.RGFormat)
}

function frame(tile) {
  return tile?.valid
    ? new T.Vector4(tile.x, tile.z, 1 / (tile.w * tile.step), 1 / (tile.h * tile.step))
    : new T.Vector4(0, 0, 0, 0)
}

// Slice 0 holds the world normal and coverage. Slice 1 holds sky,
// direct visibility and shelter. Premultiply
// both slices so that absent neighbours cannot tip a normal or cast shade.
function relief(tile) {
  if (!tile?.valid) return field(new Uint8Array(8), 1, 1, 2)
  const { nx, nz, slope, curvature, sky, direct } = tile.bands
  const count = tile.valid.length
  const data = new Uint8Array(8 * count)
  for (let i = 0; i < count; i++) {
    if (tile.valid[i] <= 1) continue
    const weight = Math.round(((tile.valid[i] - 1) * 255) / 254)
    const x = nx[i] / 63,
      z = nz[i] / 63,
      up = Math.cos((slope[i] * Math.PI) / 180)
    // Long-term lee of the prevailing flow in weather.js. A passing gust
    // moves spindrift only. The positive Laplacian marks a hollow.
    const lee = 0.857 * x + 0.515 * z
    const shelter = clamp(
      0.5 * lee + 0.44 * (1 - sky[i] / 63) + clamp((3 * curvature[i]) / 64, -0.6, 0.6),
      -1,
      1,
    )
    const k = i * 4,
      j = (i + count) * 4
    data[k] = Math.round(weight * (0.5 + x * 0.5))
    data[k + 1] = Math.round(weight * up)
    data[k + 2] = Math.round(weight * (0.5 + z * 0.5))
    data[k + 3] = weight
    data[j] = Math.round((weight * sky[i]) / 63)
    data[j + 1] = Math.round((weight * direct[i]) / 63)
    data[j + 2] = Math.round(weight * (0.5 + shelter * 0.5))
  }
  return field(data, tile.w, tile.h, 2)
}

// Both projected windows have the same 300 x 300 shape. Keep their UVs
// independent so the filters never sample across a packing seam.
function closeTexture(windows) {
  const first = windows.find((tile) => tile?.valid)
  const w = first?.w ?? 1,
    h = first?.h ?? 1
  const data = new Uint8Array(8 * w * h)
  windows.forEach((tile, j) => {
    if (!tile?.valid) return
    for (let i = 0; i < tile.valid.length; i++) {
      if (!tile.valid[i]) continue
      const k = (j * w * h + i) * 4
      data[k] = tile.bands.roughness[i]
      data[k + 1] = tile.bands.vegetation[i]
      data[k + 2] = 255
    }
  })
  return field(data, w, h, 2)
}

export function sceneryMaps(grid, { origin, layers = {}, fine }) {
  const bed = layers.stone?.bands
  const mask = grid && classMap(origin, (x, z) => cover(grid, x, z), layers)
  mask?.fill()
  const maps = {
    classes: { value: mask?.classes ?? null },
    seasons: { value: seasons(layers.winter) },
    families: { value: families(layers.stone) },
    bedding: {
      value: bed
        ? new T.Vector2(bed.east[0], bed.south[0]).multiplyScalar(0.001)
        : new T.Vector2(0.035, -0.071),
    },
    shores: { value: shores(layers.lakes) },
    reliefMap: { value: relief(layers.relief) },
    reliefFrame: { value: frame(layers.relief) },
  }
  if (fine) {
    const windows = [layers['texture-fine'], layers['texture-reynolds']]
    maps.closeTexture = { value: closeTexture(windows) }
    maps.closeFrames = { value: windows.map(frame) }
    maps.closeLight = { value: relief(layers['relief-light']) }
    maps.closeFrame = { value: frame(layers['relief-light']) }
  }
  return maps
}
