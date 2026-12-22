// Build src/assets/geo/bedrock-lines.bin (#298): the Lewis Overthrust and the
// Purcell Sill as lines, from the NPS Geologic Resources Inventory map pinned in
// scripts/park-sources.json. docs/assets.md#bedrock-lines has the format and rules.
//
//   node scripts/park-vectors.mjs fetch [cache]   download the archive and check its hash
//   node scripts/bedrock-lines.mjs [cache]        write bedrock-lines.bin
//
// Reads the GeoPackage with node:sqlite, so it needs Node 22.13 or later.
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { gzipSync, inflateRawSync } from 'node:zlib'
import { W, H, west, north } from '../src/terrain.js'

const SOURCE = 'glac_geology_gpkg.zip'
// Douglas-Peucker tolerance and the join distance, in metres. The source map's
// horizontal accuracy is 50.8 m (its metadata), at 1:100,000.
const TOLERANCE = 15,
  JOIN = 30
const cache = resolve(process.argv[2] ?? '.cache-assets/park')
const manifest = JSON.parse(readFileSync(new URL('./park-sources.json', import.meta.url), 'utf8'))
const zip = readFileSync(join(cache, SOURCE))
if (createHash('sha256').update(zip).digest('hex') !== manifest.sources[SOURCE].sha256)
  throw Error(SOURCE + ' does not match scripts/park-sources.json')

function member(name) {
  let p = zip.readUInt32LE(zip.lastIndexOf(Buffer.from('PK\x05\x06')) + 16)
  while (zip.readUInt32LE(p) === 0x02014b50) {
    const size = zip.readUInt32LE(p + 20),
      n = zip.readUInt16LE(p + 28)
    if (zip.toString('utf8', p + 46, p + 46 + n) === name) {
      const o = zip.readUInt32LE(p + 42)
      const start = o + 30 + zip.readUInt16LE(o + 26) + zip.readUInt16LE(o + 28)
      const data = zip.subarray(start, start + size)
      return zip.readUInt16LE(p + 10) ? inflateRawSync(data) : data
    }
    p += 46 + n + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32)
  }
  throw Error('Missing ' + name)
}
const folder = mkdtempSync(join(tmpdir(), 'bedrock-lines-'))
const rows = {}
try {
  writeFileSync(join(folder, 'g.gpkg'), member('glac_geology.gpkg'))
  const db = new DatabaseSync(join(folder, 'g.gpkg'), { readOnly: true })
  for (const table of ['GLAC_Faults', 'GLAC_Linear_Geologic_Units_and_Dikes', 'GLAC_Geologic_Units'])
    rows[table] = db.prepare(`SELECT * FROM ${table} ORDER BY OBJECTID`).all()
  db.close()
} finally {
  rmSync(folder, { recursive: true })
}

// GeoPackage geometry (EPSG:26912, the map grid's own projection) as a list of
// parts, each a list of rings or one line, in local metres.
function geometry(blob) {
  const b = Buffer.from(blob)
  let p = 8 + [0, 32, 48, 48, 64][(b[3] >> 1) & 7]
  const line = () => {
    const pts = []
    for (let n = b.readUInt32LE((p += 4) - 4); n > 0; n--, p += 16)
      pts.push([b.readDoubleLE(p) - west, north - b.readDoubleLE(p + 8)])
    return pts
  }
  const shape = () => {
    if (b[p] !== 1) throw Error('Expected little-endian WKB')
    const type = b.readUInt32LE(p + 1)
    p += 5
    if (type === 2) return [line()]
    const out = []
    for (let n = b.readUInt32LE((p += 4) - 4); n > 0; n--) out.push(type === 3 ? line() : shape())
    if (![3, 5, 6].includes(type)) throw Error('Geometry type ' + type)
    return out
  }
  return shape()
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const length = (l) => l.reduce((s, p, i) => s + (i ? dist(p, l[i - 1]) : 0), 0)
const km = (lines) => (lines.reduce((s, l) => s + length(l), 0) / 1000).toFixed(1) + ' km'

const units = rows.GLAC_Geologic_Units.flatMap((r) =>
  geometry(r.Shape).map((rings) => {
    const xs = rings[0].map((p) => p[0]),
      zs = rings[0].map((p) => p[1])
    return {
      unit: r.Unit_Symbol,
      rings,
      box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
    }
  }),
)
const inside = (rings, x, z) => {
  let yes = false
  for (const r of rings)
    for (let i = 1; i < r.length; i++) {
      const [a, b] = r[i - 1],
        [c, d] = r[i]
      if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes
    }
  return yes
}
const unitAt = (x, z) =>
  units.find((u) => x >= u.box[0] && z >= u.box[1] && x <= u.box[2] && z <= u.box[3] && inside(u.rings, x, z))
    ?.unit ?? ''
// The map units `off` metres left and right of each segment of a line, with its length.
function* sides(l, off) {
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]],
      n = dist(a, b)
    if (n < 1) continue
    const u = ((b[1] - a[1]) / n) * off,
      v = (-(b[0] - a[0]) / n) * off,
      x = (a[0] + b[0]) / 2,
      z = (a[1] + b[1]) / 2
    yield [n, unitAt(x + u, z + v), unitAt(x - u, z - v)]
  }
}

