import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Scene, Vector2 } from 'three'
import { randomFrom } from '../src/botany.js'
import { lines, makeCourse } from '../src/geo.js'
import { landscape } from '../src/mountains.js'
import { Race } from '../src/race.js'
import { ReplayTape } from '../src/replay.js'
import { regions } from '../src/surface-regions.js'
import { unpack } from '../src/terrain.js'
import { skylineP95 } from '../scripts/skyline.mjs'
import baseline from './fixtures/scenery.json' with { type: 'json' }
import reference from './fixtures/skyline.json' with { type: 'json' }
import { shootNextTarget } from './race-input.js'

const archive = readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url))
const data = gunzipSync(archive)
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))

// Compact fingerprints of baseline 485e0fb. Round away small differences
// in floating point math across machines before hashing individual fields.
function fingerprint(value) {
  const rounded = JSON.stringify(value, (_, v) => (typeof v === 'number' ? Math.round(v * 1e5) : v))
  return createHash('sha256').update(rounded).digest('hex').slice(0, 24)
}

function drive(course) {
  const race = new Race(course, undefined, randomFrom(4869))
  const tape = new ReplayTape(race)
  const keys = new Set(['KeyW', 'KeyQ', 'Space'])
  const path = [],
    wildlife = [fingerprint(tape.actors)]
  const dt = 1 / 120
  for (let i = 0; i < 60000 && race.phase !== 'done'; i++) {
    // Brief right and left carves, charge each ramp, spin, tap to land and clear both ranges.
    const steer = i >= 380 && i < 420 ? 1 : i >= 420 && i < 460 ? -1 : 0
    shootNextTarget(race)
    if (race.air && !race.air.attempt && race.air.duration - race.air.t < 0.25) race.jump()
    race.update(dt, keys, steer)
    tape.record(race, dt, { mode: 1, seconds: i * dt, drift: i * dt * 2 })
    if (i % 60 === 0) {
      path.push([race.phase, race.d, race.lateral, race.speed, race.lift, race.score, race.treeHits])
      wildlife.push(tape.actors.filter((a) => a.active).map((a) => [a.species, a.d, a.x, a.travel, a.clock]))
    }
  }
  assert.equal(race.phase, 'done')
  assert.equal(race.hits, 10)
  const seeks = tape.moments.toReversed().map(({ at }) => {
    const { course, actors, ...pose } = tape.sample(at + 0.137)
    return [pose, [...actors.values()]]
  })
  return {
    score: race.score,
    race: fingerprint([path, race.elapsed, race.tricks, race.gates, race.passes, race.stomps]),
    wildlife: fingerprint(wildlife),
    replay: fingerprint([tape.duration, tape.frames.length, tape.moments, seeks]),
  }
}

function profile(c) {
  const { run, region, west, length, drop, ranges, glades, snow } = c
  const forks = glades.map((g) =>
    Array.from({ length: g.exit - g.enter + 1 }, (_, i) => {
      const d = g.enter + i
      return [d, g.offset(d), g.height(d), g.grade(d)]
    }),
  )
  return {
    run,
    region,
    west,
    length,
    drop,
    ranges,
    centerline: fingerprint(c.pts.map((p) => [p.x, p.z, p.alt, p.y, p.grade])),
    forks: fingerprint(forks),
    snow: snow
      ? fingerprint([
          c.pts.map((_, i) => [-6, 0, 6].map((x) => snow.sample(i * 2, x))),
          forks.map((rows) => rows.map(([d, x]) => snow.sample(d, x))),
          snow.trees.map((t) => snow.sample(t.d, t.x)),
        ])
      : null,
    obstacles: snow ? fingerprint(snow.trees.map((t) => [t.d, t.x, t.wx, t.wz, t.trunk, t.radius])) : null,
    ...drive(c),
  }
}

test('the race archive and permanent courses match 485e0fb', () => {
  assert.equal(
    createHash('sha256').update(archive).digest('hex'),
    'f7e987923e3dab139b3a0b7220b4f8e94bbe28dcae8e827d830e6ec12b6e8a7b',
  )
  // The first five insets and the park grid, as they stood before the Iceberg inset.
  const earlier = createHash('sha256')
  for (const { x, z, w, h, step, heights, land } of [...grid.slice(0, 5), grid.at(-1)])
    earlier
      .update(JSON.stringify([x, z, w, h, step]))
      .update(new Uint8Array(heights.buffer))
      .update(land)
  assert.equal(earlier.digest('hex'), 'da21f19bcec079d5648decc385c05f017d8debf47cac507b77194c15510c2c19')
  assert.deepEqual(lines.map((l) => l.id).sort(), Object.keys(baseline).sort())
})

for (const [id, expected] of Object.entries(baseline)) {
  test(id + ' keeps its profile, snow, obstacles, seeded race, wildlife and replay', () => {
    assert.deepEqual(profile(makeCourse(grid, id)), expected)
  })
}

// Allow improvement while protecting all five study starts against regression.
const initial = {
  'logan-pass': 0.341,
  'rising-wolf': 0.266,
  'many-glacier': 0.267,
  'garden-wall': 0.407,
  'bowman-lake': 0.238,
}
for (const [id, target] of Object.entries(initial)) {
  test(id + ' survey skyline against the 10 m master', (t) => {
    const c = makeCourse(grid, id)
    const scene = new Scene()
    const origin = new Vector2(...regions[c.region]).subScalar(5120)
    landscape(scene, c, { origin }, true)
    assert.equal(reference[id].length, 720)
    const p95 = skylineP95(scene, c, reference[id])
    t.diagnostic('P95 absolute error ' + p95.toFixed(5) + '°')
    assert.ok(p95 <= target + 0.01)
  })
}
