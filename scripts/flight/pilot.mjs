// A headless test pilot (#340). The autopilot flies the leg to its hover, then a simple
// landing controller sets the aircraft down in the ring. Tooling only: the game never lands
// for the player, and nothing in src/ imports this.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Autopilot, cyclic } from '../../src/autopilot.js'
import { createAir } from '../../src/flight-air.js'
import { gradeFor } from '../../src/flight-grades.js'
import { flightGround } from '../../src/flight-ground.js'
import { Flight, TILT } from '../../src/flight-motion.js'
import { landingZones, rules2 } from '../../src/flight-rules2.js'
import { planRoute } from '../../src/flight-route.js'
import { siteById } from '../../src/flight-sites.js'
import { clamp, unpack } from '../../src/terrain.js'
import { Touchdown } from '../../src/touchdown.js'

const HZ = 60,
  CLEAR_OF = 500,
  NEAR = 150,
  MOVING = 5,
  OUT = 40,
  DEG = Math.PI / 180
let grid = null
const grounds = new Map()

export function loadGrid() {
  if (!grid) {
    const data = gunzipSync(readFileSync(new URL('../../src/assets/geo/glacier.bin', import.meta.url)))
    grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
  }
  return grid
}

// Rules 1's ground, or rules 2's with the landing zones for a Handling level (#346).
export function loadGround(rules = 1, handling = 'standard') {
  const key = rules === 2 ? handling : 'rules 1'
  if (grounds.has(key)) return grounds.get(key)
  grounds.set(key, flightGround(loadGrid(), rules === 2 ? landingZones({ handling }) : undefined))
  return grounds.get(key)
}

const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// The nose for a landing: into the wind, but on a slope never with the tail more than 1.5°
// uphill (#347), where it turns across the slope instead.
function noseFor(zone, site, wind) {
  const nose = wind.speed > 0.5 ? wind.from : site.heading
  if (!zone?.slope) return nose
  const uphill = Math.atan(Math.tan(zone.slope * DEG) * Math.cos(nose - site.heading - Math.PI / 2))
  if (uphill <= 1.5 * DEG) return nose
  const other = site.heading + Math.PI
  return Math.abs(turn(nose, site.heading)) < Math.abs(turn(nose, other)) ? site.heading : other
}

// Where the aircraft stops for a toe-in: front skids 1.1 m onto the bar from its back edge.
function toeSpot(zone) {
  const { site } = zone
  const u = -zone.shape.a + 1.1 - 1.5
  return {
    x: site.x + u * Math.sin(site.heading),
    z: site.z - u * Math.cos(site.heading),
    heading: site.heading,
  }
}

// Nose into the surface wind and PD toward the ring centre at no more than min(2, d / 8) m/s,
// holding height clear of the trees on the way. Once over the ring, descend at 3 m/s above
// 15 m, 1 m/s below and 0.5 m/s below 3 m.
// Under rules 2 a toe-in aims for its spot behind the bar with the nose on the approach heading,
// and a slope keeps the cabin level near the snow (#347, #348).
export function landing(flight, pad, wind, state = {}) {
  const { ground } = flight
  const zone = ground.zone?.(pad)
  const toe = zone?.kind === 'toe-in'
  const site = toe ? toeSpot(zone) : pad
  const dx = site.x - flight.x,
    dz = site.z - flight.z
  const d = Math.hypot(dx, dz)
  const cap = Math.min(2, d / (toe ? 4 : 8))
  const vx = d ? (dx / d) * cap : 0,
    vz = d ? (dz / d) * cap : 0
  let { pitch, bank } = cyclic(flight, (vx - flight.vx) / 0.8, (vz - flight.vz) / 0.8)
  const level = ground.height(pad.x, pad.z)
  const height = flight.y - level
  if (toe && height < 6) pitch = clamp(pitch, -0.15, 0.15)
  // On a slope near the snow keep the cabin within 7° of the surface's pitch and 2.5° of level
  // in bank, for the one-runner contact, and keep descending while inside the ring.
  const low = zone?.slope && height < 4
  if (low) {
    const n = zone.up
    const surface = Math.atan2(Math.cos(flight.heading) * n.z - Math.sin(flight.heading) * n.x, n.y)
    pitch = clamp(pitch, -(surface + 7 * DEG) / TILT, -(surface - 7 * DEG) / TILT)
    bank = clamp(bank, -0.12, 0.12)
  }
  const stay = low ? zone.ring - 2.5 : 8
  state.over = toe
    ? d < (state.over ? 6 : 4) && flight.speed < 1.5
    : d < (state.over ? stay : 4) && flight.speed < 1
  let climb
  // A toe-in waits a few metres up until it is over its spot.
  if (state.over && toe && height < 4 && d > 0.8) climb = (4 - height) * 0.5
  else if (state.over) climb = -(height > 15 ? 3 : height > 3 ? 1 : 0.5)
  else {
    let hold = level + 30
    for (let r = 0; d > 0 && r <= d; r += 5)
      hold = Math.max(hold, ground.obstacle(flight.x + (dx / d) * r, flight.z + (dz / d) * r) + 10)
    climb = clamp((Math.max(hold, Math.min(flight.y, hold + 60)) - flight.y) * 0.3, -3, 3)
  }
  const nose = toe ? site.heading : noseFor(zone, site, wind)
  return {
    pitch,
    bank,
    yaw: clamp(turn(flight.heading, nose) * 1.5, -1, 1),
    lift: clamp((climb - flight.vy) / 2, -1, 1),
    commands: [],
  }
}

