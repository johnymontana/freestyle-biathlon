import { readings } from './touchdown.js'
import { clamp } from './terrain.js'

// Flight rules 2's hard landings and strikes (#351), as stages that Touchdown steps in place of
// its own contact. A firm contact breaks a landing limit by a little and stays where it is; a
// strike is anything worse, shown for SEQUENCE seconds with the controls dead before the pilot has
// the aircraft back on the approach. They set plain numbers on the flight that flight-snow.js
// draws: `burst`, the snow thrown up at `burstAt`, and `fade`, the screen's.
const DEG = Math.PI / 180
const FIRM = { speed: 4, descent: 3, tilt: 12 * DEG }, // what a firm contact may reach
  BOUNCE = 0.3, // metres, once
  HOP = 0.5, // seconds it takes
  SLIDE = 4, // m/s² of drag on the snow
  LEAVE = 0.5, // lift above this takes off again
  PUFF = 0.8, // seconds a firm contact's snow hangs
  SEQUENCE = 1.6,
  PLACED = 0.9, // when the aircraft is back at the recovery fix, behind the white
  WHITEN = [0.5, 0.8],
  CLEAR = [0.93, 1.55],
  DIM = [0.3, 0.88], // with reduced motion: a slower cross-fade through a dim blue
  JOLT = 0.4, // seconds the cabin shudders
  GROUNDED = 3 // strikes on one leg that ground an Expert flight
const ramp = (t, [a, b]) => clamp((t - a) / (b - a), 0, 1)

export function clearCounts(flight) {
  // This flight's strikes and hard landings, and this leg's: since the last marked stop.
  flight.strikes = flight.firm = 0
  flight.fade = flight.burst = flight.jolt = 0
  flight.burstAt = null
  // The group outside is not drawn while this is set (#352).
  flight.striking = false
  newLeg(flight)
}

export function newLeg(flight) {
  flight.leg = { strikes: 0, firm: 0 }
  // A strike on this approach, which costs the next landing its stable-approach points.
  flight.struck = false
  // A hard landing not yet flown clear of, which keeps the next arrival at C.
  flight.hard = false
  // The easiest Handling flown on this leg, for the badge of a best (#350).
  flight.easiest = 'expert'
}

// The drawn cabin's shudder in radians.
export const shudder = (flight) =>
  flight.jolt && !flight.reduceMotion
    ? 1.6 * DEG * Math.exp(-flight.jolt / 0.12) * Math.sin(75 * flight.jolt)
    : 0

export const isFirm = ({ reasons, speed, descent, pitch, bank }) =>
  !reasons.surface &&
  speed <= FIRM.speed &&
  descent <= FIRM.descent &&
  Math.abs(pitch) <= FIRM.tilt + 1e-12 &&
  Math.abs(bank) <= FIRM.tilt + 1e-12

const throwSnow = (flight, { x, z }) => (flight.burstAt = { x, z })

// A firm first contact: one damped bounce, a slide to a stop, then Touchdown settles it as usual.
export function hard(td, first) {
  const { flight } = td
  flight.firm++
  flight.leg.firm++
  flight.hard = true
  throwSnow(flight, first.pose)
  td.stage = new Firm(td, first)
  return { event: { type: 'firm', reason: 'Hard landing', banner: 'Hard landing', site: first.site } }
}

class Firm {
  constructor(td, first) {
    const { pose } = first
    const { vx, vz } = pose
    Object.assign(this, { td, first, t: 0, vx, vz, cue: 'Hard landing' })
    this.x = pose.x
    this.z = pose.z
    this.pitch = pose.pitch
    this.bank = pose.bank
    this.place(0)
  }

  // On the surface under the skids, `up` metres into the bounce, easing onto its attitude.
  place(up) {
    const { td, x, z, vx, vz } = this
    const f = td.flight
    const k = clamp(this.t / HOP, 0, 1)
    Object.assign(f, { x, z, vx, vz, vy: 0, yawRate: 0, heading: this.first.pose.heading })
    Object.assign(f, { pitch: 0, bank: 0 })
    const flat = readings(td.ground, f.pose())
    f.pitch = this.pitch + k * (-flat.pitch - this.pitch)
    f.bank = this.bank + k * (-flat.bank - this.bank)
    f.y -= td.ground.footprint(f).skidGap - up
    td.reading = readings(td.ground, f.pose())
  }

