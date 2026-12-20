// Speed feel for the chase camera (#159): a spring that lets the eye fall back under
// acceleration and swing wide through a turn, a look into the turn, trauma-based shake and a
// boost field-of-view kick. Everything here reads race state and never writes it, and none of it
// reaches the replay tape: the renderer owns one CameraFeel and feeds it a frame at a time.
// No three.js, so the maths runs in Node tests.
import { clamp } from './terrain.js'

export const tuning = {
  // Velocity filters (s). The eye lags by the gap between a slow and a fast estimate of its own
  // velocity, times lag (s), so a steady run has no lag and a boost or a turn has some.
  fast: 0.05,
  slow: 0.3,
  lag: 0.12,
  maxLag: 1.1,
  // Look into the turn: metres of aim per rad/s of heading change, filtered over look seconds.
  turn: 1,
  maxTurn: 0.7,
  look: 0.15,
  // Trauma decays linearly per second. Shake is trauma squared times smooth noise, in radians.
  decay: 0.9,
  shake: { yaw: 0.03, pitch: 0.026, roll: 0.04 },
  rate: 23,
  // Feeds. impact: trauma per unit of landing speed / 17. boost: on the first frame of a boost,
  // and a floor of hum × boostFlash while it lasts. bump: per second per m/s of leg travel.
  impact: 0.55,
  boost: 0.3,
  hum: 0.3,
  bump: 0.5,
  shock: 0.5,
  // Field of view kick in degrees: boostFlash × kick, a rush adds rush, the first boost frame
  // adds punch that fades at punchDecay per second.
  kick: 6,
  rush: 2,
  punch: 4,
  punchDecay: 6,
  // A frame further than this from the last one (m) is a cut, not motion.
  cut: 8,
}

// Smooth noise in [-1, 1]: three sines at incommensurate rates.
export function noise(t, seed) {
  return (
    (Math.sin(t * 1.0 + seed) +
      0.6 * Math.sin(t * 2.31 + seed * 1.7) +
      0.35 * Math.sin(t * 4.17 + seed * 2.9)) /
    1.95
  )
}

const ease = (dt, tau) => 1 - Math.exp(-dt / tau)

