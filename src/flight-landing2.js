import { arrow } from './carto/draw.js'
import { landingGrade, readings } from './touchdown.js'
import { clamp, mix } from './terrain.js'

// Flight rules 2's landings on the zones of #346: the slope landing (#347). Touchdown hands a
// first contact to `touch`; a landing that needs more than one contact runs as a stage, which
// Touchdown steps in place of its own contact until it ends.
// Skid points as SKID_POINTS: 0 left front, 1 left rear, 2 right front, 3 right rear.
const DEG = Math.PI / 180
const LEVEL = 3 * DEG, // the cabin within this of level for one-runner contact
  TAIL_UP = 2 * DEG, // the tail may point no further uphill than this
  ROLL = 8 * DEG, // rad/s the free runner moves per unit of lift
  FIRM = 4 * DEG, // a second runner faster than this is firm (#351)
  ROLLOVER = 12 * DEG,
  LIFT_OFF = 0.5 // lift above this raises the planted runner too

// Score as landingGrade, with the third part named by `tip` when it loses most.
function score(precision, drift, softness, tip) {
  const points = Math.round(precision + drift + softness)
  const grade = points >= 90 ? 'S' : points >= 75 ? 'A' : points >= 50 ? 'B' : 'C'
  const loss = Math.max(40 - precision, 30 - drift, 30 - softness)
  let advice = 'Perfect landing'
  if (loss > 0) {
    if (loss === 40 - precision) advice = 'Land closer to the centre'
    else advice = loss === 30 - drift ? 'Slow down' : tip
  }
  return { points, grade, precision, drift, softness, loss, tip: advice }
}

// The arrival's grade: the ring sizes precision, and on a slope the second runner's roll rate
// sets the softness, full below 1°/s and none from 8°/s.
export function grade(first) {
  const g = landingGrade(first, first.ring)
  if (first.roll === undefined) return g
  const softness = 30 * clamp(1 - (first.roll - DEG) / (7 * DEG), 0, 1)
  const tip = first.firm ? 'Firm · lower the downhill skid slower' : 'Lower the downhill skid slower'
  return { ...score(g.precision, g.drift, softness, tip), firm: first.firm }
}

// A first contact on a zone. Returns null to land as rules 1 does, or { event } once handled.
export function touch(td, first) {
  const { zone } = first
  if (!zone) return null
  if (!zone.slope || td.flight.handling === 'assisted' || !zone.on(first.pose.x, first.pose.z)) return null
  return slope(td, first, zone)
}

function slope(td, first, zone) {
  const { pose, skids } = first
  const s = Math.sin(pose.heading),
    c = Math.cos(pose.heading)
  const cross = zone.fall.x * c + zone.fall.z * s, // + when it falls to the right
    along = zone.fall.x * s - zone.fall.z * c // + when it falls toward the nose
  const t = Math.tan(zone.slope * DEG)
  if (Math.atan(t * along) > TAIL_UP) return { event: td.recover(first, 'Uphill skid first') }
  if (Math.atan(t * Math.abs(cross)) < DEG) return null
  const side = cross > 0 ? 1 : -1 // the downhill runner: +1 right
  const low = (i) => Math.min(skids[i].gap, skids[i + 1].gap)
  const uphill = low(side > 0 ? 0 : 2),
    downhill = low(side > 0 ? 2 : 0)
  if (downhill < uphill - 0.01) return { event: td.recover(first, 'Uphill skid first') }
  if (downhill - uphill < 0.01) return null
  if (Math.abs(pose.bank) > LEVEL) return { event: td.recover(first, 'Hold level · uphill skid first') }
  td.stage = new Pivot(td, first, side)
  return { event: undefined }
}

// The uphill runner is on the snow and the aircraft pivots on it while the pilot lowers the
// lift: the downhill runner comes down at ROLL per unit of lift. Lift raises it again, and past
// ROLLOVER with lift on it rolls over (#347).
class Pivot {
  constructor(td, first, side) {
    const { pose } = first
    Object.assign(this, { td, first, side, rate: 0, cue: 'Uphill skid on · lower the lift gently' })
    this.pitch = pose.pitch - first.pitch
    this.bank = pose.bank - first.bank
    this.phi = this.phi0 = Math.max(-side * first.bank, 1e-6)
    Object.assign(td.flight, { x: pose.x, z: pose.z, heading: pose.heading, vx: 0, vy: 0, vz: 0, yawRate: 0 })
    this.place()
  }

