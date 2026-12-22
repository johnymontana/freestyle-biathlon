import assert from 'node:assert/strict'
import test from 'node:test'
import { loadGround } from '../scripts/flight/pilot.mjs'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { siteById } from '../src/flight-sites.js'
import { shudder } from '../src/flight-strikes.js'
import { Touchdown } from '../src/touchdown.js'

const DEG = Math.PI / 180
const ground = loadGround(2)
const site = siteById('drop-many-glacier')

// Just over the snow, `along` metres ahead of a pad's centre, about to touch with `pose`.
function over(pose = {}, { at = site, along = 0, options = { model: rules2 }, on = ground } = {}) {
  const s = Math.sin(at.heading),
    c = Math.cos(at.heading)
  const start = { x: at.x + along * s, z: at.z - along * c, y: 0, heading: at.heading, rotor: 1, ...pose }
  start.y = on.height(start.x, start.z) + 5
  const foot = on.footprint(start)
  start.y -= Math.min(foot.skidGap, foot.mainGap, foot.tailGap, foot.bellyGap) - 0.01
  const flight = new Flight(on, start, options)
  return { flight, contact: new Touchdown(flight) }
}
function run(contact, seconds, controls = {}, each) {
  const events = []
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const event = contact.update(1 / 60, controls)
    if (event) events.push(event)
    each?.(i / 60)
  }
  return events
}
const types = (events) => events.map((e) => e.type)

test('2.5 m/s down in the ring is firm, then an arrival no better than C (#351)', () => {
  const { flight, contact } = over({ vy: -2.5 })
  let top = 0
  const from = { x: flight.x, z: flight.z }
  const events = run(contact, 3, {}, () => (top = Math.max(top, contact.reading.skidGap)))
  assert.deepEqual(types(events), ['firm', 'arrival'])
  assert.equal(events[0].reason, 'Hard landing')
  const arrival = events[1]
  assert.deepEqual([arrival.grade, arrival.tip, arrival.firm], ['C', 'Hard landing', true])
  assert.ok(arrival.points < 50)
  // One bounce of 0.3 m, and it stays where it came down.
  assert.ok(top > 0.25 && top <= 0.3 + 1e-6, String(top))
  assert.ok(Math.hypot(flight.x - from.x, flight.z - from.z) < 0.1)
  assert.ok(contact.parked && contact.reading.supported)
  assert.deepEqual([flight.firm, flight.strikes, flight.burst], [1, 0, 0])
})

test('the limits of firm: 3.5 m/s down, over 4 m/s across or over 12° of tilt is a strike', () => {
  const first = (pose) => run(over(pose).contact, 0.2)[0]
  assert.equal(first({ vy: -3.5 }).type, 'impact')
  assert.equal(first({ vy: -0.5, vx: 3.8 }).type, 'firm')
  assert.equal(first({ vy: -0.5, vx: 4.5 }).type, 'impact')
  assert.equal(first({ vy: -2, bank: 11 * DEG }).type, 'firm')
  assert.equal(first({ vy: -2, bank: 14 * DEG }).type, 'impact')
  // Inside the limits it is neither.
  assert.deepEqual(types(run(over({ vy: -1 }).contact, 2)), ['arrival'])
})

test('a rotor contact at any speed is a strike', () => {
  const { contact, flight } = over({ vy: -0.2, pitch: 24 * DEG })
  // One step onto the snow at the attitude, before the stick's release levels it.
  const before = flight.pose()
  flight.y -= 0.02
  const event = contact.step(before, 1 / 60)
  assert.equal(event.type, 'impact')
  assert.match(event.reason, /rotor strike/)
})

test('a firm slide that stops outside the ring parks with no arrival', () => {
  const ring = ground.ring(site)
  const v = 3.9
  const { contact, flight } = over(
    { vy: -0.5, vx: v * Math.sin(site.heading), vz: -v * Math.cos(site.heading) },
    { along: ring - 2.2 },
  )
  const events = run(contact, 4)
  assert.deepEqual(types(events), ['firm', 'parked'])
  assert.equal(flight.speed, 0)
  assert.ok(contact.parked && contact.reading.site !== site)
  // The skid's friction is 4 m/s² once it is down, so it slides under 4 m.
  assert.ok(contact.reading.distance < ring + 2)
})

test('the toe-in bar and a slope taken the wrong way round forgive nothing', () => {
  const wolf = siteById('drop-rising-wolf')
  const [toes] = run(over({ vy: -2.5 }, { at: wolf, along: -2.9 }).contact, 0.3)
  assert.equal(toes.type, 'impact')
  const piegan = siteById('drop-piegan-shoulder')
  const [tail] = run(over({ vy: -2.5, heading: piegan.heading + Math.PI / 2 }, { at: piegan }).contact, 0.3)
  assert.deepEqual([tail.type, tail.reason], ['impact', 'Uphill skid first'])
  const [across] = run(over({ vy: -2.5 }, { at: piegan }).contact, 0.3)
  assert.equal(across.type, 'firm')
})

