import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { Group, MeshBasicMaterial } from 'three'
import { landing, onApproach, staged } from '../scripts/flight/pilot.mjs'
import { flightGround } from '../src/flight-ground.js'
import { gradeFor } from '../src/flight-grades.js'
import { Flight } from '../src/flight-motion.js'
import { planRoute } from '../src/flight-route.js'
import { createAir, landingZones, rules2 } from '../src/flight-rules2.js'
import { siteById, sites } from '../src/flight-sites.js'
import { flightTerrain } from '../src/flight-terrain.js'
import { profiles } from '../src/graphics.js'
import { Touchdown, readings } from '../src/touchdown.js'
import { grid } from './grid.js'

// Landing zones (#346), slope landings (#347) and the Rising Wolf toe-in (#348) under flight
// rules 2.
const rules1 = flightGround(grid)
const standard = flightGround(grid, landingZones({ handling: 'standard' }))
const assisted = flightGround(grid, landingZones({ handling: 'assisted' }))
const DEG = Math.PI / 180
const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, a + ' vs ' + b)

// A point u metres along the site's approach and v to its right.
function at(site, u, v = 0) {
  const s = Math.sin(site.heading),
    c = Math.cos(site.heading)
  return { x: site.x + u * s + v * c, z: site.z - u * c + v * s }
}

// A pose resting on the zone's surface at (x, z), its skids just touching.
function resting(ground, x, z, heading, pitch = 0, bank = 0) {
  const pose = { x, z, y: ground.height(x, z) + 5, heading, pitch, bank }
  pose.y -= ground.footprint(pose).skidGap
  return pose
}

// The attitude that rests on the surface at a site, found from the readings.
function attitude(ground, site) {
  const pose = { x: site.x, z: site.z, y: 0, heading: site.heading, pitch: 0, bank: 0 }
  for (let i = 0; i < 4; i++) {
    const r = readings(ground, resting(ground, pose.x, pose.z, pose.heading, pose.pitch, pose.bank))
    pose.pitch -= r.pitch
    pose.bank -= r.bank
  }
  return pose
}

test('rules 1 keeps its level 22 m shelves, 12 m rings and 56 m clearings', () => {
  const hash = (group) => {
    const heights = []
    for (const { x, z } of group)
      for (let i = -22; i <= 22; i++)
        for (let j = -22; j <= 22; j++) heights.push(rules1.height(x + 2 * i, z + 2 * j))
    return createHash('sha256').update(new Float64Array(heights)).digest('hex')
  }
  // The sites of runs 1 to 13 keep the hash from before Iceberg Lake, whose two have their own.
  const added = sites.filter((s) => s.id.endsWith('iceberg-lake'))
  assert.equal(added.length, 2)
  assert.equal(
    hash(sites.filter((s) => !added.includes(s))),
    'f3672808f80e0d3b7fb6815cad3c8b51c564e51c243f9c49ad54b983a5997dd6',
  )
  assert.equal(hash(added), 'ad900c5908c26b1290b3ff5fa610468237dd24902b58707d37ceda1472503f12')
  for (const site of sites) assert.equal(rules1.ring(site), 12)
  assert.equal(rules1.zone, undefined)
  // A level rules 2 shelf is rules 1's.
  const overlook = siteById('hidden-lake-overlook')
  for (let d = 0; d <= 40; d += 4) {
    const p = at(overlook, d, d / 2)
    assert.equal(standard.height(p.x, p.z), rules1.height(p.x, p.z))
  }
})

test('every zone takes its ring and kind from the pilot grade and supports a landing at its centre', () => {
  for (const site of sites) {
    const zone = standard.zone(site)
    const spec = gradeFor(site.id)
    assert.equal(zone.ring, spec.ring, site.id)
    assert.equal(standard.ring(site), spec.ring)
    assert.equal(zone.kind, spec.kind, site.id)
    if (zone.kind === 'toe-in') continue
    const { pitch, bank } = attitude(standard, site)
    const pose = resting(standard, site.x, site.z, site.heading, pitch, bank)
    const r = readings(standard, pose)
    assert.ok(r.supported, site.id + ' ' + r.unsafe)
    assert.equal(r.site, site)
    assert.equal(r.ring, spec.ring)
    // The edge of the smallest ring is still inside it and still on the zone.
    const edge = at(site, 0, spec.ring - 0.01)
    assert.equal(standard.ringAt(edge.x, edge.z), site, site.id)
    assert.equal(standard.hazard(edge.x, edge.z), null, site.id)
    const outside = at(site, 0, spec.ring + 0.5)
    assert.notEqual(standard.ringAt(outside.x, outside.z), site, site.id)
  }
})

