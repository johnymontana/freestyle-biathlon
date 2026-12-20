import { cos, sin, tan } from './portable-math.js'
// Local coordinates are UTM 12N easting and inverted northing, metres from
// the NW corner of the mosaic. NAD83 / GRS80, central meridian 111°W.
export const W = 120000,
  H = 112000,
  west = 224000,
  north = 5444000
// Metres between lattice stations; the lattice, the course graph and the lint share it.
export const STEP = 10
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
const rad = Math.PI / 180
const e = 0.0066943800229,
  e2 = e * e,
  e3 = e2 * e,
  ep = e / (1 - e),
  R = 6378137,
  k = 0.9996
// Transverse Mercator series through sixth order in longitude difference.
export function project(lon, lat) {
  const p = lat * rad,
    s = sin(p),
    c = cos(p),
    t = tan(p)
  const T = t * t,
    C = ep * c * c,
    A = (lon + 111) * rad * c,
    N = R / Math.sqrt(1 - e * s * s),
    A2 = A * A,
    A3 = A2 * A,
    A4 = A2 * A2
  const M =
    R *
    ((1 - e / 4 - (3 * e2) / 64 - (5 * e3) / 256) * p -
      ((3 * e) / 8 + (3 * e2) / 32 + (45 * e3) / 1024) * sin(2 * p) +
      ((15 * e2) / 256 + (45 * e3) / 1024) * sin(4 * p) -
      ((35 * e3) / 3072) * sin(6 * p))
  const x =
    500000 + k * N * (A + ((1 - T + C) * A3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A4 * A) / 120)
  const y =
    k *
    (M +
      N *
        t *
        (A2 / 2 +
          ((5 - T + 9 * C + 4 * C * C) * A4) / 24 +
          ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A3 * A3) / 720))
  return [x - west, north - y]
}
export function degrees(x, z) {
  let lon = -113.8,
    lat = 48.65
  for (let i = 0; i < 4; i++) {
    const [u, v] = project(lon, lat),
      [a, b] = project(lon + 0.00001, lat),
      [c, d] = project(lon, lat + 0.00001)
    const factor = 0.00001 / ((a - u) * (d - v) - (b - v) * (c - u))
    lon += ((x - u) * (d - v) - (z - v) * (c - u)) * factor
    lat += ((z - v) * (a - u) - (x - u) * (b - v)) * factor
  }
  return [lon, lat]
}
export const coords = (x, z, dp = 4) => {
  const [lon, lat] = degrees(x, z)
  return lat.toFixed(dp) + '° N  ' + Math.abs(lon).toFixed(dp) + '° W'
}

export function tileAt(grid, x, z) {
  for (const t of grid) {
    if (x >= t.x && z >= t.z && x < t.x + t.w * t.step && z < t.z + t.h * t.step) return t
  }
  return grid[grid.length - 1]
}
export function sample(t, x, z) {
  const a = clamp((x - t.x) / t.step - 0.5, 0, t.w - 1.000001),
    b = clamp((z - t.z) / t.step - 0.5, 0, t.h - 1.000001)
  const i = Math.floor(a),
    j = Math.floor(b),
    n = i + j * t.w,
    v = t.heights
  return mix(mix(v[n], v[n + 1], a - i), mix(v[n + t.w], v[n + t.w + 1], a - i), b - j)
}
export function elevation(grid, x, z) {
  const t = tileAt(grid, x, z),
    base = grid[grid.length - 1]
  if (t === base) return sample(t, x, z)
  const margin = Math.min(x - t.x, z - t.z, t.x + t.w * t.step - x, t.z + t.h * t.step - z)
  return margin >= 120 ? sample(t, x, z) : mix(sample(base, x, z), sample(t, x, z), margin / 120)
}
export function cover(grid, x, z) {
  const t = tileAt(grid, x, z)
  return t.land[
    clamp(Math.floor((z - t.z) / t.step), 0, t.h - 1) * t.w +
      clamp(Math.floor((x - t.x) / t.step), 0, t.w - 1)
  ]
}
// Decoding the delta-coded DEM is shared by the browser and the simulation tests.
export function unpack(buffer) {
  const header = new DataView(buffer)
  if (header.getUint32(0) !== 0x474c4131) throw new Error('Invalid Glacier terrain')
  const tiles = []
  let p = 8
  for (let i = 0; i < header.getUint32(4, true); i++) {
    const [x, z, w, h, step] = Array.from({ length: 5 }, (_, j) => header.getUint32(p + 4 * j, true))
    p += 20
    const count = w * h,
      heights = new Int16Array(count)
    for (let j = 0; j < count; j++) {
      const d = header.getInt8(p++)
      if (d === -128) {
        heights[j] = header.getInt16(p, true)
        p += 2
      } else heights[j] = d + heights[j - 1]
    }
    const land = new Uint8Array(count)
    for (let j = 0; j < count; j += 2) {
      const v = header.getUint8(p++)
      land[j] = v >> 4
      land[j + 1] = v & 15
    }
    tiles.push({ x, z, w, h, step, heights, land })
  }
  if (p !== buffer.byteLength) throw new Error('Inconsistent terrain length')
  return tiles
}
