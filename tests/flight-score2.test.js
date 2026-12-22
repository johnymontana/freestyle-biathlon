import assert from 'node:assert/strict'
import test from 'node:test'
import { loadGround } from '../scripts/flight/pilot.mjs'
import { gradeFor } from '../src/flight-grades.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { approachOf, debrief, leastOff, score2, shares } from '../src/flight-score2.js'
import { siteById, sites } from '../src/flight-sites.js'
import { Touchdown, landingGrade } from '../src/touchdown.js'

const DEG = Math.PI / 180
const ground = loadGround(2)
const site = siteById('drop-many-glacier')
const FROM = 1
// A steady wind over the pad, so the nose has something exact to turn into.
const steady = {
  sample: () => null,
  surface: () => ({ speed: 5, from: FROM, wx: 0, wz: 0 }),
  drift: () => ({}),
}

// A flight about to touch down at the centre of a pad, still, soft and into the wind.
function arriving({ at = site, heading = FROM, handling = 'standard', air = steady } = {}) {
  // The zones the game builds for a flight started on this Handling.
  const on = loadGround(2, handling)
  const pose = { x: at.x, z: at.z, y: on.height(at.x, at.z) + 5, heading, rotor: 1 }
  const flight = new Flight(on, pose, { model: rules2, handling, air: null })
  flight.air = air
  flight.clock = 100
  const first = {
    pose,
    nearest: at,
    zone: on.zone(at),
    distance: 0,
    ring: on.ring(at),
    speed: 0,
    descent: 0,
  }
  const judge = (extra = {}) => {
    Object.assign(first, extra)
    first.approach = approachOf(flight, first)
    return score2(shares(first), first)
  }
  return { flight, first, judge }
}
const part = (result, id) => result.parts.find((p) => p.id === id)
const sum = (result) => result.parts.reduce((n, p) => n + p.points, 0)

test('a centred, still, soft landing into the wind off a stable approach scores 100 (#350)', () => {
  const result = arriving().judge()
  assert.deepEqual([result.points, result.grade, result.tip], [100, 'S', 'Perfect landing'])
  assert.deepEqual(
    result.parts.map((p) => [p.id, p.points, p.max]),
    [
      ['precision', 30, 30],
      ['drift', 20, 20],
      ['softness', 20, 20],
      ['wind', 15, 15],
      ['stable', 15, 15],
    ],
  )
})

test('the nose 90° off the wind loses exactly 15, and within 15° nothing', () => {
  const off = (degrees) => arriving({ heading: FROM + degrees * DEG }).judge()
  assert.equal(off(15).points, 100)
  assert.equal(off(-14).points, 100)
  assert.equal(off(90).points, 85)
  assert.equal(off(-90).points, 85)
  assert.equal(off(180).points, 85)
  assert.equal(off(90).tip, 'Turn into the wind')
  assert.ok(off(50).points < 100 && off(50).points > 85)
})

test('in under 3 m/s of mean wind the 15 points go to precision', () => {
  const calm = arriving({ at: siteById('hidden-lake-overlook'), heading: FROM + Math.PI }).judge()
  assert.equal(calm.points, 100)
  assert.deepEqual([part(calm, 'precision').max, part(calm, 'wind').max], [45, 0])
  // Assisted halves the wind, so Reynolds Creek's 4 m/s falls under it; no air is calm too.
  const creek = { at: siteById('drop-reynolds-creek'), heading: FROM + Math.PI }
  assert.equal(arriving({ ...creek, handling: 'assisted' }).judge().points, 100)
  assert.equal(arriving(creek).judge().points, 85)
  assert.equal(arriving({ ...creek, air: null }).judge().points, 100)
})

test('each fault of the approach costs 5 points inside its window', () => {
  const fault = (faults, now = 100) => {
    const { flight, judge } = arriving()
    flight.clock = now
    Object.assign(flight.faults, faults)
    return judge()
  }
  for (const id of ['descent', 'speed', 'settling']) {
    assert.equal(fault({ [id]: 89 }).points, 95, id)
    assert.equal(fault({ [id]: 87 }).points, 100, id + ' is forgotten after 12 s')
  }
  assert.equal(fault({ limits: 98 }).points, 95)
  assert.equal(fault({ limits: 96 }).points, 100)
  const all = fault({ descent: 95, speed: 95, limits: 99, settling: 95 })
  assert.equal(part(all, 'stable').points, 0)
  assert.equal(all.points, 85)
  assert.equal(all.tip, 'Steady the approach')
})

test('the flight notes each fault as it happens', () => {
  const { flight } = arriving()
  const step = (state) => {
    flight.restore({ ...flight.pose(), vx: 0, vz: 0, vy: 0 })
    Object.assign(flight, state)
    flight.update(1 / 60, {})
    return Object.entries(flight.faults)
      .filter(([, at]) => at > 0)
      .map(([id]) => id)
  }
  const { x, z } = site
  const y = ground.height(x, z) + 10
  assert.deepEqual(step({ x, z, y }), [])
  assert.deepEqual(step({ x, z, y, vy: -4 }), ['descent', 'limits'])
  assert.deepEqual(step({ x, z, y: y + 30, vy: -4 }), ['limits'])
  assert.deepEqual(step({ x, z, y: y + 30, vx: 9 }), ['speed', 'limits'])
  assert.deepEqual(step({ x: x + 300, z, y: y + 500, vx: 9 }), ['limits'])
})

