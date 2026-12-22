import assert from 'node:assert/strict'
import test from 'node:test'
import { flightGround } from '../src/flight-ground.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { dropFor, pickupFor, siteById } from '../src/flight-sites.js'
import { Touchdown, landingGrade, landingLimits } from '../src/touchdown.js'
import { grid } from './grid.js'

const ground = flightGround(grid)
const overlook = dropFor('logan-pass')
const { x, z } = overlook
const y = ground.height(x, z)
const degree = Math.PI / 180
const near = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b)

function minimumGap({ skidGap, mainGap, tailGap, bellyGap }) {
  return Math.min(skidGap, mainGap, tailGap, bellyGap)
}

function start(pose, surface = ground) {
  return new Touchdown(new Flight(surface, { x, y, z, rotor: 1, ...pose }))
}

// End the motion step with the lowest part of the aircraft just touching,
// without changing the velocity or attitude being tested.
function touch(pose, surface = ground, target) {
  const point = { x, y, z, vy: -0.3, ...pose }
  point.y -= minimumGap(surface.footprint(point))
  const contact = start({ ...point, y: point.y + 0.01 }, surface)
  contact.flight.target = target
  const before = contact.flight.pose()
  contact.flight.y = point.y - 1e-11
  const event = contact.step(before, 0.01)
  return { contact, event }
}

function fly(contact, seconds, controls = {}, hz = 60) {
  const events = []
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    const event = contact.update(1 / hz, controls)
    if (event) events.push(event)
  }
  return events
}

function noGrade(event) {
  assert.ok(!('courses' in event) && !('grade' in event) && !('points' in event))
}

test('exact drift, descent, pitch and bank limits qualify and need a whole second of support', () => {
  assert.deepEqual(landingLimits, { radius: 12, speed: 2, descent: 1.5, tilt: 8 * degree, settle: 1 })
  for (const sign of [-1, 1]) {
    const { contact, event } = touch({
      vx: 1.2,
      vz: 1.6,
      vy: -1.5,
      pitch: sign * 8 * degree,
      bank: -sign * 8 * degree,
    })
    assert.equal(event, undefined)
    assert.equal(contact.first.correction, null)
    assert.equal(contact.first.speed, 2)
    assert.equal(contact.first.descent, 1.5)
    assert.ok(!contact.first.supported && contact.reading.supported)
    assert.ok(contact.reading.skids.every((p) => Math.abs(p.gap) < 1e-8))
    assert.equal(contact.flight.speed, 0)
    assert.equal(contact.flight.vy, 0)
    assert.deepEqual(fly(contact, 0.99, {}, 100), [])
    near(contact.progress, 0.99)
    assert.ok(!contact.parked)
    const result = contact.update(0.01, {})
    assert.equal(result.type, 'arrival')
    assert.equal(result.points, 40)
    assert.equal(result.grade, 'C')
    assert.ok(contact.parked)
    assert.equal(contact.progress, 1)
  }
})

test('just over each limit produces the instrument correction before clamping, never a grade', () => {
  for (const [pose, key, reason] of [
    [{ vx: 2.00001 }, 'speed', 'Slow down'],
    [{ vx: 1.2, vz: 1.60001 }, 'speed', 'Slow down'],
    [{ vz: 2.00001 }, 'speed', 'Slow down'],
    [{ vy: -1.50001 }, 'descent', 'Ease descent'],
    [{ pitch: 8.00001 * degree }, 'pitch', 'Lower nose'],
    [{ pitch: -8.00001 * degree }, 'pitch', 'Raise nose'],
    [{ bank: 8.00001 * degree }, 'bank', 'Raise right side'],
    [{ bank: -8.00001 * degree }, 'bank', 'Raise left side'],
  ]) {
    const { contact, event } = touch(pose)
    assert.equal(event.type, 'impact')
    assert.equal(event.first.reasons[key], reason)
    assert.equal(event.first.correction, reason)
    assert.equal(event.reason, reason)
    noGrade(event)
    assert.ok(!contact.parked && !contact.first && contact.progress === 0)
    assert.ok(contact.reading.skidGap > 20)
    assert.deepEqual(fly(contact, 1.5), [])
  }
})

