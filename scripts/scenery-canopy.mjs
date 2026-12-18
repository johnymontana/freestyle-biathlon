// Offline only. From the repository root, with the pinned inputs in SCENERY_CACHE:
//   mkdir -p .cache-assets
//   pnpm --dir .cache-assets add --ignore-scripts laz-perf@0.0.7
//   node scripts/scenery-canopy.mjs [region ...]
// This decoder is a preparation tool. Neither its WASM nor raw points enter either build.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { gridWindow, manifest, rasterWindow, sourcePath, writeLayer } from './scenery-data.mjs'
import { bounds, centre } from '../src/scenery-data.js'
import { forestTypes } from '../src/botany.js'
import { cover, unpack } from '../src/terrain.js'

const base = unpack(
  gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url))).buffer,
)
const pairs = { bowman: 'P3-257523', mcdonald: 'P3-278493' }
const communities = {
  cedar: ['FCH', 'FCS'],
  lodgepole: ['FLP', 'WLP'],
  larch: ['FWL'],
  spruce: ['FSP', 'FSW'],
  fir: ['FFS', 'WFS'],
  whitebark: ['WWB'],
  krummholz: ['SFK'],
}
const source = (name) => ({ ...manifest.sources[name], path: sourcePath(name) })

// P3 LAS 1.4 format 6, centimetres in EPSG:6514, NAVD88. Heights are
// relative to the *matching* native 1 m OPR at the return's XY.
async function measure(pair, ground) {
  const require = createRequire(new URL('../.cache-assets/package.json', import.meta.url))
  const laz = await require('laz-perf').create()
  const points = source(pair + '.laz')
  const [west, , , north] = points.bounds
  const data = readFileSync(points.path)
  const ptr = laz._malloc(data.length)
  const point = laz._malloc(30)
  laz.HEAPU8.set(data, ptr)
  const decoder = new laz.LASZip()
  decoder.open(ptr, data.length)
  if (
    decoder.getPointFormat() !== 6 ||
    decoder.getPointLength() !== 30 ||
    [0, 1, 2].some((i) => data.readDoubleLE(131 + 8 * i) !== 0.01 || data.readDoubleLE(155 + 8 * i) !== 0)
  )
    throw Error('Unexpected P3 point layout')

  const seen = new Uint8Array(1000000)
  const crowns = new Uint8Array(1000000)
  const bins = Array.from({ length: 125 * 125 }, () => ({
    n: 0,
    observed: 0,
    occupied: 0,
    heights: [],
    controls: 0,
    errors: 0,
  }))
  const n = decoder.getCount()
  for (let i = 0; i < n; i++) {
    decoder.getPoint(point)
    const bytes = laz.HEAPU8
    const flags = bytes[point + 15],
      returns = bytes[point + 14],
      cls = bytes[point + 16]
    const echo = returns & 15
    if (flags & 15 || !echo || echo > returns >> 4 || cls < 1 || cls > 5) continue
    const xyz = laz.HEAP32,
      p = point >> 2
    const x = xyz[p] / 100 - west
    const z = north - xyz[p + 1] / 100
    if (x < 0.5 || z < 0.5 || x >= 999.5 || z >= 999.5) continue
    const a = Math.floor(x - 0.5),
      b = Math.floor(z - 0.5)
    const j = a + 1000 * b,
      u = x - 0.5 - a,
      v = z - 0.5 - b
    const nw = ground[j],
      ne = ground[j + 1],
      sw = ground[j + 1000],
      se = ground[j + 1001]
    if (!(Math.min(nw, ne, sw, se) > 0 && Math.max(nw, ne, sw, se) < 4000)) continue
    const h = xyz[p + 2] / 100 - ((1 - v) * (nw * (1 - u) + ne * u) + v * (sw * (1 - u) + se * u))
    // Match the native half-open easting/northing bins, including exact metre ties.
    const col = Math.floor(x),
      row = Math.ceil(z) - 1
    const bin = bins[(row >> 3) * 125 + (col >> 3)]
    if (cls === 2) {
      bin.controls++
      if (Math.abs(h) > 0.5) bin.errors++
    }
    if (echo !== 1 || h < -1 || h > 60 || (cls === 2 && h > 1)) continue
    bin.n++
    const m = col + 1000 * row
    if (!seen[m]) {
      seen[m] = 1
      bin.observed++
    }
    if (cls !== 2 && h >= 3) {
      bin.heights.push(h)
      if (++crowns[m] === 2) bin.occupied++
    }
  }
  decoder.delete()
  laz._free(point)
  laz._free(ptr)
  return bins.map(({ n, observed, occupied, heights, controls, errors }) => {
    if (n < 64 || observed < 48 || errors > 0.05 * controls) return null
    heights.sort((a, b) => a - b)
    return {
      height: occupied ? heights[Math.ceil(heights.length * 0.95) - 1] : 0,
      cover: Math.round((100 * occupied) / observed),
    }
  })
}

