// A moving, repeating weather map in the same metre coordinates as the DEM.
// Its red channel is cloud water, green is small-scale turbulent variation.
// Both the sun on the rider and the GLSL cloud shadows sample this map.
import { clamp, mix } from './terrain.js'
import { sunshine } from './surface-regions.js'

export const mapSize = 512
export const span = 8192
const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}

function grid2(size, seed) {
  const noise = new Float32Array(size * size)
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    noise[i] = seed / 4294967296
  }
  const mask = size - 1
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y)
    const a = smooth(0, 1, x - i),
      b = smooth(0, 1, y - j)
    const u = i & mask,
      v = (i + 1) & mask,
      s = (j & mask) * size,
      t = ((j + 1) & mask) * size
    return mix(mix(noise[s + u], noise[s + v], a), mix(noise[t + u], noise[t + v], a), b)
  }
}

function makeField() {
  const field = new Uint8Array(mapSize * mapSize * 2)
  const layers = []
  for (const n of [1, 2, 4, 8, 16]) layers[n] = grid2(n * 8, 5179 + n * 113)
  const f = (a, b, oct, offset) => layers[oct]((a + b) * oct + offset, (a - b) * oct - offset)
  const bytes = (n) => Math.round(255 * clamp(n, 0, 1))
  for (let y = 0; y < mapSize; y++)
    for (let x = 0; x < mapSize; x++) {
      const k = (x + mapSize * y) * 2
      const u = x / 64,
        v = y / 64
      // Warp a tileable set of octaves into long banks. Integer rotations
      // preserve continuity across both wrapping edges of the texture.
      const a = u + (f(u, v, 2, 3) - 0.5) * 0.28,
        b = v + (f(u, v, 2, 9) - 0.5) * 0.28
      const humidity =
        f(a, b, 1, 17) * 0.43 +
        f(a, b, 2, 43) * 0.26 +
        f(a, b, 4, 107) * 0.16 +
        f(a, b, 8, 4) * 0.095 +
        f(a, b, 16, 67) * 0.055
      field[k] = bytes(0.5 + (humidity - 0.5) * 1.32)
      field[k + 1] = bytes(0.54 * f(u, v, 4, 145) + 0.28 * f(u, v, 8, 89) + 0.18 * f(u, v, 16, 243))
    }
  return field
}

export const field = makeField()

export function water(x, z) {
  const a = (x * mapSize) / span,
    b = (z * mapSize) / span
  const i = Math.floor(a),
    j = Math.floor(b)
  const read = (x, y) => field[2 * ((x & (mapSize - 1)) + mapSize * (y & (mapSize - 1)))] / 255
  return mix(mix(read(i, j), read(i + 1, j), a - i), mix(read(i, j + 1), read(i + 1, j + 1), a - i), b - j)
}

// The forecasts and the conditions they give live in ./conditions.js, which the race reads for
// the range wind (#314) without building this module's weather map.
export { conditions, forecasts } from './conditions.js'

// Project a ray through the base, middle and top of the moving cloud deck.
// Keep the three taps and their weights in sync with cloudSun in atmosphere.js.
export function transmission(weather, p) {
  const { height, threshold, flowX, flowZ } = weather
  const dx = sunshine[0] / sunshine[1],
    dz = sunshine[2] / sunshine[1]
  const sample = (h) => water(p.x + dx * h - flowX, p.z + dz * h - flowZ)
  const h = height - p.y
  const moisture = sample(h + 90) * 0.26 + sample(h + 223) * 0.5 + sample(h + 350) * 0.24
  return 1 - smooth(threshold - 0.132, threshold + 0.11, moisture)
}
