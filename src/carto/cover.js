// Land cover for the relief tiles (#279): the terrain grid's classes (0 open,
// 1 forest, 2 rock, 3 water, 4 ice) as smooth fractions instead of 10 m and
// 40 m squares.
//
// Each class becomes an indicator on its tile's own lattice, smoothed with a
// 1-2-1 kernel there and read bilinearly between cell centres, so an edge
// follows the cells' shape without their corners. A pixel near the edge of a
// 10 m inset blends the inset's fractions into the 40 m base's over the same
// 120 m margin as the heights. Everything is a function of world position,
// so neighbouring tiles agree at their edge. The painter thresholds the
// fractions with a soft edge one or two pixels wide.
import { tileAt } from '../terrain.js'
import { ground } from './style.js'
import { hash, smoothstep, stamp } from './ink.js'

export const FOREST = 0,
  ROCK = 1,
  WATER = 2,
  ICE = 3
const CHANNELS = 4,
  MARGIN = 120

// Smoothed class fractions of tile t over a world box, two cells beyond it,
// in sixteenths.
function lattice(t, x0, z0, x1, z1) {
  const i0 = Math.max(0, Math.floor((x0 - t.x) / t.step) - 2),
    j0 = Math.max(0, Math.floor((z0 - t.z) / t.step) - 2),
    i1 = Math.min(t.w - 1, Math.ceil((x1 - t.x) / t.step) + 2),
    j1 = Math.min(t.h - 1, Math.ceil((z1 - t.z) / t.step) + 2)
  const w = Math.max(1, i1 - i0 + 1),
    h = Math.max(1, j1 - j0 + 1)
  const across = new Uint8Array(w * h * CHANNELS),
    f = new Uint8Array(w * h * CHANNELS)
  // 1-2-1 across, then down, clamped at the lattice's edge.
  for (let j = 0; j < h; j++) {
    const row = (j0 + j) * t.w + i0
    for (let i = 0; i < w; i++) {
      const o = (j * w + i) * CHANNELS
      const a = t.land[row + Math.max(0, i - 1)],
        c = t.land[row + i],
        e = t.land[row + Math.min(w - 1, i + 1)]
      if (a >= 1 && a <= 4) across[o + a - 1] += 1
      if (c >= 1 && c <= 4) across[o + c - 1] += 2
      if (e >= 1 && e <= 4) across[o + e - 1] += 1
    }
  }
  for (let j = 0; j < h; j++) {
    const a = Math.max(0, j - 1) * w,
      e = Math.min(h - 1, j + 1) * w
    for (let i = 0, o = j * w * CHANNELS; i < w * CHANNELS; i++, o++)
      f[o] = across[a * CHANNELS + i] + 2 * across[o] + across[e * CHANNELS + i]
  }
  return { t, i0, j0, w, h, f }
}

// Bilinear read of one lattice at a world point, added to out[0..3] times s.
function bilinear(l, x, z, out, s) {
  const { t, w, h, f } = l
  let a = (x - t.x) / t.step - 0.5 - l.i0,
    b = (z - t.z) / t.step - 0.5 - l.j0
  a = a < 0 ? 0 : a > w - 1.000001 ? w - 1.000001 : a
  b = b < 0 ? 0 : b > h - 1.000001 ? h - 1.000001 : b
  const i = Math.floor(a),
    j = Math.floor(b),
    u = a - i,
    v = b - j
  const i1 = Math.min(i + 1, w - 1),
    j1 = Math.min(j + 1, h - 1)
  const p00 = (j * w + i) * CHANNELS,
    p10 = (j * w + i1) * CHANNELS,
    p01 = (j1 * w + i) * CHANNELS,
    p11 = (j1 * w + i1) * CHANNELS
  s /= 16
  for (let k = 0; k < CHANNELS; k++) {
    const top = f[p00 + k] + (f[p10 + k] - f[p00 + k]) * u,
      bottom = f[p01 + k] + (f[p11 + k] - f[p01 + k]) * u
    out[k] += (top + (bottom - top) * v) * s
  }
}