test('parts are whole, stay in bounds and always sum to the points', () => {
  for (let i = 0; i < 400; i++) {
    const n = (k) => ((i + 1) * k) % 1
    const { flight, judge } = arriving({ heading: 7 * n(0.618), air: i % 5 ? steady : null })
    if (i % 3 === 0) flight.faults.speed = 95
    const result = judge({ distance: 13 * n(0.754), speed: 2.1 * n(0.569), descent: 1.6 * n(0.819) })
    assert.equal(sum(result), result.points)
    assert.ok(result.points >= 0 && result.points <= 100 && Number.isInteger(result.points))
    for (const p of result.parts) assert.ok(Number.isInteger(p.points) && p.points >= 0 && p.points <= p.max)
    const band = result.points >= 90 ? 'S' : result.points >= 75 ? 'A' : result.points >= 50 ? 'B' : 'C'
    assert.equal(result.grade, band)
  }
})

test('a firm contact is capped at C with its own tip', () => {
  const result = arriving().judge({ firm: true })
  assert.deepEqual([result.grade, result.tip, result.firm], ['C', 'Hard landing', true])
  assert.equal(sum(result), result.points)
  const calm = arriving({ air: null }).judge({ firm: true })
  assert.equal(calm.grade, 'C')
})

test('every drop can still earn 100: a slope and a toe-in never ask for a nose they forbid', () => {
  for (const at of sites.filter((s) => s.role === 'drop')) {
    const zone = ground.zone(at)
    for (let d = 0; d < 360; d += 15) {
      const from = d * DEG
      const least = leastOff(zone, from)
      if (!zone.slope && zone.kind !== 'toe-in') assert.equal(least, 0)
      assert.ok(least >= 0 && least <= Math.PI / 2 + 1e-9, at.id)
    }
  }
  const wolf = ground.zone(siteById('drop-rising-wolf'))
  const { off } = gradeFor('drop-rising-wolf').wind
  assert.ok(Math.abs(leastOff(wolf, wolf.site.heading + off) - 50 * DEG) < 1e-9)
})

test('a real touchdown carries its score, and rules 1 keeps its three parts', () => {
  const pose = { x: site.x + 2, z: site.z, heading: 0, rotor: 1 }
  pose.y = ground.height(pose.x, pose.z) + 0.05
  const land = (options) => {
    const flight = new Flight(ground, pose, options)
    const contact = new Touchdown(flight)
    flight.vy = -0.4
    for (let i = 0; i < 180; i++) {
      const event = contact.update(1 / 60, {})
      if (event) return event
    }
  }
  const two = land({ model: rules2 })
  assert.equal(two.type, 'arrival')
  assert.equal(two.parts.length, 5)
  assert.equal(sum(two), two.points)
  assert.equal(two.handling, 'standard')
  const one = land()
  assert.equal(one.parts, undefined)
  const { points, grade, precision, drift, softness, loss, tip } = one
  assert.deepEqual({ points, grade, precision, drift, softness, loss, tip }, landingGrade(one.first))
})

test('the panel shows five labelled bars, one tip and the previous best', () => {
  const arrival = arriving({ heading: FROM + Math.PI, handling: 'expert' }).judge({ distance: 3 })
  const html = debrief(arrival, { best: 91, handling: 'expert', legacy: ' · Flight rules 1 best 80' })
  const labels = [...html.matchAll(/role="img" aria-label="([^"]+)"/g)].map((m) => m[1])
  assert.equal(labels.length, 5)
  assert.match(labels[0], /^Precision, \d+ of 30$/)
  assert.equal(labels[3], 'Into wind, 0 of 15')
  assert.equal(html.match(/<b>/g).length, 1)
  assert.ok(html.includes('<b>Turn into the wind</b> <span class="expert">Expert</span>'))
  assert.ok(html.includes('Previous best 91 <span class="expert">Expert</span> · Flight rules 1 best 80'))
  // A calm site says why there is no wind part, and a resumed tour shows just the best.
  const calm = arriving({ air: null }).judge()
  assert.match(debrief(calm, { best: null }), /Into wind, not scored in light wind[\s\S]*Previous best —/)
  assert.equal(debrief(undefined, { best: 88 }), '<div class="landing">Landing best · 88</div>')
})

test('switching Assisted to Expert on the way down earns no Expert badge', () => {
  for (const id of ['drop-rising-wolf', 'drop-piegan-shoulder', 'drop-many-glacier'])
    for (const [zones, before, expected] of [
      // The zone was built for the Handling the flight started with.
      ['assisted', 'assisted', 'assisted'],
      ['assisted', 'expert', 'assisted'],
      // Assisted only for a while in the air.
      ['expert', 'assisted', 'assisted'],
      ['expert', 'expert', 'expert'],
    ]) {
      if (id === 'drop-rising-wolf' && zones === 'expert') continue // the toe-in has its own tests
      const on = loadGround(2, zones)
      const at = siteById(id)
      const pose = { x: at.x, z: at.z, y: on.height(at.x, at.z) + 0.6, heading: at.heading, rotor: 1 }
      const flight = new Flight(on, pose, { model: rules2, handling: before })
      const contact = new Touchdown(flight)
      contact.update(1 / 60, {})
      flight.handling = 'expert'
      flight.vy = -0.5
      let arrival
      for (let i = 0; i < 600 && arrival?.type !== 'arrival'; i++)
        arrival =
          contact.update(1 / 60, { lift: contact.stage ? -0.25 : flight.vy < -0.5 ? 0.1 : 0 }) ?? arrival
      assert.equal(arrival?.type, 'arrival', id)
      assert.equal(arrival.handling, expected, [id, zones, before].join(' '))
    }
})
