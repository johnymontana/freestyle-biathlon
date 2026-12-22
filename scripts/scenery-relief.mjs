// Run with the pinned 3DEP inputs in SCENERY_CACHE. Only the derived
// regional layers and the small overlap diagnostic belong in the repository.
// node scripts/scenery-relief.mjs [region ...]
// Named regions write only their broad layer. The pilots and the overlap
// diagnostic need the full run.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { makeCourse, lines } from '../src/geo.js'
import { centre, utm, decodeLayer } from '../src/scenery-data.js'
import { reliefFootprint, reliefHeight } from '../src/scenery-relief.js'
import { sunshine } from '../src/surface-regions.js'
import { clamp, elevation, unpack } from '../src/terrain.js'
import { encodeLayer, gridWindow, manifest, rasterWindow, writeLayer } from './scenery-data.mjs'

const round = (value) => +value.toFixed(4)
const radius = 180
const halo = 68

// Reject incomplete support, even on a project boundary. All inputs are
// single-precision metres, kept as such through the join and box filter.
function read(source, x, z) {
  const taps = reliefFootprint(source, x, z)
  return taps ? taps.read(source.values) : null
}

// Garden Wall crosses the 2020/21 project boundary. A wide feather
// cuts across real ledges. Trace one north-to-south cut through the shared
// pixels, forbidding steps >25 cm and sharp second differences on either
// side. Keep one original measurement per pixel, independent of traversal.
function wallCut(p2, p3) {
  const { w, h } = p2
  const parent = new Int8Array(w * h)
  let previous = new Float64Array(w)
  function cost(k) {
    if (!p2.valid[k] || !p3.valid[k]) return Infinity
    const delta = Math.abs(p2.values[k] - p3.values[k])
    if (delta > 0.25) return Infinity
    for (const v of [p2.values, p3.values]) {
      if (Math.abs(2 * v[k] - v[k - 1] - v[k + 1]) > 0.5 || Math.abs(2 * v[k] - v[k - w] - v[k + w]) > 0.5)
        return Infinity
    }
    return delta
  }
  for (let j = 1; j < h - 1; j++) {
    const next = new Float64Array(w).fill(Infinity)
    for (let i = 2; i < w - 1; i++) {
      const k = i + j * w
      if (!p2.valid[k] || !p3.valid[k]) continue
      let from = i
      if (previous[i - 1] < previous[from]) from = i - 1
      if (previous[i + 1] < previous[from]) from = i + 1
      parent[k] = from - i
      next[i] = previous[from] + cost(k) + cost(k - 1)
    }
    previous = next
  }
  const cut = new Int32Array(h)
  let i = previous.indexOf(Math.min(...previous))
  if (!Number.isFinite(previous[i])) throw Error('Check Garden Wall project join')
  for (let j = h - 2; j > 0; j--) {
    cut[j] = i
    i += parent[i + j * w]
  }
  cut[0] = cut[1]
  cut[h - 1] = cut[h - 2]
  return cut
}

function survey(course, grid, diagnostic) {
  const { id, region, pts } = course
  const dem = manifest.regions[region].dem
  const phase = (p) =>
    rasterWindow(
      dem.filter((name) => manifest.sources[name].project === p),
      grid,
    )
  if (id !== 'hidden-lake' && id !== 'garden-wall')
    return phase(region === 'divide' ? 'P2' : manifest.sources[dem[0]].project)
  const p2 = phase('P2'),
    p3 = phase('P3')
  const cut = id === 'garden-wall' ? wallCut(p2, p3) : null
  const pairs = []
  for (let i = 0; i < pts.length; i++) {
    const { x, z } = pts[i],
      a = read(p2, x, z),
      b = read(p3, x, z)
    if (a !== null && b !== null) pairs.push([2 * i, round(a), round(b)])
  }
  diagnostic[id] = pairs
  let jump = 0
  for (let j = 0; j < grid.h; j++) {
    for (let i = 0; i < grid.w; i++) {
      const k = i + grid.w * j
      if (cut && j > 0 && j < grid.h - 1 && (i === cut[j] || i === cut[j] - 1))
        jump = Math.max(jump, Math.abs(p2.values[k] - p3.values[k]))
      if (p3.valid[k] && (!p2.valid[k] || (cut && i < cut[j]))) {
        p2.values[k] = p3.values[k]
        p2.valid[k] = 1
      }
    }
  }
  if (cut) diagnostic.maxCutDelta = round(jump)
  for (const pair of pairs) {
    const { x, z } = pts[pair[0] / 2]
    pair.push(round(read(p2, x, z)))
  }
  return p2
}

