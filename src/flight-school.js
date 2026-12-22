import { density } from './flight-air.js'
import { gradeFor } from './flight-grades.js'
import { grade } from './flight-landing2.js'
import { school as lines } from './flight-lines.js'
import { readFlight, writeFlight } from './flight-records.js'
import { dropFor, siteById, sites } from './flight-sites.js'

// Flight school (#354): hover practice at the base in calm air, a step at a time. Each step ends
// when the pilot has done it, never on a clock. Pure rules with no three or DOM; Touchdown and
// Flight fly it as they fly the tour, and it never touches the Tour.
const base = siteById('west-glacier')
const { heading } = base
const s = Math.sin(heading),
  c = Math.cos(heading)
// Metres along the marked approach, negative before the pad, and to its right.
const local = ({ x, z }) => [(x - base.x) * s - (z - base.z) * c, (x - base.x) * c + (z - base.z) * s]
const spot = (u, v) => ({ x: base.x + u * s + v * c, z: base.z - u * c + v * s })
const BOX = 5 // half the side of a painted box
// The second box is ahead of the parked aircraft and the third to its right.
export const boxes = [spot(-60, 0), spot(-60, -30)]
const TICK = 1.2 // seconds a finished step shows its tick
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const away = (f, p) => Math.hypot(f.x - p.x, f.z - p.z)
// Inside a box, as the boxes lie square to the approach.
function inside(f, box) {
  const [u, v] = local(f),
    [a, b] = local(box)
  return f.height < 15 && Math.max(Math.abs(u - a), Math.abs(v - b)) <= BOX
}
const stopped = (f, box) => inside(f, box) && f.speed < 1
// How far a hold of `seconds` has come: from nothing again when it lapses.
const held = (me, ok, dt, seconds) => (me.k = ok ? me.k + dt : 0) / seconds
const near = (f, y, tolerance) => Math.abs(f.height - y) <= tolerance
// A landing in the ring within the limits. A firm one does not count.
const landed = (event) => event?.type === 'parked' && event.site === base && !event.first.firm && event.first

// Each step's progress, done at 1.
const steps = {
  hover: (me, f, dt) => held(me, near(f, 5, 2), dt, 5),
  pedal(me, f) {
    const last = me.mark ?? f.heading
    me.mark = f.heading
    if (away(f, base) > 10 || f.height < 1) me.k = 0
    else me.k += wrap(f.heading - last)
    return Math.abs(me.k) / (2 * Math.PI)
  },
  taxi: (me, f) => (stopped(f, boxes[0]) ? 1 : Math.max(0, 0.95 - away(f, boxes[0]) / 63)),
  // The nose may swing 20° from where it pointed in the second box.
  slide(me, f) {
    if (inside(f, boxes[0])) me.mark = f.heading
    else if (me.mark !== null && Math.abs(wrap(f.heading - me.mark)) > Math.PI / 9) me.mark = null
    if (me.mark === null) return 0
    return stopped(f, boxes[1]) ? 1 : Math.max(0, 0.95 - away(f, boxes[1]) / 32)
  },
  circuit(me, f) {
    if (f.height >= 60) me.mark = 1
    if (!me.mark) return Math.max(0, f.height) / 120
    const [u, v] = local(f)
    return u < -80 && Math.abs(v) < 25 && Math.abs(wrap(f.heading - heading)) < Math.PI / 9 ? 1 : 0.5
  },
  land(me, f, dt, event) {
    const first = landed(event)
    if (first) me.result = grade(first)
    return first ? 1 : 0
  },
  wind: (me, f, dt) => held(me, inside(f, base) && near(f, 5, 3), dt, 8),
  slope: (me, f, dt, event) => (landed(event)?.roll === undefined ? 0 : 1),
  toe: (me, f, dt, event) => (event?.type === 'arrival' ? 1 : 0),
}
export const basics = Object.keys(steps).slice(0, 6)
// The drills, each with the pilot grade that unlocks it and the zone the base becomes for it.
export const drills = {
  wind: { grade: 3 },
  slope: { grade: 8, zone: { kind: 'slope', slope: 4, ring: 10 } },
  toe: { grade: 13, zone: { kind: 'toe-in', ring: 8 } },
}

