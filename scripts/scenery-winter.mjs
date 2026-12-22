// Regenerate offline with SCENERY_CACHE set to the pinned source directory.
//   node scripts/scenery-winter.mjs [divide many two bowman mcdonald iceberg]
// Uses only the classes and radiometry in the source files. No race inputs.
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { clamp } from '../src/terrain.js'
import { local } from '../src/scenery-data.js'
import {
  gridWindow,
  manifest,
  polygonClasses,
  rasterWindow,
  vectorWindow,
  writeLayer,
} from './scenery-data.mjs'

// GLAC_Geologic_Unit_Information_Table, NPS GRI map document pp. 10–17.
// https://irma.nps.gov/DataStore/FileSource/Get/2273827?filename=glac_geology.pdf
// Palette families only. In particular, Yapp includes several lithologies.
const palette = new Map([
  ['Ygl', 1], // Grinnell red argillite
  ['Yap', 2],
  ['Ye', 2], // Appekunny and Empire green argillite
  ['Yh', 3],
  ['Ya', 3],
  ['Ywt', 3], // pale weathered carbonates
  ['Yapp', 4],
  ['Zd', 4],
  ['Ypb', 4], // darker west-side mix or igneous rock
])
export const stoneClass = ({ Unit_Symbol }) => palette.get(Unit_Symbol) ?? 0

// One illustrative bedding plane per region, even across palette changes.
// tan(dip) * [cos(strike), sin(strike)] component medians, parts per thousand,
// using known/certain inclined beds in GLAC_Geologic_Attitude_Observation_Localities
// inside each region. Use world y + (x * east + z * south) / 1000 on both faces.
// This is a broad art direction cue, not an interpolation of individual folds.
const bedding = {
  divide: [-28, 69],
  many: [-343, 13],
  two: [-169, 14],
  bowman: [88, -99],
  mcdonald: [0, -83],
  iceberg: [-239, 117],
}
function geology(region) {
  // Regional 160 m summaries respect the source scale of 1:100,000.
  const grid = gridWindow(region, 160)
  const family = polygonClasses(vectorWindow('rock.zip', grid), grid, stoneClass)
  const [east, south] = bedding[region]
  const bands = {
    family,
    east: new Int16Array(family.length).fill(east),
    south: new Int16Array(family.length).fill(south),
  }
  return { grid, layer: 'stone', bands, valid: family.map((v) => Number(v !== 0)) }
}

// Return -1 for unobserved, 0 for observed melt and 1 for observed snow.
// The common .0001 factor cancels after subtracting the C1 offset in DN.
export function snowObservation(scl, green, swir) {
  if (![4, 5, 11].includes(scl) || !(green > 1000 && swir > 1000)) return -1
  const sum = green + swir - 2000
  if (sum < 1) return -1
  const snow = (green - swir) / sum >= 0.4
  return snow === (scl === 11) ? Number(snow) : -1
}

// All three aligned bands come from one MGRS tile at each pixel. The UQQ
// companion fills only missing SCL cells in the same acquisition.
function scene(id, grid, summer = false) {
  const ids = [id]
  if (grid.region === 'divide' || grid.region === 'many') ids.push(id.replace(/11UQP|12UUV/, '11UQQ'))
  const bands = summer ? ['SCL'] : ['SCL', 'B03', 'B11']
  const [scl, green, swir] = bands.map((b) => rasterWindow(id + '-' + b + '.tif', grid).values)
  if (ids.length === 2) {
    const other = bands.map((b) => rasterWindow(ids[1] + '-' + b + '.tif', grid).values)
    for (let i = 0; i < scl.length; i++)
      if (!scl[i]) {
        scl[i] = other[0][i]
        if (!summer) {
          green[i] = other[1][i]
          swir[i] = other[2][i]
        }
      }
  }
  if (summer) return scl
  const obscured = buffer(scl, grid, (c) => c === 3 || c === 6 || c === 8 || c === 9 || c === 10)
  const observations = new Int8Array(scl.length)
  for (let i = 0; i < scl.length; i++)
    observations[i] = obscured[i] ? -1 : snowObservation(scl[i], green[i], swir[i])
  console.log(
    grid.region,
    id,
    'missing',
    scl.reduce((n, c) => n + (c === 0), 0),
    'usable',
    observations.reduce((n, c) => n + (c >= 0), 0),
  )
  return observations
}

function buffer(values, { w, h }, exclude) {
  const out = new Uint8Array(values.length)
  for (let i = 0; i < values.length; i++) {
    if (!exclude(values[i])) continue
    const x = i % w,
      y = Math.floor(i / w)
    for (let r = Math.max(0, y - 1); r <= Math.min(h - 1, y + 1); r++)
      out.fill(1, r * w + Math.max(0, x - 1), r * w + Math.min(w, x + 2))
  }
  return out
}

// EVC tree codes 101–199 give percent canopy. Exclude dense crowns. The
// remaining confidence combines open ground fraction and two-year support.
export function snowSummary(observations, evc, water, glacier) {
  const n = evc.length,
    count = new Uint8Array(n),
    retention = new Uint8Array(n),
    confidence = new Uint8Array(n),
    valid = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (water[i] || !evc[i] || evc[i] === 11) continue
    if (glacier[i]) {
      valid[i] = 1
      continue
    }
    const canopy = evc[i] > 100 && evc[i] < 200 ? (evc[i] - 100) / 100 : 0
    if (canopy >= 0.7) continue
    let snow = 0,
      years = 0
    for (const { year, values } of observations) {
      if (values[i] < 0) continue
      years |= 1 << (year - 2024)
      snow += values[i]
      count[i]++
    }
    if (!count[i]) continue
    valid[i] = 1
    retention[i] = Math.round((255 * snow) / count[i])
    if (years === 3) confidence[i] = Math.round(((255 * count[i]) / observations.length) * (1 - canopy))
  }
  return { bands: { count, retention, confidence, glacier }, valid }
}

