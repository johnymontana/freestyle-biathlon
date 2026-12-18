import { dropFor, siteAt } from './flight-sites.js'
import { BOOST, ORDINARY, THRUST } from './flight-motion.js'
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
  HOLD = 1 // seconds of stable hover before arrival

const neutral = () => ({ pitch: 0, bank: 0, yaw: 0, lift: 0, commands: [] })
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// Speed that can still stop within `d` metres: cruise sheds fast once it
// drops out, then ordinary flight brakes gently.
function stopping(d) {
  const low = ORDINARY ** 2 / (2 * SLOW)
  if (d <= low) return Math.sqrt(2 * SLOW * d)
  return Math.sqrt(ORDINARY ** 2 + 2 * SHED * (d - low))
}

// Fly the planned valley route through the pilot's own inputs, at cruise where
// Flight allows it, and hand back control in a hover on the approach line.
export class Autopilot {
  state = 'off'
  route = null

  constructor(flight, plan = planRoute) {
    this.flight = flight
    this.plan = plan
  }

  get isActive() {
    return this.state !== 'off' && this.state !== 'arrived'
  }

  available(tour) {
    const site = tour.objective && dropFor(tour.objective)
    const { flight } = this
    if (!site || (flight.height < 1 && siteAt(flight.x, flight.z) === site))
      return { ok: false, reason: 'Pick a run on the map' }
    return { ok: true, reason: null }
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
    const { points } = this.route
    this.along = [0]
    for (let k = 1; k < points.length; k++)
      this.along.push(
        this.along[k - 1] + Math.hypot(points[k].x - points[k - 1].x, points[k].z - points[k - 1].z),
      )
    this.index = 0
    this.held = 0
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
    const { flight, route } = this
    return this.remaining / Math.max(flight.speed, ORDINARY) + Math.abs(route.hover.y - flight.y) / CLIMB
  }

  shouldYield({ pitch = 0, bank = 0, yaw = 0, lift = 0, commands = [] }) {
    return !!(pitch || bank || yaw || lift) || commands.includes('autopilot')
  }

  frame(elapsed) {
    if (!this.isActive) return neutral()
    const { flight, route, along } = this
    const { ground } = flight
    const { points, hover } = route
    const controls = neutral()

    // Spool up and climb straight off the pad, so the gear clears the ring.
    if (this.state === 'takeoff') {
      if (ground.clearance(flight.x, flight.y, flight.z) < TAKEOFF) {
        controls.lift = 1
        return controls
      }
      this.state = 'flying'
    }

    // Track progress along the route.
    const last = points.length - 1
    let best = Infinity
    for (let k = this.index; k <= Math.min(last, this.index + 80); k++) {
      const d = Math.hypot(points[k].x - flight.x, points[k].z - flight.z)
      if (d < best) [best, this.index] = [d, k]
    }
    const here = along[this.index]
    const speed = flight.speed
    const toHover = Math.hypot(hover.x - flight.x, hover.z - flight.z)

    // Steer for a point well ahead on the route, which smooths its bends.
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
    const target = Math.min(stop, Math.max(arc, TURN))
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
    const tilt = Math.hypot(ax, az) / THRUST
    const scale = 1 / (THRUST * Math.max(1, tilt))
    const s = Math.sin(flight.heading),
      c = Math.cos(flight.heading)
    controls.pitch = (ax * s - az * c) * scale
    controls.bank = (ax * c + az * s) * scale

    // Face the travel, then the pad on the final.
    const facing = toHover < 400 || target < 10 ? hover.heading : Math.atan2(dx, -dz)
    controls.yaw = clamp(turn(flight.heading, facing) * 1.5, -1, 1)

    // Climb ahead of rising route and hold enough height over the stretch
    // ahead for cruise, then descend to the hover. Never sink onto terrain.
    let height = points[this.index].y
    for (let k = this.index; k <= last && along[k] - here < 8000; k++)
      height = Math.max(height, points[k].y - ((along[k] - here) / Math.max(speed, ORDINARY)) * CLIMB)
    height += CRUISE_GAP * clamp((along[last] - here - 3000) / 2000, 0, 1)
    let floor = -Infinity
    for (let r = 0; r <= LOOK; r += 100)
      floor = Math.max(floor, ground.obstacle(flight.x + (dx / d) * r, flight.z + (dz / d) * r) + CRUISE_GAP)
    height = Math.max(height, Math.min(floor, hover.y + (along[last] - here) * DESCENT))
    if (toHover < 300) height = hover.y
    for (let t = 0; t <= 5; t++)
      height = Math.max(height, ground.obstacle(flight.x + flight.vx * t, flight.z + flight.vz * t) + CLEAR)
    let climb = clamp((height - flight.y) * 0.5, -30, 40)
    if (flight.cruising || stop > ORDINARY + 30) climb = Math.max(climb, -4)
    controls.lift = clamp((climb - flight.vy) / 4, -1, 1)

    // Cruise wherever Flight offers it. Drop out to shed speed for the stop or
    // for a bend cruise's gentle braking cannot make.
    if (!flight.cruising && flight.canCruise && target > ORDINARY + 30) controls.commands.push('cruise')
    if (flight.cruising && (stop < ORDINARY + 10 || speed > 2 * target)) controls.commands.push('cruise')

    // Settle in the hover before handing back.
    const stable = toHover < 15 && Math.abs(flight.y - hover.y) < 5 && speed < 2 && Math.abs(flight.vy) < 1
    this.held = stable ? this.held + elapsed : 0
    if (this.held >= HOLD) {
      this.state = 'arrived'
      return neutral()
    }
    return controls
  }
}
