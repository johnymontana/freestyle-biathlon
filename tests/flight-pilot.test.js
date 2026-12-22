import test from 'node:test'
import assert from 'node:assert/strict'
import { climbOut, fly, gradeOf, landing, loadGround, onApproach } from '../scripts/flight/pilot.mjs'
import { Autopilot } from '../src/autopilot.js'
import { createAir } from '../src/flight-air.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { planRoute } from '../src/flight-route.js'
import { siteById, sites } from '../src/flight-sites.js'
import { Touchdown } from '../src/touchdown.js'

// Each leg starts in the air 400 m short of its ring, so the autopilot flies only the
// approach to its hover before the landing; pnpm flight:report flies every leg from the base.
const OUT = 400
const legs = [
  ['hidden-lake-overlook', 1],
  ['drop-piegan-shoulder', 8],
  ['drop-rising-wolf', 13],
]
const leg = (to, rules = 1, handling = 'standard') => ({ to, rules, handling, pose: onApproach(to, OUT) })
const flown = new Map()

for (const [to, grade] of legs)
  test(`the test pilot lands at the grade ${grade} drop at B or better under flight rules 1`, (t) => {
    assert.equal(gradeOf(to), grade)
    const result = fly(leg(to))
    flown.set(to, result)
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.event, 'arrival')
    assert.ok(['S', 'A', 'B'].includes(result.grade), result.grade)
    assert.equal(result.impacts, 0)
    assert.ok(result.landing > 0 && result.landing <= 240)
  })

test('the same leg flies the same way twice', () => {
  const first = flown.get('hidden-lake-overlook') ?? fly(leg('hidden-lake-overlook'))
  assert.deepEqual(fly(leg('hidden-lake-overlook')), first)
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
  const result = flown.get('hidden-lake-overlook') ?? fly(leg('hidden-lake-overlook'))
  assert.ok(!('firm' in result))
})

for (const handling of ['assisted', 'standard', 'expert'])
  test(`the test pilot lands at Rising Wolf at B or better under flight rules 2 on ${handling}`, (t) => {
    const result = fly(leg('drop-rising-wolf', 2, handling))
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.event, 'arrival')
    assert.ok(['S', 'A', 'B'].includes(result.grade), result.grade)
    assert.equal(result.impacts, 0)
  })

// The towering take-off (#346): out of each timber clearing with the heaviest group aboard, in the
// real wind, without touching the trees.
for (const id of ['pickup-numa-woods', 'pickup-bowman-lake', 'pickup-lake-mcdonald', 'drop-numa-woods'])
  test(`the autopilot climbs out of the clearing at ${id} before it tilts away under flight rules 2`, () => {
    for (const handling of ['assisted', 'standard', 'expert']) {
      const ground = loadGround(2, handling)
      const from = siteById(id),
        to = siteById('drop-rising-wolf')
      const { x, z, heading } = from
      const options = { model: rules2, handling, air: createAir(ground, { handling }) }
      const flight = new Flight(ground, { x, z, y: ground.height(x, z), heading }, options)
      flight.objective = to.courses[0]
      const contact = new Touchdown(flight)
      const autopilot = new Autopilot(flight)
      autopilot.engage(to)
      let drift = 0
      for (let i = 0; i < 60 * 60 && Math.hypot(flight.x - x, flight.z - z) < 300; i++) {
        const event = contact.update(1 / 60, autopilot.frame(1 / 60))
        assert.notEqual(event?.type, 'impact', handling + ' ' + event?.reason)
        if (autopilot.state === 'takeoff') drift = Math.max(drift, Math.hypot(flight.x - x, flight.z - z))
      }
      assert.ok(Math.hypot(flight.x - x, flight.z - z) >= 300, handling)
      assert.ok(drift < 12, handling + ' drifted ' + drift)
    }
  })