test('ridges and knolls fall away on every side and are a shelf edge just off the shelf', () => {
  for (const id of ['drop-garden-wall', 'drop-mount-brown']) {
    const site = siteById(id)
    const zone = standard.zone(site)
    const level = standard.height(site.x, site.z)
    const { r, a = r, b = r } = zone.shape
    for (const [u, v] of [
      [a + 3, 0],
      [-a - 3, 0],
      [0, b + 3],
      [0, -b - 3],
    ]) {
      const p = at(site, u, v)
      assert.ok(standard.height(p.x, p.z) < level - 1, id + ' falls at ' + [u, v])
      assert.equal(standard.hazard(p.x, p.z), 'shelf edge', id)
    }
    const inner = at(site, a - 3, 0)
    assert.equal(standard.hazard(inner.x, inner.z), null, id)
  }
})

// Every centre whose skids fit in the ring must be a landing, along the approach and across it.
test('a raised pad never calls ground inside its ring the shelf edge', () => {
  const cases = [
    [standard, 'drop-garden-wall'],
    [standard, 'drop-mount-brown'],
    [assisted, 'drop-rising-wolf'],
    [standard, 'drop-rising-wolf'],
  ]
  for (const [ground, id] of cases) {
    const site = siteById(id)
    const { shape, kind } = ground.zone(site)
    for (const turned of [0, Math.PI / 4, Math.PI / 2, Math.PI])
      for (const [du, dv] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [0.7, 0.7],
      ]) {
        let last = 0
        for (let d = 0; d <= 12; d += 0.1) {
          const p = at(site, du * d, dv * d)
          const pose = { ...p, y: ground.height(p.x, p.z) + 2, heading: site.heading + turned }
          const foot = ground.footprint(pose)
          if (foot.site !== site) continue
          last = d
          assert.equal(foot.blocked, null, `${id} at ${du * d}, ${dv * d} turned ${turned}`)
        }
        assert.ok(last > (kind === 'toe-in' && !du ? shape.b - 3 : 4), id + ' ring reaches ' + last)
      }
  }
})

test('the drawn shelves keep their physical edges, and the paint and shadow lie on them', () => {
  for (const ground of [standard, assisted])
    for (const id of ['drop-garden-wall', 'drop-mount-brown', 'drop-rising-wolf']) {
      const site = siteById(id)
      const { r, a = r, b = r } = ground.zone(site).shape
      const group = new Group()
      const terrain = flightTerrain(group, ground, new MeshBasicMaterial())
      const bare = terrain.height
      ground.dress(group, terrain, new MeshBasicMaterial())
      do terrain.update(site, profiles[0])
      while (terrain.pending)
      const patch = group.getObjectByName('Shelf ' + id)
      const position = patch.geometry.attributes.position
      let cut = 0
      for (let u = -a; u <= a; u += 0.5)
        for (let v = -b; v <= b; v += 0.5) {
          const { x, z } = at(site, u, v)
          if (ground.zone(site).outside(x, z) > 0) continue
          const y = ground.height(x, z)
          assert.ok(terrain.height(x, z) - y >= 0, `${id} at ${u}, ${v}`)
          cut = Math.max(cut, y - bare(x, z))
        }
      assert.ok(cut > 0.3, id + ' mesh alone cuts ' + cut)
      // The patch stands on the surface out to its apron, and its rim is under the snow.
      let buried = 0
      for (let i = 0; i < position.count; i++) {
        const d = position.getY(i) - ground.height(position.getX(i), position.getZ(i))
        if (d < 0) buried++
        else near(d, 0.02, 0.01) // positions are 32-bit
      }
      assert.ok(buried > 100 && buried < position.count / 2, String(buried))
      terrain.dispose()
    }
})

