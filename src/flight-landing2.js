import { arrow } from './carto/draw.js'
import { short } from './carto/units.js'
import { gradeFor } from './flight-grades.js'
import { stepOut } from './flight-group.js'
import { approachOf, score2, shares } from './flight-score2.js'
import { hard, isFirm, newLeg } from './flight-strikes.js'
import { readings } from './touchdown.js'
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
  // may lapse for GRACE seconds. The lift, averaged over LAG seconds so taps of a key count, must
  // carry at least LIGHT of the weight. GRIP slows the toes on the snow, per second, with the
  // whole weight on them, and less as the lift carries it.
  TOE_PITCH = 4 * DEG,
  REAR = [0.3, 2.5],
  SETTLE = 4,
  UNLOAD = 2,
  GRACE = 0.4,
  LAG = 0.4,
  LIGHT = 0.5,
  DRY = 1, // seconds with no lift that end the attempt
  GRIP = 3,
  LIFTED = 0.5,
  BACK_OFF = 1.5, // m/s down the approach side when the attempt ends
  STEADY = 0.15 // metres of RMS toe movement that scores no steadiness

// The arrival's grade (#350). On a slope the second runner's roll rate sets the softness, full
// below 1°/s and none from 8°/s, and a firm one (#351) caps the grade.
export function grade(first) {
  const share = shares(first)
  if (first.along) {
    // Nose uphill on a slope skips the pivot, so it earns half the softness at most.
    share.softness = Math.min(0.5, share.softness)
    return score2(share, first, { tip: 'Land across the slope' })
  }
  if (first.roll === undefined) return score2(share, first)
  share.softness = 1 - (first.roll - DEG) / (7 * DEG)
  return score2(share, first, { tip: 'Lower the downhill skid slower' })
}

// A first contact on a zone. Returns null to land as rules 1 does, or { event } once handled.
export function touch(td, first) {
  const { zone } = first
  first.approach = approachOf(td.flight, first)
  // Lifting off a hard landing for a softer touch does not undo it (#351).
  if (td.flight.hard) first.firm = true
  const toes = zone?.kind === 'toe-in' && first.distance <= zone.reach
  const slanted = zone?.slope && zone.handling !== 'assisted' && zone.on(first.pose.x, first.pose.z)
  if (first.unsafe) {
    // A limit broken by a little is a hard landing (#351), but never on the toe-in's edge or the
    // wrong way round on a slope.
    if (toes || !isFirm(first)) return null
    const wrong = slanted && facing(first, zone).wrong
    return wrong ? { event: td.recover(first, wrong) } : hard(td, first)
  }
  if (toes) return toeIn(td, first, zone)
  return slanted ? slope(td, first, zone) : null
}

// How a contact stands on a slope: which side is downhill, each runner's gap, whether it is nose
// uphill instead of across, and what is the wrong way round.
function facing({ pose, skids }, zone) {
  const s = Math.sin(pose.heading),
    c = Math.cos(pose.heading)
  const cross = zone.fall.x * c + zone.fall.z * s, // + when it falls to the right
    ahead = zone.fall.x * s - zone.fall.z * c // + when it falls toward the nose
  const t = Math.tan(zone.slope * DEG)
  const across = Math.atan(t * Math.abs(cross)) >= DEG
  const side = cross > 0 ? 1 : -1 // the downhill runner: +1 right
  const low = (i) => Math.min(skids[i].gap, skids[i + 1].gap)
  const uphill = low(side > 0 ? 0 : 2),
    downhill = low(side > 0 ? 2 : 0)
  const tail = Math.atan(t * ahead) > TAIL_UP
  const wrong = tail || (across && downhill < uphill - 0.01) ? 'Uphill skid first' : null
  return { across, along: Math.atan(t * -ahead) > DEG, side, uphill, downhill, wrong }
}