// Distance to an unsupported pixel or outer edge in grid cells. Two passes
// include diagonal neighbours so even bilinear taps into a hole fade to zero.
export function taper({ w, h, step }, valid) {
  for (const sign of [1, -1]) {
    for (let j = sign === 1 ? 0 : h - 1; j >= 0 && j < h; j += sign)
      for (let i = sign === 1 ? 0 : w - 1; i >= 0 && i < w; i += sign) {
        const k = i + j * w
        if (!valid[k]) continue
        const v = k - sign * w
        valid[k] =
          i === 0 || i === w - 1 || j === 0 || j === h - 1
            ? 1
            : Math.min(valid[k], 1 + Math.min(valid[v - 1], valid[v], valid[v + 1], valid[k - sign]))
      }
  }
  for (let k = 0; k < valid.length; k++) {
    if (!valid[k]) continue
    const t = clamp(((valid[k] - 1) * step) / 32, 0, 1)
    valid[k] = 1 + Math.round(254 * t * t * (3 - 2 * t))
  }
}

export function quantize(delta) {
  const v = Math.round(delta * 10)
  if (!Number.isFinite(v) || v < -32768 || v > 32767) throw Error('Invalid relief residual')
  return v
}

// Filter the full 1 m footprint, including normals and curvature, before
// quantizing. Fine rays use the same mask. The long-range halo comes from
// the GLA1 sampler outside the small project window.
const dirs = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)])
const [sx, sy, sz] = sunshine
const sunLength = Math.hypot(sx, sz)
const rays = []
for (let d = 2; d < 3200; d += Math.max(1, d * 0.115))
  rays.push([(sx * d) / sunLength, (sz * d) / sunLength, (sy * d) / sunLength, d])
function light(source, base, x, z, height, bands, k, dx, dz, curve) {
  const up = 1 / Math.hypot(1, dx, dz)
  bands.nx[k] = Math.round(-dx * up * 63)
  bands.nz[k] = Math.round(-dz * up * 63)
  bands.slope[k] = Math.round((Math.acos(up) * 180) / Math.PI)
  bands.curvature[k] = clamp(Math.round(64 * curve), -127, 127)
  function heightAt(u, v, d) {
    if (d <= 64) {
      const fine = read(source, x + u, z + v)
      if (fine !== null) return fine
    }
    return elevation(base, x + u, z + v)
  }
  let sky = 0
  for (const [u, v] of dirs) {
    let horizon = 0
    for (const d of [2, 5, 12, 28, 60, 140, 320, 720, 1600, 3200])
      horizon = Math.max(horizon, (heightAt(u * d, v * d, d) - height) / d)
    sky += 1 / (1 + horizon * horizon)
  }
  let direct = 1
  for (const [u, v, rise, d] of rays) {
    direct = Math.min(direct, 0.65 + (height + rise - heightAt(u, v, d)) / (0.4 + 0.045 * d))
    if (direct <= 0) break
  }
  bands.sky[k] = Math.round((63 * sky) / dirs.length)
  bands.direct[k] = Math.round(63 * Math.max(0, direct))
}

function lighting(n) {
  return {
    nx: new Int8Array(n),
    nz: new Int8Array(n),
    slope: new Uint8Array(n),
    curvature: new Int8Array(n),
    sky: new Uint8Array(n),
    direct: new Uint8Array(n),
  }
}

