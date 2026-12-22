import { gradeFor, legGrade } from './flight-grades.js'
import { dropFor } from './flight-sites.js'
import { STAKE_GRADE, stakeSpot } from './flight-whiteout.js'
import { clamp } from './terrain.js'

// The group of flight rules 2 (#352): a guide and the leg's guests. They ride as the load of #341,
// step out at a drop, wait in a huddle by the nose and board again before the next leg. As stages
// that Touchdown steps while the aircraft stays parked. `flight.huddle` holds where everyone is for
// flight-figures.js to draw, and `flight.unloading` the share of the guests who are out.
export const UNLOAD = 2.5, // seconds for everyone to step out
  BOARD = 1.5
const HELD = 0.1, // lift above this while they step out makes them wait
  LAST = 0.6, // when the last one starts, as a share of the sequence
  // Metres left and ahead of the rotor: a waiting group, 6 m from the nose, and one set down. Out to
  // the left the chase view sees them past the cabin.
  WAITING = [-3.6, 7.3],
  LANDED = [-3.4, 4.8],
  CLEAR = 2.6, // metres kept from the cabin and the tail boom
  NOSE = 2.6,
  TAIL = 7

// Everyone in the group: the guide first, then the guests.
export const party = (guests) => (guests ? guests + 1 : 0)
// How far member k of n is from the door (0) to their place in the huddle (1), `out` through it.
export const strideOf = (k, n, out) => clamp((out - (LAST * k) / n) / (1 - LAST), 0, 1)
// The share of the guests who have left the cabin.
export function shareOut(n, out) {
  let left = 0
  for (let k = 1; k < n; k++) if (out > (LAST * k) / n) left++
  return n > 1 ? left / (n - 1) : 0
}

// Push a point out of the aircraft: CLEAR metres from its centre line, nose to tail rotor.
export function clearOf({ x, z, heading }, p) {
  const s = Math.sin(heading),
    c = Math.cos(heading)
  const dx = p.x - x,
    dz = p.z - z
  const ahead = clamp(dx * s - dz * c, -TAIL, NOSE)
  const ex = dx - ahead * s,
    ez = dz + ahead * c
  const d = Math.hypot(ex, ez)
  if (d >= CLEAR) return p
  // From dead on the line they go to the left, away from the ski basket.
  const [ux, uz] = d > 1e-6 ? [ex / d, ez / d] : [-c, -s]
  return { ...p, x: x + ahead * s + ux * CLEAR, z: z - ahead * c + uz * CLEAR }
}

// Where a group kneels round the aircraft at `pose`: the guide at the nose on the left, where the
// door is, and the guests in a ring facing in, by the stake where one stands within reach. A group
// waiting at a pickup kneels together about `centre`. `door` is where they step out.
export function huddle(site, pose, n, centre) {
  const s = Math.sin(pose.heading),
    c = Math.cos(pose.heading)
  const at = (right, ahead) => ({ x: pose.x + right * c + ahead * s, z: pose.z + right * s - ahead * c })
  const waiting = centre || site.role === 'pickup'
  centre ??= at(...(waiting ? WAITING : LANDED))
  if (site.role === 'drop' && gradeFor(site.id).grade >= STAKE_GRADE) {
    const stake = stakeSpot(site)
    if (Math.hypot(stake.x - pose.x, stake.z - pose.z) < 8) centre = clearOf(pose, stake)
  }
  const spots = []
  for (let k = 0; k < n; k++) {
    // Face in, or the guide back to the pilot.
    const a = (2 * Math.PI * k) / n + pose.heading
    const ring = { x: centre.x + 0.85 * Math.sin(a), z: centre.z - 0.85 * Math.cos(a), yaw: a + Math.PI }
    const guide = { ...at(-1.5, 4.9), yaw: pose.heading + Math.PI }
    spots.push(clearOf(pose, k || waiting ? ring : guide))
  }
  return { site, spots, door: { ...at(-1.35, 0.3), yaw: pose.heading - Math.PI / 2 }, out: 0 }
}

// The group standing down at the aircraft's site, `out` of the way through it.
export function stepOut(flight, site, out) {
  if (flight.huddle?.site !== site)
    flight.huddle = huddle(site, flight, party(legGrade(flight.objective).guests))
  flight.huddle.out = out
  return flight.huddle
}
const load = (flight, share) => (flight.unloading = { objective: flight.objective, share })

// Parked, whatever the lift: the rotors keep turning.
function hold(td, before) {
  const { flight } = td
  Object.assign(flight, before, { rotor: flight.rotor, rotorAngle: flight.rotorAngle })
}

// After an arrival: the guide goes first, each guest lightens the aircraft as they leave, and the
// pilot holds it down. `skip` ends it in the same state.
class Unload {
  constructor(td, site) {
    Object.assign(this, { td, site, t: 0 })
    this.show()
  }

  skip() {
    this.t = UNLOAD
  }

  show(lifting) {
    const { flight } = this.td
    const { spots } = stepOut(flight, this.site, Math.min(1, this.t / UNLOAD))
    load(flight, shareOut(spots.length, this.t / UNLOAD))
    this.cue = lifting ? 'Lift down · hold it on the snow' : 'Group stepping out · hold it down'
  }

  step(before, dt) {
    const { td } = this
    hold(td, before)
    const lifting = this.t < UNLOAD && (td.controls?.lift ?? 0) > HELD
    if (!lifting) this.t += dt
    this.show(lifting)
    if (this.t < UNLOAD) return
    td.stage = new Wait(td, this.site)
    return { type: 'unloaded', site: this.site }
  }
}

// The group in its huddle with the aircraft parked beside it. The first lift brings them aboard,
// with lift held at neutral until the door closes, unless the leg flown is to the drop they were
// set down at: then the aircraft leaves without them.
class Wait {
  constructor(td, site) {
    Object.assign(this, { td, site, out: 1 })
    this.show()
  }

  get leaving() {
    return dropFor(this.td.flight.objective) === this.site
  }

  show() {
    const { flight } = this.td
    const { spots } = stepOut(flight, this.site, this.out)
    load(flight, shareOut(spots.length, this.out))
    this.cue =
      this.out < 1
        ? 'Group boarding · hold it down'
        : this.leaving
          ? 'Group out · lift off'
          : 'Group waiting · lift to board'
  }

  step(before, dt) {
    const { td } = this
    const lift = td.controls?.lift ?? 0
    if (this.out === 1 && lift > 0 && this.leaving) {
      td.stage = null
      return
    }
    hold(td, before)
    if (this.out < 1 || lift > 0) this.out = Math.max(0, this.out - dt / BOARD)
    this.show()
    if (this.out > 0) return
    td.stage = td.flight.huddle = td.flight.unloading = null
  }
}

// The group steps out after an arrival. False where they already have, at a toe-in.
export function unload(td, { site, toeIn }) {
  if (toeIn) return false
  td.flight.huddle = null
  td.stage = new Unload(td, site)
  return true
}

// The tour set the aircraft down at a marked stop: the group waits outside, but at the base it is
// aboard.
export function wait(td, site) {
  if (site.role === 'base') return
  td.flight.huddle = null
  td.stage = new Wait(td, site)
}
