// Build src/assets/geo/park.bin, the park vector pack (#276), from the cached NPS layers, the
// USGS GNIS Domestic Names file and the base map sources (#280 to #283) pinned in
// scripts/park-sources.json. See docs/assets.md#park-vector-pack for the format, the sources
// and the ranking rules.
//
//   node scripts/park-vectors.mjs fetch [cache]   download missing sources and check their hashes
//   node scripts/park-vectors.mjs [cache]         check the hashes and write park.bin
//   node scripts/park-vectors.mjs fetch --update  re-download everything and record new hashes
//
// The cache defaults to .cache-assets/park. Run from the repository root.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gunzipSync, gzipSync, inflateRawSync } from 'node:zlib'
import { project, unpack, elevation, cover, W, H, west, north } from '../src/terrain.js'
import { regions } from '../src/surface-regions.js'
import { lines as courses, makeCourse } from '../src/geo.js'
import {
  BANDS,
  CLASSES,
  LAYERS,
  SEAS,
  VERSION,
  encodeMask,
  encodePark,
  decodePark,
} from '../src/carto/data.js'

const args = process.argv.slice(2)
const fetching = args.includes('fetch'),
  update = args.includes('--update')
const cache = resolve(args.find((a) => a !== 'fetch' && !a.startsWith('--')) ?? '.cache-assets/park')
const sourcesFile = new URL('./park-sources.json', import.meta.url)
const manifest = JSON.parse(readFileSync(sourcesFile, 'utf8'))
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
// ScienceBase builds its zips on request, so their bytes change with each download while the
// members do not. Sources marked `hashContents` are hashed over their member names and data.
const fingerprint = (file, bytes) => {
  if (!manifest.sources[file]?.hashContents) return sha256(bytes)
  const h = createHash('sha256')
  for (const name of zipNames(bytes).sort()) h.update(name + '\0').update(unzipMember(bytes, name))
  return h.digest('hex')
}

// --- Sources -------------------------------------------------------------------------------
if (fetching) {
  mkdirSync(cache, { recursive: true })
  let pinned = update
  for (const [file, s] of Object.entries(manifest.sources)) {
    const target = join(cache, file)
    if (!existsSync(target) || update) {
      // curl honours the proxy settings of the environment; it sends its own generic user agent.
      execFileSync(
        'curl',
        [
          '--fail',
          '--silent',
          '--show-error',
          '--location',
          '--retry',
          '3',
          s.url,
          '--output',
          target + '.part',
        ],
        {
          stdio: 'inherit',
        },
      )
      renameSync(target + '.part', target)
    }
    // A new source is pinned on its first fetch; --update re-pins everything.
    if (update || !s.sha256) {
      const bytes = readFileSync(target)
      s.bytes = bytes.length
      s.sha256 = fingerprint(file, bytes)
      if (update || !s.downloaded) s.downloaded = new Date().toISOString().slice(0, 10)
      pinned = true
    }
  }
  if (pinned) {
    manifest.checked = new Date().toISOString().slice(0, 10)
    writeFileSync(sourcesFile, JSON.stringify(manifest, null, 2) + '\n')
  }
}
const read = (file) => {
  const bytes = readFileSync(join(cache, file))
  const s = manifest.sources[file]
  if (fingerprint(file, bytes) !== s.sha256)
    throw Error(
      `${file} does not match scripts/park-sources.json. Run with "fetch --update" to accept a new download.`,
    )
  return bytes
}
const geojson = (file) => JSON.parse(read(file).toString('utf8')).features

// The member names of a zip archive, from its central directory.
function zipNames(zip) {
  let eocd = zip.length - 22
  while (eocd >= 0 && zip.readUInt32LE(eocd) !== 0x06054b50) eocd--
  const names = []
  let p = zip.readUInt32LE(eocd + 16)
  for (let i = 0, n = zip.readUInt16LE(eocd + 10); i < n; i++) {
    const nameLength = zip.readUInt16LE(p + 28)
    names.push(zip.toString('utf8', p + 46, p + 46 + nameLength))
    p += 46 + nameLength + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32)
  }
  return names
}

// One member of a zip archive, read with zlib so no unzip tool or extraction is needed.
function unzipMember(zip, name) {
  let eocd = zip.length - 22
  while (eocd >= 0 && zip.readUInt32LE(eocd) !== 0x06054b50) eocd--
  let p = zip.readUInt32LE(eocd + 16)
  for (let i = 0, n = zip.readUInt16LE(eocd + 10); i < n; i++) {
    const method = zip.readUInt16LE(p + 10),
      size = zip.readUInt32LE(p + 20),
      nameLength = zip.readUInt16LE(p + 28),
      extra = zip.readUInt16LE(p + 30),
      comment = zip.readUInt16LE(p + 32),
      offset = zip.readUInt32LE(p + 42)
    if (zip.toString('utf8', p + 46, p + 46 + nameLength) === name) {
      const start = offset + 30 + zip.readUInt16LE(offset + 26) + zip.readUInt16LE(offset + 28)
      const data = zip.subarray(start, start + size)
      return method === 8 ? inflateRawSync(data) : data
    }
    p += 46 + nameLength + extra + comment
  }
  throw Error('Missing ' + name)
}

// ArcGIS REST JSON in EPSG:26912 (NAD83 / UTM 12N), the grid of terrain.js: local x is the
// easting less `west` and z is `north` less the northing, so no reprojection is needed.
const utm = ([e, n]) => [e - west, north - n]
const esri = (file) => {
  const d = JSON.parse(read(file).toString('utf8'))
  if (d.exceededTransferLimit) throw Error(file + ' hit the service record limit')
  return d.features.map(({ attributes, geometry: g }) => ({
    a: attributes,
    paths: g?.paths?.map((l) => l.map(utm)),
    rings: g?.rings?.map((r) => r.map(utm)),
    xy: g && 'x' in g ? utm([g.x, g.y]) : null,
  }))
}

// A polyline or polygon shapefile and its attribute table, read from a zip: parts in local
// metres through `toLocal` (the USGS glacier margins are EPSG:26912 like the map grid; the NHD
// staged products are NAD83 degrees) and one object of strings per record. Z and M values of
// PolyLineZ records are skipped.
function shapefile(zip, stem, toLocal = utm) {
  const shp = unzipMember(zip, stem + '.shp'),
    dbf = unzipMember(zip, stem + '.dbf')
  const shapes = []
  for (let p = 100; p < shp.length;) {
    const length = shp.readInt32BE(p + 4) * 2,
      at = p + 8
    const type = shp.readInt32LE(at)
    if (type === 0) {
      shapes.push([])
      p = at + length
      continue
    }
    if (![3, 5, 13, 15, 23, 25].includes(type)) throw Error(`${stem}: shape type ${type}`)
    const parts = shp.readInt32LE(at + 36),
      points = shp.readInt32LE(at + 40)
    const starts = Array.from({ length: parts }, (_, i) => shp.readInt32LE(at + 44 + 4 * i))
    const base = at + 44 + 4 * parts
    shapes.push(
      starts.map((s, i) => {
        const end = i + 1 < parts ? starts[i + 1] : points
        const part = []
        for (let k = s; k < end; k++)
          part.push(toLocal([shp.readDoubleLE(base + 16 * k), shp.readDoubleLE(base + 16 * k + 8)]))
        return part
      }),
    )
    p = at + length
  }
  const records = dbf.readUInt32LE(4),
    headerLength = dbf.readUInt16LE(8),
    recordLength = dbf.readUInt16LE(10)
  const fields = []
  for (let p = 32; dbf[p] !== 0x0d; p += 32)
    fields.push({ name: dbf.toString('latin1', p, p + 11).replace(/\0.*$/, ''), length: dbf[p + 16] })
  const rows = []
  for (let r = 0; r < records; r++) {
    let p = headerLength + r * recordLength + 1
    const row = {}
    for (const f of fields) {
      row[f.name] = dbf.toString('utf8', p, p + f.length).trim()
      p += f.length
    }
    rows.push(row)
  }
  if (rows.length !== shapes.length) throw Error(stem + ': shapes and records differ')
  return rows.map((row, i) => ({ row, rings: shapes[i] }))
}

