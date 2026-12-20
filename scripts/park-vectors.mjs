// Build src/assets/geo/park.bin, the park vector pack (#276), from the cached NPS layers and
// the USGS GNIS Domestic Names file pinned in scripts/park-sources.json. See
// docs/assets.md#park-vector-pack for the format, the sources and the ranking rules.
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
import { project, unpack, elevation, cover, W, H } from '../src/terrain.js'
import { regions } from '../src/surface-regions.js'
import { BANDS, CLASSES, VERSION, encodePark, decodePark } from '../src/carto/data.js'

const args = process.argv.slice(2)
const fetching = args.includes('fetch'),
  update = args.includes('--update')
const cache = resolve(args.find((a) => a !== 'fetch' && !a.startsWith('--')) ?? '.cache-assets/park')
const sourcesFile = new URL('./park-sources.json', import.meta.url)
const manifest = JSON.parse(readFileSync(sourcesFile, 'utf8'))
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

// --- Sources -------------------------------------------------------------------------------
if (fetching) {
  mkdirSync(cache, { recursive: true })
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
      if (update) {
        const bytes = readFileSync(target)
        s.bytes = bytes.length
        s.sha256 = sha256(bytes)
        s.downloaded = new Date().toISOString().slice(0, 10)
      }
    }
  }
  if (update) {
    manifest.checked = new Date().toISOString().slice(0, 10)
    writeFileSync(sourcesFile, JSON.stringify(manifest, null, 2) + '\n')
  }
}
const read = (file) => {
  const bytes = readFileSync(join(cache, file))
  const s = manifest.sources[file]
  if (sha256(bytes) !== s.sha256)
    throw Error(
      `${file} does not match scripts/park-sources.json. Run with "fetch --update" to accept a new download.`,
    )
  return bytes
}
const geojson = (file) => JSON.parse(read(file).toString('utf8')).features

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

// --- Pack ----------------------------------------------------------------------------------
const lines = [...boundaryRings]
const boundaryBands = BANDS.map((t) => boundaryRings.map((r) => quantise(simplify(r, t))))
for (const rings of boundaryBands) lines.push(...rings)
const trailBands = trails.map((t) => t.parts.map((part) => BANDS.map((tol) => quantise(simplify(part, tol)))))
BANDS.forEach((_, b) => trailBands.forEach((parts) => parts.forEach((bands) => lines.push(bands[b]))))
const header = {
  version: VERSION,
  step: 1,
  extent: [W, H],
  bands: BANDS,
  sources: Object.values(manifest.sources).map((s) => s.credit),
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
}
const raw = encodePark(header, lines)
const decoded = decodePark(raw)
if (decoded.trails.length !== trails.length || decoded.gazetteer.length !== gazetteer.length)
  throw Error('Round trip failed')
const packed = gzipSync(raw, { level: 9 })
writeFileSync(new URL('../src/assets/geo/park.bin', import.meta.url), packed)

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
