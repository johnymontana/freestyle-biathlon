// Bedrock (#298): the four rock families of the scenery `stone` layer
// (scripts/scenery-winter.mjs groups the NPS Geologic Resources Inventory's
// map units into them at 160 m), with their names and one line each from the
// NPS sources listed in docs/cartography/places.md. DOM-free.
import { cellIndex } from '../scenery-data.js'
import { regions } from '../surface-regions.js'
import { cover } from '../terrain.js'
import { refine, soften } from './feather.js'
import { smoothstep } from './ink.js'
import { bedrockLook } from './palette.js'
import { bedrock as style, rgb } from './style.js'
import { zoneAt } from './zones.js'

// Family codes 1 to 4 of the stone layer, in that order. The Belt
// Supergroup's sedimentary rock is about 1.5 to 1.4 billion years old.
const BELT = 'About 1.5 to 1.4 billion years old'
export const FAMILIES = Object.freeze([
  Object.freeze({
    id: 'grinnell',
    units: 'Ygl',
    name: 'Grinnell Formation',
    rock: 'red argillite',
    line: 'Its iron rusted red where the retreating Belt Sea left the mud to the air.',
    age: BELT,
  }),
  Object.freeze({
    id: 'appekunny',
    units: 'Yap, Ye',
    name: 'Appekunny and Empire formations',
    rock: 'green argillite',
    line: 'Its iron, starved of oxygen on the Belt Sea floor, turned to green chlorite.',
    age: BELT,
  }),
  Object.freeze({
    id: 'carbonate',
    units: 'Yh, Ya, Ywt',
    name: 'Helena, Altyn and related formations',
    rock: 'pale limestone and dolomite',
    line: 'Carbonate beds laid down in the Belt Sea.',
    age: BELT,
  }),
  Object.freeze({
    id: 'dark',
    units: 'Zd, Ypb, Yapp',
    name: 'Diorite and dark mixed beds',
    rock: 'dark rock',
    line: 'Includes diorite like the Purcell Sill, magma forced between limestone beds about 780 million years ago.',
  }),
])
// Map key ids, one per family in order.
export const BEDROCK_KEYS = FAMILIES.map((f) => 'bedrock-' + f.id)

// The five regions' stone windows, in local metres: 64 cells of 160 m around each centre.
const HALF = 5120
export const REGION_BOXES = Object.freeze(
  Object.entries(regions).map(([id, [x, z]]) =>
    Object.freeze({ id, l: x - HALF, t: z - HALF, r: x + HALF, b: z + HALF }),
  ),
)

// Whether a view shows any of the five regions.
export function bedrockShown(view) {
  const [l, t] = view.inverse(0, 0),
    [r, b] = view.inverse(view.w, view.h)
  return REGION_BOXES.some((box) => box.l < r && box.r > l && box.t < b && box.b > t)
}

// The family (1 to 4) at a point from the loaded tiles, or 0.
export function familyAt(tiles, x, z) {
  for (const tile of tiles ?? []) {
    const i = cellIndex(tile, x, z)
    if (i >= 0) return tile.bands.family[i]
  }
  return 0
}

// Ground where bedrock shows: rock, or open ground in the treeline belt or alpine.
export function bare(grid, x, z, west) {
  const land = cover(grid, x, z)
  if (land === 2) return true
  if (land !== 0) return false
  const zone = zoneAt(grid, x, z, west)
  return zone === 'belt' || zone === 'alpine'
}

// One-hot family weights blended between 160 m cell centres, as the 3D
// cliffs blend them (families() in src/scenery-materials.js): out[0..3].
export function familyWeights(tile, x, z, out = new Float32Array(4)) {
  out.fill(0)
  const u = (x - tile.x) / tile.step - 0.5,
    v = (z - tile.z) / tile.step - 0.5
  const i0 = Math.floor(u),
    j0 = Math.floor(v)
  const fu = u - i0,
    fv = v - j0
  for (const [di, dj, w] of [
    [0, 0, (1 - fu) * (1 - fv)],
    [1, 0, fu * (1 - fv)],
    [0, 1, (1 - fu) * fv],
    [1, 1, fu * fv],
  ]) {
    const i = Math.min(tile.w - 1, Math.max(0, i0 + di)),
      j = Math.min(tile.h - 1, Math.max(0, j0 + dj))
    const k = i + j * tile.w
    const f = tile.valid[k] ? tile.bands.family[k] : 0
    if (f >= 1 && f <= 4) out[f - 1] += w
  }
  return out
}

// A region's tint as RGBA: the blended family colour, sampled every style.cell metres and
// clipped to bare ground with the cells' corners rounded (feather.js), fading out at the edge
// of the mapped area. Returns { data, w, h, x, z, step, seen }.
export function bedrockImage(tile, grid, west) {
  const { finer, edge, fade } = style.feather
  const cell = style.cell,
    pad = 2,
    w = Math.round((tile.w * tile.step) / cell),
    h = Math.round((tile.h * tile.step) / cell),
    m = w + 2 * pad,
    n = h + 2 * pad
  const colours = bedrockLook().colours.map(rgb)
  const f = new Float32Array(4)
  const seen = new Set()
  // Red, green and blue times the mapped share, that share, and bare ground.
  const maps = Array.from({ length: 5 }, () => new Float32Array(m * n))
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < m; i++, o++) {
      const x = tile.x + (i - pad + 0.5) * cell,
        z = tile.z + (j - pad + 0.5) * cell
      familyWeights(tile, x, z, f)
      const sum = f[0] + f[1] + f[2] + f[3]
      if (sum >= 0.01) {
        for (let ch = 0; ch < 3; ch++)
          maps[ch][o] =
            f[0] * colours[0][ch] + f[1] * colours[1][ch] + f[2] * colours[2][ch] + f[3] * colours[3][ch]
        maps[3][o] = sum
      }
      if (!bare(grid, x, z, west(x, z))) continue
      maps[4][o] = 1
      if (sum >= 0.01) for (let k = 0; k < 4; k++) if (f[k] > 0.5) seen.add(k)
    }
  const ground = soften(maps[4], m, n, 1)
  const W = w * finer,
    H = h * finer,
    step = cell / finer
  const data = new Uint8ClampedArray(W * H * 4)
  const [reds, greens, blues, mapped, open] = [...maps.slice(0, 4), ground].map((a) =>
    refine(a, w, h, pad, finer),
  )
  for (let j = 0, q = 0; j < H; j++)
    for (let i = 0; i < W; i++, q++) {
      const share = open[q],
        sum = mapped[q]
      if (share <= 0.5 - edge || sum < 0.01) continue
      const o = q * 4
      data[o] = reds[q] / sum
      data[o + 1] = greens[q] / sum
      data[o + 2] = blues[q] / sum
      const rim = (Math.min(i, j, W - 1 - i, H - 1 - j) + 0.5) * step
      data[o + 3] = Math.round(
        255 *
          style.opacity *
          Math.min(1, sum) *
          smoothstep(0.5 - edge, 0.5 + edge, share) *
          smoothstep(0, fade, rim),
      )
    }
  return { data, w: W, h: H, x: tile.x, z: tile.z, step, seen }
}