  step(before, dt) {
    const { td } = this
    const f = td.flight
    this.t += dt
    f.burst = 0.7 * (1 - ramp(this.t, [0, PUFF]))
    const landed = this.t >= HOP
    if (landed && (td.controls?.lift ?? 0) > LEAVE) return this.done()
    const speed = Math.hypot(this.vx, this.vz)
    const slower = landed ? Math.max(0, speed - SLIDE * dt) : speed
    const k = speed ? slower / speed : 0
    this.x += (this.vx * (1 + k) * dt) / 2
    this.z += (this.vz * (1 + k) * dt) / 2
    this.vx *= k
    this.vz *= k
    f.y = before.y
    this.place(landed ? 0 : BOUNCE * Math.sin((Math.PI * this.t) / HOP))
    const { surface } = td.reading.reasons
    if (surface) return this.strike(surface)
    if (!landed || slower > 0) return
    this.done()
    if (!td.reading.supported) return td.recover(td.reading, td.reading.unsafe || 'Uneven ground')
    // A new object: the tour reads each contact once, and the firm event was the first of it.
    td.first = { ...this.first, firm: true }
    return td.settle(0)
  }

  done() {
    this.td.stage = null
    this.td.flight.burst = 0
  }

  strike(reason) {
    this.done()
    return this.td.recover(this.td.reading, reason)
  }
}

// A strike at `first`, to end at the recovery fix. The impact event comes at once, `back` or
// `grounded` when the aircraft is placed, and `recovered` when the controls are live again.
export function strike(td, first, reason, fix) {
  const { flight } = td
  flight.strikes++
  flight.leg.strikes++
  flight.struck = flight.striking = true
  const grounded = flight.handling === 'expert' && flight.leg.strikes >= GROUNDED
  td.stage = new Strike(td, first, reason, fix, grounded)
  td.progress = 0
  td.parked = false
  td.first = td.recent = null
  return { type: 'impact', reason, banner: 'Strike · ' + reason, first, recovery: td.stage.fix }
}

class Strike {
  // Touchdown passes no controls while this is set.
  still = true
  constructor(td, first, reason, fix, grounded) {
    const { x, y, z, heading } = fix
    Object.assign(this, { td, reason, grounded, t: 0, placed: false, cue: reason })
    this.fix = { x, y, z, heading, rotor: 1 }
    // A stage ends where it has brought the aircraft, past its first contact.
    this.at = { ...(first.ended ?? first.pose), vx: 0, vy: 0, vz: 0, yawRate: 0 }
    throwSnow(td.flight, this.at)
    this.hold()
  }

  hold() {
    const { td } = this
    const f = td.flight
    Object.assign(f, this.at, { rotor: f.rotor, rotorAngle: f.rotorAngle })
    td.reading = readings(td.ground, f.pose())
  }

  // Put the aircraft at a pose, there until the sequence ends.
  place(pose) {
    const { flight } = this.td
    flight.restore({ ...pose, rotorAngle: flight.rotorAngle })
    this.at = flight.pose()
    this.td.recent = null
    this.hold()
  }

  step(before, dt) {
    const { td } = this
    const f = td.flight
    this.t += dt
    const { t } = this
    f.jolt = t < JOLT ? t : 0
    f.burst = t < PLACED ? ramp(t, [0, 0.12]) : 0
    f.fade = t < PLACED ? ramp(t, f.reduceMotion ? DIM : WHITEN) : 1 - ramp(t, CLEAR)
    this.hold()
    if (t >= PLACED && !this.placed) {
      this.placed = true
      this.place(this.fix)
      const banner = `Strike · ${this.reason} · back on approach`
      return { type: this.grounded ? 'grounded' : 'back', reason: this.reason, banner }
    }
    if (t < SEQUENCE) return
    td.stage = null
    f.fade = f.burst = f.jolt = 0
    f.striking = false
    return { type: 'recovered', title: this.grounded ? 'Aircraft grounded · three strikes' : undefined }
  }
}

// Three strikes on one leg on Expert (#351): the leg starts again, parked at the last marked stop.
// Fills in the event's banner. A caller that does not do this flies on from the approach.
export function restart(td, tour, event) {
  const site = tour.resume()
  const { x, z, heading } = site
  td.stage.place({ x, z, y: td.ground.height(x, z), heading })
  td.parked = true
  td.locked = site
  newLeg(td.flight)
  event.banner = 'Aircraft grounded · restart from ' + site.name
}
