// Run from the project root with Node and GDAL. Read the source UTM raster
// in native 10 m cells, then verify the smoothed in-game lines in the browser tiles.
import { readFileSync as read, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { descents } from '../src/descents.js'

import { gunzipSync } from 'node:zlib'
const src = (n) => import('../src/' + n + '.js')
const { makeCourse, courseProfile, originalLines } = await src('geo')
const { degrees, cover, unpack } = await src('terrain')
const { regions } = await src('surface-regions')
const buf = gunzipSync(read('src/assets/geo/glacier.bin'))
const grid = unpack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length))
const { decodePark } = await src('carto/data')
const park = decodePark(gunzipSync(read('src/assets/geo/park.bin')))
const rim = park.boundary.full[0]
const dir = mkdtempSync(join(tmpdir(), 'glacier-scan-'))
function raster() {
  const target = join(dir, 'dem.bin')
  try {
    execFileSync('gdal_translate', ['-q', '-of', 'EHdr', '-ot', 'Int16', 'terrain/Glacier-10m.tif', target])
    const data = read(target)
    return new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2)
  } finally {
    rmSync(dir, { recursive: true })
  }
}
const dem = raster()
const height = (x, z) => dem[Math.floor(x / 10) + 12000 * Math.floor(z / 10)]
const original = originalLines.flatMap(({ id }) => makeCourse(grid, id).pts.filter((_, k) => !(k % 20)))
function inside(x, z) {
  let yes = false
  for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) {
    const [a, b] = rim[j],
      [u, v] = rim[i]
    if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) yes = !yes
  }
  return yes
}
let seed = 75319
const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const angle = (g) => (Math.atan(g) * 180) / Math.PI
const results = []
for (const [name, [cx, cz]] of Object.entries(regions)) {
  const t = grid[Object.keys(regions).indexOf(name)]
  const ok = (x, z) =>
    x >= t.x + 250 &&
    z >= t.z + 250 &&
    x < t.x + t.w * 10 - 250 &&
    z < t.z + t.h * 10 - 250 &&
    Math.abs(x - cx) < 3830 &&
    Math.abs(z - cz) < 3830
  const list = []
  for (let n = 0; n < 86000; n++) {
    const x = cx + (r() - 0.5) * 7660,
      z = cz + (r() - 0.5) * 7660
    if (!ok(x, z) || height(x, z) < 1380) continue
    const ax = height(x - 125, z) - height(x + 125, z),
      az = height(x, z - 125) - height(x, z + 125)
    if (Math.hypot(ax, az) < 31) continue
    const yaw = Math.atan2(az, ax) + (r() - 0.5) * 1.6
    const length = 1700 + Math.floor(r() * 22) * 100
    const bend = (r() - 0.5) * 1.35,
      amp = 0.15 + r() * 0.31,
      phase = r() * 6.28
    const points = [[x, z]]
    let a = x,
      b = z,
      h = height(x, z),
      up = 0,
      tree = 0,
      rock = 0,
      max = 0,
      variance = 0,
      previous = 0,
      clear = true,
      edges = 0
    for (let k = 1; k <= length / 20; k++) {
      const f = (k * 20) / length
      const heading =
        yaw + bend * (f - 0.5) + amp * Math.sin(f * 8.8 + phase) + 0.12 * Math.cos(f * 16 + phase)
      const dx = Math.cos(heading),
        dz = Math.sin(heading)
      a += 20 * dx
      b += 20 * dz
      if (!ok(a, b)) {
        clear = false
        break
      }
      const ground = cover(grid, a, b),
        v = height(a, b)
      if (ground > 2 || v - h > 6 || h - v > 25) {
        clear = false
        break
      }
      if (ground === 1) tree++
      if (ground === 2) rock++
      if (v > h) up += v - h
      const grade = (h - v) / 20
      if (k > 1) max = Math.max(max, (grade + previous) / 2)
      variance += Math.abs(grade - previous)
      previous = grade
      if (k % 5 === 0) {
        if (Math.abs(height(a - dz * 30, b + dx * 30) - height(a + dz * 30, b - dx * 30)) > 49) {
          clear = false
          break
        }
        if (cover(grid, a - dz * 32, b + dx * 32) > 2 || cover(grid, a + dz * 32, b - dx * 32) > 2) {
          clear = false
          break
        }
        points.push([a, b])
      }
      h = v
    }
    if (!clear || up > 18 || (rock * 20) / length > 0.24 || max > 1.02) continue
    const mean = angle((height(x, z) - h) / length)
    if (mean < 12 || mean > 33 || (tree * 20) / length < 0.25) continue
    if (points.some(([x, z]) => original.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 230 ** 2))) continue
    if (!inside(x, z) || !inside(a, b)) continue
    const forest = (tree * 20) / length
    list.push({
      name,
      n,
      points,
      length,
      mean,
      forest,
      max: angle(max),
      variance: (variance * 20) / length,
      up,
      drop: height(x, z) - h,
      alt: height(x, z),
    })
  }
  results.push(...list)
  console.log(
    name,
    list.length,
    ...[13, 16, 19, 22, 25, 28, 31].map((m) => list.filter((q) => Math.abs(q.mean - m) < 1.5).length),
  )
}
let pool = []
for (const q of results) {
  const points = q.points.map(([x, z]) => degrees(x, z).map((v) => +v.toFixed(7)))
  // Test both fork directions below, independently of the seed of any published line.
  const c = courseProfile(grid, points, 0)

  if (c.pts.some((p) => cover(grid, p.x, p.z) > 2)) continue
  if (
    c.glades.some((g) =>
      c.pts.some(
        (p, i) =>
          i * 2 >= g.enter &&
          i * 2 <= g.exit &&
          [-1, 1].some(
            (s) => cover(grid, p.x - s * g.offset(i * 2) * p.dz, p.z + s * g.offset(i * 2) * p.dx) > 2,
          ),
      ),
    )
  )
    continue
  const min = Math.min(...c.pts.map((p) => p.grade))
  const max = Math.max(...c.pts.map((p) => p.grade))
  if (min < -0.16 || max > 1.02) continue
  pool.push({
    region: q.name,
    trial: q.n,
    points,
    drop: c.drop,
    angle: c.meanAngle.toFixed(1),
    max: c.maxAngle,
    forest: c.forest,
  })
}
console.log('Raw candidates', results.length, 'Playable', pool.length)
for (const d of descents) {
  const hit = pool.find((p) => p.region === d.region && p.trial === d.trial)
  if (!hit || JSON.stringify(hit.points) !== JSON.stringify(d.points))
    throw Error('Survey mismatch for ' + d.name)
  console.log(d.name, hit.trial, hit.drop + ' m', hit.angle + '°', hit.max + '°', hit.forest + '% wooded')
}
