// Offline-only preparation. Network access is confined to the explicit fetch command.
// From the repository root, use curl, unzip and Python 3 with GDAL bindings.
//   node scripts/scenery-data.mjs fetch P2-289502.tif P2-290502.tif
//   node scripts/scenery-data.mjs sample
// SCENERY_CACHE overrides .cache-assets/scenery. The optional Glacier-10m.tif
// must already be in that directory. No preparation command repacks GLA1.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { bounds, channelTypes, local, sceneryBase, validateLayer } from '../src/scenery-data.js'
import { regions } from '../src/surface-regions.js'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
export const manifest = JSON.parse(readFileSync(file('scenery-sources.json')))
const cache = resolve(process.env.SCENERY_CACHE || '.cache-assets/scenery')
const output = file('../src/assets/scenery')
const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const verified = new Map()

function verify(path, record) {
  const { size, mtimeMs } = statSync(path)
  if (size !== record.bytes) throw Error('Unexpected scenery input size: ' + path)
  if (verified.get(path) === mtimeMs) return
  // ScienceBase sets fresh ZIP timestamps on every request.
  const data = record.hashContents
    ? execFileSync('unzip', ['-p', path], { maxBuffer: 16 * 1024 * 1024 })
    : readFileSync(path)
  if (sha256(data) !== record.sha256) throw Error('Scenery checksum mismatch: ' + path)
  verified.set(path, mtimeMs)
}

export function sourcePath(name, download = false) {
  const record = manifest.sources[name]
  if (!Object.hasOwn(manifest.sources, name)) throw Error('Unknown scenery source: ' + name)
  const path = join(cache, name)
  if (!existsSync(path)) {
    if (!download || !record.url) throw Error('Missing cached scenery input: ' + path)
    mkdirSync(cache, { recursive: true })
    const part = path + '.' + process.pid + '.part'
    execFileSync(
      'curl',
      [
        '-fsSL',
        '--proto',
        '=https',
        '--max-filesize',
        String(record.bytes),
        '--retry',
        '2',
        '--max-time',
        '1200',
        '--output',
        part,
        record.url,
      ],
      { stdio: 'inherit' },
    )
    verify(part, record)
    renameSync(part, path)
  }
  verify(path, record)
  return path
}

// Snap the requested EPSG:26912 rectangle outward relative to the region's
// northwest corner. Halo is in pixels. Trim processing halos before shipping.
export function gridWindow(region, step, extent, halo = 0) {
  const [u, v] = regions[region]
  const ox = u - 5120,
    oz = v - 5120
  const [west, south, east, north] = extent ?? manifest.regions[region].bounds
  if (
    ![west, south, east, north, step].every(Number.isFinite) ||
    step <= 0 ||
    !(west < east && south < north) ||
    !Number.isInteger(halo) ||
    halo < 0
  )
    throw Error('Invalid scenery window')
  const [x0, z0] = local(west, north),
    [x1, z1] = local(east, south)
  const left = Math.floor((x0 - ox) / step + 1e-8) - halo
  const top = Math.floor((z0 - oz) / step + 1e-8) - halo
  const w = Math.ceil((x1 - ox) / step - 1e-8) + halo - left
  const h = Math.ceil((z1 - oz) / step - 1e-8) + halo - top
  return { region, x: ox + left * step, z: oz + top * step, w, h, step }
}

function prepare(names, grid, band) {
  const sources = names.map((name) => ({ ...manifest.sources[name], path: sourcePath(name) }))
  return execFileSync('python3', [file('scenery-window.py')], {
    input: JSON.stringify({ sources, bounds: bounds(grid), w: grid.w, h: grid.h, band }),
    maxBuffer: Math.max(64 * 1024 * 1024, grid.w * grid.h * 8),
  })
}

// GDAL returns raw digital numbers, or NAVD88 metres for elevations.
// A list of same-project tiles gives the interpolation kernel its neighbours.
export function rasterWindow(names, grid, band = 1) {
  const inputs = Array.isArray(names) ? names : [names]
  const raw = prepare(inputs, grid, band)
  const n = grid.w * grid.h
  if (raw.length !== 8 * n) throw Error('Unexpected raster length')
  const values = new Float32Array(raw.buffer, raw.byteOffset, n)
  const coverage = new Float32Array(raw.buffer, raw.byteOffset + 4 * n, n)
  const [min, max] = manifest.families[manifest.sources[inputs[0]].family].range
  const valid = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (coverage[i] === 255 && values[i] >= min && values[i] <= max) valid[i] = 1
    else values[i] = 0
  }
  return { ...grid, values, valid }
}

