// node scripts/scenery-data.mjs fetch lakes.geojson
// node scripts/scenery-lakes.mjs
// Work from complete NPS features before the atlas label selection in pack.mjs.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { centre, local } from '../src/scenery-data.js'
import { clamp, cover, elevation, unpack, W, H } from '../src/terrain.js'
import { gridWindow, manifest, vectorWindow, writeLayer } from './scenery-data.mjs'

const dem = { x: 0, z: 0, step: 10, w: W / 10, h: H / 10 }

// Intersect pixel centres with every ring using even-odd parity. Clip only
// the filled spans. A regional boundary never becomes a shoreline.
function spans({ x, z, w, h, step }, rings, fill) {
  const rows = rings[0].map((p) => Math.ceil((p[1] - z) / step - 0.5))
  const stop = Math.min(h, Math.max(...rows))
  for (let j = Math.max(0, Math.min(...rows)); j < stop; j++) {
    const y = z + (j + 0.5) * step
    const cuts = []
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const [a, b] = ring[i - 1],
          [c, d] = ring[i]
        if ((b <= y && y < d) || (d <= y && y < b)) {
          const u = a + ((y - b) * (c - a)) / (d - b)
          cuts.push(j * w + clamp(Math.ceil((u - x) / step - 0.5), 0, w))
        }
      }
    cuts.sort((a, b) => a - b)
    for (let k = 0; k < cuts.length; k += 2) if (cuts[k] < cuts[k + 1]) fill(cuts[k], cuts[k + 1])
  }
}

// Assign one elevation to the full feature, including all parts. NPS Elevation
// can differ from GLA1 by several metres. Prefer the median on WorldCover
// water. Very small ponds sometimes have only unclassified interior samples.
export function lakeLevels(features, base) {
  const islands = new Set()
  const lakes = features.map(({ geometry, properties }) => {
    const { TYPE, OBJECTID } = properties
    if (TYPE !== 'per' && TYPE !== 'island') throw Error('Unknown lake type')
    const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates]
    const parts = polygons.map((rings) => rings.map((ring) => ring.map(([e, n]) => local(e, n))))
    return { id: OBJECTID, parts, island: TYPE === 'island' }
  })
  // Subtract separately mapped islands even when the lake has no hole.
  lakes.sort((a, b) => Number(b.island) - Number(a.island))
  for (const lake of lakes) {
    const wet = [],
      all = []
    for (const rings of lake.parts)
      spans(dem, rings, (start, end) => {
        for (let k = start; k < end; k++) {
          if (lake.island) islands.add(k)
          else if (!islands.has(k)) {
            const [x, z] = centre(dem, k % dem.w, Math.floor(k / dem.w))
            const y = elevation(base, x, z)
            all.push(y)
            if (cover(base, x, z) === 3) wet.push(y)
          }
        }
      })
    const samples = wet.length ? wet : all
    samples.sort((a, b) => a - b)
    lake.level = lake.island ? 0 : samples.length ? Math.round(samples[Math.floor(samples.length / 2)]) : null
  }
  // Apply the same islands last when rasterizing the water.
  return lakes.reverse()
}

// Signed half-metres to the nearest original segment, saturated at 63.5 m.
// Keep a nonzero sign even for centres within a quarter metre of the edge.
function shoreline({ x, z, w, h, step }, ring, shore, level, valid) {
  const radius = 63.5
  for (let k = 1; k < ring.length; k++) {
    const [a, b] = ring[k - 1],
      [c, d] = ring[k]
    const dx = c - a,
      dz = d - b,
      length2 = dx * dx + dz * dz
    if (!length2) continue
    const left = Math.max(0, Math.floor((Math.min(a, c) - x - radius) / step))
    const top = Math.max(0, Math.floor((Math.min(b, d) - z - radius) / step))
    const right = Math.min(w, Math.ceil((Math.max(a, c) - x + radius) / step))
    const bottom = Math.min(h, Math.ceil((Math.max(b, d) - z + radius) / step))
    for (let j = top; j < bottom; j++)
      for (let i = left; i < right; i++) {
        const u = x + (i + 0.5) * step - a,
          v = z + (j + 0.5) * step - b
        const t = clamp((u * dx + v * dz) / length2, 0, 1)
        const distance = Math.hypot(u - t * dx, v - t * dz)
        if (distance > radius) continue
        const n = j * w + i
        valid[n] = 255
        const half = Math.max(1, Math.round(distance * 2))
        if (half < Math.abs(shore[n])) shore[n] = level[n] ? half : -half
      }
  }
}

export function lakeField(grid, lakes) {
  const size = grid.w * grid.h
  const level = new Uint16Array(size),
    valid = new Uint8Array(size)
  const shore = new Int8Array(size).fill(-127)
  // Land wins on explicit islands. Mark enclosed holes as known dry land
  // throughout, including their centres beyond the distance band.
  for (const lake of lakes) {
    if (lake.level === null) continue
    for (const rings of lake.parts) {
      if (rings.length > 1) spans(grid, [rings[0]], (a, b) => valid.fill(255, a, b))
      spans(grid, rings, (a, b) => {
        valid.fill(255, a, b)
        level.fill(lake.level, a, b)
        shore.fill(lake.island ? -127 : 127, a, b)
      })
    }
  }
  for (const lake of lakes)
    if (lake.level !== null)
      for (const rings of lake.parts) for (const ring of rings) shoreline(grid, ring, shore, level, valid)
  return { ...grid, bands: { shore, level }, valid }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raw = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
  const base = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
  const lakes = lakeLevels(vectorWindow('lakes.geojson', dem), base)
  console.log(
    'No interior DEM samples (GLA1 fallback)',
    lakes.filter((l) => l.level === null).map((l) => l.id),
  )
  for (const region of Object.keys(manifest.regions)) {
    const tile = lakeField(gridWindow(region, 5), lakes)
    writeLayer(tile, 'lakes', tile.bands, tile.valid)
  }
}