function bakeCell(base, source, tile, i, j) {
  const { w, values: v, valid } = source
  const { step, bands } = tile
  const k = i + j * tile.w
  const [x, z] = centre(tile, i, j)
  const n = step / source.step
  const start = (x - source.x - step / 2) / source.step + w * ((z - source.z - step / 2) / source.step)
  let sum = 0,
    dx = 0,
    dz = 0,
    curve = 0
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++) {
      const p = start + row * w + col
      if (!valid[p] || !valid[p - 1] || !valid[p + 1] || !valid[p - w] || !valid[p + w]) return
      sum += v[p]
      dx += v[p + 1] - v[p - 1]
      dz += v[p + w] - v[p - w]
      curve += v[p - 1] + v[p + 1] + v[p - w] + v[p + w] - 4 * v[p]
    }
  const area = n * n
  const height = sum / area
  if (bands.deltaDm) bands.deltaDm[k] = quantize(height - elevation(base, x, z))
  if (bands.nx) light(source, base, x, z, height, bands, k, dx / (2 * area), dz / (2 * area), curve / area)
  tile.valid[k] = 255
}

function extent(pts) {
  const x = pts.map((p) => p.x),
    z = pts.map((p) => p.z)
  return [
    ...utm(Math.min(...x) - radius, Math.max(...z) + radius),
    ...utm(Math.max(...x) + radius, Math.min(...z) - radius),
  ]
}

// One shared aligned grid per region, with a sparse mask around the actual
// paths. Surround each cropped 1 m survey with enough extra data for rays.
function regionLayer(base, region, diagnostic) {
  const courses = lines.filter((l) => l.region === region).map((l) => makeCourse(base, l.id))
  const grid = gridWindow(region, 4, extent(courses.flatMap((c) => c.pts)))
  const n = grid.w * grid.h
  const tile = { ...grid, bands: { deltaDm: new Int16Array(n), ...lighting(n) }, valid: new Uint8Array(n) }
  for (const course of courses) {
    const source = survey(course, gridWindow(region, 1, extent(course.pts), halo), diagnostic)
    const { x, z, w, step } = grid
    for (let t = 0; t < course.pts.length; t += 5) {
      const p = course.pts[t]
      for (let j = Math.floor((p.z - z - radius) / step); j < (p.z - z + radius) / step; j++)
        for (let i = Math.floor((p.x - x - radius) / step); i < (p.x - x + radius) / step; i++) {
          if (tile.valid[i + j * w]) continue
          if ((x + (i + 0.5) * step - p.x) ** 2 + (z + (j + 0.5) * step - p.z) ** 2 <= radius ** 2)
            bakeCell(base, source, tile, i, j)
        }
    }
  }
  taper(grid, tile.valid)
  writeLayer(grid, 'relief', tile.bands, tile.valid)
}

