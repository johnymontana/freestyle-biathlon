import { density } from './flight-air.js'
import { siteAt } from './flight-sites.js'
import { BOOST, ORDINARY, THRUST } from './flight-motion.js'
import { ASSISTED, AVAILABLE, required } from './flight-power.js'
import { planRoute } from './flight-route.js'
import { clamp } from './terrain.js'

const LATERAL = 6, // m/s² of the 7 m/s² thrust spent turning
  TURN = ORDINARY + 30, // slowest bend taken in cruise
  SLOW = 4.5, // m/s² braking at ordinary speed
  SHED = 30, // m/s² shedding cruise speed once it drops out
  AHEAD = 25, // seconds of route ahead to steer for
  REACH = 6000, // furthest point ahead to steer for, in metres
  LOOK = 10000, // metres ahead kept clear for Flight to offer cruise
  CRUISE_GAP = 200, // metres over the route and that stretch, above cruise's 160 m floor
  CLEAR = 40, // metres kept over the next few seconds of travel
  DESCENT = 0.15, // grade down to the hover
  CLIMB = 30, // m/s to climb ahead of rising route
  TAKEOFF = 25, // metres of clearance before tilting away from the pad
  HOLD = 1, // seconds of stable hover before arrival
  // Flight rules 2 (#341): airspeed kept while climbing on a thin margin, and the slow-flight
  // hand-back where the hover has under 3% power to spare.
  THIN = 0.05,
  KEEP = 12,
  BEST = 40, // m/s through the air that needs the least power, so climbs the fastest
  SLIM = 0.03,
  HAND_OUT = 250,
  DECIDE = 650 // metres from the pad where it decides how to hand back

const neutral = () => ({ pitch: 0, bank: 0, yaw: 0, lift: 0, commands: [] })
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// Speed that can still stop within `d` metres: cruise sheds fast once it
// drops out, then ordinary flight brakes gently.
function stopping(d) {
  const low = ORDINARY ** 2 / (2 * SLOW)
  if (d <= low) return Math.sqrt(2 * SLOW * d)
  return Math.sqrt(ORDINARY ** 2 + 2 * SHED * (d - low))
}

// The cyclic for a world acceleration. Rules 2 also flies against the drag through the air,
// so the autopilot steers by track and holds its hover point in wind (#342).
export function cyclic(flight, ax, az) {
  let thrust = THRUST
  if (flight.rules === 2 && !flight.cruising) {
    const drag = flight.drag()
    ax -= drag.x
    az -= drag.z
    thrust += Math.hypot(drag.x, drag.z)
  }
  const tilt = Math.hypot(ax, az) / thrust
  const scale = 1 / (thrust * Math.max(1, tilt))
  const s = Math.sin(flight.heading),
    c = Math.cos(flight.heading)
  return { pitch: (ax * s - az * c) * scale, bank: (ax * c + az * s) * scale }
}

// Fly the planned valley route through the pilot's own inputs, at cruise where
// Flight allows it, and hand back control in a hover on the approach line.
export class Autopilot {
  state = 'off'
  route = null
  site = null
  along = null
  index = 0
  held = 0
  want = 0
  slow = null
  notice = null
  // The height it hovers at: the route's hover, or CLEAR over trees standing higher.
  hoverY = 0

  constructor(flight, plan = planRoute) {
    this.flight = flight
    this.plan = plan
  }

  get isActive() {
    return this.state !== 'off'
  }

  // Why it cannot fly to `site` now ('no-objective' or 'at-objective'), or null.
  availability(site) {
    if (!site) return 'no-objective'
    const { flight } = this
    if (flight.height < 1 && siteAt(flight.x, flight.z) === site) return 'at-objective'
    return null
  }

  // One game-loop frame: the pilot's raw controls and the objective's drop site
  // in, the controls to fly and any refusal reason out. The loop skips it while
  // paused or on the map, so it holds still there, then follows any new
  // objective picked there.
  control(pilot, site, dt) {
    let notice = null
    if (this.isActive && this.shouldYield(pilot)) this.disengage()
    else if (this.isActive && !site) {
      this.disengage()
      notice = 'no-objective'
    } else if (!this.isActive && pilot.commands.includes('autopilot')) {
      notice = this.availability(site)
      if (!notice) this.engage(site)
    }
    if (!this.isActive) return { controls: pilot, notice }
    if (site !== this.site) this.retarget(site)
    const controls = this.frame(dt)
    notice = this.notice ?? notice
    this.notice = null
    return { controls, notice }
  }