// --- Geometry helpers ----------------------------------------------------------------------
const inExtent = ([x, z]) => x >= 0 && z >= 0 && x <= W && z <= H
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
function segDist(p, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    l = dx * dx + dz * dz
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
}
function simplify(pts, tolerance) {
  if (pts.length < 3) return pts.slice()
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    let worst = 0,
      k = -1
    for (let i = a + 1; i < b; i++) {
      const d = segDist(pts[i], pts[a], pts[b])
      if (d > worst) {
        worst = d
        k = i
      }
    }
    if (worst > tolerance) {
      keep[k] = 1
      stack.push([a, k], [k, b])
    }
  }
  return pts.filter((_, i) => keep[i])
}
// Quantise to 1 m and drop repeated points, keeping at least two.
function quantise(pts) {
  const out = []
  for (const p of pts) {
    const q = [Math.round(p[0]), Math.round(p[1])]
    const last = out.at(-1)
    if (!last || last[0] !== q[0] || last[1] !== q[1]) out.push(q)
  }
  if (out.length === 1) out.push(out[0].slice())
  return out
}
function inRing(p, ring) {
  let yes = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[j],
      [u, v] = ring[i]
    if (b > p[1] !== v > p[1] && p[0] < ((u - a) * (p[1] - b)) / (v - b) + a) yes = !yes
  }
  return yes
}
const inPolygon = (p, rings) => inRing(p, rings[0]) && !rings.slice(1).some((r) => inRing(p, r))
function edgeDistance(p, rings) {
  let d = Infinity
  for (const r of rings) for (let i = 1; i < r.length; i++) d = Math.min(d, segDist(p, r[i - 1], r[i]))
  return d
}
// Pole of inaccessibility (the polylabel method): the interior point farthest from the shore.
function poleOfInaccessibility(rings, precision = 2) {
  const outer = rings[0]
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, z] of outer)
    [x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)]
  const signed = (x, z) => (inPolygon([x, z], rings) ? 1 : -1) * edgeDistance([x, z], rings)
  const cell = (x, z, h) => {
    const d = signed(x, z)
    return { x, z, h, d, max: d + h * Math.SQRT2 }
  }
  const size = Math.min(x1 - x0, z1 - z0)
  let h = size / 2
  const queue = []
  if (h === 0) return [x0, z0]
  for (let x = x0; x < x1; x += size) for (let z = z0; z < z1; z += size) queue.push(cell(x + h, z + h, h))
  let best = cell((x0 + x1) / 2, (z0 + z1) / 2, 0)
  while (queue.length) {
    queue.sort((a, b) => a.max - b.max)
    const c = queue.pop()
    if (c.d > best.d) best = c
    if (c.max - best.d <= precision) continue
    h = c.h / 2
    queue.push(
      cell(c.x - h, c.z - h, h),
      cell(c.x + h, c.z - h, h),
      cell(c.x - h, c.z + h, h),
      cell(c.x + h, c.z + h, h),
    )
  }
  return [best.x, best.z]
}
const polygons = (g) =>
  g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
