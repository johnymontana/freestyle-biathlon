import { density } from './flight-air.js'
import { legGrade } from './flight-grades.js'
import {
  ASSISTED,
  AVAILABLE,
  TRANSIENT,
  TRANSIENT_SECONDS,
  cushion,
  groundEffectHeight,
  loadFor,
  required,
} from './flight-power.js'
import { W, H, clamp, mix } from './terrain.js'

const DEG = Math.PI / 180
const TILT = 20 * DEG
export const ORDINARY = 70
const FAST = 600
export const THRUST = 7
export const BOOST = 45
const BRAKE = 6
const MARGIN = 12
// Rules 2 drag through the air (#342): 0.35 per m/s up to 12 m/s, so a hover drifts with the
// wind, then 0.15 per m/s more, so steady speed keeps rising with the stick.
const airDrag = (rel) => (rel <= 12 ? 0.35 * rel : 4.2 + 0.15 * (rel - 12))
// The climb above what the margin allows falls at the rate lift raises it.
const LIFT = 8
// Seconds with lift released, or power to spare, before the transient refills.
const REST = 8
const LEAN_FADE = 3
const STILL = { wx: 0, wy: 0, wz: 0, speed: 0, from: 0, gustiness: 0, turbulence: 0 }

function fastRamp(speed) {
  return Math.max(0, speed ** 2 - ORDINARY ** 2) / (2 * BOOST)
}

// Include two seconds to respond, the fast-to-ordinary ramp, room to
// counter-tilt to a stop and another 150 m to manoeuvre.
function brakingRoom(speed) {
  const ordinary = Math.min(speed, ORDINARY)
  return fastRamp(speed) + 2 * speed + ordinary ** 2 / (2 * BRAKE) + 150
}

// Full speed needs 5.7 km to stop. Every park boundary vertex has more
// than 9 km of grid beyond it.
const EDGE = brakingRoom(FAST)

// Allow a 30 m/s descent, eased in and out at 8 m/s². Fly the last
// 407 m of braking from 70 to 4 m/s, then leave 40 m for alignment.
function approachRoom(height) {
  const descent = (height - 12 + (30 ** 2 + 29 ** 2) / 16) / 30
  return (Math.max(11, descent) + 2 - 11) * ORDINARY + 407 + 40
}

// Shed excess speed at BOOST, as the cruise exit does, then brake.
const STOP = ORDINARY ** 2 / (2 * BRAKE)

function outward(position, velocity, extent) {
  const room = (velocity > 0 ? extent - position : position) - MARGIN
  const limit =
    room > STOP
      ? Math.sqrt(ORDINARY ** 2 + 2 * BOOST * (room - STOP))
      : Math.sqrt(2 * BRAKE * Math.max(0, room))
  return clamp(velocity, -limit, limit)
}

// World metres from the NW corner to the skid midpoint, Y up. Heading and
// track turn clockwise from north. Positive pitch raises the nose and bank
// lowers the right side, all in radians (YXZ: pitch, -heading, -bank).
export class Flight {
  // Rules 1 ignores the options; rules 2 (ADR 0049) reads them. `air` is createAir's air mass
  // (calm when left out). The caller sets `objective`, the tour objective's course, every
  // frame: the air between sites and the group aboard follow its drop.
  constructor(ground, pose, { rules = 1, handling = 'standard', air = null } = {}) {
    this.ground = ground
    this.rules = rules
    this.handling = handling
    this.air = air
    this.objective = null
    this.clock = this.leanPitch = this.leanBank = 0
    this.restore(pose)
  }
  restore({
    x,
    y,
    z,
    vx = 0,
    vy = 0,
    vz = 0,
    heading = 0,
    pitch = 0,
    bank = 0,
    yawRate = 0,
    rotor = 0,
    rotorAngle = 0,
  }) {
    Object.assign(this, { x, y, z, vx, vy, vz, heading, pitch, bank, yawRate, rotor, rotorAngle })
    this.power = rotor * 0.6
    this.cruising = this.canCruise = this.terrainWarning = this.edgeWarning = false
    // Rules 2 state, reset with the pose so a recovery starts with a fresh transient.
    this.topping = this.rest = this.required = this.margin = this.airspeed = this.updraft = 0
    this.spent = false
    this.wind = null
  }
  pose() {
    const { x, y, z, vx, vy, vz, heading, pitch, bank, yawRate, rotor, rotorAngle } = this
    return { x, y, z, vx, vy, vz, heading, pitch, bank, yawRate, rotor, rotorAngle }
  }
  // The hover hold's drawn cabin lean (#342), fading out over the last LEAN_FADE metres so the
  // model and the instruments agree at skid contact.
  get lean() {
    const k = this.rules === 2 ? clamp(this.height / LEAN_FADE, 0, 1) : 0
    return { pitch: this.leanPitch * k, bank: this.leanBank * k }
  }
  get groundspeed() {
    return this.speed
  }
  get speed() {
    return Math.hypot(this.vx, this.vz)
  }
  get track() {
    return this.speed ? Math.atan2(this.vx, -this.vz) : this.heading
  }
  get height() {
    return this.y - this.ground.height(this.x, this.z)
  }
  get altitude() {
    return this.y
  }
  get load() {
    if (this.loaded?.objective !== this.objective)
      this.loaded = { objective: this.objective, load: loadFor(legGrade(this.objective).guests) }
    return this.loaded.load
  }
  // Rules 2 counts airspeed, with room for the wind to change between steps.
  get slowing() {
    if (this.rules === 2) return !this.cruising && this.airspeed > ORDINARY + 0.5
    return !this.cruising && this.speed > ORDINARY + 1e-6
  }

