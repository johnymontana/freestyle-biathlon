import { arrow } from './carto/draw.js'
import { gradeFor } from './flight-grades.js'
import { landingGrade, landingLimits, readings } from './touchdown.js'
import { clamp, mix } from './terrain.js'

// Flight rules 2's landings on the zones of #346: the slope landing (#347) and the toe-in at
// Rising Wolf (#348). Touchdown hands a first contact to `touch`; a landing that needs more than
// one contact runs as a stage, which Touchdown steps in place of its own contact until it ends.
// Skid points as SKID_POINTS: 0 left front, 1 left rear, 2 right front, 3 right rear.
const DEG = Math.PI / 180
const TIMBER = 46 // metres from a confined pad, in the forest round its clearing
// The autopilot's take-off (#346): metres from any other pad, past the edge of its clearing; the
// height it climbs to over an open pad beyond what is asked, since the climb-out keeps clear of
// the ground further out; m/s of wind over the pad that helps the climb; and the heights over
// what stands round the pad where it may tilt away on a thin power margin, the lower one only
// once the climb stops (#344).
const OPEN = 70,
  HIGH = 20,
  AIRY = 2,
  ENOUGH = 12.5,
  STALLED = 5
export const THIN = 0.05 // power margin too thin to climb on (#341)
const LEVEL = 3 * DEG, // the cabin within this of level for one-runner contact
  TAIL_UP = 2 * DEG, // the tail may point no further uphill than this
  ROLL = 8 * DEG, // rad/s the free runner moves per unit of lift
  FIRM = 4 * DEG, // a second runner faster than this is firm (#351)
  ROLLOVER = 12 * DEG,
  LIFT_OFF = 0.5, // lift above this raises the planted runner too
  LIFT = 8, // m/s² per unit of lift, as flight-rules2
  SUPPORT = 0.1,
  // The toe-in: the cabin within TOE_PITCH of level, the rear of the skids clear of the ground
  // by REAR, held for SETTLE seconds while the group steps out after UNLOAD seconds. Conditions
  // may lapse for GRACE seconds. GRIP slows the toes on the snow, per second.
  TOE_PITCH = 4 * DEG,
  REAR = [0.3, 2.5],
  SETTLE = 4,
  UNLOAD = 2,
  GRACE = 0.4,
  DRY = 1, // seconds with no lift that end the attempt
  GRIP = 4,
  LIFTED = 0.5,
  BACK_OFF = 2, // m/s back off the bar when the attempt ends
  STEADY = 0.5 // metres of RMS toe movement that scores no steadiness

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
  if (zone.kind === 'toe-in') return toeIn(td, first, zone)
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

function toeIn(td, first, zone) {
  const { skids } = first
  if (Math.min(skids[1].gap, skids[3].gap) <= 0.05 || !zone.onBar(skids[0]) || !zone.onBar(skids[2]))
    return null
  td.stage = new Toe(td, first, zone)
  return { event: undefined }
}

// The toe-in (#348): the front of the skids on the bar, the rear over the edge, lift above
// neutral so the aircraft stays light, held for SETTLE seconds while the group steps out.
class Toe {
  constructor(td, first, zone) {
    Object.assign(this, { td, first, zone, held: 0, broken: 0, dry: 0, unload: 0 })
    this.released = this.done = false
    this.cue = 'Toes on · hold power'
    this.guests = gradeFor(zone.site.id).guests
    this.moves = [0, 0, 0, 0, 0]
    this.rear = 0
    td.flight.vy = Math.max(0, td.flight.vy)
  }

  // The lift that just carries the aircraft: above it the toes rise.
  get hold() {
    return 0.15 + 0.07 * this.guests * (1 - this.unload)
  }