test('the outer skid at the inclusive edge follows heading, not the midpoint', () => {
  for (const [heading, edge] of [
    [0, Math.sqrt(12 ** 2 - 1.5 ** 2) - 1],
    [Math.PI / 2, Math.sqrt(12 ** 2 - 1) - 1.5],
  ]) {
    const { contact } = touch({ heading, x: x + edge })
    near(contact.first.edge, 0)
    assert.equal(contact.first.site, overlook)
    assert.equal(fly(contact, 1)[0].type, 'arrival')
    const miss = touch({ heading, x: x + edge + 0.00001 })
    assert.equal(miss.event.type, 'parked')
    assert.ok(miss.event.first.edge < 0 && miss.event.first.distance < 12)
    assert.equal(miss.event.first.reasons.position, heading ? 'Move back' : 'Move left')
    noGrade(miss.event)
  }
})

test('a step ending inside cannot rescue a slide or a fast first touch, and taxiing never earns a landing', () => {
  const edge = x + Math.sqrt(12 ** 2 - 1.5 ** 2) - 1
  const contact = start({ x: edge + 0.005, y: y + 0.002, vx: -1, vy: -1 })
  const before = contact.flight.pose()
  Object.assign(contact.flight, { x: edge - 0.005, y: y - 0.008 })
  const miss = contact.step(before, 0.01)
  assert.equal(miss.type, 'parked')
  near(miss.first.pose.x, edge + 0.003)
  noGrade(miss)
  assert.deepEqual(fly(contact, 2, { bank: -1, lift: -1 }), [])
  near(contact.flight.x, edge + 0.003)

  const fast = start({ y: y + 0.002, vx: 2.02, vy: -1 })
  const previous = fast.flight.pose()
  Object.assign(fast.flight, { y: y - 0.008, vx: 1.98 })
  const strike = fast.step(previous, 0.01)
  assert.equal(strike.reason, 'Slow down')
  near(strike.first.speed, 2.012)
})

test('arrival follows the real drop despite another destination and uses the first-contact 80 A example', () => {
  const { contact } = touch({ x: x + 2.4, vx: 0.4, vy: -0.3 }, ground, dropFor('rising-wolf'))
  const result = fly(contact, 1)[0]
  assert.equal(result.type, 'arrival')
  assert.equal(result.site, overlook)
  assert.deepEqual(result.courses, ['logan-pass', 'hidden-lake'])
  assert.equal(contact.flight.target, dropFor('rising-wolf'))
  near(result.precision, 32)
  near(result.loss, 8)
  assert.equal(result.drift, 24)
  assert.equal(result.softness, 24)
  assert.equal(result.points, 80)
  assert.equal(result.grade, 'A')
  assert.equal(result.tip, 'Land closer to the centre')
  assert.deepEqual(fly(contact, 2), [])
  assert.deepEqual(fly(start(contact.flight.pose()), 2), [])
})

test('grade clamps components, rounds once, distinguishes every boundary and names the largest loss', () => {
  for (const [points, grade] of [
    [100, 'S'],
    [90, 'S'],
    [89, 'A'],
    [75, 'A'],
    [74, 'B'],
    [50, 'B'],
    [49, 'C'],
  ]) {
    const result = landingGrade({
      distance: 0,
      speed: Math.min(2, (100 - points) / 15),
      descent: Math.max(0, (70 - points) / 20),
    })
    assert.equal(result.points, points)
    assert.equal(result.grade, grade)
  }
  assert.equal(landingGrade({ distance: 0.12, speed: 0.4 / 15, descent: 0.02 }).points, 99)
  assert.equal(landingGrade({ distance: 20, speed: 3, descent: 4 }).points, 0)
  assert.equal(landingGrade({ distance: -1, speed: -1, descent: -1 }).points, 100)
  assert.equal(landingGrade({ distance: 0, speed: 0.6, descent: 0.3 }).tip, 'Slow down')
  assert.equal(landingGrade({ distance: 0, speed: 0.1, descent: 0.6 }).tip, 'Ease descent')
})

test('lift interrupts settling, hover cannot score, and only a fresh approach can repeat an award at 30/60/120 Hz', () => {
  for (const hz of [30, 60, 120]) {
    const { contact } = touch({})
    assert.deepEqual(fly(contact, 0.5, {}, hz), [])
    near(contact.progress, 0.5)
    fly(contact, 0.1, { lift: 1 }, hz)
    assert.equal(contact.progress, 0)
    assert.ok(!contact.first && !contact.parked && contact.reading.skidGap > 0)
    fly(contact, 0.1, { lift: -1 }, hz)
    assert.deepEqual(fly(contact, 1.5, {}, hz), [])
    assert.ok(contact.reading.skidGap > 0)
    fly(contact, 0.1, { lift: -1 }, hz)
    const first = fly(contact, 2, {}, hz)
    assert.equal(first.length, 1)
    assert.equal(first[0].type, 'arrival')

    fly(contact, 0.1, { lift: 1 }, hz)
    fly(contact, 0.2, { lift: -1 }, hz)
    const bounce = fly(contact, 2, {}, hz)
    assert.equal(bounce.length, 1)
    assert.equal(bounce[0].type, 'parked')
    noGrade(bounce[0])
    fly(contact, 0.1, { lift: 1 }, hz)
    // Rejoin a second inbound leg with the aircraft fully outside the site.
    contact.flight.restore({ x: x + 14, y: y + 4, z, vx: -1.8, vy: -0.9, rotor: 1 })
    const retry = fly(contact, 8, {}, hz)
    assert.equal(retry.length, 1)
    assert.equal(retry[0].type, 'arrival')
    assert.equal(retry[0].site, overlook)
  }
})