// The player may pick any drop from any site, not only the next one. Every site toward Rising Wolf,
// whose group is the heaviest, on Standard and Expert, and toward another drop with the Handling
// level taking turns; pnpm flight:report climbs out toward all of them.
const drops = sites.filter((site) => site.role === 'drop' && site.id !== 'drop-rising-wolf')
const climbs = sites.flatMap((from, i) => {
  const others = drops.filter((to) => to !== from)
  const wolf = from.id === 'drop-rising-wolf' ? [] : [['drop-rising-wolf', ['standard', 'expert']]]
  return [...wolf, [others[i % others.length].id, [['assisted', 'standard', 'expert'][i % 3]]]].map(
    ([to, levels]) => [from.id, to, levels],
  )
})
// These struck before the autopilot held over every pad.
climbs.push(['drop-garden-wall', 'drop-two-medicine', ['expert']])
climbs.push(['drop-garden-wall', 'drop-piegan-shoulder', ['expert']])

test('the autopilot climbs out from any site toward any drop without a strike under flight rules 2', (t) => {
  let least = Infinity,
    longest = 0,
    flown = 0
  for (const [from, to, levels] of climbs) {
    let route
    const plan = (...args) => (route ??= planRoute(...args))
    for (const handling of levels) {
      const leg = `${from} to ${to} on ${handling}`
      const r = climbOut({ from, to, handling, plan, up: 120 })
      assert.equal(r.strike, null, leg)
      assert.ok(r.clear, leg + ' never climbed clear')
      assert.ok(r.drift < 12, leg + ' drifted ' + r.drift)
      assert.ok(r.clearance > 5, leg + ' cleared the obstacles by ' + r.clearance)
      assert.ok(r.hold < 30, leg + ' held for ' + r.hold)
      least = Math.min(least, r.clearance)
      longest = Math.max(longest, r.hold)
      flown++
    }
  }
  t.diagnostic(
    `${flown} climb-outs, least clearance ${least.toFixed(1)} m, longest hold ${longest.toFixed(1)} s`,
  )
})

// Slope landings (#347): Piegan Shoulder and Iceberg Lake, in the strongest wind, at B or better on
// every handling, the second runner coming down gently where the slope landing applies.
for (const [to, name] of [
  ['drop-piegan-shoulder', 'Piegan Shoulder'],
  ['drop-iceberg-lake', 'Iceberg Lake'],
])
  for (const handling of ['assisted', 'standard', 'expert'])
    test(`the test pilot lands on the ${name} slope at B or better under flight rules 2 on ${handling}`, (t) => {
      const result = fly(leg(to, 2, handling))
      t.diagnostic(JSON.stringify(result))
      assert.equal(result.event, 'arrival')
      assert.ok(['S', 'A', 'B'].includes(result.grade), result.grade)
      assert.equal(result.impacts, 0)
      if (handling === 'assisted') assert.equal(result.roll, null)
      else assert.ok(result.roll > 0 && !result.firm, String(result.roll))
    })

// The toe-in (#348) on Standard over several gust phases; pnpm flight:report flies ten.
test('the test pilot toes in at Rising Wolf on Standard whatever the gust phase', (t) => {
  for (const t0 of [0, 3.1, 6.2, 9.3]) {
    const result = fly({ ...leg('drop-rising-wolf', 2), t0 })
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.event, 'arrival', String(t0))
    assert.equal(result.toeIn, true)
    assert.equal(result.impacts, 0)
  }
  assert.equal(fly(leg('drop-rising-wolf', 2, 'assisted')).toeIn, false)
})

// Flight rules 2 in the real air from 1.5 km out, so the weathervane, coordinated turns and
// turbulence act on the autopilot (#343–#345).
test('under flight rules 2 the autopilot and pilot land at Garden Wall on Expert without settling or over torque', (t) => {
  const result = fly({
    to: 'drop-garden-wall',
    rules: 2,
    handling: 'expert',
    pose: onApproach('drop-garden-wall', 1500),
  })
  t.diagnostic(JSON.stringify(result))
  assert.equal(result.event, 'arrival')
  assert.ok(['S', 'A', 'B'].includes(result.grade), result.grade)
  assert.equal(result.impacts, 0)
  assert.equal(result.settles + result.clamps + result.torque, 0)
})