  step(before, dt) {
    const { td, zone } = this
    const f = td.flight
    const lift = td.controls?.lift ?? 0
    // The toes carry the weight the lift does not.
    f.vy -= LIFT * this.hold * dt
    let foot = td.ground.footprint(f)
    const gap = Math.min(foot.skids[0].gap, foot.skids[2].gap)
    if (gap < 0) {
      f.y -= gap
      f.vy = Math.max(0, f.vy)
      foot = td.ground.footprint(f)
    }
    const planted = gap <= SUPPORT
    if (planted && !this.released) {
      const k = Math.exp(-GRIP * dt)
      f.vx *= k
      f.vz *= k
    }
    const r = (td.reading = readings(td.ground, f.pose(), foot))
    const strike = struck(r)
    if (strike) return this.end(strike)
    const [lf, lr, rf, rr] = foot.skids
    this.rear = Math.min(lr.gap, rr.gap)
    if (this.rear <= 0) {
      if (zone.onBar(lr) && zone.onBar(rr)) td.stage = null
      else return this.end('Tail low · skids caught')
      return
    }
    const onBar = zone.onBar(lf) && zone.onBar(rf)
    if (!onBar || gap > LIFTED) {
      td.stage = null
      td.progress = 0
      return
    }
    if (this.released || this.done) return
    this.dry = lift > 0 ? 0 : this.dry + dt
    if (this.dry > DRY) return this.release()

    const speed = Math.hypot(f.vx, f.vz)
    const rear = Math.max(lr.gap, rr.gap)
    // Lift above the hold is only advice: the toes rise, and off the snow they break the hold.
    const cue =
      lift <= 0
        ? 'Hold power'
        : !planted
          ? lift > this.hold
            ? 'Ease lift'
            : 'Toes on'
          : Math.abs(f.pitch) > TOE_PITCH
            ? 'Level the cabin'
            : this.rear < REAR[0]
              ? 'Back a little · tail over the edge'
              : rear > REAR[1]
                ? 'Forward a little'
                : speed >= 1 || f.vy <= -1
                  ? 'Hold still'
                  : null
    if (cue) {
      this.cue = cue
      if ((this.broken += dt) > GRACE) this.held = 0
    } else {
      this.broken = 0
      this.held += dt
      this.cue =
        lift > this.hold || this.unload > 0 ? 'Ease lift · the group is stepping out' : 'Toes on · hold power'
      const x = (lf.x + rf.x) / 2,
        z = (lf.z + rf.z) / 2
      const m = this.moves
      m[0] += dt
      m[1] += x * dt
      m[2] += z * dt
      m[3] += x * x * dt
      m[4] += z * z * dt
    }
    this.unload = Math.max(this.unload, clamp((this.held - UNLOAD) / (SETTLE - UNLOAD), 0, 1))
    f.unloading = { objective: f.objective, share: this.unload }
    td.progress = Math.min(1, this.held / SETTLE)
    if (this.held < SETTLE) return
    this.done = true
    this.cue = 'Group out · lift off'
    td.locked = zone.site
    return this.arrive((lf.x + rf.x) / 2, (lf.z + rf.z) / 2)
  }

  arrive(x, z) {
    const { zone, first, moves: m } = this
    const [, v] = zone.local(x, z)
    const precision = 40 * clamp(1 - Math.abs(v) / zone.shape.b, 0, 1)
    const drift = 30 * clamp(1 - first.speed / landingLimits.speed, 0, 1)
    const n = m[0] || 1
    const rms = Math.sqrt(Math.max(0, m[3] / n - (m[1] / n) ** 2 + m[4] / n - (m[2] / n) ** 2))
    const steadiness = 30 * clamp(1 - rms / STEADY, 0, 1)
    const { site } = zone
    const result = score(precision, drift, steadiness, 'Hold the toes steady')
    return { type: 'arrival', site, courses: site.courses, first, ...result, steadiness, toeIn: true }
  }

  // The attempt ends: the aircraft backs off the bar into flight.
  release() {
    const f = this.td.flight
    this.released = true
    this.held = 0
    this.td.progress = 0
    this.cue = 'Hold power'
    f.vx -= BACK_OFF * Math.sin(f.heading)
    f.vz += BACK_OFF * Math.cos(f.heading)
  }

  end(reason) {
    this.td.stage = null
    return this.td.recover(this.first, reason)
  }
}