// The class of the cell under a point, as a fraction of one, for bands whose
// pixels are coarser than the cells; the painter smooths those itself.
function nearest(t, x, z, out, s) {
  const i = Math.min(t.w - 1, Math.max(0, Math.floor((x - t.x) / t.step))),
    j = Math.min(t.h - 1, Math.max(0, Math.floor((z - t.z) / t.step)))
  const c = t.land[j * t.w + i]
  if (c >= 1 && c <= 4) out[c - 1] += s
}

// A sampler of class fractions over a world box: at(x, z, out) fills out
// with the forest, rock, water and ice fractions. `field` is the tile list the
// heights come from (the base alone at the park and district bands).
// `metres` is the pixel size: cells smaller than a pixel are read nearest.
export function coverSampler(field, x0, z0, x1, z1, metres) {
  const base = field.at(-1),
    lattices = new Map()
  const coarse = { nearest: true }
  let lastTile = null,
    last = null
  const of = (t) => {
    if (t === lastTile) return last
    if (t.step < metres) return coarse
    let l = lattices.get(t)
    if (!l) lattices.set(t, (l = lattice(t, x0, z0, x1, z1)))
    lastTile = t
    return (last = l)
  }
  const read = (l, x, z, out, s, t) => (l === coarse ? nearest(t, x, z, out, s) : bilinear(l, x, z, out, s))
  // read(t, edge, x, z, out) for a caller that has found the tile under the
  // point and its distance from that tile's edge.
  const at = (x, z, out) => {
    const t = field.length > 1 ? tileAt(field, x, z) : base
    at.read(
      t,
      t === base ? MARGIN : Math.min(x - t.x, z - t.z, t.x + t.w * t.step - x, t.z + t.h * t.step - z),
      x,
      z,
      out,
    )
  }
  // Builds the lattices the box needs, one a step, ahead of the reads.
  at.prepare = function* () {
    for (const t of field)
      if (t.x < x1 && t.z < z1 && t.x + t.w * t.step > x0 && t.z + t.h * t.step > z0) {
        of(t)
        yield
      }
  }
  at.read = (t, edge, x, z, out) => {
    out[0] = out[1] = out[2] = out[3] = 0
    if (t === base || edge >= MARGIN) return read(of(t), x, z, out, 1, t)
    const f = edge / MARGIN
    read(of(base), x, z, out, 1 - f, base)
    read(of(t), x, z, out, f, t)
  }
  return at
}

// Krummholz (#279): above the modelled treeline the forest fill fades out
// and scattered dots take over, on a jittered lattice fixed to the world.
// Stamps them into `ink` (size by size coverage) for tile (i, j) of band `s`;
// `height` and `at` read the ground and its cover at a world point, `west`
// says which side of the Continental Divide it lies on.
export function* krummholz(ink, size, s, i, j, height, at, west) {
  const { treeline, krummholz: dots } = ground.forest
  const m = s.metres,
    spacing = dots.spacing * m
  const x0 = i * size * m,
    z0 = j * size * m,
    x1 = x0 + size * m,
    z1 = z0 + size * m
  const f = new Float32Array(CHANNELS)
  for (let J = Math.floor(z0 / spacing) - 1, row = 0; J * spacing < z1 + spacing; J++, row++) {
    if (row % 48 === 47) yield
    for (let I = Math.floor(x0 / spacing) - 1; I * spacing < x1 + spacing; I++) {
      const x = (I + 0.2 + 0.6 * hash(I, J, 31)) * spacing,
        z = (J + 0.2 + 0.6 * hash(I, J, 32)) * spacing
      at(x, z, f)
      if (f[FOREST] < 0.3) continue
      const limit = (west(x, z) ? treeline.west : treeline.east) + treeline.forest
      const above = height(x, z) - limit
      if (above < -treeline.fade[0] || above > dots.reach) continue
      // Dots replace the fading fill, then thin out with height.
      const fill = 1 - smoothstep(-treeline.fade[0], treeline.fade[1], above)
      const chance =
        Math.min(f[FOREST], 1) * (1 - fill) * (1 - smoothstep(treeline.fade[1], dots.reach, above))
      if (hash(I, J, 33) >= chance) continue
      stamp(
        ink,
        size,
        size,
        (x - x0) / m,
        (z - z0) / m,
        (x - x0) / m,
        (z - z0) / m,
        dots.radius * 2,
        dots.alpha,
      )
    }
  }
}