const projectRings = (rings) => rings.map((r) => r.map((p) => project(p[0], p[1])))
const ringArea = (r) => {
  let a = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1])
  return Math.abs(a / 2)
}
// Rings are stored largest first, so a polygon's shore (or a glacier's main body) leads.
const byArea = (rings) => rings.slice().sort((a, b) => ringArea(b) - ringArea(a))
const closed = (r) => (dist(r[0], r.at(-1)) < 1e-6 ? r : [...r, r[0]])
const inRings = (p, rings) => rings.reduce((k, r) => k + inRing(p, r), 0) % 2 === 1
// Distance from a point to the nearest of several polylines.
const lineDistance = (p, lines) => {
  let d = Infinity
  for (const l of lines) for (let i = 1; i < l.length; i++) d = Math.min(d, segDist(p, l[i - 1], l[i]))
  return d
}
// Sutherland-Hodgman clip of a ring to the map extent, for label anchors.
function clipRing(ring) {
  let out = ring
  for (const [inside, cut] of [
    [(p) => p[0] >= 0, (a, b) => [0, a[1] + ((b[1] - a[1]) * (0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= W, (a, b) => [W, a[1] + ((b[1] - a[1]) * (W - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= 0, (a, b) => [a[0] + ((b[0] - a[0]) * (0 - a[1])) / (b[1] - a[1]), 0]],
    [(p) => p[1] <= H, (a, b) => [a[0] + ((b[0] - a[0]) * (H - a[1])) / (b[1] - a[1]), H]],
  ]) {
    const next = []
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length],
        b = out[i]
      if (inside(b)) {
        if (!inside(a)) next.push(cut(a, b))
        next.push(b)
      } else if (inside(a)) next.push(cut(a, b))
    }
    out = next
    if (!out.length) break
  }
  return out
}
// The runs of a line that lie inside the map extent, cut where it crosses the frame.
function runsInside(line) {
  const runs = []
  let run = null
  const cross = (a, b) => {
    // The point where the segment a-b meets the frame, walking from a (inside) to b.
    let t = 1
    if (b[0] < 0) t = Math.min(t, a[0] / (a[0] - b[0]))
    if (b[0] > W) t = Math.min(t, (W - a[0]) / (b[0] - a[0]))
    if (b[1] < 0) t = Math.min(t, a[1] / (a[1] - b[1]))
    if (b[1] > H) t = Math.min(t, (H - a[1]) / (b[1] - a[1]))
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }
  line.forEach((p, i) => {
    const prev = line[i - 1]
    if (inExtent(p)) {
      if (!run) {
        run = []
        if (prev) run.push(cross(p, prev))
      }
      run.push(p)
    } else if (run) {
      run.push(cross(prev, p))
      runs.push(run)
      run = null
    }
  })
  if (run) runs.push(run)
  return runs.filter((r) => r.length >= 2)
}

// --- Names ---------------------------------------------------------------------------------
// Display follows the NPS convention for "Saint". Fixes cover NPS names GNIS cannot replace.
const display = (name) =>
  name
    .replace(/\bSaint\b/g, 'St.')
    .replace(/\s+/g, ' ')
    .trim()
const report = { peaks: [], lakes: [], joins: [], renamed: [], fixed: [] }
const NAME_FIXES = { 'Mount Merrit': 'Mount Merritt', 'Sperry Galcier': 'Sperry Glacier' }
// BGN renamings that the 2019 NPS peak layer predates.
const ALIASES = { 'Squaw Mountain': 'Dancing Lady Mountain' }
const fix = (name) => {
  if (NAME_FIXES[name]) report.fixed.push(`${name} -> ${NAME_FIXES[name]}`)
  return NAME_FIXES[name] ?? name
}
const norm = (name) =>
  name
    .toLowerCase()
    .replace(/\bst\b\.?/g, 'saint')
    .replace(/\b(mount|mountain|mt|peak|peaks|the)\b/g, '')
    .replace(/[^a-z]/g, '')
function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const t = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = t
    }
  }
  return row[b.length]
}
const similar = (a, b) => {
  const [x, y] = [norm(ALIASES[a] ?? a), norm(ALIASES[b] ?? b)]
  return x === y || editDistance(x, y) <= Math.max(1, Math.floor(Math.min(x.length, y.length) / 4))
}

// --- NPS layers ----------------------------------------------------------------------------
const boundaryRings = geojson('boundary.json')[0].geometry.coordinates.map((ring) =>
  ring.map((p) => project(...p).map(Math.round)),
)
for (const p of boundaryRings.flat()) if (!inExtent(p)) throw Error('Boundary outside the map extent')
const rim = boundaryRings[0]
const outsidePark = (p) => !inRing(p, rim) && edgeDistance(p, [rim]) > 3000

const trailFeatures = geojson('GLAC_Trails_2019.json')
const trails = trailFeatures.map((f) => {
  const g = f.geometry
  const parts = (g.type === 'LineString' ? [g.coordinates] : g.coordinates).map((line) =>
    line.map((a) => project(a[0], a[1])),
  )
  return { id: f.id, name: f.properties.NAME == null ? null : fix(f.properties.NAME.trim()), parts }
})
const trailLines = trails.flatMap((t) => t.parts)
const nearTrail = (p, d) => trailLines.some((l) => l.some((q, i) => i && segDist(p, l[i - 1], q) <= d))

const npsPeaks = geojson('GlacierPeaks.json').map((f) => ({
  name: fix(f.properties.NAME.trim()),
  xy: project(...f.geometry.coordinates),
  elev: Math.round(f.properties.ELEV_FT * 0.3048 * 10) / 10,
}))
const npsLakes = geojson('GlacierLakes.json').flatMap((f) =>
  polygons(f.geometry).map((rings) => ({
    name: (f.properties.NAME ?? '').trim(),
    hectares: f.properties.HECTARES,
    rings: projectRings(rings),
  })),
)

// --- GNIS ----------------------------------------------------------------------------------
const gnisText = unzipMember(read(manifest.gnis.file), manifest.gnis.member)
  .toString('utf8')
  .replace(/^\uFEFF/, '')
const [head, ...rows] = gnisText
  .split(/\r?\n/)
  .filter(Boolean)
  .map((l) => l.split('|'))
const col = Object.fromEntries(head.map((h, i) => [h, i]))
const gnis = rows
  .map((r) => {
    const xy = project(+r[col.prim_long_dec], +r[col.prim_lat_dec])
    const slat = +r[col.source_lat_dec],
      slon = +r[col.source_long_dec]
    return {
      id: +r[col.feature_id],
      name: r[col.feature_name],
      cls: r[col.feature_class],
      xy,
      source: slat && slon ? project(slon, slat) : null,
    }
  })
  .filter((g) => !/\(historical\)/.test(g.name) && (inExtent(g.xy) || (g.source && inExtent(g.source))))

// --- DEM checks ----------------------------------------------------------------------------
const dem = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(dem.buffer.slice(dem.byteOffset, dem.byteOffset + dem.length))
const height = (x, z) => elevation(grid, x, z)
function highest([x, z], r) {
  let best = [x, z],
    h = -Infinity
  for (let dz = -r; dz <= r; dz += 10)
    for (let dx = -r; dx <= r; dx += 10) {
      if (dx * dx + dz * dz > r * r) continue
      const v = height(x + dx, z + dz)
      if (v > h) [h, best] = [v, [x + dx, z + dz]]
    }
  return { xy: best, h }
}
// A summit position passes when the highest ground within 300 m is itself a local maximum
// (nothing higher within 300 m of it), so the label sits beside a real top and not on a slope.
function summitCheck(p) {
  const top = highest(p, 300)
  const again = highest(top.xy, 300)
  return { ok: again.h <= top.h + 1, offset: dist(p, top.xy), rise: top.h - height(...p), top: top.h }
}
const waterNear = ([x, z], r) => {
  for (let dz = -r; dz <= r; dz += 10)
    for (let dx = -r; dx <= r; dx += 10) if (cover(grid, x + dx, z + dz) === 3) return true
  return false
}

// --- Gazetteer -----------------------------------------------------------------------------
const gazetteer = []
const add = (e) => {
  if (!inExtent([e.x, e.z])) return
  gazetteer.push(e)
}
const round = ([x, z]) => [Math.round(x), Math.round(z)]

// Hand-ranked names (#276). Everything else is ranked by the rules below.
const HAND = {
  range: { 'Lewis Range': 1, 'Livingston Range': 1 },
  peak: { 'Mount Cleveland': 1, 'Triple Divide Peak': 1, 'Going-to-the-Sun Mountain': 1 },
  pass: { 'Logan Pass': 1, 'Marias Pass': 1 },
  lake: { 'Lake McDonald': 1, 'St. Mary Lake': 1 },
  // The six falls named in #280, shown from the valley band.
  fall: {
    'Bird Woman Falls': 3,
    'Virginia Falls': 3,
    'St. Mary Falls': 3,
    'Running Eagle Falls': 3,
    'Florence Falls': 3,
    'Apikuni Falls': 3,
  },
  locality: {
    'West Glacier': 2,
    'St. Mary': 2,
    'East Glacier Park Village': 2,
    Polebridge: 2,
    Babb: 2,
    Essex: 2,
    Apgar: 2,
  },
}
const hand = (cls, name) => HAND[cls]?.[name]
// Demote entries more than 3 km outside the park by one rank, unless hand-ranked.
const placeRank = (cls, name, xy, rank) => hand(cls, name) ?? (outsidePark(xy) ? Math.min(4, rank + 1) : rank)

// Peaks: NPS summits (with heights) joined to GNIS summits, then the remaining GNIS summits.
const PEAKISH = new Set(['Summit', 'Pillar', 'Ridge', 'Cliff', 'Cape'])
const summits = gnis.filter((g) => PEAKISH.has(g.cls) && inExtent(g.xy))
const taken = new Set()
const pairs = []
for (const p of npsPeaks)
  for (const s of summits) {
    const d = dist(p.xy, s.xy)
    if (d < 1500 && similar(p.name, s.name)) pairs.push({ p, s, d, score: d })
    else if (d < 60) pairs.push({ p, s, d, score: 1e4 + d })
  }
pairs.sort((a, b) => a.score - b.score)
const joined = new Map()
for (const { p, s, d } of pairs) {
  if (joined.has(p) || taken.has(s)) continue
  joined.set(p, s)
  taken.add(s)
  if (p.name !== s.name) report.renamed.push(`${p.name} -> ${s.name} (${Math.round(d)} m)`)
}
const peakEntries = npsPeaks.map((p) => {
  const s = joined.get(p)
  const name = display(s ? s.name : p.name)
  // Prefer the GNIS point; fall back to the NPS point when only it passes the summit check.
  let xy = s ? s.xy : p.xy
  let check = summitCheck(xy)
  if (s && !check.ok) {
    const alt = summitCheck(p.xy)
    if (alt.ok) [xy, check] = [p.xy, alt]
  }
  if (!check.ok)
    report.peaks.push(
      `${name}: highest ground within 300 m is ${Math.round(check.offset)} m away and not a local top`,
    )
  return { name, xy, elev: p.elev }
})
for (const e of peakEntries) {
  const isolated = !peakEntries.some((o) => o !== e && o.elev > e.elev && dist(o.xy, e.xy) < 5000)
  const rank = e.elev >= 2900 && isolated ? 2 : 3
  const [x, z] = round(e.xy)
  add({ name: e.name, class: 'peak', rank: placeRank('peak', e.name, e.xy, rank), x, z, elev: e.elev })
}
for (const s of summits)
  if (!taken.has(s) && s.cls === 'Summit') {
    const [x, z] = round(s.xy)
    add({ name: display(s.name), class: 'peak', rank: placeRank('peak', display(s.name), s.xy, 4), x, z })
  }

// Ranges, with an extent through named member summits where the range lies in the park.
const RANGE_LINES = {
  'Lewis Range': ['Summit Mountain', 'Mount Stimson', 'Mount Siyeh', 'Mount Cleveland'],
  'Livingston Range': ['Heavens Peak', 'Rainbow Peak', 'Kintla Peak'],
}
const peakAt = (name) => gazetteer.find((g) => g.class === 'peak' && g.name === name)
for (const g of gnis.filter((g) => g.cls === 'Range' && inExtent(g.xy))) {
  const name = display(g.name)
  const [x, z] = round(g.xy)
  const e = { name, class: 'range', rank: placeRank('range', name, g.xy, 2), x, z }
  if (RANGE_LINES[name]) {
    e.extent = RANGE_LINES[name].map((n) => {
      const p = peakAt(n)
      if (!p) throw Error(`Range anchor ${n} missing`)
      return [p.x, p.z]
    })
  }
  add(e)
}

// Passes: rank 2 where an NPS trail crosses within 150 m.
for (const g of gnis.filter((g) => g.cls === 'Gap' && inExtent(g.xy))) {
  const name = display(g.name)
  const [x, z] = round(g.xy)
  add({ name, class: 'pass', rank: placeRank('pass', name, g.xy, nearTrail(g.xy, 150) ? 2 : 3), x, z })
}

// Valleys: named valleys and canyons rank 3; basins, gorges, gulches, draws and coulees rank 4.
for (const g of gnis.filter((g) => (g.cls === 'Valley' || g.cls === 'Basin') && inExtent(g.xy))) {
  const name = display(g.name)
  const [x, z] = round(g.xy)
  add({
    name,
    class: 'valley',
    rank: placeRank('valley', name, g.xy, /Valley|Canyon/.test(name) ? 3 : 4),
    x,
    z,
  })
}

// Lakes: GNIS names joined to NPS polygons; the label sits at the pole of inaccessibility.
const cleanNps = (name) => {
  const n = name.replace(/\s+\d+$/, '')
  return n === 'McDonald' ? 'Lake McDonald' : /Lake|Pond|Reservoir/.test(n) ? n : n + ' Lake'
}
const usedPolygons = new Set()
const gnisLakes = gnis.filter((g) => (g.cls === 'Lake' || g.cls === 'Reservoir') && inExtent(g.xy))
const lakeOf = new Map()
// Three passes: a polygon around the point with a similar name, any polygon around the point,
// then a polygon with a similar name within 400 m of the point.
const passes = [
  (g, l) => inPolygon(g.xy, l.rings) && l.name && similar(cleanNps(l.name), display(g.name)),
  (g, l) => inPolygon(g.xy, l.rings),
  (g, l) => l.name && similar(cleanNps(l.name), display(g.name)) && edgeDistance(g.xy, l.rings) < 400,
]
for (const test of passes)
  for (const g of gnisLakes) {
    if (lakeOf.has(g)) continue
    const lake = npsLakes
      .filter((l) => !usedPolygons.has(l) && test(g, l))
      .sort((a, b) => edgeDistance(g.xy, a.rings) - edgeDistance(g.xy, b.rings))[0]
    if (!lake) continue
    lakeOf.set(g, lake)
    usedPolygons.add(lake)
  }
const lakeEntries = []
for (const g of gnisLakes) {
  const name = display(g.name),
    lake = lakeOf.get(g)
  if (lake && lake.name && cleanNps(lake.name) !== name)
    report.joins.push(`${lake.name} (NPS polygon) -> ${name}`)
  lakeEntries.push({
    name,
    xy: lake ? poleOfInaccessibility(lake.rings) : g.xy,
    hectares: lake?.hectares ?? 0,
  })
}
// Named NPS lakes with no GNIS record (Canada, mostly), unless the name is already near.
for (const l of npsLakes) {
  if (usedPolygons.has(l) || !l.name || /unnamed/i.test(l.name) || l.hectares < 1) continue
  const name = display(cleanNps(l.name))
  const xy = poleOfInaccessibility(l.rings)
  if (lakeEntries.some((e) => e.name === name && dist(e.xy, xy) < 2000)) continue
  lakeEntries.push({ name, xy, hectares: l.hectares })
}
for (const e of lakeEntries) {
  const rank = e.hectares >= 100 ? 2 : e.hectares >= 12 ? 3 : 4
  const [x, z] = round(e.xy)
  add({ name: e.name, class: 'lake', rank: placeRank('lake', e.name, e.xy, rank), x, z, area: e.hectares })
  if (rank <= 3 && !waterNear([x, z], 0))
    report.lakes.push(
      `${e.name}: label point is not on a water cell${waterNear([x, z], 60) ? ' (water within 60 m)' : ''}`,
    )
}

// Streams: rivers rank 2 when the mouth and source are 20 km apart, else 3; creeks rank 3 at
// 10 km, else 4. The point is the mouth, or the source when the mouth is off the map.
for (const g of gnis.filter((g) => g.cls === 'Stream')) {
  const name = display(g.name)
  const span = g.source ? dist(g.xy, g.source) : 0
  const river = /River/.test(name)
  const rank = river ? (span >= 20000 ? 2 : 3) : span >= 10000 ? 3 : 4
  const xy = inExtent(g.xy) ? g.xy : g.source
  const [x, z] = round(xy)
  const e = { name, class: 'stream', rank: placeRank('stream', name, xy, rank), x, z }
  if (g.source && inExtent(g.xy) && inExtent(g.source) && span > 0) e.extent = [round(g.xy), round(g.source)]
  add(e)
}

for (const [cls, from, rank] of [
  ['glacier', 'Glacier', 3],
  ['fall', 'Falls', 4],
])
  for (const g of gnis.filter((g) => g.cls === from && inExtent(g.xy))) {
    const name = display(g.name)
    const [x, z] = round(g.xy)
    add({ name, class: cls, rank: placeRank(cls, name, g.xy, rank), x, z })
  }

// Localities and facilities. GNIS keeps no buildings or locales any more, so facilities are the
// populated places named for a lodge, landing or camp, plus crossings and named areas.
const FACILITY = /Chalets?|Boat Landing|Roost|River Access|Sheds/
const cities = new Set(
  gnis.filter((g) => g.cls === 'Civil' && /^City of /.test(g.name)).map((g) => g.name.slice(8)),
)
for (const g of gnis.filter(
  (g) => ['Populated Place', 'Crossing', 'Area'].includes(g.cls) && inExtent(g.xy),
)) {
  const name = display(g.name)
  const [x, z] = round(g.xy)
  if (g.cls !== 'Populated Place' || FACILITY.test(name))
    add({ name, class: 'facility', rank: placeRank('facility', name, g.xy, 3), x, z })
  else
    add({
      name,
      class: 'locality',
      rank: cities.has(g.name) ? 3 : placeRank('locality', name, g.xy, 3),
      x,
      z,
    })
}

// Park facilities (#282). GNIS keeps no buildings, so these come from the NPS National Register
// of Historic Places locations and the USGS Structures layers. Each entry names its source
// record; a district polygon is anchored at its pole of inaccessibility.
const nrhpPoints = esri('nrhp-points.json'),
  nrhpPolygons = esri('nrhp-polygons.json')
const structures = [...esri('structures-visitor-centers.json'), ...esri('structures-ranger-stations.json')]
const FACILITIES = [
  // [name, kind, rank, source, record name]
  ['Logan Pass Visitor Center', 'visitor-centre', 2, 'nrhp', 'Logan Pass Visitor Center'],
  ['Apgar Visitor Center', 'visitor-centre', 2, 'structures', 'Apgar Visitor Center'],
  [
    'St. Mary Visitor Center',
    'visitor-centre',
    2,
    'nrhp',
    'Saint Mary Visitor Center, Entrance Station and Checking Stations',
  ],
  ['Many Glacier Hotel', 'lodge', 2, 'district', 'Many Glacier Hotel Historic District'],
  ['Lake McDonald Lodge', 'lodge', 2, 'nrhp', 'Lake McDonald Lodge'],
  ['Granite Park Chalet', 'chalet', 3, 'nrhp', 'Granite Park Chalet'],
  ['Park Headquarters', 'headquarters', 3, 'district', 'Headquarters Historic District'],
  ['West Entrance Station', 'entrance', 3, 'nrhp', 'West Entrance Station'],
  ['Two Medicine Store', 'store', 3, 'nrhp', 'Two Medicine General Store'],
  ['Polebridge Ranger Station', 'ranger-station', 3, 'nrhp', 'Polebridge Ranger Station Historic District'],
  ['Rising Sun Motor Inn', 'lodge', 3, 'district', 'Rising Sun Auto Camp'],
  ['Swiftcurrent Motor Inn', 'lodge', 3, 'district', 'Swiftcurrent Auto Camp Historic District'],
]
const facilityRecords = {
  nrhp: (n) => nrhpPoints.find((f) => f.a.RESNAME === n)?.xy,
  district: (n) => {
    const f = nrhpPolygons.find((f) => f.a.RESNAME === n)
    return f && poleOfInaccessibility(f.rings)
  },
  structures: (n) => structures.find((f) => f.a.name === n)?.xy,
}
for (const [name, kind, rank, source, record] of FACILITIES) {
  const xy = facilityRecords[source](record)
  if (!xy) throw Error(`Facility ${name}: no ${source} record "${record}"`)
  const [x, z] = round(xy)
  add({ name, class: 'facility', rank, kind, x, z })
}
// The ranger stations inside the park, from USGS Structures, at the detail band.
for (const f of esri('structures-ranger-stations.json')) {
  const base = display(f.a.name.replace(/^Saint\b/, 'St.').replace(/\bSt\b(?!\.)/, 'St.'))
  if (!inRing(f.xy, rim) || /Ranger District|^\d/.test(base)) continue
  const name = /Ranger Station$/.test(base) ? base : base + ' Ranger Station'
  if (gazetteer.some((g) => g.name === name)) continue
  const [x, z] = round(f.xy)
  add({ name, class: 'facility', rank: 4, kind: 'ranger-station', x, z })
}

// Course districts, at the region centres shared with the renderer (src/surface-regions.js).
for (const [key, name] of [
  ['divide', 'Logan Pass'],
  ['many', 'Many Glacier'],
  ['two', 'Two Medicine'],
  ['bowman', 'North Fork'],
  ['mcdonald', 'Lake McDonald'],
])
  add({ name, class: 'region', rank: 1, x: regions[key][0], z: regions[key][1] })

// Order: class, rank, then size (peak height, lake area), then name. Drop the sort-only area.
const size = (g) => g.elev ?? g.area ?? 0
gazetteer.sort(
  (a, b) =>
    CLASSES.indexOf(a.class) - CLASSES.indexOf(b.class) ||
    a.rank - b.rank ||
    size(b) - size(a) ||
    a.name.localeCompare(b.name) ||
    a.x - b.x,
)
for (const g of gazetteer) delete g.area
for (const [cls, names] of Object.entries(HAND))
  for (const [name, rank] of Object.entries(names))
    if (!gazetteer.some((g) => g.class === cls && g.name === name && g.rank === rank))
      throw Error(`Hand-ranked ${cls} ${name} missing`)

// --- Base map layers (#280 to #283) --------------------------------------------------------
// Each feature keeps its attributes and, per geometry key of LAYERS, its full-resolution parts.
// The pack step below simplifies every part for every band.
const layers = Object.fromEntries(Object.keys(LAYERS).map((k) => [k, []]))
const checks = {}
const ROUND1 = (v) => Math.round(v * 10) / 10

// Merge lines that meet end to end at points shared by exactly two of them, as a road built
// from many TIGER edges or a divide traced cell edge by cell edge. Direction is kept where a
// line can be followed forward; the walk is deterministic for a given input order.
function mergeLines(paths) {
  const key = (p) => Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10)
  const ends = new Map()
  paths.forEach((l, i) => {
    for (const [end, p] of [
      [0, l[0]],
      [1, l.at(-1)],
    ]) {
      const k = key(p)
      if (!ends.has(k)) ends.set(k, [])
      ends.get(k).push([i, end])
    }
  })
  const used = new Uint8Array(paths.length)
  const out = []
  const walk = (i, reversed) => {
    used[i] = 1
    let line = reversed ? paths[i].slice().reverse() : paths[i].slice()
    for (;;) {
      const at = ends.get(key(line.at(-1)))
      if (at.length !== 2) break
      const next = at.find(([j]) => !used[j])
      if (!next) break
      const [j, end] = next
      used[j] = 1
      const more = end === 0 ? paths[j] : paths[j].slice().reverse()
      line = line.concat(more.slice(1))
    }
    return line
  }
  // Start at line ends that are not simple joins, then pick up closed loops.
  paths.forEach((l, i) => {
    if (used[i]) return
    if (ends.get(key(l[0])).length !== 2) out.push(walk(i, false))
    else if (ends.get(key(l.at(-1))).length !== 2) out.push(walk(i, true))
  })
  paths.forEach((l, i) => {
    if (!used[i]) out.push(walk(i, false))
  })
  return out
}