export class School {
  base = base
  boxes = boxes
  box = BOX
  progress = 0
  constructor(drill, storage) {
    this.storage = storage
    this.zone = drills[drill]?.zone
    const done = readFlight('school', storage) ?? []
    const left = basics.filter((id) => !done.includes(id))
    // Carries on from the first step not done, or from the top once they all are.
    this.left = drills[drill] ? [drill] : left.length ? left : [...basics]
    this.wind = drill === 'wind' ? 6 : 0
    this.enter()
  }

  enter() {
    this.k = this.tick = 0
    this.mark = null
  }

  // The Tour's part when three strikes on Expert restart a leg.
  resume = () => base

  // Parked at the base, or in the air over the second box, short of a practice pad.
  start(ground) {
    const [at, up] = this.zone ? [boxes[0], 12] : [base, 0]
    const turn = this.zone ? 0 : Math.PI
    return { ...at, y: ground.height(at.x, at.z) + up, heading: heading + turn, rotor: up ? 1 : 0 }
  }

  // Calm, or the wind drill's steady wind down the approach. The air is still elsewhere.
  air(ground) {
    const sample = (x, y) => {
      const wind = { wx: -s * this.wind, wy: 0, wz: c * this.wind, speed: this.wind, from: heading }
      return { ...wind, gustiness: 0, turbulence: 0, density: density(y) }
    }
    return { sample, surface: () => sample(0, ground.height(base.x, base.z)), drift: () => ({ x: 0, z: 0 }) }
  }

  // True once the last step is done.
  update({ flight }, event, dt) {
    if (!this.left.length) return true
    if (this.tick) {
      this.tick -= dt
      if (this.tick > 0) return false
      this.left.shift()
      this.enter()
      return !this.left.length
    }
    const [id] = this.left
    this.progress = Math.min(1, steps[id](this, flight, dt, event))
    if (this.progress < 1) return false
    this.tick = TICK
    const done = readFlight('school', this.storage) ?? []
    if (!done.includes(id)) writeFlight('school', [...done, id], this.storage)
    return false
  }

  get text() {
    const [id] = this.left
    return id === 'slide' && this.mark === null ? lines.back : lines.steps[id]?.[1]
  }
  // The moment of flightLesson() whose keys fit this step, or null.
  get time() {
    return { pedal: 0, taxi: 5, slide: 10, land: 15 }[this.left[0]] ?? null
  }
}

// The highest pilot grade reached: landed at, or the run the tour is set to.
const reached = (tour) =>
  Math.max(
    gradeFor(dropFor(tour.objective).id).grade,
    ...sites.filter((p) => p.role === 'drop' && tour.best(p.id, 2) !== null).map((p) => gradeFor(p.id).grade),
  )

// The school's page: the steps with what is done, and the drills open to this pilot.
export function schoolMenu(tour, result, storage) {
  const done = readFlight('school', storage) ?? []
  const ready = basics.every((id) => done.includes(id))
  const open = Object.keys(drills).filter((id) => ready && reached(tour) >= drills[id].grade)
  const rows = [...basics, ...open].map(
    (id) => `<div>${lines.steps[id][0]}<b>${done.includes(id) ? lines.done : '—'}</b></div>`,
  )
  const top = result ? `<b>${result.grade} · ${result.points} / 100</b> · ${result.tip}` : lines.intro
  return {
    html: `<div class="tourSummary"><p>${top}</p>${rows.join('')}</div>`,
    drills: [
      [ready ? lines.again : basics.some((id) => done.includes(id)) ? lines.carry : lines.start],
      ...open.map((id) => [lines.steps[id][0], id]),
    ],
  }
}

// The one-line hints after a take-off from the base, for a pilot who skipped the school: the next
// comes when the pilot, not the autopilot, has done this one. Returns the hint to show, in flightLesson()'s order.
const did = [
  (f) => Math.abs(f.yawRate) > 0.2,
  (f) => f.speed > 15,
  (f) => Math.abs(f.bank) > 0.08,
  (f) => f.vy < -1,
  (f, commands) => commands.includes('map'),
  (f, commands) => commands.includes('camera'),
]
export const learn = (hint, { flight, parked }, commands, auto) =>
  !parked && !auto && did[hint]?.(flight, commands) ? hint + 1 : hint