export class CameraFeel {
  trauma = 0
  constructor() {
    this.reset()
  }
  // Forget motion history, for a cut, a new race or a return from the range or replay.
  reset() {
    this.cut()
    this.punch = 0
    this.clock = 0
    this.impact = null
    this.boosting = false
    this.shock = 0
    this.trauma = 0
  }
  // Forget only the eye's motion, keeping trauma, for a jump of the base camera.
  cut() {
    this.last = null
    this.fast = { x: 0, z: 0 }
    this.slow = { x: 0, z: 0 }
    this.heading = null
    this.yawRate = 0
  }
  // Public entry for other feedback (landings, knockdowns, #160): amount from 0 to 1.
  addTrauma(amount) {
    if (Number.isFinite(amount)) this.trauma = clamp(this.trauma + amount, 0, 1)
  }
  // Read the race for landings, boost and bumps. r is live race state and is never written.
  sense(r, dt) {
    if (r.impact && r.impact !== this.impact && r.impact.t < 0.2)
      this.addTrauma(tuning.impact * clamp(r.impact.speed / 17, 0, 1))
    this.impact = r.impact
    const onset = !!r.boosting && !this.boosting
    this.boosting = !!r.boosting
    if (onset) {
      this.addTrauma(tuning.boost)
      this.punch = 1
    }
    const contact = r.contact
    if (contact && !r.air && !r.ramp) {
      const pace = clamp(r.speed / 40, 0, 1)
      const legs = Math.abs(contact.legs?.velocity ?? 0)
      this.addTrauma(dt * tuning.bump * pace * clamp(legs - 0.4, 0, 2))
      if ((contact.shock ?? 0) > this.shock + 0.5) this.addTrauma(tuning.shock)
    }
    this.shock = contact?.shock ?? 0
    this.trauma = Math.max(this.trauma, tuning.hum * (r.boostFlash ?? 0))
  }
  // Turn today's chase framing into the felt one. eye and focus are {x, y, z} in metres and fov
  // is in degrees. With calm (reduce motion) they come back as given, the very same values,
  // and shake is zero. Otherwise returns new values plus shake angles in radians.
  frame(r, dt, { eye, focus, fov }, calm = false) {
    // A first frame, a pause or a clock reset gives no usable dt.
    dt = dt > 0 ? Math.min(dt, 0.1) : 0
    this.clock += dt
    this.sense(r, dt)
    this.trauma = Math.max(0, this.trauma - dt * tuning.decay)
    this.punch = Math.max(0, this.punch - dt * tuning.punchDecay)
    const moved = this.move(eye, dt)
    if (calm) return { eye, focus, fov, yaw: 0, pitch: 0, roll: 0 }
    const lagX = clamp((this.slow.x - this.fast.x) * tuning.lag, -tuning.maxLag, tuning.maxLag)
    const lagZ = clamp((this.slow.z - this.fast.z) * tuning.lag, -tuning.maxLag, tuning.maxLag)
    const s = moved ? 1 : 0
    const look = clamp(this.yawRate * tuning.turn, -tuning.maxTurn, tuning.maxTurn) * s
    const h = this.heading ?? { x: 0, z: 0 }
    const kick =
      (r.boostFlash ?? 0) * tuning.kick + (r.rush > 0 ? tuning.rush : 0) + this.punch * tuning.punch
    const shake = this.trauma * this.trauma
    const t = this.clock * tuning.rate
    return {
      eye: { x: eye.x + lagX * s, y: eye.y, z: eye.z + lagZ * s },
      focus: { x: focus.x - h.z * look, y: focus.y, z: focus.z + h.x * look },
      fov: fov + kick,
      yaw: shake * tuning.shake.yaw * noise(t, 1.3),
      pitch: shake * tuning.shake.pitch * noise(t, 4.1),
      roll: shake * tuning.shake.roll * noise(t, 7.7),
    }
  }
  // Track the base eye's horizontal velocity and heading. Returns false on the first frame or a
  // cut, when there is no motion to feel yet.
  move(eye, dt) {
    const last = this.last
    this.last = { x: eye.x, z: eye.z }
    if (!last || dt <= 0) return !!last
    const vx = (eye.x - last.x) / dt,
      vz = (eye.z - last.z) / dt
    if (Math.hypot(eye.x - last.x, eye.z - last.z) > tuning.cut) {
      this.cut()
      this.last = { x: eye.x, z: eye.z }
      return false
    }
    if (!this.heading) {
      this.fast = { x: vx, z: vz }
      this.slow = { x: vx, z: vz }
    }
    const f = ease(dt, tuning.fast),
      w = ease(dt, tuning.slow)
    this.fast.x += (vx - this.fast.x) * f
    this.fast.z += (vz - this.fast.z) * f
    this.slow.x += (vx - this.slow.x) * w
    this.slow.z += (vz - this.slow.z) * w
    const speed = Math.hypot(this.fast.x, this.fast.z)
    if (speed < 1) return true
    const h = { x: this.fast.x / speed, z: this.fast.z / speed }
    if (this.heading) {
      // Sine of the heading change: positive when turning from +x towards +z.
      const rate = (this.heading.x * h.z - this.heading.z * h.x) / dt
      this.yawRate += (rate - this.yawRate) * ease(dt, tuning.look)
    }
    this.heading = h
    return true
  }
}

// Speed-line strength from 0 to 1: a hint from 30 m/s, most of it from the boost.
export const speedLines = (r) =>
  clamp(
    clamp(((r.air?.forward ?? r.speed) - 30) / 12, 0, 1) * 0.35 +
      (r.boostFlash ?? 0) * 0.65 +
      (r.rush > 0 ? 0.15 : 0),
    0,
    1,
  )