// Lakes (#280): every NPS polygon, named from the GNIS join above, ranked by area.
const lakeName = new Map([...lakeOf].map(([g, lake]) => [lake, display(g.name)]))
for (const l of npsLakes) {
  const name = lakeName.get(l) ?? (l.name && !/unnamed/i.test(l.name) ? display(cleanNps(l.name)) : null)
  const hectares = ROUND1(l.hectares ?? 0)
  const rank = hand('lake', name) ?? (hectares >= 100 ? 2 : hectares >= 12 ? 3 : 4)
  layers.lakes.push({ name, rank, hectares, rings: byArea(l.rings.map(closed)) })
}
layers.lakes.sort((a, b) => b.hectares - a.hectares || (a.name ?? '').localeCompare(b.name ?? ''))

// Streams (#280): NHD High Resolution flowlines from the USGS HU8 staged products, one archive
// per subbasin, deduplicated by permanent identifier. Only streams and rivers (FType 460) and
// the artificial paths that carry them through lakes and wide rivers (558) count; canals,
// pipelines and shorelines do not.
const flowlines = new Map()
for (const file of Object.keys(manifest.sources).filter((f) => manifest.sources[f].group === 'nhd'))
  for (const { row, rings } of shapefile(read(file), 'Shape/NHDFlowline', ([lon, lat]) =>
    project(lon, lat),
  )) {
    const ftype = +row.ftype
    if ((ftype !== 460 && ftype !== 558) || flowlines.has(row.permanent_) || rings.length !== 1) continue
    const path = rings[0]
    if (path.length < 2) continue
    // FlowDir 1 is "with digitized"; NHD has no flowlines digitised against the flow.
    flowlines.set(row.permanent_, { id: row.permanent_, name: row.gnis_name || null, ftype, path })
  }