// Measure the same interior points in every trial, against the original
// 0.5 m product transformed from EPSG:6514. Evaluate the actual SCN1 bytes.
// Report the residual step at the outermost centre, where the fade ends.
function compare(base, native, tile, layer) {
  const { bands, valid, region, step } = tile
  const bytes = encodeLayer(tile, layer, bands, valid)
  const packed = decodeLayer(Uint8Array.from(gunzipSync(bytes)).buffer, region, layer)
  const layers = { [layer]: packed }
  const errors = []
  let seam = 0,
    sum = 0,
    stepAtEdge = 0
  for (let j = 0; j < native.h; j++)
    for (let i = 0; i < native.w; i++) {
      if (!native.valid[i + j * native.w]) throw Error('Missing native pilot coverage')
      const [x, z] = centre(native, i, j)
      const edge = Math.min(
        x - native.x,
        z - native.z,
        native.x + native.w * native.step - x,
        native.z + native.h * native.step - z,
      )
      if (edge <= 34) continue
      const error = Math.abs(
        reliefHeight(layers, x, z, elevation(base, x, z)) - native.values[i + j * native.w],
      )
      errors.push(error)
      sum += error * error
    }
  for (let j = 0; j < tile.h; j++)
    for (let i = 0; i < tile.w; i++) {
      if (i && j && i < tile.w - 1 && j < tile.h - 1) continue
      const [x, z] = centre(tile, i, j)
      seam = Math.max(seam, Math.abs(reliefHeight(layers, x, z, 0)))
      // Probe 1 cm across the transition on all sides.
      for (const [dx, dz] of [
        [0.01, 0],
        [-0.01, 0],
        [0, 0.01],
        [0, -0.01],
      ])
        stepAtEdge = Math.max(stepAtEdge, Math.abs(reliefHeight(layers, x + dx, z + dz, 0)))
    }
  errors.sort((a, b) => a - b)
  return {
    layer,
    step,
    bytes: bytes.length,
    rmse: round(Math.sqrt(sum / errors.length)),
    p95: round(errors[Math.floor(0.95 * errors.length)]),
    max: round(errors.at(-1)),
    seam,
    stepAtEdge: round(stepAtEdge),
  }
}

function pilot(base, diagnostic, region, e, n, tiles) {
  const window = [e - 120, n - 120, e + 120, n + 120]
  const native = rasterWindow(tiles, gridWindow(region, 0.5, window))
  const source = rasterWindow(
    manifest.regions[region].dem.filter((name) => manifest.sources[name].project === 'P2'),
    gridWindow(region, 1, window, halo),
  )
  const deltaDm = Int16Array.from(native.values, (value, k) => {
    const [x, z] = centre(native, k % native.w, Math.floor(k / native.w))
    return quantize(value - elevation(base, x, z))
  })
  const valid = new Uint8Array(native.valid.length).fill(255)
  taper(native, valid)
  const report = [compare(base, native, { ...native, bands: { deltaDm }, valid }, 'relief-close')]
  for (const step of [1, 2, 4]) {
    const grid = gridWindow(region, step, window)
    const size = grid.w * grid.h
    const tile = {
      ...grid,
      bands: { deltaDm: new Int16Array(size), ...(step === 1 ? lighting(size) : {}) },
      valid: new Uint8Array(size),
    }
    for (let j = 0; j < grid.h; j++) for (let i = 0; i < grid.w; i++) bakeCell(base, source, tile, i, j)
    if (tile.valid.includes(0)) throw Error('Missing standard pilot coverage')
    taper(grid, tile.valid)
    const { deltaDm, ...light } = tile.bands
    report.push(compare(base, native, { ...tile, bands: { deltaDm } }, 'relief-close'))
    if (step === 1) {
      writeLayer(grid, 'relief-light', light, tile.valid)
      report.push(compare(base, native, { ...tile, bands: light }, 'relief-light'))
      if (region === 'divide') {
        const { x, z } = makeCourse(base, 'reynolds-creek').at(480)
        diagnostic.reynolds = { ground: round(read(source, x, z)), native: round(read(native, x, z)) }
      }
    }
    if (step === 2) writeLayer(grid, 'relief-close', { deltaDm }, tile.valid)
  }
  console.log(region, JSON.stringify(report))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raw = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
  const base = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
  const diagnostic = { columns: ['distance', 'phase2', 'phase3', 'selected'] }
  const requested = process.argv.slice(2)
  if (!requested.length) {
    pilot(base, diagnostic, 'divide', 300420, 5397010, ['P2-289502.tif', 'P2-290502.tif'])
    pilot(base, diagnostic, 'two', 322550, 5373890, ['P2-311478.tif'])
  }
  for (const region of requested.length ? requested : Object.keys(manifest.regions))
    regionLayer(base, region, diagnostic)
  if (!requested.length)
    writeFileSync(
      new URL('../tests/fixtures/scenery-relief.json', import.meta.url),
      JSON.stringify(diagnostic).replaceAll('],[', '],\n[') + '\n',
    )
}
