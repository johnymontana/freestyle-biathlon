import assert from 'node:assert/strict'
import test from 'node:test'
import { Autopilot } from '../src/autopilot.js'
import { createAir, density } from '../src/flight-air.js'
import { flightGround } from '../src/flight-ground.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 as model } from '../src/flight-rules2.js'
import { dropFor, siteById, sites } from '../src/flight-sites.js'
import { planRoute } from '../src/flight-route.js'
import { Touchdown } from '../src/touchdown.js'
import { Tour } from '../src/tour-records.js'
import { grid } from './grid.js'
import { store } from './storage.js'

const ground = flightGround(grid)
const hz = 60
const base = siteById('west-glacier')
const overlook = siteById('hidden-lake-overlook')
const neutral = { pitch: 0, bank: 0, yaw: 0, lift: 0, commands: [] }

function parked(site = base) {
  const { x, z, heading } = site
  return new Touchdown(new Flight(ground, { x, z, y: ground.height(x, z), heading }))
}

// Feed the autopilot's controls through Touchdown, as the game loop does,
// and fail on any contact event on the way.
function fly(contact, autopilot, seconds, until = () => !autopilot.isActive) {
  const seen = { cruise: false, commanded: false, seconds: 0 }
  for (let frame = 1; frame <= seconds * hz; frame++) {
    const controls = autopilot.frame(1 / hz)
    assert.deepEqual(Object.keys(controls), Object.keys(neutral))
    for (const key of ['pitch', 'bank', 'yaw', 'lift']) assert.ok(Math.abs(controls[key]) <= 1, key)
    seen.commanded ||= controls.commands.includes('cruise')
    const event = contact.update(1 / hz, controls)
    assert.equal(event, undefined, `${event?.type} (${event?.reason}) at ${frame / hz} s`)
    seen.cruise ||= contact.flight.cruising
    seen.seconds = frame / hz
    if (until()) return seen
  }
  return seen
}

function assertHover(flight, hover) {
  assert.ok(Math.hypot(flight.x - hover.x, flight.z - hover.z) < 15)
  assert.ok(Math.abs(flight.y - hover.y) < 5)
  assert.ok(flight.speed < 2 && Math.abs(flight.vy) < 1)
}

test('lifts off the parked West Glacier base and hovers short of Hidden Lake Overlook', (t) => {
  const tour = new Tour(store())
  tour.start()
  assert.equal(dropFor(tour.objective), overlook)
  const contact = parked()
  const { flight } = contact
  assert.equal(contact.parked, true)
  const autopilot = new Autopilot(flight, planRoute)
  assert.equal(autopilot.availability(dropFor(tour.objective)), null)
  assert.equal(autopilot.isActive, false)
  assert.deepEqual(autopilot.frame(1 / hz), neutral)

  autopilot.engage(overlook)
  assert.equal(autopilot.isActive, true)
  const { hover } = autopilot.route
  const eta = autopilot.eta
  assert.ok(eta > 0 && Number.isFinite(eta))
  const liftoff = fly(contact, autopilot, 30, () => flight.height > 50)
  assert.equal(contact.parked, false)
  assert.ok(autopilot.eta < eta)

  // The skids leave the base ring through Touchdown's departure path.
  const seen = fly(contact, autopilot, 160)
  const seconds = liftoff.seconds + seen.seconds
  assert.equal(contact.locked, null)
  t.diagnostic(`West Glacier to the Hidden Lake Overlook hover in ${seconds.toFixed(2)} s`)
  assert.equal(autopilot.state, 'off')
  assert.ok(seconds <= 160, `${seconds.toFixed(2)} s`)
  assert.ok(seen.commanded && seen.cruise)
  assertHover(flight, hover)
  const facing = flight.heading - hover.heading
  assert.ok(Math.abs(Math.atan2(Math.sin(facing), Math.cos(facing))) < 0.1)
  assert.deepEqual(autopilot.frame(1 / hz), neutral)
})

test('retargeting mid-flight replans from the current position to another drop', () => {
  const contact = parked()
  const { flight } = contact
  const autopilot = new Autopilot(flight)
  autopilot.engage(overlook)
  fly(contact, autopilot, 45, () => false)
  assert.equal(autopilot.isActive, true)

  const brown = dropFor('mount-brown')
  autopilot.retarget(brown)
  const [start] = autopilot.route.points
  assert.ok(Math.hypot(start.x - flight.x, start.z - flight.z) < 1e-6)
  assert.deepEqual(autopilot.route.hover, planRoute(ground, flight, brown).hover)
  fly(contact, autopilot, 240)
  assert.equal(autopilot.state, 'off')
  assertHover(flight, autopilot.route.hover)
})

