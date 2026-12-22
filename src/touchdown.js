import { RING_RADIUS } from './flight-sites.js'
import { clamp, mix } from './terrain.js'

// Metres, seconds and radians. Share these limits and the unrounded readings
// with the instruments, including when the pilot diverts without retargeting.
export const landingLimits = {
  radius: RING_RADIUS,
  speed: 2,
  descent: 1.5,
  tilt: (8 * Math.PI) / 180,
  settle: 1,
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const gap = (foot) => Math.min(foot.skidGap, foot.mainGap, foot.tailGap, foot.bellyGap)

// Endpoints suffice for containment in a circle. Departure needs the
// closest point of each runner, since the middle can still cross the rim.
function outsideRing(site, a, b, ring) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const x = site.x - a.x,
    z = site.z - a.z
  const length2 = dx * dx + dz * dz
  const t = length2 ? clamp((x * dx + z * dz) / length2, 0, 1) : 0
  return Math.hypot(x - t * dx, z - t * dz) > ring
}

// Flight rules 2 sizes the ring per site and adds the nearest site's landing zone (#346).
export function readings(ground, pose, foot = ground.footprint(pose)) {
  const { x, z, heading, vx, vy, vz } = pose
  const c = Math.cos(heading),
    s = Math.sin(heading)
  // Undo yaw on the surface normal, then solve the airframe's YXZ rotation.
  const n = ground.normal(x, z)
  const pitch = pose.pitch - Math.atan2(c * n.z - s * n.x, n.y)
  const bank = pose.bank - Math.asin(clamp(c * n.x + s * n.z, -1, 1))
  const speed = Math.hypot(vx, vz),
    descent = Math.max(0, -vy)
  const nearest = ground.sites.reduce((a, b) => (distance(pose, a) < distance(pose, b) ? a : b))
  const dx = nearest.x - x,
    dz = nearest.z - z
  const right = c * dx + s * dz,
    forward = s * dx - c * dz
  const ring = ground.ring(nearest),
    zone = ground.zone?.(nearest)
  const edge = zone?.edge(foot.skids) ?? ring - Math.max(...foot.skids.map((p) => distance(p, nearest)))
  let surface = foot.blocked ? 'Climb · ' + foot.blocked : null
  if (foot.mainGap <= 0) surface = 'Main rotor strike'
  else if (foot.tailGap <= 0) surface = 'Tail rotor strike'
  else if (foot.bellyGap <= 0) surface = 'Fuselage strike'
  let position = null
  if (!foot.site) {
    if (Math.abs(right) > Math.abs(forward)) position = right > 0 ? 'Move right' : 'Move left'
    else position = forward > 0 ? 'Move forward' : 'Move back'
  }
  const reasons = {
    surface,
    position,
    speed: speed > landingLimits.speed ? 'Slow down' : null,
    descent: descent > landingLimits.descent ? 'Ease descent' : null,
    pitch: Math.abs(pitch) > landingLimits.tilt + 1e-12 ? (pitch > 0 ? 'Lower nose' : 'Raise nose') : null,
    bank:
      Math.abs(bank) > landingLimits.tilt + 1e-12
        ? bank > 0
          ? 'Raise right side'
          : 'Raise left side'
        : null,
  }
  const unsafe = reasons.surface || reasons.speed || reasons.descent || reasons.pitch || reasons.bank
  return {
    ...foot,
    pose,
    nearest,
    ring,
    zone,
    distance: distance(pose, nearest),
    edge,
    speed,
    descent,
    pitch,
    bank,
    reasons,
    unsafe,
    correction: unsafe || reasons.position,
  }
}

export function landingGrade({ distance, speed, descent }, ring = RING_RADIUS) {
  const precision = 40 * clamp(1 - distance / ring, 0, 1)
  const drift = 30 * clamp(1 - speed / landingLimits.speed, 0, 1)
  const softness = 30 * clamp(1 - descent / landingLimits.descent, 0, 1)
  const points = Math.round(precision + drift + softness)
  const grade = points >= 90 ? 'S' : points >= 75 ? 'A' : points >= 50 ? 'B' : 'C'
  const loss = Math.max(40 - precision, 30 - drift, 30 - softness)
  let tip = 'Perfect landing'
  if (loss > 0) {
    if (loss === 40 - precision) tip = 'Land closer to the centre'
    else tip = loss === 30 - drift ? 'Slow down' : 'Ease descent'
  }
  return { points, grade, precision, drift, softness, loss, tip }
}

// Sweep at most a metre at a time, even in fast cruise. On a crossing,
// locate the first strike before applying ground friction or levelling the
// skids. Otherwise a frame ending just inside the ring could count a slide.
function sweep(ground, before, after) {
  const steps = Math.max(1, Math.ceil(distance(before, after)))
  function sample(t) {
    const pose = { ...after }
    if (t < 1) for (const key in pose) pose[key] = mix(before[key], after[key], t)
    return { t, pose, foot: ground.footprint(pose) }
  }
  for (let i = 1; i <= steps; i++) {
    let hit = sample(i / steps)
    if (gap(hit.foot) <= 0) {
      let low = (i - 1) / steps
      for (let j = 0; j < 32; j++) {
        const mid = sample((low + hit.t) / 2)
        if (gap(mid.foot) <= 0) hit = mid
        else low = mid.t
      }
      return hit
    }
    if (i === steps) return hit
  }
}

