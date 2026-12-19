import { Race } from './race.js'
import { randomFrom } from './botany.js'

const splitEvery = 50
// A pair of riders changes order only once the gap clears this margin, so
// start-line ties and riders running side by side never count as passes.
const margin = 2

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
// phases and timing; the heat adds a shared clock, events, splits and passes.
export class Heat {
  constructor(course, entries, { seed = 1, notify = () => {} } = {}) {
    this.course = course
    this.seed = seed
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
      )
      return rider
    })
    this.player = this.riders.find((r) => r.drive === human) ?? null
  }
  get done() {
    return this.riders.every((r) => r.race.phase === 'done')
  }
  // Race events keep their sound cue, which the player's HUD plays.
  heard(rider, msg, sound, kind) {
    this.log(rider, kind, msg, { sound })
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
    this.input = { keys, steer }
    for (const r of this.riders) r.drive(r, this, dt)
    for (const r of this.riders) {
      const { race } = r
      const from = race.d
      race.update(dt, r.input.keys, r.input.steer)
      if (race.d !== from) r.reachedAt = this.clock
      if (race.phase === 'done') r.finishedAt ??= this.clock
      while ((r.splits.length + 1) * splitEvery <= race.d) this.split(r, (r.splits.length + 1) * splitEvery)
    }
    this.passes()
    if (this.done) for (const mark of this.marks.values()) rank(mark)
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
  // Riders level on distance, at a range or the finish, rank by when they got there.
  standings() {
    return this.riders.toSorted((a, b) => b.race.d - a.race.d || a.reachedAt - b.reachedAt)
  }
}

// Seconds a is behind b (negative when ahead) at the latest 50 m mark both riders have passed,
// or null before their first common mark. A rider stopped in a range keeps the gap from its
// last mark until it moves on.
export function gap(a, b) {
  const k = Math.min(a.splits.length, b.splits.length) - 1
  return k < 0 ? null : a.splits[k].t - b.splits[k].t
}

// Positions at a mark follow arrival time, then the distance already covered.
function rank(splits) {
  splits.toSorted((a, b) => a.t - b.t || b.d - a.d).forEach((s, i) => (s.pos = i + 1))
}