test('any stick input or the autopilot command yields, and disengaging keeps the velocity', () => {
  const autopilot = new Autopilot(parked().flight)
  assert.equal(autopilot.shouldYield(neutral), false)
  assert.equal(autopilot.shouldYield({ ...neutral, commands: ['cruise', 'camera'] }), false)
  for (const key of ['pitch', 'bank', 'yaw', 'lift'])
    for (const value of [0.2, -1]) assert.equal(autopilot.shouldYield({ ...neutral, [key]: value }), true)
  assert.equal(autopilot.shouldYield({ ...neutral, commands: ['autopilot'] }), true)

  const contact = parked()
  const { flight } = contact
  const pilot = new Autopilot(flight)
  pilot.engage(overlook)
  fly(contact, pilot, 60, () => flight.speed > 150)
  assert.ok(flight.speed > 150)
  const stick = { ...neutral, pitch: -0.5 }
  assert.equal(pilot.shouldYield(stick), true)
  const { vx, vy, vz } = flight
  pilot.disengage()
  assert.deepEqual([flight.vx, flight.vy, flight.vz], [vx, vy, vz])
  assert.equal(pilot.isActive, false)
  assert.equal(pilot.state, 'off')
  assert.deepEqual(pilot.frame(1 / hz), neutral)
})

test('is unavailable with no objective or when parked at the objective drop, with distinct reasons', () => {
  assert.equal(new Autopilot(parked().flight).availability(undefined), 'no-objective')
  assert.equal(new Autopilot(parked(overlook).flight).availability(overlook), 'at-objective')
  assert.equal(new Autopilot(parked(dropFor('mount-brown')).flight).availability(overlook), null)
})

test('control engages on the command, follows a new site, yields to the pilot and refuses with a reason', () => {
  const contact = parked()
  const { flight } = contact
  const plans = []
  const autopilot = new Autopilot(flight, (...args) => (plans.push(args[2]), planRoute(...args)))
  const press = { ...neutral, commands: ['autopilot'] }

  // Off, it passes the pilot's controls through and refuses a press with nowhere to go.
  assert.deepEqual(autopilot.control(neutral, overlook, 1 / hz), { controls: neutral, notice: null })
  assert.deepEqual(autopilot.control(press, undefined, 1 / hz), { controls: press, notice: 'no-objective' })
  assert.deepEqual(plans, [])

  // A press engages and flies from the same frame.
  let { controls, notice } = autopilot.control(press, overlook, 1 / hz)
  assert.equal(notice, null)
  assert.equal(autopilot.isActive, true)
  assert.equal(controls.lift, 1)
  assert.deepEqual(plans, [overlook])
  for (let k = 0; k < 10 * hz; k++)
    contact.update(1 / hz, autopilot.control(neutral, overlook, 1 / hz).controls)
  assert.deepEqual(plans, [overlook])

  // A new objective replans once, from where the helicopter is.
  const brown = dropFor('mount-brown')
  autopilot.control(neutral, brown, 1 / hz)
  autopilot.control(neutral, brown, 1 / hz)
  assert.deepEqual(plans, [overlook, brown])

  // Losing the objective disengages with a reason instead of planning to nowhere.
  ;({ controls, notice } = autopilot.control(neutral, undefined, 1 / hz))
  assert.deepEqual([controls, notice, autopilot.isActive], [neutral, 'no-objective', false])
  assert.deepEqual(plans, [overlook, brown])

  // Stick input or a second press hands the controls straight back.
  autopilot.control(press, brown, 1 / hz)
  const stick = { ...neutral, bank: 0.5 }
  assert.deepEqual(autopilot.control(stick, brown, 1 / hz), { controls: stick, notice: null })
  assert.equal(autopilot.isActive, false)
  autopilot.control(press, brown, 1 / hz)
  assert.deepEqual(autopilot.control(press, brown, 1 / hz), { controls: press, notice: null })
  assert.equal(autopilot.isActive, false)
})

// Flight rules 2 (#341): in calm air the loaded Rising Wolf hover is out of power on Standard,
// so the autopilot hands back in slow flight; Assisted's extra power lets it hover. The real
// air's wind always leaves enough to hover, so this flies an explicit calm air.
const calm = {
  sample: (x, y) => ({
    wx: 0,
    wy: 0,
    wz: 0,
    speed: 0,
    from: 0,
    gustiness: 0,
    turbulence: 0,
    density: density(y),
  }),
}
function rules2(from, handling) {
  const { x, z, heading } = from
  const pose = { x, z, y: ground.height(x, z), heading }
  const flight = new Flight(ground, pose, { model, handling, air: calm })
  flight.objective = 'rising-wolf'
  return new Touchdown(flight)
}