test('a confined clearing keeps the timber round it but leaves the steep approach and the hover clear', () => {
  const site = siteById('drop-numa-woods')
  const zone = standard.zone(site)
  assert.equal(zone.kind, 'confined')
  // 20 m outside the 34 m clearing a rotor 20 m up meets the trees.
  const timber = at(site, 0, 54)
  assert.equal(standard.land(timber.x, timber.z), 1)
  assert.ok(standard.obstacle(timber.x, timber.z) > standard.height(timber.x, timber.z) + 20 - 8)
  assert.ok(rules1.land(timber.x, timber.z) !== 1 || rules1.obstacle(timber.x, timber.z) > 0)
  // Inside the clearing there are no trees.
  for (let d = 0; d < 34; d += 4) {
    const p = at(site, d)
    assert.notEqual(standard.land(p.x, p.z), 1)
  }
  // The steep approach: 90 m out and 60 m up, and on the line from there to the pad the rotor
  // stays clear of the timber, 60 m out horizontally included.
  const fix = standard.approach(site)
  near(Math.hypot(fix.x - site.x, fix.z - site.z), 90, 1e-6)
  for (let k = 0; k <= 1; k += 0.05) {
    const x = fix.x + (site.x - fix.x) * k,
      z = fix.z + (site.z - fix.z) * k
    const y = fix.y + (standard.height(site.x, site.z) + 4 - fix.y) * k
    assert.ok(standard.clearance(x, y, z) > 0, 'clear at ' + k.toFixed(2))
  }
  const sixty = at(site, -60)
  assert.ok(standard.clearance(sixty.x, fix.y - 20, sixty.z) > 8)
  // The autopilot's hover, 90 m out on the steep approach, keeps 25 m over the timber.
  const base = siteById('west-glacier')
  for (const id of ['drop-numa-woods', 'pickup-numa-woods', 'pickup-bowman-lake', 'pickup-lake-mcdonald']) {
    const { hover } = planRoute(standard, base, siteById(id))
    near(Math.hypot(hover.x - siteById(id).x, hover.z - siteById(id).z), 90, 1e-6)
    assert.ok(standard.clearance(hover.x, hover.y, hover.z) >= 25, id)
  }
})

test('Assisted lands at Rising Wolf on a knoll; Standard and Expert get the toe-in bar', () => {
  const site = siteById('drop-rising-wolf')
  assert.equal(assisted.zone(site).kind, 'knoll')
  assert.equal(standard.zone(site).kind, 'toe-in')
  assert.equal(assisted.ring(site), 8)
  assert.equal(standard.zone(site).cue, 'Toes on the bar · tail over the edge')
})

// --- Slope landings (#347) at Piegan Shoulder: 4° falling to the right of the approach.

const piegan = siteById('drop-piegan-shoulder')

function slopeContact({
  site = piegan,
  pitch = 0,
  bank = 0,
  heading = site.heading,
  handling = 'standard',
} = {}) {
  const ground = handling === 'assisted' ? assisted : standard
  const pose = { x: site.x, z: site.z, y: ground.height(site.x, site.z) + 5, heading, pitch, bank }
  const foot = ground.footprint(pose)
  pose.y -= Math.min(...foot.skids.map((p) => p.gap))
  const flight = new Flight(ground, { ...pose, y: pose.y + 0.01, rotor: 1 }, { model: rules2, handling })
  const contact = new Touchdown(flight)
  const before = { ...flight.pose(), vy: -0.3 }
  Object.assign(flight, { y: pose.y - 1e-11, vy: -0.3 })
  const event = contact.step(before, 1 / 60)
  return { contact, flight, event }
}

function hold(contact, seconds, lift) {
  const events = []
  for (let i = 0; i < seconds * 60; i++) {
    const event = contact.update(1 / 60, { lift })
    if (event) events.push(event)
    if (event?.type === 'arrival' || event?.type === 'impact') break
  }
  return events
}