function slope(td, first, zone) {
  const { pose } = first
  const { across, along, side, uphill, downhill, wrong } = facing(first, zone)
  if (wrong) return { event: td.recover(first, wrong) }
  if (!across) {
    first.along = along
    return null
  }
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
    // The pitch at contact fades out as the runner comes down, and lift never adds to it.
    f.pitch = this.pitch + first.pitch * Math.min(1, this.phi / this.phi0)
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
    td.first = { ...this.first, roll: rate, firm: rate > FIRM ? 'slope' : this.first.firm }
    return td.settle(0)
  }

  end(reason) {
    this.first.ended = this.td.flight.pose()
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
    this.lapse()
    this.rear = 0
    this.light = td.controls?.lift ?? 0
    td.flight.unloading = td.flight.huddle = null
    // Still at the start it arrived at: the group is out, so there is nothing more to score.
    if (td.locked === zone.site) this.finish()
    td.flight.vy = Math.max(0, td.flight.vy)
  }

  // Start the hold again: nothing of a failed attempt counts toward the next.
  lapse() {
    this.held = 0
    this.moves = [0, 0, 0, 0, 0]
  }

  finish() {
    this.done = true
    this.unload = 1
    this.cue = 'Group out · lift off'
    this.out()
  }

  // The share of the group on the bar lightens the aircraft, and they are drawn there (#352).
  out() {
    const f = this.td.flight
    f.unloading = { objective: f.objective, share: this.unload }
    stepOut(f, this.zone.site, this.unload)
  }

  // The stage ends. Unless the group is out, it is all aboard again.
  leave() {
    this.td.stage = null
    this.td.progress = 0
    if (!this.done) this.td.flight.unloading = this.td.flight.huddle = null
  }

  // The lift that just carries the aircraft: above it the toes rise.
  get hold() {
    return 0.15 + 0.07 * this.guests * (1 - this.unload)
  }

  step(before, dt) {
    const { td, zone } = this
    const f = td.flight
    const lift = td.controls?.lift ?? 0
    this.light = mix(this.light, lift, 1 - Math.exp(-dt / LAG))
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
      const k = Math.exp(-GRIP * clamp(1 - this.light / this.hold, 0, 1) * dt)
      f.vx *= k
      f.vz *= k
    }
    const r = (td.reading = readings(td.ground, f.pose(), foot))
    const strike = struck(r)
    if (strike) return this.end(strike)
    const [lf, lr, rf, rr] = foot.skids
    this.rear = Math.min(lr.gap, rr.gap)
    if (this.rear <= 0) {
      if (zone.onBar(lr) && zone.onBar(rr)) this.leave()
      else return this.end('Tail low · skids caught')
      return
    }
    if (gap > LIFTED) {
      this.leave()
      return
    }
    // Off the edge the toes slide free of the snow until the lift takes the weight.
    if (!this.released && !(zone.onBar(lf) && zone.onBar(rf))) this.release()
    if (this.released || this.done) return
    this.dry = lift > 0 ? 0 : this.dry + dt
    if (this.dry > DRY) return this.release()

    const speed = Math.hypot(f.vx, f.vz)
    const rear = Math.max(lr.gap, rr.gap)
    // Lift above the hold is only advice: the toes rise, and off the snow they break the hold.
    const cue =
      this.light < LIGHT * this.hold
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
      if ((this.broken += dt) > GRACE) this.lapse()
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
    // The group steps out over the hold and, if it starts again, back in over a second.
    this.unload = Math.max(this.unload - dt, clamp((this.held - UNLOAD) / (SETTLE - UNLOAD), 0, 1))
    this.out()
    td.progress = Math.min(1, this.held / SETTLE)
    if (this.held < SETTLE) return
    this.finish()
    td.locked = zone.site
    newLeg(f)
    return this.arrive((lf.x + rf.x) / 2, (lf.z + rf.z) / 2)
  }

  arrive(x, z) {
    const { zone, first, moves: m } = this
    const [, v] = zone.local(x, z)
    const n = m[0] || 1
    const rms = Math.sqrt(Math.max(0, m[3] / n - (m[1] / n) ** 2 + m[4] / n - (m[2] / n) ** 2))
    // Steadiness on the bar takes the place of softness.
    const share = { ...shares(first), precision: 1 - Math.abs(v) / zone.shape.b, softness: 1 - rms / STEADY }
    const { site } = zone
    const result = score2(share, first, { tip: 'Hold the toes steady', label: 'Steadiness' })
    return { type: 'arrival', site, courses: site.courses, first, ...result, toeIn: true }
  }

  // The attempt ends: the aircraft slides off the bar down the approach side, where the ground
  // falls away, whichever way it faces.
  release() {
    const f = this.td.flight
    this.released = true
    this.lapse()
    this.td.progress = 0
    this.cue = 'Hold power'
    const { heading } = this.zone.site
    f.vx -= BACK_OFF * Math.sin(heading)
    f.vz += BACK_OFF * Math.cos(heading)
  }

  end(reason) {
    this.first.ended = this.td.flight.pose()
    this.leave()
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
    c.font = '700 12px "Barlow Condensed", sans-serif'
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
    c.font = '700 12px "Barlow Condensed", sans-serif'
    c.fillStyle = toe && (toe.rear < REAR[0] || toe.rear > REAR[1]) ? amber : cyan
    c.fillText('Tail ' + short(Math.max(0, lift(lr, rr))), x, y + radius * 0.9)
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
