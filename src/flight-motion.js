import { W, H, clamp, mix } from './terrain.js'

const DEG = Math.PI / 180
export const TILT = 20 * DEG
export const ORDINARY = 70
export const FAST = 600
export const THRUST = 7
export const BOOST = 45
const BRAKE = 6
const MARGIN = 12
const LEVEL = Object.freeze({ pitch: 0, bank: 0 })
const NO_DRAG = Object.freeze({ x: 0, z: 0 })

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
  // Rules 1 ignores the options. Rules 2 (ADR 0049) flies with `model`, the `rules2` export of
  // flight-rules2.js, which the game loads lazily unless ?flight=1, and reads the rest. `air` is
  // createAir's air mass (calm when left out). The caller sets `objective`, the tour
  // objective's course, every frame: the air between sites and the group aboard follow its drop.
  constructor(
    ground,
    pose,
    { model = null, rules = model?.rules ?? 1, handling = 'standard', air = null } = {},
  ) {
    if (rules !== (model?.rules ?? 1))
      throw new TypeError(`Flight rules ${rules} needs its model, as rules2 from flight-rules2.js`)
    this.ground = ground
    this.rules = rules
    this.model = model
    this.handling = handling
    this.air = air
    this.objective = null
    model?.init(this)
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
    this.model?.reset(this)
  }
  pose() {
    const { x, y, z, vx, vy, vz, heading, pitch, bank, yawRate, rotor, rotorAngle } = this
    return { x, y, z, vx, vy, vz, heading, pitch, bank, yawRate, rotor, rotorAngle }
  }
  // Rules 2 draws the hover hold's correction as cabin lean (#342); rules 1 has none.
  get lean() {
    return this.model ? this.model.lean(this) : LEVEL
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
  // Rules 2: the weight aboard, 1 when empty.
  get load() {
    return this.model ? this.model.load(this) : 1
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
    if (this.model) this.model.breathe(this, dt, lift)
    else this.power = this.rotor * (0.6 + 0.25 * lift + 0.15 * Math.min(1, inputTilt))
    if (spin < 1) return

    const response = 1 - Math.exp(-dt / 0.35)
    const oldPitch = this.pitch,
      oldBank = this.bank,
      oldYawRate = this.yawRate
    // Rules 2 turbulence bumps the attitude the stick asks for (#343).
    let up = -pitch * TILT,
      side = bank * TILT
    if (this.model) {
      up += this.bump.pitch
      side += this.bump.bank
    }
    this.pitch = mix(oldPitch, up, response)
    this.bank = mix(oldBank, side, response)
    // Rules 2 limits the pedals with airspeed and weathervanes the nose (#345).
    const yawing = this.model ? this.model.yaw(this, yaw) : yaw * 55 * DEG
    this.yawRate = mix(oldYawRate, yawing, 1 - Math.exp(-dt / 0.2))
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
    if (this.model) {
      const next = this.model.move(this, dt, {
        ax,
        az,
        boost,
        fx,
        fz,
        tilt,
        right,
        pitch,
        bank,
        s,
        c,
        response,
        lift,
      })
      vx = next.vx
      vz = next.vz
      nextY = next.vy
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

  // Rules 2: the drag at level attitude, toward the air's motion. Autopilots fly against it.
  // Rules 1 has no such drag.
  drag(vx = this.vx, vz = this.vz) {
    return this.model ? this.model.drag(this, vx, vz) : NO_DRAG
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
      // Rules 2 also projects the downdraft ahead (#343).
      const sink = this.model ? this.model.sink(this) : this.vy
      const floor = gap >= 160 ? 160 : gap - 5
      const distance = blocked ? room : look
      for (let d = 20; d <= distance + 20; d += 20) {
        const t = Math.min(12, d / Math.max(speed, ORDINARY))
        const bend = 0.5 * THRUST * steering * t ** 2
        const x = this.x + fx * d,
          z = this.z + fz * d
        const y = this.y + Math.min(0, sink) * t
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