// The staged NHD carries no stream order (its value-added table is empty), so the Strahler
// order is worked out here from the network: a flowline with no upstream neighbour is order
// 1; where two or more of the highest order meet the order rises by one. Where a flowline
// splits, the branch that keeps the upstream name (or, failing that, the first by identifier)
// is the main path; the others are side channels, as NHDPlus treats minor divergences.
const nodeKey = (p) => Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10)
const strahler = new Map()
{
  const all = [...flowlines.values()].sort((a, b) => a.id.localeCompare(b.id))
  const into = new Map(),
    outOf = new Map()
  for (const f of all) {
    const [a, b] = [nodeKey(f.path[0]), nodeKey(f.path.at(-1))]
    if (!outOf.has(a)) outOf.set(a, [])
    outOf.get(a).push(f)
    if (!into.has(b)) into.set(b, [])
    into.get(b).push(f)
  }
  const minor = new Set()
  for (const [k, outs] of outOf) {
    if (outs.length < 2) continue
    const names = new Set((into.get(k) ?? []).map((f) => f.name).filter(Boolean))
    const main = outs.find((f) => f.name && names.has(f.name)) ?? outs[0]
    for (const f of outs) if (f !== main) minor.add(f)
  }
  const upstream = (f) => into.get(nodeKey(f.path[0])) ?? []
  const waiting = new Map(all.map((f) => [f, upstream(f).length]))
  const queue = all.filter((f) => waiting.get(f) === 0)
  // A minor branch, and anything fed only by minor branches, is a side channel: it carries the
  // order of the channel it left and does not count where it rejoins.
  const side = new Set()
  const settleOrder = (f) => {
    const up = upstream(f).filter((u) => strahler.has(u))
    if (!up.length) {
      if (minor.has(f)) side.add(f)
      return 1
    }
    const live = up.filter((u) => !side.has(u)).map((u) => strahler.get(u))
    const dead = Math.max(0, ...up.filter((u) => side.has(u)).map((u) => strahler.get(u)))
    if (!live.length) {
      side.add(f)
      return dead
    }
    const top = Math.max(...live)
    const order = live.filter((o) => o === top).length >= 2 ? top + 1 : top
    if (dead > order || minor.has(f)) side.add(f)
    return Math.max(order, dead)
  }
  for (let q = 0; q < queue.length; q++) {
    const f = queue[q]
    strahler.set(f, settleOrder(f))
    for (const d of outOf.get(nodeKey(f.path.at(-1))) ?? []) {
      waiting.set(d, waiting.get(d) - 1)
      if (waiting.get(d) === 0) queue.push(d)
    }
  }
  // Loops in braided channels: settle what is left from whatever upstream is known.
  for (let pass = 0; strahler.size < all.length && pass < 50; pass++)
    for (const f of all)
      if (!strahler.has(f) && upstream(f).some((u) => strahler.has(u))) strahler.set(f, settleOrder(f))
  for (const f of all) if (!strahler.has(f)) strahler.set(f, 1)
}
// Course lines, every 50 m, to keep the small streams a course crosses or passes.
const courseLines = courses.map((spec) => {
  const pts = makeCourse(grid, spec.id).pts
  const line = pts.filter((_, i) => i % 25 === 0).map((p) => [p.x, p.z])
  line.push([pts.at(-1).x, pts.at(-1).z])
  const xs = line.map((p) => p[0]),
    zs = line.map((p) => p[1])
  return { id: spec.id, line, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }
})
const NEAR = 300
const nearCourse = (path) =>
  courseLines.some(
    ({ line, box }) =>
      path.some(
        (p) => p[0] > box[0] - NEAR && p[0] < box[2] + NEAR && p[1] > box[1] - NEAR && p[1] < box[3] + NEAR,
      ) && path.some((p) => lineDistance(p, [line]) <= NEAR),
  )
const lakeBoxes = npsLakes.map((l) => {
  const xs = l.rings[0].map((p) => p[0]),
    zs = l.rings[0].map((p) => p[1])
  return { l, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }
})
const inLake = (p) =>
  lakeBoxes.some(
    ({ l, box }) =>
      p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] && p[1] <= box[3] && inPolygon(p, l.rings),
  )
// The park and 1 km around it, on 250 m cells, for choosing streams.
const PARK_CELL = 250,
  parkW = W / PARK_CELL,
  parkH = H / PARK_CELL
const nearPark = new Uint8Array(parkW * parkH)
{
  const coarse = simplify(rim, 100)
  const inside = new Uint8Array(parkW * parkH)
  for (let j = 0; j < parkH; j++)
    for (let i = 0; i < parkW; i++)
      inside[i + j * parkW] = inRing([(i + 0.5) * PARK_CELL, (j + 0.5) * PARK_CELL], coarse)
  for (let j = 0; j < parkH; j++)
    for (let i = 0; i < parkW; i++)
      for (let b = -4; b <= 4 && !nearPark[i + j * parkW]; b++)
        for (let a = -4; a <= 4; a++) {
          const u = i + a,
            v = j + b
          if (u >= 0 && v >= 0 && u < parkW && v < parkH && a * a + b * b <= 16 && inside[u + v * parkW]) {
            nearPark[i + j * parkW] = 1
            break
          }
        }
}
const inPark = ([x, z]) =>
  inExtent([x, z]) &&
  nearPark[
    Math.min(parkW - 1, Math.floor(x / PARK_CELL)) + Math.min(parkH - 1, Math.floor(z / PARK_CELL)) * parkW
  ] === 1