// A pose in the air `metres` short of a drop's ring on its approach line, rotors at speed and
// 30 m over the pad or 40 m over the trees, so tests can fly just the approach and landing.
export function onApproach(siteId, metres) {
  const ground = loadGround()
  const site = siteById(siteId)
  const x = site.x - metres * Math.sin(site.heading),
    z = site.z + metres * Math.cos(site.heading)
  const y = Math.max(ground.height(site.x, site.z) + 30, ground.obstacle(x, z) + 40)
  return { x, y, z, heading: site.heading, rotor: 1 }
}

// Under rules 2 once one runner of a slope landing is down, lower the other at 2°/s (#347). On
// a toe-in hold the toes on the bar with the lift carrying 70% of the weight, easing it as the
// group steps out, and the cabin level (#348).
export function staged(flight, contact) {
  const { stage } = contact
  if (!('hold' in stage)) return { lift: -0.25 }
  const zone = stage.zone
  const spot = toeSpot(zone)
  const vx = clamp((spot.x - flight.x) * 0.5, -0.5, 0.5),
    vz = clamp((spot.z - flight.z) * 0.5, -0.5, 0.5)
  const { pitch, bank } = cyclic(flight, (vx - flight.vx) / 0.8, (vz - flight.vz) / 0.8)
  return {
    pitch: clamp(pitch, -0.12, 0.12),
    bank: clamp(bank, -0.3, 0.3),
    yaw: clamp(turn(flight.heading, spot.heading) * 1.5, -1, 1),
    lift: stage.released || stage.done ? 1 : 0.7 * stage.hold,
    commands: [],
  }
}

