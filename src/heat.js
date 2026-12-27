import { INDIVIDUAL_PENALTY, Race, rulesetOf, shove } from './race.js'
import { randomFrom } from './botany.js'
import { clamp } from './geo.js'
import { slipstream, towShare } from './speed.js'
import { hypot } from './portable-math.js'

export const splitEvery = 50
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
  // Set-aside passes a tick: setting one rider aside can crowd another, so the field is checked again.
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
export const pairKey = (i, j, n) => Math.min(i, j) * n + Math.max(i, j)

// A shuffle of 0 to n - 1 drawn from seed.
function seededOrder(n, seed) {
  const random = randomFrom(Math.imul(seed, 40503) ^ 0x5bd1e995)
  const order = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

// Lane offsets for n riders, assigned in an order drawn from the heat seed.
export function lanes(n, seed) {
  const order = seededOrder(n, seed)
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
export function riderSeed(seed, id) {
  let h = (Math.imul(seed, 2654435761) ^ 2166136261) >>> 0
  for (const ch of String(id)) h = Math.imul(h ^ ch.codePointAt(0), 16777619)
  return h >>> 0
}

// The controller for the human rider: it copies the keys, steer and aim the caller passes to update().
export function human(rider, heat) {
  rider.input = heat.input
}

// Several Race instances stepped together on one course. Race keeps scoring,
// phases and timing; the heat adds a shared clock, the start, events, splits and passes.
// start is { type: 'mass' }, { type: 'pursuit', delays: { [id]: seconds } } or
// { type: 'interval', gap: seconds }. Under rules 2 riders also start and shoot in lanes across
// the piste. format is 'race' (finish order, misses held at the range exit) or 'showoff'
// (score, no miss penalty), as ADR 0036 defines. penalties 'time' is the Individual format's
// (#317, ADR 0050): a miss adds INDIVIDUAL_PENALTY to the rider's net time and holds nothing.
// Under the graded range (ADR 0050) every rider
// reads the same wind, seeded by the heat's seed, and weather is the forecast it follows (#314);
// autoZero zeroes the player's sight at every grade (#315), and steadier calms the player's hold
// (Range help, #320).
export class Heat {
  constructor(
    course,
    entries,
    {
      seed = 1,
      notify = () => {},
      hear = () => {},
      rules = '1',
      start = { type: 'mass' },
      format = 'race',
      penalties = null,
      weather = 0,
      autoZero = false,
      steadier = false,
    } = {},
  ) {
    if (!['race', 'showoff'].includes(format)) throw new Error(`unknown format ${format}`)
    this.format = format
    // The Individual's added time (#317): set only then, so other heats stay as they were.
    const timed = penalties === 'time'
    if (timed) this.timed = true
    this.course = course
    this.seed = seed
    // The rules version (ADR 0036) every rider's Race runs under; golden heats and tapes record it.
    this.rules = rules
    this.ruleset = rulesetOf(rules)
    this.clock = 0
    // Updates since the Go signal: the rival policy's thinking turns count these.
    this.ticks = 0
    this.events = []
    this.splits = []
    this.notify = notify
    // Every logged event of every rider, with where it happened (#178). Sound reads it; nothing
    // here depends on it.
    this.hear = hear
    this.order = new Map()
    this.marks = new Map()
    this.input = { keys: new Set(), steer: 0 }
    // Every rider has a drive: a rival policy, or human for the player.
    // An entry may carry a lane: its start and range offset when the rules give no lanes.
    this.riders = entries.map(({ id, name, persona, drive, lane }) => {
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
        // The rider's tow summed over time while skiing (#146): seconds at full tow, or the equivalent.
        towSeconds: 0,
        lane,
      }
      // The same seed gives every rider the same wildlife roll.
      rider.race = new Race(
        course,
        (msg, sound, kind) => this.heard(rider, msg, sound, kind),
        randomFrom(seed),
        {
          rules,
          penalties: timed || penalties,
          signature: persona?.signature,
          ...(format === 'showoff' && { penalty: 0 }),
          ...(timed && { penalty: INDIVIDUAL_PENALTY, timed }),
          // The graded range (ADR 0050): a clock capped for the field, and each rider's own hold
          // and wind, keyed like its other choices.
          ...(this.ruleset.range === 2 && {
            heat: entries.length > 1,
            rangeSeed: riderSeed(seed, id + '/range'),
            windSeed: seed,
            weather,
            autoZero: autoZero && drive === human,
            steadier: steadier && drive === human,
            // A rival loads its spares by itself (#316), unless its policy loads them by hand, as
            // policy v3 does (#323).
            rival: drive !== human,
          }),
        },
      )
      return rider
    })
    this.player = this.riders.find((r) => r.drive === human) ?? null
    this.start = start
    this.grid(seed)
    // Pairs in contact last tick, keyed by index pair, so a bump is logged once per touch.
    this.touching = new Set()
    this.blocked = new Set()
    if (this.ruleset.sharedCrystals) {
      for (const r of this.riders) r.race.contestCrystals()
      // Riders who reach a crystal at the same instant are split by an order drawn from the seed.
      const order = seededOrder(this.riders.length, seed ^ 0x2c1b3c6d)
      this.riders.forEach((r, i) => (r.tie = order[i]))
    }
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
  // A rider's time from its own start: the finish clock less its start delay, and in the
  // Individual its added penalties (#317).
  netTime(rider) {
    if (rider.finishedAt === null) return null
    return rider.finishedAt - rider.start + (this.timed ? rider.race.penalties : 0)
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
      // A knockdown names the rider who shoved, however long the arc took to land (#147).
      if (extra.cause === 'knockdown') extra.actor = rider.shovedBy
    }
    if (kind === 'fork' && this.ruleset.branches) extra.branch = race.branchType
    this.log(rider, kind, msg, extra)
    // Every shot at a range is a hit or a miss event, heard while the rider is still at the range.
    if (this.ruleset.shotEvents && (kind === 'hit' || kind === 'miss')) this.shot(rider, kind === 'hit')
    if (rider === this.player) this.notify(msg, sound, kind)
  }
  // x is across the line the rider is on; line is its fork index, or -1 on the piste, and
  // ax is the offset from the piste centre.
  log(rider, kind, msg, extra) {
    const { d, x, score, speed, line, lateral } = rider.race
    const event = {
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
    }
    this.events.push(event)
    this.hear(rider, event)
  }
  // aim: the player's aim input under the graded range (Race.update, #308).
  update(dt, keys, steer, aim = null) {
    if (this.done) return
    // The clock starts with the Go signal, which every rider hears together.
    if (this.riders.some((r) => r.race.phase !== 'count')) {
      this.clock += dt
      this.ticks++
    }
    this.input = { keys, steer, aim }
    for (const r of this.riders) r.drive(r, this, dt)
    if (this.ruleset.slipstream) this.slipstream(dt)
    const from = this.riders.map((r) => r.race.d)
    if (this.ruleset.contact) this.step(dt, from)
    else for (const r of this.riders) r.race.update(dt, r.input.keys, r.input.steer, r.input.aim)
    if (this.ruleset.sharedCrystals) this.awardCrystals()
    if (this.ruleset.shoves) this.shoves()
    if (this.ruleset.contact) this.contact(dt)
    // Arrival, finish and splits read where contact left each rider.
    this.riders.forEach((r, i) => {
      const { race } = r
      if (race.d !== from[i]) r.reachedAt = this.clock
      if (race.phase === 'done' && r.finishedAt === null) {
        r.finishedAt = this.clock
        // A rider in the top three of the standings as it finishes cheers; the rest slump (#166).
        race.mood = this.standings().indexOf(r) < 3 ? 1 : -1
      }
      while ((r.splits.length + 1) * splitEvery <= race.d) this.split(r, (r.splits.length + 1) * splitEvery)
    })
    this.passes()
    if (this.done) for (const mark of this.marks.values()) rank(mark)
  }
  // The slipstream (#146, ADR 0030, ADR 0039). Before the race step, each rider skiing on the snow
  // takes the strongest wake among the riders skiing on the snow ahead of it on the same line, from
  // where every rider began the tick, so rider order never decides it. A rider down, or not skiing,
  // has no tow; in the air the tow fades. A rider already inside the space of a rider just ahead
  // (closer than slipstream.near, within contact.core across) is not towed into it.
  slipstream(dt) {
    // Each rider's line, distance, absolute position across and whether it is on the snow, read
    // once a tick rather than once a pair: lateral evaluates the fork's offset.
    const at = this.riders.map(({ race }) => ({
      key: race.line ? race.line.i : -1,
      d: race.d,
      lateral: race.lateral,
      onSnow: race.phase === 'ski' && !race.air && !race.down,
    }))
    for (let i = 0; i < this.riders.length; i++) {
      const r = this.riders[i]
      const back = r.race
      if (back.phase !== 'ski' || back.down) {
        back.draft(0, Infinity)
        continue
      }
      const me = at[i]
      let share = 0
      if (!back.air)
        for (let j = 0; j < at.length; j++) {
          const ahead = at[j]
          if (j === i || !ahead.onSnow || ahead.key !== me.key) continue
          const gap = ahead.d - me.d
          const across = ahead.lateral - me.lateral
          if (gap >= 0 && gap < slipstream.near && Math.abs(across) < contact.core) {
            share = 0
            break
          }
          share = Math.max(share, towShare(gap, across))
        }
      back.draft(share, dt)
      r.towSeconds += back.tow * dt
    }
  }
  // One crystal set per heat (#145): every rider's Race draws the same items from the heat seed,
  // so item k is the same crystal for all. The heat awards each crystal reached this tick to the
  // rider who crossed it earliest in the tick, ties split by the seeded order, and marks it taken
  // for every other rider. Rider order in the field never decides it (ADR 0030).
  awardCrystals() {
    const reached = new Map()
    for (const r of this.riders)
      for (const { k, at } of r.race.reached) {
        const best = reached.get(k)
        if (!best || at < best.at || (at === best.at && r.tie < best.r.tie)) reached.set(k, { r, at })
      }
    for (const [k, { r: winner }] of reached) {
      winner.race.collectCrystal(k)
      for (const r of this.riders) if (r !== winner) r.race.crystalTaken(k)
    }
  }
  // The race step under contact (#145, ADR 0030). Riders update leaders first, so each rider behind
  // knows where the riders ahead of it ended the tick. A rider on the same snow with no room beside
  // one ahead (within contact.core across) is held contact.along behind it before its Race scores
  // anything, so it never reaches the gates, crystals or trees it is held short of.
  step(dt, from) {
    const c = contact
    const n = this.riders.length
    const key = (race) => (race.line ? race.line.i : -1)
    const onSnow = (race) => race.phase === 'ski' && !race.air
    const order = this.riders.map((r, i) => i).sort((p, q) => from[q] - from[p] || p - q)
    const done = []
    const blocked = new Set()
    for (const i of order) {
      const r = this.riders[i]
      const back = r.race
      let lead = null
      let to = Infinity
      if (onSnow(back))
        for (const j of done) {
          const ahead = this.riders[j].race
          if (!onSnow(ahead) || key(ahead) !== key(back) || ahead.d <= back.d) continue
          // Where the rider behind is heading across this tick, not where it was.
          if (Math.abs(ahead.lateral - (back.lateral + back.v * dt)) >= c.core) continue
          const cap = ahead.d - c.along - 1e-6
          // A rider already inside another's space is set aside after the step, never pulled back.
          if (cap >= back.d && cap < to) [lead, to] = [j, cap]
        }
      const closing = lead === null ? 0 : back.speed - this.riders[lead].race.speed
      if (lead !== null) back.holdAt(to, this.riders[lead].race.speed)
      back.update(dt, r.input.keys, r.input.steer, r.input.aim)
      if (back.heldBack) {
        back.heldBy = this.riders[lead].id
        const id = pairKey(lead, i, n)
        blocked.add(id)
        if (!this.blocked.has(id)) this.rearEnd(r, this.riders[lead], closing)
      }
      done.push(i)
    }
    this.blocked = blocked
  }
  // The contact step (#145, ADR 0030): after every rider's Race.update, riders on the same snow
  // cannot overlap. Riders level on the snow are eased apart across it; a touch is a bump that
  // reverses their closing speed and costs balance. A rider still inside the space of a rider
  // ahead, which the hold in step() could not prevent, is set aside across the piste; contact never
  // moves a rider back along the course. Airborne riders pass over, and riders on different fork
  // lines never meet.
  contact(dt) {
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
        a.stopToward(side)
        b.stopToward(-side)
      }
    this.touching = touching
    // Inside a leader's space: set aside, leaders first; moving one rider can crowd another, so
    // sort and check again.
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
  }
  // Shoves (#147, ADR 0030). Each rider whose Race started a shove this tick reaches the nearest
  // rider on that side on the same snow: standing or airborne, up to shove.across across and less
  // than shove.along along the course, from where the step left them, and not in a range's run-in.
  // Leaders act first; a shover knocked down or launched by then shoves no one. A miss only spends
  // the shover's cooldown.
  shoves() {
    // Most ticks nobody shoves.
    if (!this.riders.some((r) => r.race.shoving)) return
    const key = (race) => (race.line ? race.line.i : -1)
    const order = this.riders.toSorted((p, q) => q.race.d - p.race.d)
    for (const A of order) {
      const a = A.race
      const side = a.shoving
      if (!side || a.down || a.air) continue
      let victim = null
      let nearest = Infinity
      for (const B of this.riders) {
        const b = B.race
        if (B === A || b.phase !== 'ski' || b.down || b.runIn || key(b) !== key(a)) continue
        const along = b.d - a.d
        const across = side * (b.lateral - a.lateral)
        if (Math.abs(along) >= shove.along || across <= 0 || across > shove.across) continue
        const reach = hypot(along, across)
        if (reach < nearest) [victim, nearest] = [B, reach]
      }
      if (victim) this.landShove(A, victim, side)
    }
  }
  // A shove from rider A that reached rider B (#147). Both events carry both ids and come before
  // the fall they cause. A balance fall soon after is credited to A, as after a bump, and a
  // knockdown names A whenever it lands.
  landShove(A, B, side) {
    const b = B.race
    const fell = b.knockable
    const ids = { actor: A.id, victim: B.id }
    const msg = A.name + ' shoved ' + B.name
    const down = A.name + ' knocked down ' + B.name
    this.log(A, 'shove', msg, { ...ids, side, fell })
    if (fell) {
      this.log(B, 'knockdown', down, ids)
      B.shovedBy = A.id
    }
    // The player hears the cause before the wipeout it brings, as the log has them, in words
    // addressed to the player; the log keeps its own wording.
    if (this.player === A || this.player === B) {
      const who = this.player === B ? 'you' : B.name
      this.notify(
        fell ? `${A.name} knocked ${who} down` : `${A.name} shoved ${who}`,
        null,
        fell ? 'knockdown' : 'shove',
      )
    }
    A.race.shoveLanded()
    // shoved knocks the rider down exactly when knockable said so.
    b.shoved(side)
    B.bumped = { by: A.id, t: this.clock }
  }
  // A rider closing from behind on a rider in its line with no room beside (#145): it is held
  // to the leader's speed, and its closing speed along, from before the hold, costs both riders
  // balance, as a bump.
  rearEnd(B, L, closing) {
    this.touch(B, L, closing, ' ran into ', { rear: true })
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
        r.race.jolt(contact.jolt * closing, Math.sign(other.race.x - r.race.x))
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
    if (!this.touch(A, B, closing, ' bumped ')) return
    const kick = (closing * (1 + c.bounce)) / 2
    a.push(-side * kick)
    b.push(side * kick)
  }
  // A shot at a range (#149): hit tells whether a target fell, range which range (0 or 1).
  // Logged under rules 2 only, so rules 1 golden heats keep their event counts.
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
          // The passer looks back at the rider it passed (#166).
          ahead.race.glance = { t: 0, side: Math.sign(behind.race.x - ahead.race.x) || 1 }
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
