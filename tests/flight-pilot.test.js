import test from 'node:test'
import assert from 'node:assert/strict'
import { fly, gradeOf, landing, loadGround } from '../scripts/flight/pilot.mjs'
import { Flight } from '../src/flight-motion.js'
import { siteById } from '../src/flight-sites.js'

// Short legs from each course's pickup keep this fast; pnpm flight:report flies from the base.
const legs = [
  ['pickup-logan-pass', 'hidden-lake-overlook', 1],
  ['pickup-piegan-shoulder', 'drop-piegan-shoulder', 8],
  ['pickup-rising-wolf', 'drop-rising-wolf', 13],
]

for (const [from, to, grade] of legs)
  test(`the test pilot lands at the grade ${grade} drop at B or better under flight rules 1`, (t) => {
    assert.equal(gradeOf(to), grade)
    const result = fly({ from, to, rules: 1 })
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.event, 'arrival')
    assert.ok(['S', 'A', 'B'].includes(result.grade), result.grade)
    assert.equal(result.impacts, 0)
    assert.ok(result.landing > 0 && result.landing <= 240)
  })

test('the same leg flies the same way twice', () => {
  const leg = { from: 'pickup-logan-pass', to: 'hidden-lake-overlook', rules: 1 }
  assert.deepEqual(fly(leg), fly(leg))
})

test('the landing controller stays finite exactly over the pad while still moving', () => {
  const ground = loadGround()
  const site = siteById('drop-reynolds-creek')
  const flight = new Flight(ground, {
    x: site.x,
    z: site.z,
    y: ground.height(site.x, site.z) + 20,
    vx: 1.5,
    rotor: 1,
  })
  const controls = landing(flight, site, { speed: 0, from: 0 })
  for (const key of ['pitch', 'bank', 'yaw', 'lift']) assert.ok(Number.isFinite(controls[key]), key)
  assert.ok(!('firm' in fly({ from: 'pickup-logan-pass', to: 'hidden-lake-overlook' })))
})

for (const handling of ['assisted', 'standard', 'expert'])
  test(`the test pilot lands at Rising Wolf at B or better under flight rules 2 on ${handling}`, (t) => {
    const result = fly({ from: 'pickup-rising-wolf', to: 'drop-rising-wolf', rules: 2, handling })
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.event, 'arrival')
    assert.ok(['S', 'A', 'B'].includes(result.grade), result.grade)
    assert.equal(result.impacts, 0)
  })