test('both full skid segments must leave a drop before another grade can be earned', () => {
  for (const hz of [30, 60, 120]) {
    for (const [offset, type] of [
      [12.96, 'parked'],
      [13, 'parked'],
      [13.01, 'arrival'],
    ]) {
      const contact = start({})
      fly(contact, 0.25, { lift: 1 }, hz)
      // At 12.96 m the two ends of the inner skid are out, but its middle still crosses the ring.
      contact.flight.restore({ x: x + offset, y: y + 4, z, rotor: 1 })
      fly(contact, 0.1, {}, hz)
      assert.ok(contact.reading.skids.every((p) => Math.hypot(p.x - x, p.z - z) > landingLimits.radius))
      contact.flight.restore({ x, y: y + 0.15, z, vy: -0.4, rotor: 1 })
      const events = fly(contact, 2, {}, hz)
      assert.equal(events.length, 1)
      assert.equal(events[0].type, type)
      if (type === 'parked') noGrade(events[0])
    }
  }
})

test('losing either skid during settling clears the timer and cancels the attempt', () => {
  const { contact } = touch({})
  fly(contact, 0.5)
  near(contact.progress, 0.5)
  contact.flight.y += 0.2
  assert.deepEqual(fly(contact, 1.5), [])
  assert.ok(!contact.parked && !contact.first && !contact.reading.supported)
  assert.equal(contact.progress, 0)
})

test('clear off-site ground, pickups and West Glacier allow gentle stops and another takeoff without a grade', () => {
  for (const point of [
    { x: 45860, z: 36780 },
    { x: 73655, z: 48605 },
    pickupFor('logan-pass'),
    siteById('west-glacier'),
  ]) {
    const { contact, event } = touch({ x: point.x, z: point.z })
    assert.equal(event.type, 'parked')
    assert.ok(contact.parked && contact.reading.supported)
    noGrade(event)
    assert.deepEqual(fly(contact, 1.5), [])
    assert.deepEqual(fly(contact, 0.5, { lift: 1 }), [])
    assert.ok(!contact.parked && contact.reading.skidGap > 0)
  }
  for (const point of [overlook, pickupFor('logan-pass'), siteById('west-glacier')]) {
    const contact = start({ x: point.x, z: point.z, y: ground.height(point.x, point.z), rotor: 0 })
    assert.deepEqual(fly(contact, 4, { lift: 1 }), [])
    assert.ok(!contact.parked && contact.reading.skidGap > 0)
  }
})

test('lifting and tilting together clears the departing skid without repeated parking events', () => {
  for (const hz of [30, 60, 120]) {
    const contact = start({})
    assert.deepEqual(fly(contact, 1, { lift: 1, pitch: 1, bank: 1 }, hz), [])
    assert.ok(contact.reading.skidGap > 3 && !contact.parked)
  }
})

function patch() {
  return { x: 0, z: 0, w: 20, h: 20, step: 10, land: new Uint8Array(400), heights: new Float64Array(400) }
}

test('pitch and bank limits follow the support plane after yaw on tilted ground', () => {
  const tile = patch()
  for (let i = 0; i < 400; i++) tile.heights[i] = (i % 20) * 10 * Math.tan(degree)
  const slope = flightGround([tile])
  for (const [heading, key, sign] of [
    [0, 'bank', -1],
    [Math.PI / 2, 'pitch', 1],
  ]) {
    const pose = { x: 105, z: 105, heading, [key]: sign * 9 * degree }
    const valid = touch(pose, slope)
    assert.equal(valid.event.type, 'parked')
    near(valid.event.first[key], sign * 8 * degree)
    near(valid.contact.flight[key], sign * degree)
    assert.ok(valid.contact.reading.supported)
    const invalid = touch({ ...pose, [key]: sign * 9.0001 * degree }, slope)
    assert.equal(invalid.event.type, 'impact')
    assert.ok(invalid.event.first.reasons[key])
  }
})