test('a slope landing pivots on the uphill skid and scores the second runner', () => {
  const { contact, event } = slopeContact()
  assert.equal(event, undefined)
  assert.equal(contact.stage?.cue, 'Uphill skid on · lower the lift gently')
  const events = hold(contact, 5, -0.25)
  const arrival = events.find((e) => e.type === 'arrival')
  assert.ok(arrival, JSON.stringify(events.map((e) => e.type)))
  near(arrival.first.roll, 2 * DEG, 0.05 * DEG)
  assert.ok(arrival.softness >= 0.85 * 20, String(arrival.softness))
  assert.equal(arrival.firm, false)
  // The cabin rests on the surface's attitude.
  const r = contact.reading
  near(r.pitch, 0, 0.2 * DEG)
  near(r.bank, 0, 0.2 * DEG)
  const surface = attitude(standard, piegan)
  near(contact.flight.bank, surface.bank, 0.2 * DEG)
  near(contact.flight.bank, 4 * DEG, 0.2 * DEG)
})

test('a fast second runner is firm, and the downhill skid first, a tilted cabin or a tail uphill aborts', () => {
  const fast = slopeContact()
  const arrival = hold(fast.contact, 3, -1).find((e) => e.type === 'arrival')
  assert.ok(arrival?.firm)
  assert.ok(arrival.softness < 5 * (20 / 30), String(arrival.softness))
  assert.equal(arrival.tip, 'Firm · lower the downhill skid slower')
  assert.equal(arrival.grade, 'C')

  const downhill = slopeContact({ bank: 6 * DEG })
  assert.equal(downhill.event?.type, 'impact')
  assert.equal(downhill.event.reason, 'Uphill skid first')

  const tilted = slopeContact({ bank: -4 * DEG })
  assert.equal(tilted.event?.type, 'impact')
  assert.equal(tilted.event.reason, 'Hold level · uphill skid first')

  // Facing across the slope with the tail uphill.
  const tail = slopeContact({ heading: piegan.heading + Math.PI / 2 })
  assert.equal(tail.event?.type, 'impact')
  assert.equal(tail.event.reason, 'Uphill skid first')
})

test('lift on the pivot raises the downhill runner until it rolls over, and enough lift flies away', () => {
  const roll = slopeContact()
  const events = hold(roll.contact, 6, 0.4)
  const impact = events.find((e) => e.type === 'impact')
  assert.ok(impact, JSON.stringify(events.map((e) => e.type)))
  assert.match(impact.reason, /Rollover|rotor strike/)
  // The strike's sequence takes over from the pivot and ends (#351).
  assert.deepEqual(
    hold(roll.contact, 2, 0).map((e) => e.type),
    ['back', 'recovered'],
  )
  assert.equal(roll.contact.stage, null)

  const away = slopeContact()
  away.contact.update(1 / 60, { lift: 1 })
  assert.equal(away.contact.stage, null)
})

test('a pitched cabin on the pivot is never pitched further by lift, so a little lift strikes no tail', () => {
  for (const pitch of [5 * DEG, -5 * DEG]) {
    const { contact, flight, event } = slopeContact({
      site: siteById('drop-josephine-bowl'),
      pitch,
      bank: 1.5 * DEG,
    })
    assert.equal(event, undefined)
    assert.ok(contact.stage)
    for (let i = 0; i < 90; i++) {
      assert.equal(contact.update(1 / 60, { lift: 0.05 }), undefined, 'frame ' + i)
      assert.ok(Math.abs(flight.pitch) <= 5 * DEG + 1e-9, String(flight.pitch / DEG))
    }
    assert.ok(hold(contact, 6, -0.25).some((e) => e.type === 'arrival'))
  }
})

test('landing nose uphill skips the pivot but earns at most half the softness', () => {
  const { contact } = slopeContact({ heading: piegan.heading - Math.PI / 2, pitch: 0 })
  assert.equal(contact.stage, undefined)
  const arrival = hold(contact, 2, 0).find((e) => e.type === 'arrival')
  assert.ok(arrival.softness <= 10, String(arrival.softness))
  assert.equal(arrival.tip, 'Land across the slope')
})

test('Assisted lands on a slope as on a level shelf', () => {
  const { contact, event } = slopeContact({ handling: 'assisted' })
  assert.equal(event, undefined)
  assert.equal(contact.stage, undefined)
})

// --- The toe-in (#348) at Rising Wolf.

const wolf = siteById('drop-rising-wolf')
const bar = standard.zone(wolf)

