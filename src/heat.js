import { Race } from './race.js'
import { randomFrom } from './botany.js'
import { clamp } from './geo.js'

const splitEvery = 50
// A pair of riders changes order only once the gap clears this margin, so
// start-line ties and riders running side by side never count as passes.
const margin = 2

// Start grid (#144). Lanes sit this far apart across the piste, centred on the course line, and
// a pursuit delay is never longer than pursuitCap seconds. Both are start values.
export const laneGap = 2.5
// Start and range lanes stay within this many metres of the centre line.
export const laneSpan = 9
// Two riders closer than along metres on the course and across metres apart are eased apart at
// ease m/s (rules 2). Start values.
export const body = { along: 2, across: 1.2, ease: 12 }
export const pursuitCap = 30
export const intervalGap = 15

// Lane offsets for n riders, assigned in an order drawn from the heat seed.
export function lanes(n, seed) {
  const random = randomFrom(Math.imul(seed, 40503) ^ 0x5bd1e995)
  const order = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  // Lanes stay within ±laneSpan, inside the piste and clear of its slow edge; past nine riders
  // they close up below laneGap.
  const gap = n > 1 ? Math.min(laneGap, (2 * laneSpan) / (n - 1)) : 0
  return order.map((slot) => (slot - (n - 1) / 2) * gap)
}

// Pursuit delays from expected times, keyed by rider id: the rider expected to be slowest starts
// first and each faster rider waits out the difference, so the field should meet at the finish.
// Expected times come from par (parTimes) or the previous heat's finish times.
// A rider without a finite expected time (no finish) starts with the slowest.
export function pursuitDelays(expected, cap = pursuitCap) {
  const times = Object.values(expected).filter(Number.isFinite)
  const slowest = times.length ? Math.max(...times) : 0
  return Object.fromEntries(
    Object.entries(expected).map(([id, t]) => [id, Number.isFinite(t) ? Math.min(cap, slowest - t) : 0]),
  )
}

// Expected finish times from a course's baked par (#41): field par for a rider of the field's mean
// skill, expert par at skill 0.95, linear between and beyond. Riders without a skill get field par.
export function parTimes(par, entries, fieldSkill = 0.725) {
  const field = par.field.at(-1)
  const expert = par.expert.at(-1)
  return Object.fromEntries(
    entries.map(({ id, persona }) => {
      const skill = persona?.skill ?? fieldSkill
      return [id, field + ((expert - field) * (skill - fieldSkill)) / (0.95 - fieldSkill)]
    }),
  )
}

// Each rider's own choices come from a stream keyed by the heat seed and its id.
function riderSeed(seed, id) {
  let h = (Math.imul(seed, 2654435761) ^ 2166136261) >>> 0
  for (const ch of String(id)) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  return h >>> 0
}

// The controller for the human rider: it copies the keys and steer the caller passes to update().
export function human(rider, heat) {
  rider.input = heat.input
}