  // Apply the frame's cruise command only once. Sweep contact here, before
  // the next substep. The callback receives the old pose and unconstrained
  // aircraft, can apply a ground response, and can return false to stop.
  update(elapsed, controls, onStep) {
    const dt = clamp(elapsed, 0, 0.12)
    const n = Math.ceil(dt * 90)
    for (let i = 0; i < n; i++) {
      const before = onStep && this.pose()
      this.#step(dt / n, controls, i === 0 && !!controls.commands?.includes('cruise'))
      if (onStep?.(before, this, dt / n) === false) break
    }
  }

  #step(dt, { pitch = 0, bank = 0, yaw = 0, lift = 0 }, toggle) {
    const spin = this.rotor
    this.rotor = spin + dt / 3
    if (this.rotor > 1 - 1e-10) this.rotor = 1
    this.rotorAngle += (spin + this.rotor) * 6 * Math.PI * dt
    const inputTilt = Math.hypot(pitch, bank)
    if (this.rules === 2) this.#breathe(dt, lift)
    else this.power = this.rotor * (0.6 + 0.25 * lift + 0.15 * Math.min(1, inputTilt))
    if (spin < 1) return

    const response = 1 - Math.exp(-dt / 0.35)
    const oldPitch = this.pitch,
      oldBank = this.bank,
      oldYawRate = this.yawRate
    this.pitch = mix(oldPitch, -pitch * TILT, response)
    this.bank = mix(oldBank, bank * TILT, response)
    this.yawRate = mix(oldYawRate, yaw * 55 * DEG, 1 - Math.exp(-dt / 0.2))
    const turn = ((this.yawRate + oldYawRate) * dt) / 2
    const s = Math.sin(this.heading + turn / 2),
      c = Math.cos(this.heading + turn / 2)
    this.heading += turn

    // Tilt applies a force in body space. Yaw never rotates world velocity.
    const forward = -(this.pitch + oldPitch) / (2 * TILT),
      right = (this.bank + oldBank) / (2 * TILT)
    const tilt = Math.hypot(forward, right)
    const ax = (s * forward + c * right) / Math.max(1, tilt)
    const az = (-c * forward + s * right) / Math.max(1, tilt)
    const speed = this.speed
    const fx = speed ? this.vx / speed : s,
      fz = speed ? this.vz / speed : -c
    const steering = ((s * pitch + c * bank) * -fz + (-c * pitch + s * bank) * fx) / Math.max(1, inputTilt)
    this.#checkPath(speed, fx, fz, steering, toggle)