  // Rules 2: where the hover at the hand-back point has under 3% power to spare, hand back in
  // slow flight short of it instead (#341). The real air's wind gives every drop's hover enough
  // airspeed, so in the game this needs calm air; the tests fly it in an explicit calm air.
  get moving() {
    return this.slow === true
  }

  // The hover's power to spare out of ground effect at the hand-back point, in its wind now.
  hoverMargin() {
    const { flight } = this
    const { hover } = this.route
    const height = this.hoverY - flight.ground.height(hover.x, hover.z)
    const air = flight.air?.sample(hover.x, this.hoverY, hover.z, flight.clock, flight.objective)
    const need = required({
      airspeed: air?.speed ?? 0,
      height,
      density: air?.density ?? density(this.hoverY),
      load: flight.load,
    })
    return AVAILABLE + (flight.handling === 'assisted' ? ASSISTED : 0) - need
  }

  engage(site) {
    this.retarget(site)
    this.state = this.flight.height < 1 ? 'takeoff' : 'flying'
  }

  disengage() {
    this.state = 'off'
  }

  retarget(site) {
    const { flight } = this
    this.site = site
    this.route = this.plan(flight.ground, { x: flight.x, z: flight.z }, site)
    const { hover } = this.route
    this.hoverY = Math.max(hover.y, flight.ground.obstacle(hover.x, hover.z) + CLEAR)
    this.along = this.route.along
    this.index = 0
    this.held = 0
    this.slow = null
  }