const streamStats = { flowlines: flowlines.size, kept: 0, near: 0, lakePaths: 0, snapped: 0, dropped: 0 }
const riverNearPark = new Set(
  [...flowlines.values()]
    .filter((f) => f.name && /\bRiver\b/.test(f.name) && f.path.some(inPark))
    .map((f) => f.name),
)
const segments = []
for (const f of [...flowlines.values()].sort((a, b) => a.id.localeCompare(b.id))) {
  const { name, ftype, path } = f
  const order = strahler.get(f)
  if (!path.some(inExtent)) continue
  // Kept: the main rivers (named rivers of order 6 or more that reach the park) whole, every stream within
  // 300 m of a course, and the named streams within the park and 1 km around it, cut at that
  // line. Unnamed streams away from the courses are left out to stay within the size budget.
  const park = path.some(inPark)
  const main = /\bRiver\b/.test(name ?? '') && order >= 6 && riverNearPark.has(name)
  const named = !main && name && park
  const near = !main && nearCourse(path)
  if (!main && !named && !near) continue
  // Artificial paths through lakes are lake centre lines, not streams; rivers keep theirs.
  if (ftype === 558 && !/\bRiver\b/.test(name ?? '') && inLake(path[path.length >> 1])) {
    streamStats.lakePaths++
    continue
  }
  if (near) streamStats.near++
  streamStats.kept++
  if (main || near) segments.push({ name, order, path })
  else {
    let run = []
    for (const p of path) {
      if (inPark(p)) run.push(p)
      else {
        if (run.length >= 2) segments.push({ name, order, path: run })
        run = []
      }
    }
    if (run.length >= 2) segments.push({ name, order, path: run })
  }
}
// Chain kept flowlines downstream where one runs into exactly one other of the same name and
// order, so each chain is one line from its upstream end to its downstream end.
const chains = []
{
  const group = (s) => `${s.name}|${s.order}`
  const starts = new Map(),
    ends = new Map()
  for (const s of segments) {
    const a = nodeKey(s.path[0]) + '|' + group(s),
      b = nodeKey(s.path.at(-1)) + '|' + group(s)
    if (!starts.has(a)) starts.set(a, [])
    starts.get(a).push(s)
    if (!ends.has(b)) ends.set(b, [])
    ends.get(b).push(s)
  }
  const next = new Map(),
    hasPrev = new Set()
  for (const s of segments) {
    const k = nodeKey(s.path.at(-1)) + '|' + group(s)
    const outs = starts.get(k) ?? []
    if (outs.length === 1 && ends.get(k).length === 1) {
      next.set(s, outs[0])
      hasPrev.add(outs[0])
    }
  }
  const used = new Set()
  const walk = (s) => {
    const chain = { name: s.name, order: s.order, pts: s.path.slice() }
    used.add(s)
    for (let t = next.get(s); t && !used.has(t); t = next.get(t)) {
      used.add(t)
      chain.pts = chain.pts.concat(t.path.slice(1))
    }
    chains.push(chain)
  }
  for (const s of segments) if (!hasPrev.has(s) && !used.has(s)) walk(s)
  for (const s of segments) if (!used.has(s)) walk(s)
}
// Snap to the valley floor: a vertex more than 10 m above the lowest point upstream of it on
// its part moves to the nearest DEM point within 40 m that is not; failing that it is dropped
// and the part ends there, so no drawn segment climbs a valley wall.
const CLIMB = 10
// Snapping aims 1 m under the limit so that quantising to 1 m cannot push a vertex over it.
const SETTLE = CLIMB - 1
function settle(pts) {
  const parts = []
  let part = [],
    lo = Infinity
  for (let p of pts) {
    let h = height(...p)
    if (h > lo + SETTLE) {
      let best = null
      for (let dz = -40; dz <= 40; dz += 10)
        for (let dx = -40; dx <= 40; dx += 10) {
          const q = [p[0] + dx, p[1] + dz]
          if (height(...q) <= lo + SETTLE && (!best || dist(p, q) < dist(p, best))) best = q
        }
      if (best) {
        p = best
        h = height(...p)
        streamStats.snapped++
      } else {
        streamStats.dropped++
        if (part.length >= 2) parts.push(part)
        part = []
        lo = Infinity
        continue
      }
    }
    part.push(p)
    lo = Math.min(lo, h)
  }
  if (part.length >= 2) parts.push(part)
  return parts
}
const streamGroups = new Map()
for (const c of chains) {
  const cls = /\bRiver\b/.test(c.name ?? '') || c.order >= 6 ? 'river' : 'creek'
  const name = c.name ? display(c.name) : null
  const k = `${name}|${cls}|${c.order}`
  if (!streamGroups.has(k)) streamGroups.set(k, { name, class: cls, order: c.order, parts: [] })
  for (const run of runsInside(c.pts)) streamGroups.get(k).parts.push(...settle(run))
}
layers.streams = [...streamGroups.values()]
  .filter((s) => s.parts.length)
  .sort(
    (a, b) =>
      b.order - a.order || (a.name ?? '~').localeCompare(b.name ?? '~') || a.class.localeCompare(b.class),
  )
checks.streams = streamStats

// Glaciers (#281): the 2015 and 1966 margins of the named glaciers, USGS release F7P26WB1.
const GLACIER_NAMES = {
  'Miche Wabun': 'Miche Wabun Glacier',
  'N. Swiftcurrent Glacier': 'North Swiftcurrent Glacier',
}
const margins = (file, year) =>
  new Map(
    shapefile(read(file), `GNPglaciers_${year}/GNPglaciers_${year}`).map(({ row, rings }) => [
      GLACIER_NAMES[row.GLACNAME] ?? row.GLACNAME,
      { area: +row['Area' + year], rings: byArea(rings.map(closed)) },
    ]),
  )
const ice2015 = margins('ice-2015.zip', 2015),
  ice1966 = margins('ice-1966.zip', 1966)
checks.glaciers = []
for (const [name, now] of [...ice2015].sort(([a], [b]) => a.localeCompare(b))) {
  const then = ice1966.get(name)
  if (!then) throw Error(`Glacier ${name} has no 1966 margin`)
  // The 2015 ice should lie inside the 1966 margin; vertices more than 10 m outside are listed.
  let outside = 0,
    worst = 0
  for (const r of now.rings)
    for (const p of r)
      if (!inRings(p, then.rings)) {
        const d = lineDistance(p, then.rings)
        if (d > 10) {
          outside++
          worst = Math.max(worst, d)
        }
      }
  if (outside)
    checks.glaciers.push(`${name}: ${outside} vertices of 2015 up to ${Math.round(worst)} m outside 1966`)
  layers.glaciers.push({
    name,
    area1966: Math.round(then.area),
    area2015: Math.round(now.area),
    change: ROUND1(((now.area - then.area) / then.area) * 100),
    rings: now.rings,
    rings1966: then.rings,
  })
}
if (ice1966.size !== ice2015.size) throw Error('The 1966 and 2015 glacier lists differ')

// Roads (#282): TIGER/Line edges merged per road. NPS publishes no road layer for the park on
// its ArcGIS hosts, so the Census lines stand in; their names are mapped to the park's.
const ROADS = {
  'US Hwy 2': ['US 2', 'highway', 'US 2'],
  'US Hwy 2 E': ['US 2', 'highway', 'US 2'],
  'US Hwy 2 W': ['US 2', 'highway', 'US 2'],
  'US Hwy 89': ['US 89', 'highway', 'US 89'],
  'US Hwy 93': ['US 93', 'highway', 'US 93'],
  'US Hwy 93 N': ['US 93', 'highway', 'US 93'],
  'US Hwy 93 S': ['US 93', 'highway', 'US 93'],
  'US Hwy 93 W': ['US 93', 'highway', 'US 93'],
  'Going To the Sun Rd': ['Going-to-the-Sun Road', 'main', null],
  'Going To the Sun Hwy': ['Going-to-the-Sun Road', 'main', null],
  'Camas Rd': ['Camas Road', 'main', null],
  'Many Glacier Rd': ['Many Glacier Road', 'main', null],
  'Two Medicine Rd': ['Two Medicine Road', 'main', null],
  'N Fork Rd': ['North Fork Road', 'main', null],
  'Chief Mountain Hwy': ['Chief Mountain Highway', 'main', 'MT 17'],
  'Inside North Fork Rd': ['Inside North Fork Road', 'minor', null],
  'Lnside North Fork Rd': ['Inside North Fork Road', 'minor', null],
  'Bowman Lake Rd': ['Bowman Lake Road', 'minor', null],
}
const roadPaths = new Map()
for (const f of [...esri('tiger-us-highways.json'), ...esri('tiger-park-roads.json')]) {
  const r = ROADS[f.a.NAME]
  if (!r) continue
  if (!roadPaths.has(r[0])) roadPaths.set(r[0], { spec: r, paths: [] })
  for (const p of f.paths) roadPaths.get(r[0]).paths.push(...runsInside(p))
}
// Going-to-the-Sun Road is closed by snow between the winter gates. Their positions are
// assumed (maintainer review, #282): Lake McDonald Lodge on the west side and the St. Mary
// Visitor Center on the east side, the two NRHP facility points, snapped to the road.
const gate = (name) => {
  const g = gazetteer.find((e) => e.class === 'facility' && e.name === name)
  return [g.x, g.z]
}
const nearestOn = (line, p) => {
  let best = { d: Infinity }
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = dx * dx + dz * dz
    const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0
    const q = [a[0] + t * dx, a[1] + t * dz]
    const d = dist(p, q)
    if (d < best.d) best = { d, i, q, at: i - 1 + t }
  }
  return best
}
checks.roads = {}
for (const [name, { spec, paths }] of [...roadPaths].sort(([a], [b]) => a.localeCompare(b))) {
  const merged = mergeLines(paths).filter((l) => l.length >= 2)
  const [, cls, ref] = spec
  if (name !== 'Going-to-the-Sun Road') {
    layers.roads.push({ name, class: cls, ref, winter: null, parts: merged })
    continue
  }
  const west = gate('Lake McDonald Lodge'),
    east = gate('St. Mary Visitor Center')
  const main = merged.reduce((a, b) =>
    nearestOn(b, west).d + nearestOn(b, east).d < nearestOn(a, west).d + nearestOn(a, east).d ? b : a,
  )
  const [g1, g2] = [nearestOn(main, west), nearestOn(main, east)].sort((a, b) => a.at - b.at)
  const before = [...main.slice(0, g1.i), g1.q],
    closedPart = [g1.q, ...main.slice(g1.i, g2.i), g2.q],
    after = [g2.q, ...main.slice(g2.i)]
  checks.roads.gates = {
    west: Math.round(nearestOn(main, west).d),
    east: Math.round(nearestOn(main, east).d),
  }
  const open = [before, after, ...merged.filter((l) => l !== main)].filter((l) => l.length >= 2)
  layers.roads.push({ name, class: cls, ref, winter: null, parts: open })
  layers.roads.push({ name, class: cls, ref, winter: 'closed', parts: [closedPart] })
}
for (const r of Object.values(ROADS))
  if (!layers.roads.some((l) => l.name === r[0])) throw Error(`Road ${r[0]} missing from TIGER`)