// The landing instrument's zone marks (#347, #348): the slope's uphill arrow, or the toe-in bar
// in place of the ring with a side-on inset of the skids and tail clearance. `point` maps world
// metres onto the plan; returns true when it drew the ring.
export function instrument(c, contact, point, scale, x, y, radius, color) {
  const r = contact.reading
  const { zone } = r
  if (!zone) return false
  const { site } = zone
  const fwd = { x: Math.sin(site.heading), z: -Math.cos(site.heading) }
  const at = (u, v) =>
    point({ x: site.x + u * fwd.x + v * zone.fall.x, z: site.z + u * fwd.z + v * zone.fall.z })
  if (zone.slope && zone.kind !== 'toe-in') {
    const from = at(0, 0),
      tip = at(0, -0.6 * zone.ring)
    const angle = Math.atan2(tip[0] - from[0], from[1] - tip[1])
    stroke(c, [from, tip], color, 2)
    arrow(c, ...tip, angle, color, 6)
    c.font = '700 11px "Barlow Condensed", sans-serif'
    c.fillStyle = color
    if (scale * zone.ring > 0.6 * radius) c.fillText('Uphill', tip[0], tip[1] - 9)
    return false
  }
  if (zone.kind !== 'toe-in') return false
  const { a, b } = zone.shape
  const bar = [at(a, -b), at(a, b), at(-a, b), at(-a, -b)]
  c.beginPath()
  bar.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)))
  c.closePath()
  c.lineWidth = 2
  c.strokeStyle = color
  c.stroke()
  // Side on, nose to the right: the bar, its edge falling away, the skids and the tail clearance.
  const w = radius * 1.3,
    h = radius * 0.42,
    left = x - w / 2,
    top = y - radius * 0.98
  const k = w / 14 // metres across the inset
  const sx = (u) => left + (u + 9) * k,
    sy = (d) => top + h * 0.35 + d * k
  stroke(
    c,
    [
      [sx(-9), sy(6.5 * 0.8)],
      [sx(-a), sy(0)],
      [sx(a), sy(0)],
      [sx(5), sy(0.5)],
    ],
    'white',
    1.5,
  )
  const stage = contact.stage
  const toe = stage instanceof Toe ? stage : null
  if (r.skidGap < 20) {
    const [lf, lr, rf, rr] = r.skids
    const front = zone.local((lf.x + rf.x) / 2, (lf.z + rf.z) / 2)[0]
    const rear = zone.local((lr.x + rr.x) / 2, (lr.z + rr.z) / 2)[0]
    const lift = (p, q) => Math.min(p.gap, q.gap)
    const drop = (u) => 0.8 * Math.max(0, -a - u)
    stroke(
      c,
      [
        [sx(rear), sy(drop(rear) - lift(lr, rr))],
        [sx(front), sy(-lift(lf, rf))],
      ],
      cyan,
      3,
    )
    c.font = '700 11px "Barlow Condensed", sans-serif'
    c.fillStyle = toe && (toe.rear < REAR[0] || toe.rear > REAR[1]) ? amber : cyan
    c.fillText('Tail ' + Math.max(0, lift(lr, rr)).toFixed(1) + ' m', x, y + radius * 0.9)
  }
  return true
}

const cyan = '#7ceaff',
  amber = '#ffb663'
function stroke(c, points, color, width) {
  c.beginPath()
  points.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)))
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

// The autopilot's take-off (#346): it holds over the pad against the wind, which also keeps the
// lift the wind gives, and clears the timber and rising ground around it before it tilts away.
// Returns the height over them, or Infinity to tilt away for airspeed on a thin power margin or
// once the torque limit stops the climb (#344). Fills in the cyclic of `controls`.
export function takeoffGap(flight, controls) {
  const gap = padGap(flight, controls)
  const enough = gap > ENOUGH || (gap > STALLED && flight.vy < 0.5)
  return enough && flight.margin < THIN ? Infinity : gap
}

function padGap(flight, controls) {
  const { ground, x, y, z } = flight
  const near = ground.clearance(x, y, z)
  const site = ground.sites.find((s) => Math.hypot(x - s.x, z - s.z) < TIMBER)
  if (!site) return near
  if (flight.height > 1) {
    const hold = (d, v) => clamp(0.5 * d - 1.2 * v, -3, 3)
    Object.assign(
      controls,
      flight.model.cyclic(flight, hold(site.x - x, flight.vx), hold(site.z - z, flight.vz)),
    )
  }
  const confined = ground.zone?.(site).kind === 'confined'
  const radius = confined ? TIMBER : OPEN
  let top = -Infinity
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    top = Math.max(top, ground.obstacle(site.x + radius * Math.sin(a), site.z + radius * Math.cos(a)))
  }
  if (confined) return y - top
  // In still air waiting gives no lift. In wind a climb that stops short of the ground round an
  // open pad still leaves.
  if (!(flight.wind?.speed > AIRY)) return near
  return Math.min(near, Math.max(STALLED + 1, y - top, near - HIGH))
}