// Several Race instances stepped together on one course. Race keeps scoring,
// phases and timing; the heat adds a shared clock, the start, events, splits and passes.
// start is { type: 'mass' }, { type: 'pursuit', delays: { [id]: seconds } } or
// { type: 'interval', gap: seconds }. Under rules 2 riders also start and shoot in lanes across
// the piste. format is 'race' (finish order, misses held at the range exit) or 'showoff'
// (score, no miss penalty), as ADR 0036 defines.
export class Heat {
  constructor(
    course,
    entries,
    { seed = 1, notify = () => {}, rules = '1', start = { type: 'mass' }, format = 'race' } = {},
  ) {
    if (!['race', 'showoff'].includes(format)) throw new Error(`unknown format ${format}`)
    this.format = format
    this.course = course
    // The rules version (ADR 0036) every rider's Race runs under; golden heats and tapes record it.
    this.rules = rules
    this.clock = 0
    this.events = []
    this.splits = []
    this.notify = notify
    this.order = new Map()
    this.marks = new Map()
    this.input = { keys: new Set(), steer: 0 }
    // Every rider has a drive: a rival policy, or human for the player.
    this.riders = entries.map(({ id, name, persona, drive }) => {
      if (typeof drive !== 'function') throw new TypeError(`rider ${id} has no drive`)
      const rider = {
        id,
        name,
        persona,
        input: { keys: new Set(), steer: 0 },
        drive,
        random: randomFrom(riderSeed(seed, id)),
        splits: [],
        finishedAt: null,
        reachedAt: 0,
      }
      // The same seed gives every rider the same wildlife roll.
      rider.race = new Race(
        course,
        (msg, sound, kind) => this.heard(rider, msg, sound, kind),
        randomFrom(seed),
        {
          rules,
          penalty: format === 'showoff' ? 0 : undefined,
        },
      )
      return rider
    })
    this.player = this.riders.find((r) => r.drive === human) ?? null
    this.start = start
    this.grid(seed)
  }
  // Sets each rider's lane and start delay. A delayed rider's Race stays in count until then.
  grid(seed) {
    const { type } = this.start
    if (!['mass', 'pursuit', 'interval'].includes(type)) throw new Error(`unknown start ${type}`)
    const offsets = Number(this.rules) >= 2 ? lanes(this.riders.length, seed) : null
    this.riders.forEach((r, i) => {
      if (offsets) r.race.x = r.race.rangeLane = r.lane = offsets[i]
      const delay =
        type === 'pursuit'
          ? this.start.delays?.[r.id]
          : type === 'interval'
            ? i * (this.start.gap ?? intervalGap)
            : 0
      // A pursuit delay is never longer than pursuitCap.
      const most = type === 'pursuit' ? pursuitCap : Infinity
      r.start = Number.isFinite(delay) ? clamp(delay, 0, most) : 0
    })
    // The first rider away starts at zero, so the heat clock and net times agree.
    const first = Math.min(...this.riders.map((r) => r.start))
    for (const r of this.riders) {
      r.start -= first
      r.race.count += r.start
    }
  }
  // A rider's time from its own start: the finish clock less its start delay.
  netTime(rider) {
    return rider.finishedAt === null ? null : rider.finishedAt - rider.start
  }
  get done() {
    return this.riders.every((r) => r.race.phase === 'done')
  }
  // Race events keep their sound cue, which the player's HUD plays. A fall carries its cause
  // (#148); under rules 2 a fork entry carries its branch type (#151).
  heard(rider, msg, sound, kind) {
    const { race } = rider
    this.log(rider, kind, msg, {
      sound,
      ...(kind === 'fall' && { cause: race.down.cause }),
      ...(kind === 'fork' && race.wipeouts && { branch: race.line.type }),
    })
    if (rider === this.player) this.notify(msg, sound, kind)
  }
  // x is across the line the rider is on; line is its fork index, or -1 on the piste, and
  // ax is the offset from the piste centre.
  log(rider, kind, msg, extra) {
    const { d, x, score, speed, line, lateral } = rider.race
    this.events.push({
      seq: this.events.length,
      t: this.clock,
      rider: rider.id,
      kind,
      d,
      x,
      line: line ? line.i : -1,
      ax: lateral,
      score,
      speed,
      msg,
      ...extra,
    })
  }
  update(dt, keys, steer) {
    if (this.done) return
    // The clock starts with the Go signal, which every rider hears together.
    if (this.riders.some((r) => r.race.phase !== 'count')) this.clock += dt
    for (const r of this.riders) {
      r.shots = r.race.fired
      r.hitsAt = r.race.hits
    }
    this.input = { keys, steer }
    for (const r of this.riders) r.drive(r, this, dt)
    for (const r of this.riders) {
      const { race } = r
      const from = race.d
      race.update(dt, r.input.keys, r.input.steer)
      if (race.d !== from) r.reachedAt = this.clock
      if (race.fired > r.shots && Number(this.rules) >= 2) this.shot(r)
      if (race.phase === 'done') r.finishedAt ??= this.clock
      while ((r.splits.length + 1) * splitEvery <= race.d) this.split(r, (r.splits.length + 1) * splitEvery)
    }
    if (Number(this.rules) >= 2) this.separate(dt)
    this.passes()
    if (this.done) for (const mark of this.marks.values()) rank(mark)
  }
  // Riders are bodies (#149): under rules 2 two riders level on the snow cannot share a line, so
  // each is eased apart across the piste. This is what merges the field back after the start
  // and the range without overlap; contact and knockdowns are #147's.
  separate(dt) {
    // A downed rider slides on the snow and is left alone.
    const on = this.riders.filter(
      (r) => r.race.phase === 'ski' && !r.race.air && !r.race.line && !r.race.down,
    )
    // Each rider moves at most body.ease * dt a tick, however many neighbours push it.
    const moved = new Map()
    const shift = (race, by) => {
      const room = body.ease * dt - (moved.get(race) ?? 0)
      const step = Math.sign(by) * Math.min(Math.abs(by), Math.max(0, room))
      moved.set(race, (moved.get(race) ?? 0) + Math.abs(step))
      race.x = clamp(race.x + step, -10, 10)
    }
    for (let i = 0; i < on.length; i++)
      for (let j = i + 1; j < on.length; j++) {
        const a = on[i].race
        const b = on[j].race
        if (Math.abs(a.d - b.d) >= body.along) continue
        const gap = b.x - a.x
        const overlap = body.across - Math.abs(gap)
        if (overlap <= 0) continue
        // Level riders split with the earlier rider in the field to the left, so it is repeatable.
        const side = gap >= 0 ? 1 : -1
        shift(a, (-side * overlap) / 2)
        shift(b, (side * overlap) / 2)
        // Neither keeps closing on the other.
        if (side * a.v > 0) a.v = 0
        if (side * b.v < 0) b.v = 0
      }
  }
  // A shot at a range (#149): hit tells whether a target fell, range which range (0 or 1).
  // Logged under rules 2 only, so rules 1 golden heats keep their event counts.
  shot(rider) {
    const { race } = rider
    const hit = race.hits > rider.hitsAt
    const range = race.phase === 'range' ? race.next : race.next - 1
    this.log(rider, 'shot', hit ? 'Hit' : 'Miss', { hit, range })
  }
  // mark is the split distance in metres; d is where the rider was when it crossed.
  split(rider, mark) {
    const s = { rider: rider.id, mark, d: rider.race.d, t: this.clock, pos: null }
    rider.splits.push(s)
    this.splits.push(s)
    const at = this.marks.get(mark) ?? []
    this.marks.set(mark, at)
    at.push(s)
    if (at.length === this.riders.length) {
      rank(at)
      this.marks.delete(mark)
    }
  }
  passes() {
    const rs = this.riders
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const gap = rs[i].race.d - rs[j].race.d
        const now = gap > margin ? 1 : gap < -margin ? -1 : 0
        if (!now) continue
        const key = i * rs.length + j
        const before = this.order.get(key)
        this.order.set(key, now)
        if (before === -now) {
          const [ahead, behind] = now === 1 ? [rs[i], rs[j]] : [rs[j], rs[i]]
          this.log(ahead, 'overtake', ahead.name + ' passed ' + behind.name, { passed: behind.id })
        }
      }
  }
  // Riders level on distance, at a range or the finish, rank by when they got there. In an interval
  // start every finisher ranks by net time, ahead of anyone still out.
  standings() {
    if (this.format === 'showoff') {
      const score = (r) => (r.finishedAt === null ? -Infinity : r.race.score)
      return this.riders.toSorted(
        (a, b) => score(b) - score(a) || a.finishedAt - b.finishedAt || b.race.d - a.race.d,
      )
    }
    if (this.start.type === 'interval') {
      const net = (r) => this.netTime(r) ?? Infinity
      return this.riders.toSorted(
        (a, b) => net(a) - net(b) || b.race.d - a.race.d || a.reachedAt - b.reachedAt,
      )
    }
    return this.riders.toSorted((a, b) => b.race.d - a.race.d || a.reachedAt - b.reachedAt)
  }
}

// Positions at a mark follow arrival time, then the distance already covered.
function rank(splits) {
  splits.toSorted((a, b) => a.t - b.t || b.d - a.d).forEach((s, i) => (s.pos = i + 1))
}