// Borders and neighbouring lands (#282): outlines inside the map, simplified at 20 m by the
// services, with a label anchor inside each land.
const land = (name, cls, rings) => {
  const parts = rings.flatMap((r) => runsInside(closed(r)))
  // The label sits in the largest piece on the map, away from its holes.
  const clipped = rings
    .map((r) => clipRing(r))
    .filter((r) => r.length >= 3)
    .sort((a, b) => ringArea(b) - ringArea(a))
  const holes = clipped.slice(1).filter((r) => inRing(r[0], clipped[0]))
  const label = clipped.length ? round(poleOfInaccessibility([clipped[0], ...holes], 50)) : null
  layers.borders.push({ name, class: cls, label, parts })
}
const one = (file) => {
  const f = esri(file)
  if (f.length !== 1) throw Error(`${file}: ${f.length} features`)
  return f[0]
}
// The Montana state line within the map is the international boundary with Alberta and BC.
layers.borders.push({
  name: 'United States–Canada border',
  class: 'international',
  label: null,
  parts: one('tiger-montana.json').rings.flatMap((r) => runsInside(closed(r))),
})
land('Waterton Lakes National Park', 'park', one('clss-waterton.json').rings)
land('Blackfeet Indian Reservation', 'reservation', one('tiger-blackfeet.json').rings)
const flathead = esri('usfs-forests.json').find((f) => f.a.forestname === 'Flathead National Forest')
land('Flathead National Forest', 'forest', flathead.rings)

// Divides (#283): a priority flood (Barnes, Lehman and Mulla 2014) over the shipped 40 m base
// DEM from the map edge. Each cell takes the sea of the cell it was reached from, which is the
// way its water leaves. An edge cell takes the sea of the WBD 4-digit hydrologic unit it lies
// in (17 Pacific Northwest, 09 Souris-Red-Rainy, 10 Missouri), the only outside knowledge.
const base = grid[grid.length - 1]
const hu4 = esri('wbd-hu4.json').map((f) => ({
  huc: f.a.huc4,
  sea: { 17: 1, '09': 2, 10: 3 }[f.a.huc4.slice(0, 2)],
  rings: f.rings,
}))
if (hu4.some((u) => !u.sea)) throw Error('Unexpected hydrologic unit ' + hu4.map((u) => u.huc))
const seaAt = (p) => hu4.find((u) => inRings(p, u.rings))?.sea ?? 0
// The NHD flowlines are burned BURN metres into the DEM first, the usual way to keep the
// flow on the mapped streams across flats, such as the plains east of the mountains, where a
// 40 m grid alone cannot tell which way the water goes. Canals are not burned.
const BURN = 20
const burned = Float32Array.from(base.heights)
{
  const marked = new Uint8Array(burned.length)
  for (const { path } of flowlines.values())
    for (let k = 1; k < path.length; k++) {
      const [a, b] = [path[k - 1], path[k]]
      const n = Math.max(1, Math.ceil(dist(a, b) / 10))
      for (let t = 0; t <= n; t++) {
        const i = Math.floor((a[0] + ((b[0] - a[0]) * t) / n) / base.step),
          j = Math.floor((a[1] + ((b[1] - a[1]) * t) / n) / base.step)
        if (i < 0 || j < 0 || i >= base.w || j >= base.h) continue
        const c = i + j * base.w
        if (!marked[c]) {
          marked[c] = 1
          burned[c] -= BURN
        }
      }
    }
}
const sea = new Uint8Array(base.w * base.h)
{
  const { w, h, step } = base
  const heights = BURN ? burned : base.heights
  const done = new Uint8Array(w * h),
    heap = new Int32Array(w * h),
    key = new Float32Array(w * h)
  let size = 0
  const less = (a, b) => key[a] < key[b] || (key[a] === key[b] && a < b)
  const push = (i, k) => {
    key[i] = k
    let p = size++
    heap[p] = i
    while (p > 0) {
      const q = (p - 1) >> 1
      if (!less(heap[p], heap[q])) break
      ;[heap[p], heap[q]] = [heap[q], heap[p]]
      p = q
    }
  }
  const pop = () => {
    const top = heap[0]
    heap[0] = heap[--size]
    for (let p = 0; ;) {
      const l = 2 * p + 1,
        r = l + 1
      let m = p
      if (l < size && less(heap[l], heap[m])) m = l
      if (r < size && less(heap[r], heap[m])) m = r
      if (m === p) break
      ;[heap[p], heap[m]] = [heap[m], heap[p]]
      p = m
    }
    return top
  }
  // Edge cells, walking the frame; a cell outside every unit takes the last sea seen.
  const frame = []
  for (let i = 0; i < w; i++) frame.push(i)
  for (let j = 1; j < h; j++) frame.push(w - 1 + j * w)
  for (let i = w - 2; i >= 0; i--) frame.push(i + (h - 1) * w)
  for (let j = h - 2; j > 0; j--) frame.push(j * w)
  let last = 0
  for (const c of frame) {
    const i = c % w,
      j = (c - i) / w
    last = seaAt([(i + 0.5) * step, (j + 0.5) * step]) || last
    sea[c] = last
  }
  for (const c of frame) if (!sea[c]) sea[c] = last
  for (const c of frame) {
    done[c] = 1
    push(c, heights[c])
  }
  const DI = [1, -1, 0, 0, 1, 1, -1, -1],
    DJ = [0, 0, 1, -1, 1, -1, 1, -1]
  while (size) {
    const c = pop()
    const ci = c % w,
      cj = (c - ci) / w
    for (let d = 0; d < 8; d++) {
      const i = ci + DI[d],
        j = cj + DJ[d]
      if (i < 0 || j < 0 || i >= w || j >= h) continue
      const nb = i + j * w
      if (done[nb]) continue
      done[nb] = 1
      sea[nb] = sea[c]
      push(nb, Math.max(heights[nb], key[c]))
    }
  }
}
// Divide lines follow the cell edges between seas, merged into lines, cut at the corners where
// they meet, smoothed by joining edge midpoints and averaging, and short pieces along the frame
// dropped. The Continental Divide parts the Pacific from the rest; the Hudson Bay Divide parts
// Hudson Bay from the Gulf of Mexico.
const traceDivide = (test) => {
  const { w, h, step } = base
  const edges = []
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = sea[i + j * w]
      if (i + 1 < w && test(a, sea[i + 1 + j * w]))
        edges.push([
          [(i + 1) * step, j * step],
          [(i + 1) * step, (j + 1) * step],
        ])
      if (j + 1 < h && test(a, sea[i + (j + 1) * w]))
        edges.push([
          [i * step, (j + 1) * step],
          [(i + 1) * step, (j + 1) * step],
        ])
    }
  const lines = mergeLines(edges)
  const smooth = (l) => {
    if (l.length < 3) return l
    const mid = [l[0], ...l.slice(1).map((p, i) => [(p[0] + l[i][0]) / 2, (p[1] + l[i][1]) / 2]), l.at(-1)]
    return mid.map((p, i) => {
      if (i === 0 || i === mid.length - 1) return p
      const a = mid[i - 1],
        b = mid[i + 1]
      return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]
    })
  }
  const length = (l) => l.reduce((s, p, i) => s + (i ? dist(l[i - 1], p) : 0), 0)
  const kept = lines.filter((l) => length(l) >= 1000)
  return { parts: kept.map(smooth), dropped: lines.length - kept.length }
}
const continental = traceDivide((a, b) => (a === 1) !== (b === 1))
const hudson = traceDivide((a, b) => a + b === 5 && a !== b && a > 1 && b > 1)
layers.divides.push({ name: 'Continental Divide', class: 'continental', parts: continental.parts })
layers.divides.push({ name: 'Hudson Bay Divide', class: 'hudson', parts: hudson.parts })
// The watershed mask: 400 m cells, each the most common sea of its 40 m cells.
const MASK = 400
const maskW = W / MASK,
  maskH = H / MASK,
  per = MASK / base.step
const maskValues = new Uint8Array(maskW * maskH)
for (let j = 0; j < maskH; j++)
  for (let i = 0; i < maskW; i++) {
    const n = [0, 0, 0, 0]
    for (let b = 0; b < per; b++) for (let a = 0; a < per; a++) n[sea[i * per + a + (j * per + b) * base.w]]++
    maskValues[i + j * maskW] = n.indexOf(Math.max(...n))
  }
const watershedMask = encodeMask(MASK, maskW, maskH, maskValues)
// Checks against WBD: the 1701 unit's outline on the map is the Continental Divide; the 0904
// unit's outline away from it is the Hudson Bay Divide.
const wbdCD = hu4
  .filter((u) => u.huc === '1701')
  .flatMap((u) => u.rings.flatMap((r) => runsInside(closed(r))))
const wbdHB = hu4
  .filter((u) => u.huc === '0904')
  .flatMap((u) => u.rings.flatMap((r) => runsInside(closed(r))))
  .flatMap((l) => {
    const runs = []
    let run = []
    for (const p of l) {
      if (lineDistance(p, wbdCD) > 100) run.push(p)
      else {
        if (run.length >= 2) runs.push(run)
        run = []
      }
    }
    if (run.length >= 2) runs.push(run)
    return runs
  })