// Fly from one site to a drop: the autopilot to its hover, then the landing controller.
// `seconds` limits the landing after the hand-back; the transit has its own 600 s limit.
// `pose` starts the flight there instead of parked at `from`. `t0` starts the rules 2 air's
// clock there, which shifts the phase of its gusts and bumps. `watch` sees each step's contact and
// event, and whether the autopilot flew it.
export function fly({
  from = 'west-glacier',
  to,
  rules = 1,
  handling = 'standard',
  seconds = 240,
  pose = null,
  t0 = 0,
  watch,
}) {
  const ground = loadGround(rules, handling)
  const start = siteById(from),
    site = siteById(to)
  const air = createAir(ground, { handling })
  const flight = new Flight(
    ground,
    pose ?? { x: start.x, z: start.z, y: ground.height(start.x, start.z), heading: start.heading },
    { model: rules === 2 ? rules2 : null, handling, air },
  )
  // The group for this drop is aboard, as the game sets it from the tour objective.
  flight.objective = site.courses[0]
  if (t0) flight.clock = t0
  const contact = new Touchdown(flight)
  const autopilot = new Autopilot(flight)
  const state = {}
  autopilot.engage(site)
  const strikes = []
  let impacts = 0,
    maxPower = 0,
    whiteout = 0,
    handback = null
  // The autopilot's transit (#344): seconds of terrain warning while moving at MOVING m/s or
  // more and over NEAR metres from both pads (climbing off the pad and settling into the hover
  // fly near terrain on purpose), seconds over the torque limit, and the least clearance over
  // the obstacles further than CLEAR_OF metres from both pads.
  const transit = { warning: 0, torque: 0, clearance: Infinity }
  const hover = autopilot.route.hover
  // Rules 2 adds how a slope or toe-in landing went (#347, #348).
  const zoned = (landing) =>
    rules === 2
      ? {
          firm: !!landing.firm,
          roll: landing.first?.roll === undefined ? null : landing.first.roll / DEG,
          toeIn: !!landing.toeIn,
          // Precision, drift, softness, into wind and stable approach (#350).
          parts: landing.parts?.map((p) => p.points) ?? [],
        }
      : {}
  const result = (event, t, landing = {}) => ({
    event,
    grade: landing.grade ?? null,
    points: landing.points ?? 0,
    seconds: t,
    landing: handback === null ? 0 : t - handback,
    impacts,
    // Why it struck, and its hard landings under rules 2 (#351).
    strikes,
    hard: flight.firm ?? 0,
    maxPower,
    settles: flight.settles ?? 0,
    clamps: flight.clamps ?? 0,
    ...transit,
    // Seconds after the hand-back with the snow cloud at half or more (#349).
    whiteout,
    ...zoned(landing),
  })
  for (let frame = 1; ; frame++) {
    const t = frame / HZ
    if (handback === null ? t > 600 : t - handback > seconds) return result('timeout', t)
    let controls
    if (autopilot.isActive) controls = autopilot.frame(1 / HZ)
    if (!autopilot.isActive) {
      handback ??= t
      const settling = contact.progress > 0 || contact.first
      if (contact.stage) controls = staged(flight, contact)
      else controls = settling ? {} : landing(flight, site, air.surface(site, t + t0), state)
    }
    const flying = autopilot.isActive
    const event = contact.update(1 / HZ, controls)
    watch?.(contact, event, flying)
    if (flying) {
      const away = (p, r) => Math.hypot(flight.x - p.x, flight.z - p.z) > r
      const between = away(start, NEAR) && away(hover, NEAR)
      if (flight.terrainWarning && flight.speed >= MOVING && between) transit.warning += 1 / HZ
      if (flight.overTorque) transit.torque += 1 / HZ
      if (away(start, CLEAR_OF) && away(hover, CLEAR_OF))
        transit.clearance = Math.min(transit.clearance, ground.clearance(flight.x, flight.y, flight.z))
    }
    maxPower = Math.max(maxPower, flight.power)
    if (!flying && flight.cloud >= 0.5) whiteout += 1 / HZ
    if (event?.type === 'impact') {
      impacts++
      strikes.push(event.reason)
      autopilot.disengage()
    }
    if (event?.type === 'arrival') {
      // The group steps out as the game has it after a landing (#352), and the load comes off.
      const aboard = flight.load
      if (rules === 2 && rules2.unload(contact, event)) while (!contact.update(1 / HZ, {})) continue
      return { ...result('arrival', t, event), loads: [event.toeIn ? null : aboard, flight.load] }
    }
    if (event?.type === 'parked' && event.site !== site) return result('parked', t)
  }
}

// The autopilot's take-off and climb-out from one site toward a drop, until it is `up` metres
// clear of the obstacles and OUT metres from the pad (#346): a strike, the seconds it held over
// the pad, how far it drifted there and the least clearance once it tilted away. `plan` lets a
// caller share one route between Handling levels.
export function climbOut({ from, to, handling = 'standard', t0 = 0, up = 200, plan = planRoute }) {
  const ground = loadGround(2, handling)
  const { x, z, heading } = siteById(from)
  const site = siteById(to)
  const air = createAir(ground, { handling })
  const flight = new Flight(
    ground,
    { x, z, y: ground.height(x, z), heading },
    { model: rules2, handling, air },
  )
  flight.objective = site.courses[0]
  flight.clock = t0
  const contact = new Touchdown(flight)
  // At a pickup the group boards first, as the game starts the leg (#352).
  if (siteById(from).role === 'pickup') rules2.wait(contact, siteById(from))
  const empty = flight.load
  const autopilot = new Autopilot(flight, plan)
  autopilot.engage(site)
  const away = () => Math.hypot(flight.x - x, flight.z - z)
  const result = {
    empty,
    load: 0,
    strike: null,
    clear: false,
    hold: 0,
    drift: 0,
    clearance: Infinity,
    seconds: 0,
  }
  for (let frame = 1; frame <= 120 * HZ && autopilot.isActive; frame++) {
    const event = contact.update(1 / HZ, autopilot.frame(1 / HZ))
    result.seconds = frame / HZ
    if (event?.type === 'impact') return { ...result, strike: event.reason, clearance: 0 }
    const gap = ground.clearance(flight.x, flight.y, flight.z)
    result.load = flight.load
    if (autopilot.state === 'takeoff') {
      result.hold = frame / HZ
      result.drift = Math.max(result.drift, away())
    } else if (away() > OUT) result.clearance = Math.min(result.clearance, gap)
    if (gap >= up && away() >= OUT) return { ...result, clear: true }
  }
  return result
}

export const gradeOf = (siteId) => gradeFor(siteId).grade