// Keep full intersecting features (including holes) and attributes, in EPSG:26912.
export function vectorWindow(name, grid) {
  return JSON.parse(prepare([name], grid))
}

export function encodeLayer(grid, layer, bands, valid) {
  const channels = {}
  for (const [name, band] of Object.entries(bands)) {
    channels[name] = Object.keys(channelTypes).find((key) => band instanceof channelTypes[key])
  }
  const { region, x, z, w, h, step } = grid
  const header = { region, layer, x, z, w, h, step, bounds: bounds(grid), base: sceneryBase, channels }
  validateLayer(header, region, layer)
  if (!(valid instanceof Uint8Array) || [valid, ...Object.values(bands)].some((b) => b.length !== w * h))
    throw Error('Invalid scenery band or mask length')
  const json = Buffer.from(JSON.stringify(header))
  const magic = Buffer.alloc(8)
  magic.write('SCN1')
  magic.writeUInt32LE(json.length, 4)
  const parts = [magic, json]
  for (const band of Object.values(bands)) {
    if (parts.at(-1).length % 2) parts.push(Buffer.alloc(1))
    parts.push(Buffer.from(band.buffer, band.byteOffset, band.byteLength))
  }
  return gzipSync(Buffer.concat([...parts, valid]), { level: 9 })
}

export function writeLayer(grid, layer, bands, valid, dir = output) {
  if (sha256(readFileSync(file('../src/assets/geo/glacier.bin'))) !== sceneryBase)
    throw Error('Base terrain changed. Recheck scenery alignment.')
  const data = encodeLayer(grid, layer, bands, valid)
  mkdirSync(dir, { recursive: true })
  const path = join(dir, grid.region + '-' + layer + '.bin')
  writeFileSync(path, data)
  console.log(path, data.length, sha256(data))
}

if (resolve(process.argv[1] || '') === file('scenery-data.mjs')) {
  const [, , command, ...names] = process.argv
  if (command === 'fetch' && names.length) {
    for (const name of names) console.log(sourcePath(name, true))
  } else if (command === 'sample') {
    // Reynolds Creek crosses the native tile boundary. This is a preparation
    // check only, so its 240 m window stays in the ignored cache.
    const grid = gridWindow('divide', 0.5, [300300, 5396890, 300540, 5397130])
    const { values, valid } = rasterWindow(['P2-289502.tif', 'P2-290502.tif'], grid)
    if (valid.includes(0)) throw Error('Incomplete Reynolds Creek sample')
    writeLayer(
      grid,
      'sample',
      { heightDm: Uint16Array.from(values, (v) => Math.round(v * 10)) },
      valid,
      cache,
    )
  } else throw Error('Usage: node scripts/scenery-data.mjs fetch <manifest names...> | sample')
}

// Discrete classes at cell centres. Pairing crossings across all rings keeps
// holes open. The half-open rule gives a shared edge to just one polygon.
export function polygonClasses(features, grid, classify) {
  const [west, , , north] = bounds(grid)
  const { w, h, step } = grid
  const values = new Uint8Array(w * h)
  const column = (x) => Math.max(0, Math.min(w, Math.ceil((x - west) / step - 0.5)))
  const row = (y) => Math.max(0, Math.min(h, Math.ceil((north - y) / step - 0.5)))
  for (const { geometry, properties } of features) {
    const value = classify(properties)
    const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates]
    for (const polygon of polygons) {
      const rows = new Map()
      for (const ring of polygon) {
        for (let i = 1; i < ring.length; i++) {
          const [x0, y0] = ring[i - 1],
            [x1, y1] = ring[i]
          const end = row(Math.min(y0, y1))
          for (let r = row(Math.max(y0, y1)); r < end; r++) {
            if (!rows.has(r)) rows.set(r, [])
            const y = north - (r + 0.5) * step
            rows.get(r).push(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0))
          }
        }
      }
      for (const [r, cuts] of rows) {
        cuts.sort((a, b) => a - b)
        for (let i = 0; i < cuts.length; i += 2)
          values.fill(value, r * w + column(cuts[i]), r * w + column(cuts[i + 1]))
      }
    }
  }
  return values
}