// --- The Lewis Overthrust ------------------------------------------------------------------
// The upper plate is the old Belt rock (units Y and Z) thrust over younger Cretaceous rock,
// under Quaternary cover in places. Every line runs with the upper plate on its left; one
// whose mapped units say otherwise is turned round, and one with no evidence keeps the
// source's direction, which has the upper plate on the left wherever the units decide it.
const old = (u) => /^[YZ]/.test(u)
const evidence = { left: 0, right: 0, none: 0 }
let turned = 0
const fault = rows.GLAC_Faults.filter((r) => r.Feature_Name === 'Lewis Thrust Fault')
const lewis = { exposed: [], covered: [] }
for (const r of fault) {
  if (r.Feature_Type !== 'thrust fault') throw Error('Not a thrust: ' + r.OBJECTID)
  for (const [l] of geometry(r.Shape)) {
    let left = 0,
      right = 0
    for (const [n, a, b] of sides(l, 60))
      if (a && b && old(a) !== old(b)) {
        if (old(a)) left += n
        else right += n
      } else evidence.none += n
    evidence.left += left
    evidence.right += right
    if (right > left) {
      turned++
      console.log(`  turned ${r.OBJECTID}: ${right.toFixed(0)} m against ${left.toFixed(0)} m`)
      l.reverse()
    }
    lewis[r.Positional_Accuracy === 'known or certain' ? 'exposed' : 'covered'].push(l)
  }
}

// --- The Purcell Sill ----------------------------------------------------------------------
// Unit Zd is every diorite sill and dike. The laterally continuous one lies in the Helena
// Formation (Yh) and passes into the lower Snowslip (Ysn) in the north (map report, units Zd
// and Yh). Kept: lines with Helena on either side for half their length, then Snowslip lines
// and lines under surficial cover that join those. Left out: the dikes and minor sills in
// other formations. Ends within `JOIN` metres of a kept line or polygon join.
const sill = []
const rest = []
for (const r of rows.GLAC_Linear_Geologic_Units_and_Dikes.filter((r) => r.Unit_Symbol === 'Zd'))
  for (const [l] of geometry(r.Shape)) {
    const share = {}
    for (const [n, a, b] of sides(l, 30))
      for (const u of new Set([a, b])) share[u] = (share[u] ?? 0) + n / length(l)
    if (share.Yh >= 0.5) sill.push(l)
    else {
      const [host] = Object.entries(share).sort((a, b) => b[1] - a[1])[0]
      rest.push({ l, host, may: host === 'Ysn' || host === '' || /^(Q|w)/.test(host) })
    }
  }
const bands = units.filter((u) => u.unit === 'Zd').map((u) => u.rings)
const near = (p, l) =>
  l.some((b, i) => {
    if (!i) return false
    const a = l[i - 1],
      n = dist(a, b) ** 2
    const t = n
      ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / n))
      : 0
    return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]) < JOIN
  })
for (let grew = true; grew;) {
  grew = false
  for (let i = rest.length - 1; i >= 0; i--) {
    const { l, may } = rest[i]
    if (!may || ![...sill, ...bands.flat()].some((k) => near(l[0], k) || near(l.at(-1), k))) continue
    sill.push(l)
    rest.splice(i, 1)
    grew = true
  }
}

// --- Joining, simplifying and packing --------------------------------------------------------
// Join lines end to start; `turn` also lets a line join either way round.
function chain(lines, turn) {
  const out = lines.map((l) => l.slice())
  for (let i = 0; i < out.length; i++)
    for (let j = 0; j < out.length; j++) {
      if (i === j) continue
      const a = out[i]
      let b = out[j]
      if (turn && dist(a.at(-1), b.at(-1)) < 1) b = b.toReversed()
      if (dist(a.at(-1), b[0]) >= 1) continue
      a.push(...b.slice(1))
      out.splice(j, 1)
      if (j < i) i--
      j = -1
    }
  return out
}
function simplify(l) {
  const far = (a, b) => {
    let k = -1,
      worst = TOLERANCE
    const n = dist(l[a], l[b]) ** 2
    for (let i = a + 1; i < b; i++) {
      const [x, z] = l[i],
        [x0, z0] = l[a],
        dx = l[b][0] - x0,
        dz = l[b][1] - z0
      const t = n ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / n)) : 0
      const d = Math.hypot(x - x0 - t * dx, z - z0 - t * dz)
      if (d > worst) [worst, k] = [d, i]
    }
    return k < 0 ? [l[b]] : [...far(a, k), ...far(k, b)]
  }
  return [l[0], ...far(0, l.length - 1)]
}
// Metres from the map's north-west corner, each point after the first as a step from the last.
const pack = (l) => {
  let x = 0,
    z = 0
  return simplify(l).flatMap((p) => {
    if (p[0] < 0 || p[1] < 0 || p[0] > W || p[1] > H) throw Error('Off the map: ' + p)
    const [a, b] = p.map(Math.round),
      step = [a - x, b - z]
    ;[x, z] = [a, b]
    return step
  })
}
const lines = {
  exposed: chain(lewis.exposed, false),
  covered: chain(lewis.covered, false),
  sill: chain(sill, true),
  bands: bands.flat(),
}
const packed = Object.fromEntries(Object.entries(lines).map(([k, l]) => [k, l.map(pack)]))
const raw = JSON.stringify({ version: 1, source: 'NPS GRI GLAC, 2020-04-24', ...packed })
const file = gzipSync(raw, { level: 9 })
writeFileSync(new URL('../src/assets/geo/bedrock-lines.bin', import.meta.url), file)

console.log(`bedrock-lines.bin ${file.length} bytes (${raw.length} raw)`)
for (const [k, l] of Object.entries(lines))
  console.log(`${k}: ${l.length} lines, ${packed[k].reduce((s, p) => s + p.length / 2, 0)} points, ${km(l)}`)
console.log('Upper plate, metres of line:', evidence, 'lines turned:', turned)
const left = {}
for (const { l, host } of rest) left[host] = (left[host] ?? 0) + length(l)
console.log('Zd lines left out by host unit, metres:', left)