async function prepare(region) {
  const grid = gridWindow(region, 8)
  const n = grid.w * grid.h
  const pair = pairs[region]
  const mask = execFileSync('python3', [fileURLToPath(new URL('scenery-canopy.py', import.meta.url))], {
    input: JSON.stringify({
      bounds: bounds(grid),
      step: grid.step,
      classes: forestTypes.map((type) => communities[type]),
      vegetation: source('vegetation.zip'),
      lakes: sourcePath('lakes.geojson'),
      ground: pair ? source(pair + '.tif') : null,
    }),
    maxBuffer: 16 * 1024 ** 2,
  })
  const community = new Uint8Array(mask.buffer, mask.byteOffset, n)
  const measurements =
    pair && (await measure(pair, new Float32Array(mask.buffer, mask.byteOffset + n, 1000000)))
  const indices = pair && new Uint16Array(mask.buffer, mask.byteOffset + n + 4000000, n)

  // LANDFIRE 2025 tree classes only (EVH.csv and EVC.csv). Use paired
  // estimates at 30 m only where a reliable lidar observation is absent.
  const evh = rasterWindow('EVH-' + region + '.tif', grid).values
  const evc = rasterWindow('EVC-' + region + '.tif', grid).values
  const fine = gridWindow(region, 4)
  const [red, green, blue, nir] = [1, 2, 3, 4].map(
    (b) => rasterWindow('naip-2025-' + region + '-regional.tif', fine, b).values,
  )
  const heightQ = new Uint8Array(n),
    occupancy = new Uint8Array(n),
    openings = new Uint8Array(n),
    valid = new Uint8Array(n)
  for (let k = 0; k < n; k++) {
    if (community[k] === 255) {
      community[k] = 0
      valid[k] = 3
      continue
    }
    const col = k % grid.w,
      row = Math.floor(k / grid.w)
    const land = cover(base, ...centre(grid, col, row))
    const measured = measurements && measurements[indices[k] - 1]
    const stand = evh[k] >= 101 && evh[k] <= 160 && evc[k] >= 110 && evc[k] <= 199
    if (measured && (!measured.cover || land === 1 || (land === 0 && stand))) {
      valid[k] = 2
      heightQ[k] = Math.round(measured.height * 4)
      occupancy[k] = measured.cover
    } else if (stand && land < 2) {
      valid[k] = 1
      heightQ[k] = (evh[k] - 100) * 4
      occupancy[k] = evc[k] - 100
    }
    if (!occupancy[k]) {
      community[k] = 0
      continue
    }
    // One bit per 4 m quadrant from provisional 2025 RGB+NIR. Only
    // veto bright, weakly vegetated openings. Keep uncertain shadows.
    const start = 2 * (col + row * fine.w)
    for (let j = 0; j < 4; j++) {
      const i = start + (j & 1) + (j >> 1) * fine.w
      const r = red[i],
        g = green[i],
        b = blue[i],
        ir = nir[i]
      if (
        Math.min(r, g, b, ir) > 0 &&
        Math.max(r, g, b, ir) < 250 &&
        r + g + b > 390 &&
        (ir - r) / (ir + r) < 0.13 &&
        g < 1.04 * r
      )
        openings[k] |= 1 << j
    }
  }
  writeLayer(grid, 'canopy', { heightQ, occupancy, community, openings }, valid)
  console.log(
    region,
    'unknown/stand/lidar/water',
    [0, 1, 2, 3].map((v) => valid.filter((k) => k === v).length),
    'edges',
    openings.filter((v) => v > 0 && v < 15).length,
  )
}

const requested = process.argv.slice(2)
for (const region of requested.length ? requested : Object.keys(manifest.regions)) await prepare(region)