const deviation = (from, to) => {
  const d = from.flatMap((l) => l.map((p) => lineDistance(p, to))).sort((a, b) => a - b)
  return {
    max: Math.round(d.at(-1)),
    p95: Math.round(d[Math.floor(d.length * 0.95)]),
    median: Math.round(d[d.length >> 1]),
  }
}
const point = (cls, name) => {
  const g = gazetteer.find((e) => e.class === cls && e.name === name)
  return [g.x, g.z]
}
let agree = 0,
  total = 0
for (let j = 0; j < maskH; j++)
  for (let i = 0; i < maskW; i++) {
    const s = seaAt([(i + 0.5) * MASK, (j + 0.5) * MASK])
    if (!s) continue
    total++
    if (s === maskValues[i + j * maskW]) agree++
  }
checks.divides = {
  continental: {
    ...deviation(continental.parts, wbdCD),
    back: deviation(wbdCD, continental.parts),
    dropped: continental.dropped,
  },
  hudson: {
    ...deviation(hudson.parts, wbdHB),
    back: deviation(wbdHB, hudson.parts),
    dropped: hudson.dropped,
  },
  loganPass: Math.round(lineDistance(point('pass', 'Logan Pass'), continental.parts)),
  tripleDivide: {
    continental: Math.round(lineDistance(point('peak', 'Triple Divide Peak'), continental.parts)),
    hudson: Math.round(lineDistance(point('peak', 'Triple Divide Peak'), hudson.parts)),
  },
  maskAgreement: ROUND1((100 * agree) / total),
}

// --- Pack ----------------------------------------------------------------------------------
const lines = [...boundaryRings]
const boundaryBands = BANDS.map((t) => boundaryRings.map((r) => quantise(simplify(r, t))))
for (const rings of boundaryBands) lines.push(...rings)
const trailBands = trails.map((t) => t.parts.map((part) => BANDS.map((tol) => quantise(simplify(part, tol)))))
BANDS.forEach((_, b) => trailBands.forEach((parts) => parts.forEach((bands) => lines.push(bands[b]))))
// Layer parts per band: lines keep at least two points at every band; a ring is left out of a
// band (count 0) when it simplifies below four points or below (2 x tolerance)^2 in area, and
// a polygon whose first ring is left out loses its other rings at that band too.
// Streams use 12 m at the detail band and 30 m at the valley band to fit the size budget: NHD
// High Resolution is compiled at 1:24,000, good to about 12 m, so the finer 5 m band would
// spend bytes on digitising noise. Other layers use BANDS.
const TOLERANCES = { streams: [12, 30, 100] }
const bandLine = (pts, tolerances = BANDS) => tolerances.map((t) => quantise(simplify(pts, t)))
const bandRings = (rings) => {
  const out = rings.map((r) => BANDS.map((t) => quantise(simplify(r, t))))
  BANDS.forEach((t, b) => {
    for (const r of out) if (r[b].length < 4 || ringArea(r[b]) < (2 * t) ** 2) r[b] = []
    if (!out[0][b].length) for (const r of out) r[b] = []
  })
  return out
}
const banded = {}
for (const [name, keys] of Object.entries(LAYERS))
  banded[name] = layers[name].map((f) => {
    const geometry = {}
    for (const k of keys)
      geometry[k] = k.startsWith('rings')
        ? bandRings(f[k])
        : f[k].map((pts) => bandLine(pts, TOLERANCES[name]))
    return geometry
  })
const layerLines = (name) => {
  const out = []
  BANDS.forEach((_, b) =>
    banded[name].forEach((g) => LAYERS[name].forEach((k) => g[k].forEach((bands) => out.push(bands[b])))),
  )
  return out
}
const layerHeader = (name) =>
  layers[name].map((f, i) => {
    const h = { ...f }
    for (const k of LAYERS[name]) h[k] = banded[name][i][k].map((bands) => bands.map((l) => l.length))
    return h
  })
const makeHeader = (skip) => ({
  version: VERSION,
  step: 1,
  extent: [W, H],
  bands: BANDS,
  sources: [...new Set(Object.values(manifest.sources).map((s) => s.credit))],
  boundary: {
    full: boundaryRings.map((r) => r.length),
    bands: boundaryBands.map((rings) => rings.map((r) => r.length)),
  },
  trails: trails.map((t, i) => ({
    id: t.id,
    name: t.name,
    parts: trailBands[i].map((bands) => bands.map((l) => l.length)),
  })),
  gazetteer,
  tolerances: TOLERANCES,
  layers: Object.fromEntries(
    Object.keys(LAYERS)
      .filter((n) => n !== skip)
      .map((n) => [n, layerHeader(n)]),
  ),
  ...(skip === 'watershed' ? {} : { watershed: watershedMask }),
})
const build = (skip) =>
  encodePark(makeHeader(skip), [
    ...lines,
    ...Object.keys(LAYERS)
      .filter((n) => n !== skip)
      .flatMap(layerLines),
  ])
const raw = build()
const decoded = decodePark(raw)
if (decoded.trails.length !== trails.length || decoded.gazetteer.length !== gazetteer.length)
  throw Error('Round trip failed')
for (const name of Object.keys(LAYERS))
  if (decoded[name].length !== layers[name].length) throw Error('Round trip failed for ' + name)
const packed = gzipSync(raw, { level: 9 })
writeFileSync(new URL('../src/assets/geo/park.bin', import.meta.url), packed)
// What each layer adds to the gzip pack.
const sizes = Object.fromEntries(
  [...Object.keys(LAYERS), 'watershed'].map((n) => [
    n,
    packed.length - gzipSync(build(n), { level: 9 }).length,
  ]),
)
// Every stream part at every band, checked again after simplification and quantisation.
let climbs = 0
for (const g of banded.streams)
  for (const bands of g.parts)
    for (const l of bands) {
      let lo = Infinity
      for (const p of l) {
        const h = height(...p)
        if (h > lo + CLIMB) climbs++
        lo = Math.min(lo, h)
      }
    }
const counts = Object.fromEntries(CLASSES.map((c) => [c, gazetteer.filter((g) => g.class === c).length]))
const vertices = BANDS.map((_, b) =>
  trailBands.reduce((s, parts) => s + parts.reduce((t, bands) => t + bands[b].length, 0), 0),
)
console.log(`park.bin ${packed.length} bytes (${raw.length} raw)`)
console.log('Trail vertices per band', Object.fromEntries(BANDS.map((t, b) => [t + ' m', vertices[b]])))
console.log('Gazetteer', gazetteer.length, counts)
console.log(
  'Ranks',
  Object.fromEntries([1, 2, 3, 4].map((r) => [r, gazetteer.filter((g) => g.rank === r).length])),
)
console.log(
  'Rank 1:',
  gazetteer
    .filter((g) => g.rank === 1)
    .map((g) => `${g.name} (${g.class})`)
    .join(', '),
)
console.log(
  'Rank 2 peaks:',
  gazetteer
    .filter((g) => g.rank === 2 && g.class === 'peak')
    .map((g) => g.name)
    .join(', '),
)
console.log(`\nNPS names fixed by hand: ${[...new Set(report.fixed)].join(', ')}`)
console.log(`\nNPS peak names replaced by GNIS (${report.renamed.length}):\n  ` + report.renamed.join('\n  '))
console.log(`\nNPS lake polygons named from GNIS (${report.joins.length}):\n  ` + report.joins.join('\n  '))
console.log(`\nPeaks failing the DEM summit check (${report.peaks.length}):\n  ` + report.peaks.join('\n  '))
console.log(`\nRank 1-3 lakes off the water cover (${report.lakes.length}):\n  ` + report.lakes.join('\n  '))

const vertexCount = (name) =>
  BANDS.map((_, b) =>
    banded[name].reduce(
      (s, g) => s + LAYERS[name].reduce((t, k) => t + g[k].reduce((u, bands) => u + bands[b].length, 0), 0),
      0,
    ),
  )
console.log('\nLayer bytes in the gzip pack:', sizes)
for (const name of Object.keys(LAYERS))
  console.log(`${name}: ${layers[name].length} features, vertices per band ${vertexCount(name).join(' / ')}`)
console.log('\nStreams:', checks.streams, `climbs over ${CLIMB} m after banding: ${climbs}`)
console.log(
  `\nGlaciers with 2015 ice outside the 1966 margin (${checks.glaciers.length}):\n  ` +
    checks.glaciers.join('\n  '),
)
console.log('\nWinter gates on Going-to-the-Sun Road, metres from the facility point:', checks.roads.gates)
console.log('\nDivides:', JSON.stringify(checks.divides))
const courseSides = courses.map((spec) => {
  const pts = makeCourse(grid, spec.id).pts
  const ends = [pts[0], pts.at(-1)].map(
    (p) => SEAS[maskValues[Math.floor(p.x / MASK) + Math.floor(p.z / MASK) * maskW] - 1],
  )
  return `${spec.run} ${spec.id}: west ${spec.west}, start ${ends[0]}, finish ${ends[1]}`
})
console.log('\nCourses:\n  ' + courseSides.join('\n  '))