  place() {
    const { td, first, side } = this
    const f = td.flight
    f.pitch = this.pitch + (first.pitch * this.phi) / this.phi0
    f.bank = this.bank - side * this.phi
    const { skids } = td.ground.footprint(f)
    const i = side > 0 ? 0 : 2
    f.y -= Math.min(skids[i].gap, skids[i + 1].gap)
    td.reading = readings(td.ground, f.pose())
  }

  step(before, dt) {
    const { td } = this
    const f = td.flight
    const lift = td.controls?.lift ?? 0
    // The planted runner holds the aircraft; the rotors keep turning.
    Object.assign(f, before, { rotor: f.rotor, rotorAngle: f.rotorAngle })
    if (lift > LIFT_OFF) {
      td.stage = null
      return
    }
    const roll = ROLL * lift
    this.phi += roll * dt
    this.rate = mix(this.rate, -roll, 1 - Math.exp(-dt / 0.2))
    if (lift > 0 && this.phi > ROLLOVER) return this.end('Rollover · lower the lift')
    if (this.phi > 0) {
      this.place()
      const strike = struck(td.reading)
      return strike ? this.end(strike) : undefined
    }
    // The downhill runner meets the snow: rest on the surface and settle as usual.
    td.stage = null
    Object.assign(f, { pitch: this.pitch, bank: this.bank })
    f.y -= td.ground.footprint(f).skidGap
    td.reading = readings(td.ground, f.pose())
    if (!td.reading.supported) return td.recover(this.first, td.reading.unsafe || 'Uneven ground')
    const rate = Math.max(0, this.rate)
    td.first = { ...this.first, roll: rate, firm: rate > FIRM }
    return td.settle(0)
  }

  end(reason) {
    this.td.stage = null
    return this.td.recover(this.first, reason)
  }
}

function struck(r) {
  if (r.mainGap <= 0) return 'Main rotor strike'
  if (r.tailGap <= 0) return 'Tail rotor strike'
  if (r.bellyGap <= 0) return 'Fuselage strike'
}

// The landing instrument's zone mark (#347): the slope's uphill arrow. `point` maps world metres
// onto the plan; returns true when it drew the ring.
export function instrument(c, contact, point, scale, x, y, radius, color) {
  const { zone } = contact.reading
  if (!zone?.slope || zone.kind === 'toe-in') return false
  const { site } = zone
  const fwd = { x: Math.sin(site.heading), z: -Math.cos(site.heading) }
  const at = (u, v) =>
    point({ x: site.x + u * fwd.x + v * zone.fall.x, z: site.z + u * fwd.z + v * zone.fall.z })
  const from = at(0, 0),
    tip = at(0, -0.6 * zone.ring)
  const angle = Math.atan2(tip[0] - from[0], from[1] - tip[1])
  stroke(c, [from, tip], color, 2)
  arrow(c, ...tip, angle, color, 6)
  c.font = '700 11px "Barlow Condensed", sans-serif'
  c.fillStyle = color
  c.fillText('Uphill', tip[0], tip[1] - 9)
  return false
}

function stroke(c, points, color, width) {
  c.beginPath()
  points.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)))
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

// The autopilot's take-off from a confined clearing clears the timber around it before it tilts
// away (#346); elsewhere the clearance under the aircraft.
export function takeoffGap(flight) {
  const { ground, x, y, z } = flight
  const site = ground.ringAt?.(x, z)
  if (ground.zone?.(site)?.kind !== 'confined') return ground.clearance(x, y, z)
  let top = -Infinity
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    top = Math.max(top, ground.obstacle(site.x + 46 * Math.sin(a), site.z + 46 * Math.cos(a)))
  }
  return y - top
}