    // Extra thrust is along travel only. On exit bleed off excess speed
    // without snapping sideways motion to the nose or braking to a hover.
    const boost = this.cruising ? (BOOST - THRUST) * Math.max(0, ax * fx + az * fz) : 0
    let vx, vz, nextY
    if (this.rules === 2) {
      // Drag acts through the air, less any wind the hover hold cancels. Ordinary speed is an
      // airspeed, so a headwind costs ground speed.
      const [dx, dz] = this.#hold(pitch, bank, s, c, response)
      const { wx, wz } = this.wind
      const rx = this.vx - dx,
        rz = this.vz - dz
      const rel = Math.hypot(rx, rz)
      const drag = rel && (airDrag(rel) * (1 - Math.min(1, tilt))) / rel
      vx = this.vx + (THRUST * ax + boost * fx - drag * rx) * dt
      vz = this.vz + (THRUST * az + boost * fz - drag * rz) * dt
      const cap = this.cruising ? FAST : Math.max(ORDINARY, this.airspeed - BOOST * dt)
      const scale = cap / Math.max(cap, Math.hypot(vx - wx, vz - wz))
      vx = wx + (vx - wx) * scale
      vz = wz + (vz - wz) * scale
      // Vertical air carries the aircraft. The power margin caps the climb through it and
      // sinks the aircraft when negative. Cruise is transit.
      const wy = this.updraft
      const climb = this.vy - wy
      let next = clamp(climb * Math.exp(-0.09 * (1 - Math.abs(lift)) * dt) + lift * LIFT * dt, -30, 40)
      if (!this.cruising) {
        const ceiling = clamp(60 * this.margin, -6, 40)
        next = Math.min(next, Math.max(ceiling, climb - LIFT * dt))
      }
      nextY = next + wy
    } else {
      const drag = Math.min(THRUST, speed * 0.125) * (1 - Math.min(1, tilt))
      vx = this.vx + (THRUST * ax + (boost - drag) * fx) * dt
      vz = this.vz + (THRUST * az + (boost - drag) * fz) * dt
      const cap = this.cruising ? FAST : Math.max(ORDINARY, speed - BOOST * dt)
      const scale = cap / Math.max(cap, Math.hypot(vx, vz))
      vx *= scale
      vz *= scale
      nextY = clamp(this.vy * Math.exp(-0.09 * (1 - Math.abs(lift)) * dt) + lift * 8 * dt, -30, 40)
    }
    const nextX = outward(this.x, vx, W),
      nextZ = outward(this.z, vz, H)
    this.x = clamp(this.x + ((this.vx + nextX) * dt) / 2, MARGIN, W - MARGIN)
    this.z = clamp(this.z + ((this.vz + nextZ) * dt) / 2, MARGIN, H - MARGIN)
    this.y += ((this.vy + nextY) * dt) / 2
    this.vx = nextX
    this.vy = nextY
    this.vz = nextZ
  }

  // Rules 2 hover hold (#342): with the cyclic centred below 5 m/s, Assisted cancels up to
  // 8 m/s of the wind's drift and Standard half of it near a pad. The cabin leans into the
  // wind by the tilt that would hold what is cancelled. Returns the wind left to drift in.
  #hold(pitch, bank, s, c, response) {
    const { wx, wz } = this.wind
    const wind = Math.hypot(wx, wz)
    let held = 0
    if (wind && !pitch && !bank && this.speed < 5) {
      if (this.handling === 'assisted') held = Math.min(wind, 8) / wind
      else if (this.handling === 'standard' && this.height < 30) {
        for (const site of this.ground.sites)
          if ((site.x - this.x) ** 2 + (site.z - this.z) ** 2 < 60 * 60) held = 0.5
      }
    }
    const pull = airDrag(wind * held)
    const k = wind && pull / (THRUST + pull) / wind
    // Thrust upwind, in body axes.
    const ax = -wx * k,
      az = -wz * k
    this.leanPitch = mix(this.leanPitch, -(ax * s - az * c) * TILT, response)
    this.leanBank = mix(this.leanBank, (ax * c + az * s) * TILT, response)
    return [wx * (1 - held), wz * (1 - held)]
  }

  // Rules 2: the drag at level attitude, toward the air's motion. Autopilots fly against it.
  drag(vx = this.vx, vz = this.vz) {
    const { wx, wz } = this.wind ?? STILL
    const rx = vx - wx,
      rz = vz - wz
    const rel = Math.hypot(rx, rz)
    const k = rel && airDrag(rel) / rel
    return { x: -k * rx, z: -k * rz }
  }

  // Rules 2: sample the air once per step and set the power from it (#341). Parasite power
  // counts no more than ordinary speed, so slowing from cruise costs no climb.
  #breathe(dt, lift) {
    const { x, y, z, ground } = this
    this.clock += dt
    const air = this.air?.sample(x, y, z, this.clock, this.objective, this.cruising)
    this.wind = air ?? { ...STILL, density: density(y) }
    this.airspeed = Math.hypot(this.vx - this.wind.wx, this.vz - this.wind.wz)
    const height = this.height
    // Vertical air cannot flow into the ground.
    this.updraft = this.wind.wy * clamp(height / 10, 0, 1)
    let soft = 1
    if (height < groundEffectHeight) {
      const speed = this.speed
      const ux = speed > 1 ? this.vx / speed : Math.sin(this.heading),
        uz = speed > 1 ? this.vz / speed : -Math.cos(this.heading)
      soft = cushion(ground, x, z, ux, uz)
    }
    const airspeed = Math.min(this.airspeed, ORDINARY)
    this.required = required({ airspeed, height, density: this.wind.density, load: this.load, cushion: soft })
    // The transient is a 5 s budget drawn while pulling with under 10% to spare. It refills
    // only after REST seconds without pulling on a thin margin, so pulsing cannot sustain it.
    const level = AVAILABLE + (this.handling === 'assisted' ? ASSISTED : 0)
    const pulling = lift > 0 && this.required > level - TRANSIENT
    const drawing = pulling && !this.spent
    if (drawing) this.spent = (this.topping += dt) >= TRANSIENT_SECONDS
    this.rest = pulling ? 0 : this.rest + dt
    if (this.rest >= REST) {
      this.topping = 0
      this.spent = false
    }
    this.margin = level + (drawing ? TRANSIENT : 0) - this.required
    this.power = this.rotor * clamp(this.required + 0.27 * lift, 0.2, 1.1)
  }

  #checkPath(speed, fx, fz, steering, toggle) {
    const { ground } = this
    const gap = ground.clearance(this.x, this.y, this.z)
    // Gentle descents keep cruise. The sweep below still projects them.
    const descending = this.vy < -5
    const entering = !this.cruising && !this.slowing && !descending && gap >= 180
    const ramp = entering ? (FAST ** 2 - speed ** 2) / (2 * BOOST) : 0
    const peak = entering ? FAST : speed
    const room = brakingRoom(speed)
    const look = ramp + brakingRoom(peak)
    const excess = fastRamp(peak)
    this.edgeWarning = Math.min(this.x, W - this.x, this.z, H - this.z) < EDGE
    this.terrainWarning = gap < 160 && (this.cruising || this.slowing)
    let blocked = this.edgeWarning || descending || gap < 160
    for (const site of ground.sites) {
      const dx = site.x - this.x,
        dz = site.z - this.z
      const along = dx * fx + dz * fz
      if (along < 0 || Math.abs(dx * fz - dz * fx) > 300) continue
      const height = this.y - ground.height(site.x, site.z)
      // Cruise drops itself, so shed boost straight into the approach.
      if (along < ramp + excess + approachRoom(height)) blocked = true
    }

    // Test both drift and a sustained steering input. Do not count on the
    // pilot continuing a climb. Repeat as the track bends, even in slowdown.
    if (speed > 2 || entering || this.cruising) {
      const floor = gap >= 160 ? 160 : gap - 5
      const distance = blocked ? room : look
      for (let d = 20; d <= distance + 20; d += 20) {
        const t = Math.min(12, d / Math.max(speed, ORDINARY))
        const bend = 0.5 * THRUST * steering * t ** 2
        const x = this.x + fx * d,
          z = this.z + fz * d
        const y = this.y + Math.min(0, this.vy) * t
        const low = (side) =>
          ground.clearance(clamp(x - fz * side, 0, W), y, clamp(z + fx * side, 0, H)) < floor
        if (low(0) || low(40) || low(-40) || (Math.abs(bend) > 10 && low(bend))) {
          this.terrainWarning ||= d <= room + 20
          blocked = true
          break
        }
      }
    }
    this.cruising = !blocked && (this.cruising ? !toggle : entering && toggle)
    this.canCruise = !this.cruising && entering && !blocked
  }
}