  #offset(k, d) {
    const target = this.along[k] + d
    while (k > 0 && this.along[k] > target) k--
    while (k < this.along.length - 1 && this.along[k] < target) k++
    return k
  }

  get remaining() {
    return this.route ? this.along.at(-1) - this.along[this.index] : 0
  }

  get eta() {
    if (!this.isActive) return 0
    const { flight } = this
    return this.remaining / Math.max(flight.speed, ORDINARY) + Math.abs(this.hoverY - flight.y) / CLIMB
  }

  shouldYield({ pitch, bank, yaw, lift, commands }) {
    return !!(pitch || bank || yaw || lift) || commands.includes('autopilot')
  }

  frame(elapsed) {
    if (!this.isActive) return neutral()
    const { flight } = this
    const controls = neutral()

    // Spool up and climb straight off the pad, so the gear clears the ring.
    if (this.state === 'takeoff') {
      const gap = flight.ground.clearance(flight.x, flight.y, flight.z)
      const thin = flight.rules === 2 && flight.margin < THIN && gap > TAKEOFF / 2
      if (gap < TAKEOFF && !thin) {
        controls.lift = 1
        return controls
      }
      this.state = 'flying'
    }

    const leg = this.#track()
    if (flight.rules === 2) {
      const out = Math.hypot(this.site.x - flight.x, this.site.z - flight.z)
      if (this.slow === null && out <= DECIDE) this.slow = this.hoverMargin() < SLIM
      if (this.slow && out <= HAND_OUT) {
        this.disengage()
        this.notice = 'keep-moving'
        return neutral()
      }
    }
    const aim = this.#steer(leg, controls)
    controls.lift = this.#lift(leg, aim)
    this.#cruise(aim, controls.commands)
    return this.#settle(leg, elapsed) ? neutral() : controls
  }

  // Track progress along the route.
  #track() {
    const { flight, along } = this
    const { points, hover } = this.route
    const last = points.length - 1
    let best = Infinity
    for (let k = this.index; k <= Math.min(last, this.index + 80); k++) {
      const d = Math.hypot(points[k].x - flight.x, points[k].z - flight.z)
      if (d < best) [best, this.index] = [d, k]
    }
    return { last, here: along[this.index], toHover: Math.hypot(hover.x - flight.x, hover.z - flight.z) }
  }

  // Steer for a point well ahead on the route, which smooths its bends, and
  // set pitch, bank and yaw toward the speed that point allows.
  #steer({ last, here, toHover }, controls) {
    const { flight, along } = this
    const { points, hover } = this.route
    const speed = flight.speed
    const carrot = points[this.#offset(this.index, clamp(speed * AHEAD, 150, REACH))]
    const aim = toHover < 300 || carrot === points[last] ? hover : carrot
    const dx = aim.x - flight.x,
      dz = aim.z - flight.z
    const d = Math.hypot(dx, dz) || 1

    // Slow for the stop at the hover and for the arc toward that point.
    const stop = Math.min(
      stopping(Math.max(0, Math.max(along[last] - here, toHover) - speed)),
      toHover * 0.4 + 0.5,
    )
    const bend = Math.min(Math.PI / 2, Math.abs(turn(flight.track, Math.atan2(dx, -dz))))
    const arc = Math.sqrt((LATERAL * d) / (2 * Math.max(Math.sin(bend), 1e-6)))
    let target = Math.min(stop, Math.max(arc, TURN))
    // Rules 2: slow to the best-climb airspeed when the margin cannot give the climb wanted.
    // Keep 12 m/s through the air while climbing on a thin margin or flying the slow-flight
    // approach, but never inside the braking distance to the hover.
    const room = toHover > KEEP ** 2 / (2 * SLOW) + 2 * KEEP
    if (flight.rules === 2 && !flight.cruising) {
      const wind = flight.wind ?? { wx: 0, wz: 0 }
      const along = (wind.wx * dx + wind.wz * dz) / d
      if (this.want > 60 * flight.margin) target = Math.min(target, BEST + along)
      if (room && (this.moving || (this.want > 1 && flight.margin < THIN)))
        target = Math.max(target, KEEP + along)
    }
    const vx = (dx / d) * target - flight.vx,
      vz = (dz / d) * target - flight.vz

    // Accelerate toward that velocity. Cruise multiplies forward thrust.
    let ax = vx / 1.2,
      az = vz / 1.2
    if (flight.cruising && speed) {
      const fx = flight.vx / speed,
        fz = flight.vz / speed
      const ahead = ax * fx + az * fz
      if (ahead > 0) {
        const less = ahead * (1 - THRUST / BOOST)
        ax -= less * fx
        az -= less * fz
      }
    }
    Object.assign(controls, cyclic(flight, ax, az))

    // Face the travel, then the pad on the final.
    const facing = toHover < 400 || target < 10 ? hover.heading : Math.atan2(dx, -dz)
    controls.yaw = clamp(turn(flight.heading, facing) * 1.5, -1, 1)
    return { ux: dx / d, uz: dz / d, stop, target }
  }

  // Climb ahead of rising route and hold enough height over the stretch ahead
  // for cruise, then descend to the hover. Never sink onto terrain.
  #lift({ last, here, toHover }, { ux, uz, stop }) {
    const { flight, along } = this
    const { ground, speed } = flight
    const { points, hover } = this.route
    let height = points[this.index].y
    for (let k = this.index; k <= last && along[k] - here < 8000; k++)
      height = Math.max(height, points[k].y - ((along[k] - here) / Math.max(speed, ORDINARY)) * CLIMB)
    height += CRUISE_GAP * clamp((along[last] - here - 3000) / 2000, 0, 1)
    let floor = -Infinity
    for (let r = 0; r <= LOOK; r += 100)
      floor = Math.max(floor, ground.obstacle(flight.x + ux * r, flight.z + uz * r) + CRUISE_GAP)
    height = Math.max(height, Math.min(floor, hover.y + (along[last] - here) * DESCENT))
    if (toHover < 300) height = this.hoverY
    for (let t = 0; t <= 5; t++)
      height = Math.max(height, ground.obstacle(flight.x + flight.vx * t, flight.z + flight.vz * t) + CLEAR)
    let climb = clamp((height - flight.y) * 0.5, -30, 40)
    if (flight.cruising || stop > ORDINARY + 30) climb = Math.max(climb, -4)
    // Rules 2: never ask for more climb than the power margin gives.
    this.want = climb
    if (flight.rules === 2 && !flight.cruising) climb = Math.min(climb, Math.max(0, 60 * flight.margin))
    return clamp((climb - flight.vy) / 4, -1, 1)
  }

  // Cruise wherever Flight offers it. Drop out to shed speed for the stop or
  // for a bend cruise's gentle braking cannot make.
  #cruise({ stop, target }, commands) {
    const { flight } = this
    if (!flight.cruising && flight.canCruise && target > ORDINARY + 30) commands.push('cruise')
    if (flight.cruising && (stop < ORDINARY + 10 || flight.speed > 2 * target)) commands.push('cruise')
  }

  // Settle in the hover, then hand back control.
  #settle({ toHover }, elapsed) {
    const { flight } = this
    const stable =
      toHover < 15 && Math.abs(flight.y - this.hoverY) < 5 && flight.speed < 2 && Math.abs(flight.vy) < 1
    this.held = stable ? this.held + elapsed : 0
    if (this.held < HOLD) return false
    this.disengage()
    return true
  }
}