// Recover level and stationary. Leave room for even a 15 m/s departure
// with two seconds to react and 6 m/s² braking before the next obstacle.
function recoveryClimb(ground, pose) {
  let climb = 0
  for (let d = 0; d <= 60; d += 4) {
    const x = pose.x + d * Math.sin(pose.heading),
      z = pose.z - d * Math.cos(pose.heading)
    climb = Math.max(climb, 20 - gap(ground.footprint({ ...pose, x, z })))
  }
  return Math.ceil(climb)
}

export class Touchdown {
  constructor(flight) {
    this.ground = flight.ground
    this.flight = flight
    this.reading = readings(this.ground, flight.pose())
    this.parked = this.reading.supported
    this.locked = this.parked ? this.reading.site : null
    this.first = null
    this.progress = 0
    this.recent = null
  }

  // Call instead of Flight.update. Pausing, changing views and choosing a
  // destination need no contact reset. Events are returned exactly once.
  update(elapsed, controls) {
    let event
    // Rules 2 ignores the pilot through a strike (#351).
    if (this.stage?.still) controls = {}
    this.controls = controls
    this.flight.update(elapsed, controls, (before, flight, dt) => {
      event = this.step(before, dt)
      if (event) return false
    })
    return event
  }

  step(before, dt) {
    const { flight, ground } = this
    // Flight rules 2's slope and toe-in landings run as stages (#347, #348).
    if (this.stage) return this.stage.step(before, dt)
    if (this.parked || this.first) {
      if (flight.vy <= 0) {
        // Ground friction holds the skids, but let the rotors keep spinning.
        Object.assign(flight, before, { rotor: flight.rotor, rotorAngle: flight.rotorAngle })
        this.reading = readings(ground, flight.pose())
        if (this.reading.supported) {
          if (this.parked) return
          return this.settle(dt)
        }
      }
      this.parked = false
      this.first = null
      this.progress = 0
      this.recent = null
    }

    // While departing, one corner may dip faster than we climb. Let it
    // pivot on the snow until the gear is clear, without scoring a taxi.
    const departing = this.reading.skidGap <= 1e-7 && before.vy >= 0
    if (departing && flight.vy > 0) {
      const next = ground.footprint(flight)
      if (next.clear && next.skidGap <= 0) {
        flight.y -= next.skidGap
        this.reading = readings(ground, flight.pose())
        return
      }
    }

    const { pose, foot, t } = sweep(ground, before, flight.pose())
    const first = readings(ground, pose, foot)
    if (gap(foot) > 0) {
      this.reading = first
      if (gap(foot) >= 40) this.recent = { x: pose.x, y: pose.y, z: pose.z, heading: pose.heading }
      if (this.locked) {
        const [leftFront, leftRear, rightFront, rightRear] = foot.skids
        const ring = ground.ring(this.locked)
        if (
          outsideRing(this.locked, leftFront, leftRear, ring) &&
          outsideRing(this.locked, rightFront, rightRear, ring)
        )
          this.locked = null
      }
      return
    }
    const staged = !departing && flight.model?.touch(this, first)
    if (staged) return staged.event
    if (first.unsafe) return this.recover(first, first.unsafe)

    // Arrest motion at the first skid, let the weight settle onto the
    // surface and recheck all four contacts at the supported attitude.
    Object.assign(flight, {
      x: pose.x,
      z: pose.z,
      y: pose.y,
      heading: pose.heading,
      pitch: pose.pitch - first.pitch,
      bank: pose.bank - first.bank,
      vx: 0,
      vy: 0,
      vz: 0,
      yawRate: 0,
    })
    flight.y -= ground.footprint(flight).skidGap
    this.reading = readings(ground, flight.pose())
    if (!this.reading.supported) return this.recover(first, this.reading.unsafe || 'Uneven ground')
    this.first = first
    return this.settle((1 - t) * dt, departing)
  }

  settle(dt, departing = false) {
    const { first, reading } = this
    const site = first.site
    // Rules 2: the whole skids on a toe-in bar park, but only the toes earn the drop (#348).
    const toes = first.zone?.kind === 'toe-in'
    if (departing || reading.site !== site || site?.role !== 'drop' || site === this.locked || toes) {
      this.progress = 0
      this.parked = true
      this.flight.model?.landed(this.flight, reading.site?.role !== 'drop' && reading.site)
      return { type: 'parked', site: reading.site, first }
    }
    this.progress += dt / landingLimits.settle
    if (this.progress < 1 - 1e-10) return
    this.progress = 1
    this.parked = true
    this.locked = site
    this.flight.model?.landed(this.flight, site)
    const grade = this.flight.model?.grade(first) ?? landingGrade(first)
    return { type: 'arrival', site, courses: site.courses, first, ...grade }
  }

  recover(first, reason) {
    const { ground, flight, recent } = this
    let fix = recent
    if (!fix || distance(fix, first.pose) > 500 || recoveryClimb(ground, fix) > 0) {
      if (first.distance <= 500) fix = ground.approach(first.nearest)
      else {
        const { x, y, z, heading } = first.pose
        fix = { x, y, z, heading }
        fix.y += Math.max(100, recoveryClimb(ground, fix))
      }
    }
    const staged = flight.model?.strike(this, first, reason, fix)
    if (staged) return staged
    flight.restore({ ...fix, rotor: 1, rotorAngle: flight.rotorAngle })
    this.reading = readings(ground, flight.pose())
    this.recent = null
    return { type: 'impact', reason, first, recovery: flight.pose() }
  }
}