test('a strike holds the aircraft, whitens the view, places it back and ignores the pilot for 1.6 s', () => {
  const { contact, flight } = over({ vy: -4 })
  const pilot = { lift: 1, pitch: 1, yaw: 1 }
  const times = [],
    fades = []
  let clock = 0,
    impact
  for (let i = 0; i < 180; i++) {
    const event = contact.update(1 / 60, pilot)
    if (event) times.push([event.type, clock])
    if (event?.type === 'impact') {
      impact = event
      clock = 0
    }
    clock += 1 / 60
    if (event?.type === 'recovered') break
    const held = { ...flight.pose() }
    if (!impact) continue
    fades.push(flight.fade)
    assert.deepEqual([held.vx, held.vy, held.vz, held.yawRate], [0, 0, 0, 0])
    const at = times.some(([type]) => type === 'back') ? impact.recovery : impact.first.pose
    assert.ok(Math.abs(held.y - at.y) < 1e-9 && Math.abs(held.x - at.x) < 1e-9)
    if (clock < 0.45) assert.equal(flight.fade, 0)
    if (clock > 0.85 && clock < 0.9) assert.equal(flight.fade, 1)
  }
  assert.deepEqual(
    times.map(([type]) => type),
    ['impact', 'back', 'recovered'],
  )
  assert.ok(Math.abs(times[1][1] - 0.9) < 0.05 && Math.abs(times[2][1] - 1.6) < 0.05, JSON.stringify(times))
  assert.equal(impact.reason, 'Ease descent')
  // One flash: up once and down once.
  const turns = fades.filter(
    (f, i) => i > 1 && Math.sign(f - fades[i - 1]) * Math.sign(fades[i - 1] - fades[i - 2]) < 0,
  )
  assert.ok(turns.length <= 1)
  assert.deepEqual([flight.fade, flight.burst, flight.strikes], [0, 0, 1])
  // Then the controls are live again.
  run(contact, 0.5, { lift: 1 })
  assert.ok(flight.vy > 1)
})

test('the back banner names the reason', () => {
  const events = run(over({ vy: -4 }).contact, 2)
  assert.deepEqual(
    events.map((e) => e.banner),
    ['Strike · Ease descent', 'Strike · Ease descent · back on approach', undefined],
  )
})

test('the cabin shudders for 0.4 s and not at all with reduced motion, whose fade is slower', () => {
  const look = (reduceMotion) => {
    const { contact, flight } = over({ vy: -4 })
    flight.reduceMotion = reduceMotion
    let shake = 0,
      late = 0,
      steepest = 0,
      last = 0
    run(contact, 1.55, {}, (t) => {
      const now = Math.abs(shudder(flight))
      shake = Math.max(shake, now)
      if (t > 0.5) late = Math.max(late, now)
      steepest = Math.max(steepest, Math.abs(flight.fade - last) * 60)
      last = flight.fade
    })
    return { shake, late, steepest }
  }
  const plain = look(false)
  assert.ok(plain.shake > 0.5 * DEG && plain.late === 0)
  const calm = look(true)
  assert.equal(calm.shake, 0)
  // A full fade takes at least half a second.
  assert.ok(calm.steepest <= 2, String(calm.steepest))
})

test('after a strike the next landing on that approach is never better than A', () => {
  const land = (struck) => {
    const { contact, flight } = over({ vy: -0.05 })
    flight.struck = struck
    return run(contact, 2).find((e) => e.type === 'arrival')
  }
  assert.equal(land(false).grade, 'S')
  const after = land(true)
  assert.ok(after.points <= 85)
  assert.deepEqual([after.grade, after.tip], ['A', 'Steady the approach'])
  // An arrival starts a new leg.
  const { contact, flight } = over({ vy: -2.5 })
  flight.struck = true
  flight.leg.strikes = 2
  run(contact, 3)
  assert.equal(flight.struck, false)
  assert.deepEqual(flight.leg, { strikes: 0, firm: 0 })
  assert.equal(flight.firm, 1)
})

test('rules 1 keeps its one-step recovery for the same contact', () => {
  const on = loadGround(1)
  const { contact, flight } = over({ vy: -2.5 }, { options: {}, on })
  const [event, ...rest] = run(contact, 0.5)
  assert.equal(event.type, 'impact')
  assert.deepEqual(Object.keys(event), ['type', 'reason', 'first', 'recovery'])
  assert.equal(rest.length, 0)
  assert.ok(flight.height > 20 && !('strikes' in flight) && contact.stage === undefined)
})

test('hopping off a hard landing keeps the cap until the skids leave the ring', () => {
  const again = (away) => {
    const { contact, flight } = over({ vy: -2.5 })
    assert.deepEqual(types(run(contact, 0.6)), ['firm'])
    run(contact, 0.3, { lift: 1 })
    assert.equal(contact.stage, null)
    assert.ok(flight.height > 0.05 && flight.hard)
    const { x, z } = flight
    if (away) {
      // Clear of the ring and back.
      Object.assign(flight, { x: x + ground.ring(site) + 3, y: flight.y + 20, vx: 0, vz: 0, vy: 0 })
      run(contact, 0.1)
      assert.equal(flight.hard, false)
    }
    Object.assign(flight, { x, z, y: ground.height(x, z) + 0.02, vx: 0, vz: 0, vy: -0.3 })
    return { arrival: run(contact, 3).find((e) => e.type === 'arrival'), flight }
  }
  const hop = again(false)
  assert.deepEqual([hop.arrival.grade, hop.arrival.tip], ['C', 'Hard landing'])
  assert.equal(hop.flight.hard, false)
  assert.notEqual(again(true).arrival.grade, 'C')
})

test('a slope pivot after a hard landing is still capped', () => {
  const { contact, flight } = over({ vy: -0.3 }, { at: siteById('drop-piegan-shoulder') })
  flight.hard = true
  const arrival = run(contact, 6, { lift: -0.25 }).find((e) => e.type === 'arrival')
  assert.ok(arrival.first.roll !== undefined)
  assert.equal(arrival.grade, 'C')
})