test('water, canopy, steep terrain and rotor strikes cannot park or award a run', () => {
  for (const [x, z, reason] of [
    [42940, 34140, 'water'],
    [45100, 35820, 'forest'],
    [49540, 33340, 'slope'],
  ]) {
    const { event, contact } = touch({ x, z })
    assert.equal(event.type, 'impact')
    assert.equal(event.first.blocked, reason)
    assert.ok(event.reason.includes(reason))
    assert.ok(contact.reading.skidGap > 20)
    noGrade(event)
  }
  const tile = patch()
  tile.land[11 * 20 + 10] = 1
  const trees = flightGround([tile])
  for (const [z, heading, reason] of [
    [104, 0, 'Tail rotor strike'],
    [105, Math.PI / 2, 'Main rotor strike'],
  ]) {
    const { event } = touch({ x: 105, z, heading }, trees)
    assert.equal(event.type, 'impact')
    assert.equal(event.reason, reason)
    assert.ok(event.first.skidGap > 0)
    noGrade(event)
  }
})

test('recover stationary at the last clear position, or at the verified local fix if braking room is blocked', () => {
  for (const blocked of [false, true]) {
    const surface = {
      ...ground,
      footprint(pose) {
        const foot = ground.footprint(pose)
        if (blocked && pose.z === z - 32) foot.mainGap = -1
        return foot
      },
    }
    const contact = start({ y: y + 80 }, surface)
    contact.flight.target = dropFor('rising-wolf')
    contact.update(0.01, {})
    const recent = contact.flight.pose()
    contact.flight.restore({ x, y: y + 0.01, z, vy: -3, rotor: 1 })
    const event = contact.update(0.01, {})
    assert.equal(event.type, 'impact')
    assert.equal(event.reason, 'Ease descent')
    noGrade(event)
    const fix = blocked ? ground.approach(overlook) : recent
    for (const k of ['x', 'y', 'z', 'heading']) near(event.recovery[k], fix[k])
    assert.equal(contact.flight.target, dropFor('rising-wolf'))
    assert.equal(contact.flight.speed, 0)
    assert.equal(contact.flight.vy, 0)
    assert.ok(contact.reading.skidGap > 40 && contact.reading.tailGap > 40 && contact.reading.mainGap > 40)
    assert.deepEqual(fly(contact, 1), [])
  }
})

test('a remote rotor strike recovers above the impact with clearance over the ridge ahead', () => {
  for (const hz of [30, 60, 120]) {
    const contact = start({ x: 73540, y: 2087, z: 13740, heading: 0, rotor: 1 })
    let event
    for (let i = 0; i < 10 * hz && !event; i++) event = contact.update(1 / hz, { lift: -1 })
    assert.equal(event?.type, 'impact')
    assert.equal(event.reason, 'Main rotor strike')
    noGrade(event)
    const { pose } = event.first
    const fix = contact.flight.pose()
    assert.deepEqual(fix, event.recovery)
    assert.equal(fix.x, pose.x)
    assert.equal(fix.z, pose.z)
    assert.equal(fix.heading, 0)
    assert.ok(fix.y > pose.y + 100)
    assert.equal(contact.flight.speed, 0)
    assert.equal(fix.vy, 0)
    for (let d = 0; d <= 60; d += 4) {
      const foot = ground.footprint({ ...fix, z: fix.z - d })
      assert.ok(minimumGap(foot) >= 20)
    }
    assert.deepEqual(fly(contact, 1, {}, hz), [])
  }
})

test('under flight rules 2 an impact recovery starts with a fresh transient and no stale air', () => {
  const flight = new Flight(ground, { x: 73540, y: 2087, z: 13740, heading: 0, rotor: 1 }, { model: rules2 })
  flight.objective = 'rising-wolf'
  const contact = new Touchdown(flight)
  let event
  for (let i = 0; i < 600 && !event; i++) {
    event = contact.update(1 / 60, { lift: -1 })
    if (!event) Object.assign(flight, { topping: 5, spent: true })
  }
  assert.equal(event?.type, 'impact')
  // The recovery fix follows 0.9 s into the strike's sequence (#351).
  event = undefined
  for (let i = 0; i < 60 && !event; i++) event = contact.update(1 / 60, { lift: -1 })
  assert.equal(event?.type, 'back')
  assert.deepEqual([flight.topping, flight.spent, flight.airspeed, flight.wind], [0, false, 0, null])
})
