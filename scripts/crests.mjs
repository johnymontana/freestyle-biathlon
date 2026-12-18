// Offline only. See docs/assets.md for the source hash and coordinate frame.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { contains, crestKey, mountainPatches } from '../src/crests.js'
import { lines, makeCourse } from '../src/geo.js'
import { W, H, elevation, sample, unpack } from '../src/terrain.js'
import { horizons } from './skyline.mjs'

const source = process.argv[2] ?? 'terrain/Glacier-10m.tif'
const dir = mkdtempSync(join(tmpdir(), 'glacier-crests-'))
const master = { x: 0, z: 0, w: W / 10, h: H / 10, step: 10 }
try {
  const filename = join(dir, 'master.bin')
  execFileSync('gdal_translate', ['-q', '-of', 'EHdr', '-ot', 'Int16', source, filename])
  const data = readFileSync(filename)
  if (data.length !== master.w * master.h * 2) throw new Error('Unexpected master dimensions')
  master.heights = new Int16Array(data.buffer, data.byteOffset, data.length / 2)
} finally {
  rmSync(dir, { recursive: true })
}
const data = gunzipSync(readFileSync('src/assets/geo/glacier.bin'))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
const height = (x, z) => sample(master, x, z)
const archive = (x, z) => elevation(grid, x, z)

// Same NW-SE diagonal as the rendered grid. Measure the largest residual
// across every 10 m sample of a candidate, including the four edges.
function triangle(x, z, step, read) {
  const a = Math.floor(x / step) * step,
    b = Math.floor(z / step) * step,
    u = (x - a) / step,
    v = (z - b) / step
  const corner = u > v ? read(a + step, b) : read(a, b + step)
  return (
    (1 - Math.max(u, v)) * read(a, b) + Math.abs(u - v) * corner + Math.min(u, v) * read(a + step, b + step)
  )
}

function error(cell, size) {
  const read = size === cell.step ? archive : height
  let worst = 0
  for (let x = cell.x; x <= cell.x + cell.step; x += 10)
    for (let z = cell.z; z <= cell.z + cell.step; z += 10)
      worst = Math.max(worst, Math.abs(triangle(x, z, size, read) - height(x, z)))
  return worst / cell.distance
}

function candidates(course) {
  const patches = mountainPatches(course)
  const eyes = [0, 0.25, 0.5, 0.75, 1].map((f) => course.at(course.length * f))
  const cells = new Map()
  function mark(a, b, range) {
    const { step } = patches.find((p) => contains(p, a, b))
    if (step === 10) return step
    const x = Math.floor(a / step) * step,
      z = Math.floor(b / step) * step
    const key = crestKey(x, z)
    if (!cells.has(key)) {
      const distance = Math.max(
        1,
        Math.min(
          ...eyes.map((p) =>
            Math.hypot(Math.max(x - p.x, p.x - x - step, 0), Math.max(z - p.z, p.z - z - step, 0)),
          ),
        ),
      )
      cells.set(key, { x, z, key, step, distance, hit: -1 })
    }
    if (range) {
      const cell = cells.get(key)
      cell.hit = Math.max(cell.hit, Math.abs(triangle(a, b, step, archive) - height(a, b)) / range)
    }
    return step
  }
  for (const eye of eyes)
    horizons(eye, height, (x, z, range) => {
      const step = mark(x, z, range)
      for (const offset of [-step, step]) {
        mark(x + offset, z)
        mark(x, z + offset)
      }
    })
  for (const cell of cells.values()) cell.error = error(cell, cell.step)
  // Ridge hits first, with the largest angular discrepancies first in each group.
  return [...cells.values()].sort((a, b) => b.hit - a.hit || (a.hit < 0 ? b.error - a.error : 0))
}

function select(cells, pixels, budget) {
  const focal = pixels / (2 * Math.tan(Math.PI / 6))
  const sizes = new Map()
  for (const cell of cells) {
    const limit = cell.hit >= 0 ? 2 : 5
    let size = cell.step,
      residual = cell.error
    while (size > 10 && residual * focal > limit) {
      size /= 2
      residual = size === 10 ? 0 : error(cell, size)
    }
    const cost = 2 * ((cell.step / size) ** 2 - 1)
    if (!cost || cost > budget) continue
    budget -= cost
    sizes.set(cell.key, size)
  }
  return sizes
}

function pack(course) {
  const cells = candidates(course)
  const full = select(cells, 1080, 20000),
    compact = select(cells, 720, 12000)
  const selected = cells.filter((c) => full.has(c.key) || compact.has(c.key)).sort((a, b) => a.key - b.key)
  const heights = new Map()
  for (const { x, z, key, step } of selected) {
    const size = Math.min(full.get(key) ?? step, compact.get(key) ?? step)
    for (let a = x; a <= x + step; a += size)
      for (let b = z; b <= z + step; b += size) {
        const y = height(a, b)
        if (y !== archive(a, b)) heights.set(crestKey(a, b), y * 4)
      }
  }
  // One shared set of quarter-metre overrides for both detail levels.
  const out = Buffer.alloc(8 + selected.length * 7 + heights.size * 6)
  out.write('CRS1')
  out.writeUInt16LE(selected.length, 4)
  out.writeUInt16LE(heights.size, 6)
  let i = 8
  for (const { x, z, key, step } of selected) {
    out.writeUInt16LE(x / 10, i)
    out.writeUInt16LE(z / 10, i + 2)
    out[i + 4] = step
    out[i + 5] = full.get(key) ?? 0
    out[i + 6] = compact.get(key) ?? 0
    i += 7
  }
  for (const [key, value] of [...heights].sort(([a], [b]) => a - b)) {
    out.writeUInt32LE(key, i)
    out.writeUInt16LE(value, i + 4)
    i += 6
  }
  return gzipSync(out)
}

const output = 'src/assets/geo/crests'
mkdirSync(output, { recursive: true })
for (const { id } of lines) {
  const crest = pack(makeCourse(grid, id))
  writeFileSync(join(output, id + '.bin'), crest)
  console.log(id, crest.length, 'bytes')
}