function winter(region, lakes) {
  const grid = gridWindow(region, 20)
  const water = buffer(
    polygonClasses(lakes, grid, (p) => Number(p.TYPE === 'per')),
    grid,
    Boolean,
  )
  const evc = rasterWindow('EVC-' + region + '.tif', grid).values
  const glacier = polygonClasses(vectorWindow('ice-2015.zip', grid), grid, () => 1)
  // Snow/ice on two August dates strengthens the historical prior. Neither
  // SCL nor a 2015 boundary can establish current perennial ice extent.
  if (glacier.includes(1)) {
    const tile = manifest.regions[region].scenes[0].split('_')[1]
    for (const date of ['20240830T184034', '20250825T183006']) {
      const classes = scene('S2B_' + tile + '_' + date + '_L2A', grid, true)
      for (let i = 0; i < glacier.length; i++) if (glacier[i] && classes[i] === 11) glacier[i]++
    }
  }
  const observations = manifest.regions[region].scenes.map((id) => ({
    year: Number(id.split('_')[2].slice(0, 4)),
    values: scene(id, grid),
  }))
  return { grid, layer: 'winter', ...snowSummary(observations, evc, water, glacier) }
}

// Reject deep shade and saturation. Taking the weaker of opposing changes
// suppresses an abrupt flight seam or a single cast shadow. The ratio removes
// multiplicative exposure. Only relative texture and NIR/red contrast survive.
export function textureMask(grid, [red, green, blue, nir], water) {
  const { w, h } = grid
  const valid = new Uint8Array(w * h),
    luma = new Float32Array(w * h)
  const roughness = new Uint8Array(w * h),
    vegetation = new Uint8Array(w * h)
  for (let i = 0; i < luma.length; i++) {
    const rgb = (red[i] + green[i] + blue[i]) / 3
    if (
      water[i] ||
      rgb < 40 ||
      !red[i] ||
      !green[i] ||
      !blue[i] ||
      !nir[i] ||
      Math.max(red[i], green[i], blue[i], nir[i]) >= 254
    )
      continue
    luma[i] = rgb
  }
  const contrast = (a, b) => Math.abs(a - b) / (a + b)
  const quantize = (v) => 17 * Math.round(15 * clamp(v, 0, 1))
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        v = luma[i]
      if (!v || !luma[i - 1] || !luma[i + 1] || !luma[i - w] || !luma[i + w]) continue
      const dx = Math.min(contrast(v, luma[i - 1]), contrast(v, luma[i + 1]))
      const dz = Math.min(contrast(v, luma[i - w]), contrast(v, luma[i + w]))
      roughness[i] = quantize(5 * (dx + dz))
      vegetation[i] = quantize((2.5 * (nir[i] - red[i])) / (nir[i] + red[i]))
      valid[i] = 1
    }
  return { bands: { roughness, vegetation }, valid }
}

function texture(region, kind, lakes) {
  const name = 'naip-2025-' + region + '-' + kind + '.tif'
  const regional = kind === 'regional'
  const grid = gridWindow(region, regional ? 10 : 2, manifest.sources[name].bounds)
  const bands = [1, 2, 3, 4].map((k) => rasterWindow(name, grid, k).values)
  const water = polygonClasses(lakes, grid, (p) => Number(p.TYPE === 'per'))
  return { grid, layer: regional ? 'texture' : 'texture-' + kind, ...textureMask(grid, bands, water) }
}

// Compare the same 156 m footprint after area averaging 2x2 native 2025
// samples. A weak match is not a justification to shift or blend flights.
function compareFlights(region) {
  const probe = (year) => 'naip-' + year + '-' + region + '.tif'
  const [west, , , north] = manifest.sources[probe(2021)].bounds
  const [x, z] = local(west, north)
  const grid = { x, z, w: 260, h: 260, step: 0.6 }
  const [a, b] = [2021, 2025].map((year) => rasterWindow(probe(year), grid, 2).values)
  const mean = (band) => band.reduce((sum, v) => sum + v, 0) / band.length
  const ma = mean(a),
    mb = mean(b)
  let aa = 0,
    bb = 0,
    ab = 0
  for (let i = 0; i < a.length; i++) {
    aa += (a[i] - ma) ** 2
    bb += (b[i] - mb) ** 2
    ab += (a[i] - ma) * (b[i] - mb)
  }
  console.log(region, '0.6m green correlation, 2021 vs 2025', (ab / Math.sqrt(aa * bb)).toFixed(3))
}

export function* winterLayers(region) {
  const lakes = vectorWindow('lakes.geojson', gridWindow(region, 20))
  lakes.sort((a, b) => (a.properties.TYPE === 'island') - (b.properties.TYPE === 'island'))
  yield geology(region)
  yield winter(region, lakes)
  yield texture(region, 'regional', lakes)
  yield texture(region, 'fine', lakes)
  if (region === 'divide') yield texture(region, 'reynolds', lakes)
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const regions = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(manifest.regions)
  for (const region of regions) {
    compareFlights(region)
    for (const { grid, layer, bands, valid } of winterLayers(region)) {
      writeLayer(grid, layer, bands, valid)
      console.log(
        'valid',
        valid.reduce((n, v) => n + v, 0),
        'of',
        valid.length,
      )
    }
  }
}