test('under flight rules 2 the autopilot hands back short of Rising Wolf in slow flight, or hovers on Assisted', () => {
  const wolf = dropFor('rising-wolf')
  const contact = rules2(siteById('pickup-rising-wolf'), 'standard')
  const { flight } = contact
  const autopilot = new Autopilot(flight)
  autopilot.engage(wolf)
  assert.ok(autopilot.hoverMargin() < 0.03)
  fly(contact, autopilot, 240)
  assert.equal(autopilot.state, 'off')
  assert.equal(autopilot.moving, true)
  assert.equal(autopilot.notice, 'keep-moving')
  const out = Math.hypot(wolf.x - flight.x, wolf.z - flight.z)
  assert.ok(out <= 250 && out > 200, `${out} m out`)
  assert.ok(flight.airspeed > 10 && flight.margin > 0, `${flight.airspeed} m/s`)

  const easy = rules2(siteById('pickup-rising-wolf'), 'assisted')
  const pilot = new Autopilot(easy.flight)
  pilot.engage(wolf)
  assert.ok(pilot.hoverMargin() >= 0.03)
  fly(easy, pilot, 240)
  assert.equal(pilot.moving, false)
  assert.equal(pilot.state, 'off')
  assert.equal(pilot.notice, null)
  assertHover(easy.flight, pilot.route.hover)
})

test('under flight rules 2 the autopilot reaches and holds the Rising Wolf hover in its wind', (t) => {
  const wolf = dropFor('rising-wolf')
  const { x, z, heading } = siteById('pickup-rising-wolf')
  const air = createAir(ground)
  const flight = new Flight(ground, { x, z, y: ground.height(x, z), heading }, { model, air })
  flight.objective = 'rising-wolf'
  const contact = new Touchdown(flight)
  const autopilot = new Autopilot(flight)
  autopilot.engage(wolf)
  const { hover } = autopilot.route
  let wind = Infinity
  fly(contact, autopilot, 240, () => {
    if (Math.hypot(hover.x - flight.x, hover.z - flight.z) < 50) wind = Math.min(wind, flight.wind.speed)
    return !autopilot.isActive
  })
  t.diagnostic(`lightest wind near the hover ${wind.toFixed(1)} m/s`)
  assert.equal(autopilot.state, 'off')
  assert.ok(wind > 11.5, `${wind} m/s`)
  assert.equal(autopilot.moving, false)
  assertHover(flight, hover)
})

// Every drop's hover must be one the autopilot can hold, or it never hands back. It hovers at
// the route's hover, 30 m over the pad, or 40 m over trees standing higher there (Bowman
// Lake). pnpm flight:report flies every drop from the base; these start 1.5 km out.
for (const id of ['drop-bowman-lake', 'hidden-lake-overlook', 'drop-two-medicine'])
  test(`the autopilot settles in the ${id} hover and hands back`, () => {
    const site = siteById(id)
    const x = site.x - 1500 * Math.sin(site.heading),
      z = site.z + 1500 * Math.cos(site.heading)
    const pose = { x, z, y: ground.obstacle(x, z) + 150, heading: site.heading, rotor: 1 }
    const contact = new Touchdown(new Flight(ground, pose))
    const autopilot = new Autopilot(contact.flight)
    autopilot.engage(site)
    for (let frame = 1; frame <= 120 * hz && autopilot.isActive; frame++) {
      const event = contact.update(1 / hz, autopilot.frame(1 / hz))
      assert.equal(event, undefined, `${event?.type} at ${frame / hz} s`)
    }
    assert.equal(autopilot.state, 'off')
    const { flight } = contact
    const { hover } = autopilot.route
    assertHover(flight, { ...hover, y: autopilot.hoverY })
    assert.ok(flight.y - ground.obstacle(flight.x, flight.z) > 35)
  })

test('only the Bowman Lake hover rises above the route hover, to clear its trees', () => {
  for (const site of sites.filter((s) => s.role === 'drop')) {
    const pose = { x: site.x - 700 * Math.sin(site.heading), z: site.z + 700 * Math.cos(site.heading) }
    const flight = new Flight(ground, { ...pose, y: ground.obstacle(pose.x, pose.z) + 100, rotor: 1 })
    const autopilot = new Autopilot(flight)
    autopilot.engage(site)
    const { hover } = autopilot.route
    assert.ok(Math.abs(hover.y - ground.height(site.x, site.z) - 30) < 1e-9, site.id)
    if (site.id !== 'drop-bowman-lake') assert.equal(autopilot.hoverY, hover.y, site.id)
    else
      assert.ok(
        autopilot.hoverY === ground.obstacle(hover.x, hover.z) + 40 && autopilot.hoverY > hover.y + 30,
      )
  }
})