// Front skids 1.5 m onto the bar, the rear hanging over its edge: along the approach, or facing
// the mountain with the tail over the slope beyond the bar.
function toeContact(lift, mountain = false) {
  const c = at(wolf, mountain ? bar.shape.a + 1 : -bar.shape.a)
  const level = standard.height(wolf.x, wolf.z)
  const pose = { ...c, y: level, heading: wolf.heading + (mountain ? Math.PI : 0), pitch: 0, bank: 0 }
  pose.y -= Math.min(...standard.footprint(pose).skids.map((p) => p.gap))
  const flight = new Flight(standard, { ...pose, y: pose.y + 0.01, rotor: 1 }, { model: rules2 })
  flight.objective = 'rising-wolf'
  const contact = new Touchdown(flight)
  const before = { ...flight.pose(), vy: -0.2 }
  Object.assign(flight, { y: pose.y - 1e-11, vy: -0.2 })
  contact.controls = { lift }
  const event = contact.step(before, 1 / 60)
  return { contact, flight, event }
}

// Hold the toe-in with the lift carrying `share` of the weight, easing as the group steps out.
function light(contact, seconds, share = 0.7) {
  const events = []
  for (let i = 0; i < seconds * 60 && contact.stage; i++) {
    const event = contact.update(1 / 60, { lift: share * contact.stage.hold })
    if (event) events.push(event)
    if (event?.type === 'arrival' || event?.type === 'impact') break
  }
  return events
}

test('the toes on the bar under light power for 4 s set the group down and score steadiness', () => {
  const facing = toeContact(0.35, true)
  assert.ok(light(facing.contact, 6).some((e) => e.type === 'arrival'))
  const { contact, event } = toeContact(0.35)
  assert.equal(event, undefined)
  assert.equal(contact.stage?.constructor.name, 'Toe')
  contact.update(1 / 60, { lift: 0.35 })
  const rear = contact.stage.rear
  assert.ok(rear >= 0.3 && rear <= 2.5, String(rear))
  const events = light(contact, 6)
  const arrival = events.find((e) => e.type === 'arrival')
  assert.ok(arrival, JSON.stringify(events.map((e) => [e.type, e.reason])))
  assert.equal(arrival.toeIn, true)
  assert.equal(arrival.site, wolf)
  assert.ok(arrival.softness > 25 * (20 / 30), String(arrival.softness))
  assert.equal(events.filter((e) => e.type === 'impact').length, 0)
  assert.equal(contact.locked, wolf)
})

test('cutting the lift on the bar slides off it with no arrival and no impact, whichever way it faces', () => {
  for (const mountain of [false, true]) {
    const { contact, flight } = toeContact(0.35, mountain)
    const from = bar.local(flight.x, flight.z)[0]
    const events = hold(contact, 4, 0)
    assert.deepEqual(
      events.filter((e) => e.type === 'arrival' || e.type === 'impact').map((e) => e.reason),
      [],
      'facing the mountain: ' + mountain,
    )
    assert.ok(bar.local(flight.x, flight.z)[0] < from - 0.5, 'down the approach side')
    assert.notEqual(contact.locked, wolf)
    assert.equal(flight.unloading?.share ?? 0, 0)
    // Lift flies it away.
    assert.deepEqual(hold(contact, 3, 1), [])
    assert.ok(!contact.stage && flight.height > 5, String(flight.height))
  }
})

test('too little lift, or lift never eased, does not hold the toe-in', () => {
  for (const lift of [0.05, 0.15, 0.3]) {
    const { contact } = toeContact(lift)
    assert.equal(hold(contact, 8, lift).filter((e) => e.type === 'arrival').length, 0, String(lift))
  }
})

