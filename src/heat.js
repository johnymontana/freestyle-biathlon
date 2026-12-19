import { Race, missPenalty, rulesetOf } from './race.js'
import { randomFrom } from './botany.js'
import { clamp } from './geo.js'

const splitEvery = 50
// A pair of riders changes order only once the gap clears this margin, so
// start-line ties and riders running side by side never count as passes.
export const passMargin = 2

// Start grid (#144). Lanes sit this far apart across the piste, centred on the course line, and
// a pursuit delay is never longer than pursuitCap seconds. Both are start values.
export const laneGap = 2.5
// Start and range lanes stay within this many metres of the centre line.
export const laneSpan = 9
// Rider contact (#145, ADR 0030, rules 2). Start values, tuned with pnpm relate:quality.
// Two riders on the same snow within along + reach metres on the course and across metres apart
// are in contact: they are eased apart across the piste at up to ease m/s each, and on first touch their
// closing speed across is reversed with restitution bounce and costs each jolt balance per m/s.
// A rider still within core metres across of the rider ahead has no room beside, and is held
// along metres behind it at no more than its speed; reach keeps a held rider in contact, so it is
// still eased aside. A bump hands a balance fall to the other
// rider for credit seconds. A touch closing slower than brush m/s is a brush: no bump, no balance.
export const contact = {
  along: 1.8,
  reach: 0.3,
  across: 0.9,
  core: 0.6,
  ease: 12,
  bounce: 0.6,
  jolt: 0.02,
  credit: 1,
  brush: 0.5,
  // Hold passes a tick: a hold can reorder riders, so the queue is sorted and held again.
  passes: 6,
}
export const pursuitCap = 30
export const intervalGap = 15
// Start delays by start type (#144), before the first rider away is moved to zero.
const starts = {
  mass: () => 0,
  interval: (r, i, start) => Math.max(0, i * (start.gap ?? intervalGap)),
  // A pursuit delay is never longer than pursuitCap.
  pursuit: (r, i, start) => clamp(start.delays?.[r.id] ?? 0, 0, pursuitCap),
}
// One key for a pair of riders by index, whichever order they come in.
const pairKey = (i, j, n) => Math.min(i, j) * n + Math.max(i, j)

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
    this.ruleset = rulesetOf(rules)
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
        { rules, penalty: format === 'showoff' ? 0 : missPenalty },
      )
      return rider
    })
    this.player = this.riders.find((r) => r.drive === human) ?? null
    this.start = start
    this.grid(seed)
    // Pairs in contact last tick, keyed by index pair, so a bump is logged once per touch.
    this.touching = new Set()
    this.blocked = new Set()
    if (this.ruleset.sharedCrystals) this.shareCrystals()
  }
  // Sets each rider's lane and start delay. A delayed rider's Race stays in count until then.
  grid(seed) {
    const delay = starts[this.start.type]
    if (!delay) throw new Error(`unknown start ${this.start.type}`)
    const offsets = this.ruleset.lanes ? lanes(this.riders.length, seed) : null
    this.riders.forEach((r, i) => {
      if (offsets) r.lane = offsets[i]
      const t = delay(r, i, this.start)
      r.start = Number.isFinite(t) ? t : 0
    })
    // The first rider away starts at zero, so the heat clock and net times agree.
    const first = Math.min(...this.riders.map((r) => r.start))
    for (const r of this.riders) {
      r.start -= first
      r.race.grid(r.lane ?? 0, r.start)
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
    const extra = { sound }
    if (kind === 'fall') {
      extra.cause = race.down.cause
      // A balance fall soon after a bump names the other rider as its actor (ADR 0030).
      const { bumped } = rider
      if (extra.cause === 'balance' && bumped && this.clock - bumped.t <= contact.credit)
        extra.actor = bumped.by
    }
    if (kind === 'fork' && this.ruleset.branches) extra.branch = race.line.type
    this.log(rider, kind, msg, extra)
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
    // Shots are counted from before the drives, which may fire; distance from before the updates.
    const shots = this.riders.map((r) => [r.race.fired, r.race.hits])
    this.input = { keys, steer }
    for (const r of this.riders) r.drive(r, this, dt)
    const from = this.riders.map((r) => r.race.d)
    this.riders.forEach((r, i) => {
      const { race } = r
      race.update(dt, r.input.keys, r.input.steer)
      const [fired, hits] = shots[i]
      if (this.ruleset.shotEvents && race.fired > fired) this.shot(r, race.hits > hits)
    })
    if (this.ruleset.contact) this.contact(dt, from)
    // Arrival, finish and splits read where contact left each rider.
    this.riders.forEach((r, i) => {
      const { race } = r
      if (race.d !== from[i]) r.reachedAt = this.clock
      if (race.phase === 'done') r.finishedAt ??= this.clock
      while ((r.splits.length + 1) * splitEvery <= race.d) this.split(r, (r.splits.length + 1) * splitEvery)
    })
    this.passes()
    if (this.done) for (const mark of this.marks.values()) rank(mark)
  }
  // One crystal set per heat (#145): every rider's Race draws the same crystals from the heat
  // seed, so the k-th crystal of each shares one claim, and the first rider to collect it takes it.
  // A claim holds the collector's id, never a reference to its Race (ADR 0030).
  shareCrystals() {
    const gems = (r) => r.race.items.filter((i) => i.kind === 'gem')
    const claims = gems(this.riders[0]).map(() => ({ by: null }))
    for (const r of this.riders) {
      r.race.claimant = r.id
      gems(r).forEach((g, k) => (g.claim = claims[k]))
    }
  }
  // The contact step (#145, ADR 0030): after every rider's Race.update, riders on the same snow
  // cannot overlap. Riders level on the snow are eased apart across it; a touch is a bump that
  // reverses their closing speed and costs balance; a rider with no room beside the rider ahead is
  // held behind it. Airborne riders pass over, and riders on different fork lines never meet.
  // dt is the tick; from is each rider's distance before its Race.update.
  contact(dt, from) {
    const c = contact
    const n = this.riders.length
    const on = this.riders
      .map((r, i) => ({ r, i, race: r.race }))
      .filter(({ race }) => race.phase === 'ski' && !race.air)
    const key = (race) => (race.line ? race.line.i : -1)
    const touching = new Set()
    // Each rider moves at most c.ease * dt a tick, however many neighbours push it. A downed rider
    // slides on and is not pushed; the other rider moves round it.
    const moved = new Map()
    const shift = (race, by) => {
      if (race.down) return
      const room = c.ease * dt - (moved.get(race) ?? 0)
      const step = Math.sign(by) * Math.min(Math.abs(by), Math.max(0, room))
      moved.set(race, (moved.get(race) ?? 0) + Math.abs(step))
      race.moveAcross(race.x + step)
    }
    for (let p = 0; p < on.length; p++)
      for (let q = p + 1; q < on.length; q++) {
        const A = on[p]
        const B = on[q]
        const a = A.race
        const b = B.race
        if (key(a) !== key(b) || Math.abs(a.d - b.d) >= c.along + c.reach) continue
        const gap = b.lateral - a.lateral
        if (Math.abs(gap) >= c.across) continue
        // Level riders split with the earlier rider in the field to the left, so it is repeatable.
        const side = gap >= 0 ? 1 : -1
        const id = pairKey(A.i, B.i, n)
        touching.add(id)
        if (!this.touching.has(id)) this.bump(A.r, B.r, side)
        const overlap = c.across - Math.abs(gap)
        const share = a.down || b.down ? 1 : 0.5
        shift(a, -side * overlap * share)
        shift(b, side * overlap * share)
        // Neither keeps closing on the other.
        if (side * a.v > 0) a.v = 0
        if (side * b.v < 0) b.v = 0
      }
    this.touching = touching
    // No room beside: hold the rider behind, a hair past c.along so rounding never leaves it
    // inside. Leaders first, so a queue settles; a hold can reorder riders, so sort again.
    // A hold never puts a rider behind where it started the tick: a rider that lands inside
    // another's space, or a queue too long to hold, is set aside across the piste instead.
    const blocked = new Set()
    for (let pass = 0; pass < c.passes; pass++) {
      const queue = on.toSorted((p, q) => q.race.d - p.race.d || p.i - q.i)
      let held = false
      for (let p = 0; p < queue.length; p++)
        for (let q = p + 1; q < queue.length; q++) {
          const L = queue[p]
          const B = queue[q]
          const lead = L.race
          const back = B.race
          if (key(lead) !== key(back) || lead.d - back.d >= c.along) continue
          const gap = back.lateral - lead.lateral
          if (Math.abs(gap) >= c.core) continue
          held = true
          const to = lead.d - c.along - 1e-6
          if (to >= from[B.i]) {
            const id = pairKey(L.i, B.i, n)
            blocked.add(id)
            if (!this.blocked.has(id)) this.rearEnd(B.r, L.r)
            back.holdBehind(to, lead.speed)
            continue
          }
          // Set aside: the rider behind steps out to c.core beside the leader, on the nearer side
          // that no other rider holds. With neither free it takes the nearer one.
          const step = c.core + 1e-6
          const sides = [lead.lateral + step, lead.lateral - step]
            .filter((lat) => Math.abs(back.x + lat - back.lateral) <= back.limit)
            .sort((u, v) => Math.abs(u - back.lateral) - Math.abs(v - back.lateral))
          const free = (lat) =>
            on.every(
              (o) =>
                o.race === back ||
                key(o.race) !== key(back) ||
                Math.abs(o.race.d - back.d) >= c.along ||
                Math.abs(o.race.lateral - lat) >= c.core,
            )
          const lat = sides.find(free) ?? sides[0]
          if (lat !== undefined) back.moveAcross(back.x + lat - back.lateral)
        }
      if (!held) break
    }
    this.blocked = blocked
  }
  // A rider closing from behind on a rider in its line with no room beside (#145): it is held
  // to the leader's speed, and the closing speed along costs both riders balance, as a bump.
  rearEnd(B, L) {
    this.touch(B, L, B.race.speed - L.race.speed, ' ran into ', { rear: true })
  }
  // A touch between riders A and B closing at closing m/s: under contact.brush it is a brush and
  // nothing happens. Otherwise each loses balance in proportion, any balance fall soon after is
  // credited to the other rider, and the bump is logged. Returns whether it was a bump.
  touch(A, B, closing, verb, extra = {}) {
    if (closing < contact.brush) return false
    for (const [r, other] of [
      [A, B],
      [B, A],
    ])
      if (!r.race.down) {
        r.race.jolt(contact.jolt * closing)
        r.bumped = { by: other.id, t: this.clock }
      }
    this.log(A, 'bump', A.name + verb + B.name, { other: B.id, closing, ...extra })
    return true
  }
  // A first touch between two riders (#145): their closing speed across is reversed with
  // c.bounce and costs each balance in proportion. side is +1 when b is to a's right.
  bump(A, B, side) {
    const c = contact
    const a = A.race
    const b = B.race
    const closing = side * (a.v - b.v)
    if (closing < c.brush) return
    const kick = (closing * (1 + c.bounce)) / 2
    a.v -= side * kick
    b.v += side * kick
    this.touch(A, B, closing, ' bumped ')
  }
  // A shot at a range (#149): hit tells whether a target fell, range which range (0 or 1).
  // Logged under rules 2 only, so rules 1 golden heats keep their event counts.
  // A Race fires at most once a tick (its cooldown is longer), so one event covers the tick.
  shot(rider, hit) {
    this.log(rider, 'shot', hit ? 'Hit' : 'Miss', { hit, range: rider.race.rangeIndex })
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
        const now = gap > passMargin ? 1 : gap < -passMargin ? -1 : 0
        if (!now) continue
        const key = pairKey(i, j, rs.length)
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
