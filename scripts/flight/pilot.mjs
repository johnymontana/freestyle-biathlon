// A headless test pilot (#340). The autopilot flies the leg to its hover, then a simple
// landing controller sets the aircraft down in the ring. Tooling only: the game never lands
// for the player, and nothing in src/ imports this.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Autopilot, cyclic } from '../../src/autopilot.js'
import { createAir } from '../../src/flight-air.js'
import { gradeFor } from '../../src/flight-grades.js'
import { flightGround } from '../../src/flight-ground.js'
import { Flight } from '../../src/flight-motion.js'
import { siteById } from '../../src/flight-sites.js'
import { clamp, unpack } from '../../src/terrain.js'
import { Touchdown } from '../../src/touchdown.js'

const HZ = 60
let ground = null

export function loadGround() {
  if (ground) return ground
  const data = gunzipSync(readFileSync(new URL('../../src/assets/geo/glacier.bin', import.meta.url)))
  ground = flightGround(unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)))
  return ground
}

const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// Nose into the surface wind and PD toward the ring centre at no more than min(2, d / 8) m/s,
// holding height clear of the trees on the way. Once over the ring, descend at 3 m/s above
// 15 m, 1 m/s below and 0.5 m/s below 3 m.
export function landing(flight, site, wind, state = {}) {
  const { ground } = flight
  const dx = site.x - flight.x,
    dz = site.z - flight.z
  const d = Math.hypot(dx, dz)
  const cap = Math.min(2, d / 8)
  const vx = d ? (dx / d) * cap : 0,
    vz = d ? (dz / d) * cap : 0
  const { pitch, bank } = cyclic(flight, (vx - flight.vx) / 0.8, (vz - flight.vz) / 0.8)
  const pad = ground.height(site.x, site.z)
  const height = flight.y - pad
  state.over = d < (state.over ? 8 : 4) && flight.speed < 1
  let climb
  if (state.over) climb = -(height > 15 ? 3 : height > 3 ? 1 : 0.5)
  else {
    let hold = pad + 30
    for (let r = 0; d > 0 && r <= d; r += 5)
      hold = Math.max(hold, ground.obstacle(flight.x + (dx / d) * r, flight.z + (dz / d) * r) + 10)
    climb = clamp((Math.max(hold, Math.min(flight.y, hold + 60)) - flight.y) * 0.3, -3, 3)
  }
  const nose = wind.speed > 0.5 ? wind.from : site.heading
  return {
    pitch,
    bank,
    yaw: clamp(turn(flight.heading, nose) * 1.5, -1, 1),
    lift: clamp((climb - flight.vy) / 2, -1, 1),
    commands: [],
  }
}

// The autopilot can hold a hover above its hand-back height when trees stand under it.
const STUCK = 5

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

// Fly from one site to a drop: the autopilot to its hover, then the landing controller.
// `seconds` limits the landing after the hand-back; the transit has its own 600 s limit.
// `pose` starts the flight there instead of parked at `from`.
export function fly({
  from = 'west-glacier',
  to,
  rules = 1,
  handling = 'standard',
  seconds = 240,
  pose = null,
}) {
  const ground = loadGround()
  const start = siteById(from),
    site = siteById(to)
  const air = createAir(ground, { handling })
  const flight = new Flight(
    ground,
    pose ?? { x: start.x, z: start.z, y: ground.height(start.x, start.z), heading: start.heading },
    { rules, handling, air },
  )
  // The group for this drop is aboard, as the game sets it from the tour objective.
  flight.objective = site.courses[0]
  const contact = new Touchdown(flight)
  const autopilot = new Autopilot(flight)
  const state = {}
  autopilot.engage(site)
  const { hover } = autopilot.route
  let impacts = 0,
    maxPower = 0,
    still = 0,
    handback = null
  const result = (event, t, landing = {}) => ({
    event,
    grade: landing.grade ?? null,
    points: landing.points ?? 0,
    seconds: t,
    landing: handback === null ? 0 : t - handback,
    impacts,
    maxPower,
  })
  for (let frame = 1; ; frame++) {
    const t = frame / HZ
    if (handback === null ? t > 600 : t - handback > seconds) return result('timeout', t)
    let controls
    if (autopilot.isActive) {
      const near = Math.hypot(flight.x - hover.x, flight.z - hover.z) < 15 && flight.speed < 2
      still = near ? still + 1 / HZ : 0
      if (still > STUCK) autopilot.disengage()
      else controls = autopilot.frame(1 / HZ)
    }
    if (!autopilot.isActive) {
      handback ??= t
      const settling = contact.progress > 0 || contact.first
      controls = settling ? {} : landing(flight, site, air.surface(site, t), state)
    }
    const event = contact.update(1 / HZ, controls)
    maxPower = Math.max(maxPower, flight.power)
    if (event?.type === 'impact') {
      impacts++
      autopilot.disengage()
    }
    if (event?.type === 'arrival') return result('arrival', t, event)
    if (event?.type === 'parked' && event.site !== site) return result('parked', t)
  }
}

export const gradeOf = (siteId) => gradeFor(siteId).grade