test('a hands-off toe-in does not arrive in the Rising Wolf wind; the test pilot does', () => {
  for (const handling of ['standard', 'expert'])
    for (const [name, controls] of [
      ['fixed', () => ({ lift: 0.3 })],
      ['eased', (_, contact) => ({ lift: 0.7 * contact.stage.hold })],
      ['pilot', staged],
    ])
      for (const t0 of [0, 3.9, 7.8]) {
        const air = createAir(standard, { handling })
        const start = { ...onApproach(wolf.id, 6), y: standard.height(wolf.x, wolf.z) + 9 }
        const flight = new Flight(standard, start, { model: rules2, handling, air })
        flight.objective = 'rising-wolf'
        flight.clock = t0
        const contact = new Touchdown(flight)
        const state = {}
        let arrived = false,
          touched = false
        // From the first contact the hold has 12 s.
        for (let i = 0, left = 12 * 60; i < 60 * 60 && left > 0 && !arrived; i++) {
          touched ||= !!contact.stage
          if (touched) left--
          if (touched && !contact.stage) break
          const input = contact.stage
            ? controls(flight, contact)
            : landing(flight, wolf, air.surface(wolf, i / 60 + t0), state)
          arrived = contact.update(1 / 60, input)?.type === 'arrival'
        }
        assert.ok(touched, name)
        assert.equal(arrived, name === 'pilot', `${name} on ${handling} from ${t0}`)
      }
})

test('the toe-in arrives once per visit, also after resuming parked on the bar', () => {
  const { contact } = toeContact(0.35)
  assert.equal(light(contact, 6).at(-1)?.type, 'arrival')
  // Lift the toes off the bar, then set them back down without leaving the ring.
  function again(contact, flight) {
    const pose = resting(standard, ...Object.values(at(wolf, -bar.shape.a)), wolf.heading)
    Object.assign(flight, pose, { y: pose.y + 0.05, vx: 0, vy: 0, vz: 0, yawRate: 0 })
    contact.stage = null
    contact.parked = false
    contact.first = null
    contact.reading = readings(standard, flight.pose())
    for (let i = 0; i < 60 && !contact.stage; i++) contact.update(1 / 60, { lift: -0.05 })
    assert.equal(contact.stage?.constructor.name, 'Toe')
    assert.equal(contact.stage.cue, 'Group out · lift off')
    assert.deepEqual(light(contact, 8), [])
  }
  again(contact, contact.flight)

  const flight = new Flight(
    standard,
    { ...wolf, y: standard.height(wolf.x, wolf.z), rotor: 1 },
    { model: rules2 },
  )
  flight.objective = 'rising-wolf'
  const resumed = new Touchdown(flight)
  assert.equal(resumed.locked, wolf)
  again(resumed, flight)
})

test('a lapse starts the hold and its steadiness again, and the group is back aboard after an abort', () => {
  const clean = light(toeContact(0.35).contact, 6).at(-1)
  const { contact, flight } = toeContact(0.35)
  light(contact, 3)
  assert.ok(flight.unloading.share > 0.3)
  const full = rules2.load(
    Object.assign(new Flight(standard, wolf, { model: rules2 }), { objective: 'rising-wolf' }),
  )
  assert.ok(rules2.load(flight) < full)
  // Slide a metre along the bar, then let the lift lapse for longer than the grace.
  flight.vx = 2 * Math.cos(wolf.heading)
  flight.vz = 2 * Math.sin(wolf.heading)
  light(contact, 0.5)
  light(contact, 1.2, 0.05)
  assert.equal(contact.stage.held, 0)
  assert.equal(contact.stage.moves[0], 0)
  const retry = light(contact, 8).at(-1)
  assert.equal(retry?.type, 'arrival')
  near(retry.softness, clean.softness, 2)

  const aborted = toeContact(0.35)
  light(aborted.contact, 3)
  assert.ok(aborted.flight.unloading.share > 0.3)
  hold(aborted.contact, 1, 1)
  assert.equal(aborted.contact.stage, null)
  assert.equal(aborted.flight.unloading, null)
  near(rules2.load(aborted.flight), full, 1e-9)
})

test('raising the nose on the bar facing the mountain puts the tail rotor into the slope', () => {
  const { contact } = toeContact(0.25, true)
  let impact
  for (let i = 0; i < 60 && !impact; i++) {
    const e = contact.update(1 / 60, { lift: 0.25, pitch: -0.5 })
    if (e?.type === 'impact') impact = e
  }
  assert.equal(impact?.reason, 'Tail rotor strike')
  assert.deepEqual(
    hold(contact, 2, 0).map((e) => e.type),
    ['back', 'recovered'],
  )
  assert.equal(contact.stage, null)
})
