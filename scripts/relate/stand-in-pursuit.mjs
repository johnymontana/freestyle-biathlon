// The pursuit as plain JavaScript (#430, work 3, second round): a rider goes to another, matches its speed,
// rides beside it for a few seconds and shoves. The runner is ./ties.mjs, and tieField in
// ./stand-in-ties.mjs asks decide() on every tick a pursuit runs. For headless comparisons only: the game
// never loads it. A pursuit draws no random number, so with none in the arm a heat is as without it.
import { clamp } from '../../src/terrain.js'
import { VIEW } from '../../src/rivals/perceive.js'
import { TIES, PLAYER, grudges, inReach, lineKey, mates, rivals, skis } from './stand-in-ties.mjs'

// Who goes after whom, each on its own switch:
//   go-player        the cast's rivals of the player after the player, for `budget` seconds a heat each
//   go-player-back   any rival after the player, until `for` seconds after the player shoved it
//   go-rival         a rider after a listed rival, for `budget` seconds a heat
//   go-back          a rider after the last to shove it who is no crew-mate, until `for` seconds after that
// They stand apart from ARMS, whose every name the ground observer asks.
export const PURSUITS = ['go-player', 'go-player-back', 'go-rival', 'go-back']

// Metres, seconds and m/s.
export const PURSUIT = {
  // How near a target must be for a start, and how far ahead of its drift across a rider aims, in seconds.
  // Both were chosen on seeds 1 to 20.
  range: 30,
  lead: 0.3,
  // Beside the target, inside the reach of a shove and outside contact.
  aside: 1.05,
  edge: 8.5,
  // Clear snow ends this far before a fork, a range and the finish. A start needs it `on` metres further.
  clear: { fork: 120, range: 120, finish: 40, on: 40 },
  // No shove is allowed before.
  elapsed: 5,
  balance: 0.6,
  drop: 0.45,
  tree: { ahead: 60, across: 3 },
  snow: { ahead: 18, ice: 0.5, well: 0.25 },
  traffic: { along: 2.5, across: 1.2 },
  // Between a rider's pursuits.
  rest: 3,
  // The side is chosen again only while the target is further off than this.
  turn: 4,
  // Wanted speed over the target's: gain for each metre of gap, within these.
  gain: 0.8,
  slower: -4,
  faster: 6,
  boost: 3,
  brake: { gap: -3, over: 2 },
  beside: { along: 2, across: 1.2, shove: 0.5 },
  near: { along: 5, across: 3 },
  lost: { gap: 40, for: 1 },
}
const P = PURSUIT
const dt = 1 / 60

const STAND = ['recover', 'ease', 'charge']

export const together = (a, b, { along, across }) =>
  lineKey(a) === lineKey(b) &&
  skis(a) &&
  skis(b) &&
  Math.abs(b.d - a.d) < along &&
  Math.abs(b.lateral - a.lateral) <= across
export const beside = (a, b) => together(a, b, P.beside)

// Why the piste at distance d is not clear, or null.
export function unclear(course, d) {
  const within = (at, m) => at > d && at - d <= m
  if (course.glades.some((g) => within(g.enter, P.clear.fork))) return 'fork ahead'
  if (course.ranges.some((at) => within(at, P.clear.range))) return 'range ahead'
  return course.length - d <= P.clear.finish ? 'finish ahead' : null
}

// The pursuits of one heat. budget, for (in seconds), one, cap and redraw are the arm's settings. on(rider):
// whether a rider may pursue, for a split field. holds(rider): what its mind steers round, or null.
export function createPursuits(
  heat,
  {
    pursuits = [],
    difficulty = 'normal',
    on = () => true,
    delay = TIES.delay,
    budget = 0,
    for: within = 0,
    one = false,
    cap = Infinity,
    redraw = false,
    range = P.range,
    lead = P.lead,
    holds = () => null,
  } = {},
) {
  for (const name of pursuits) if (!PURSUITS.includes(name)) throw new Error('unknown pursuit ' + name)
  const has = new Set(pursuits)
  const { course } = heat
  const byId = new Map(heat.riders.map((r) => [r.id, r]))
  // By rider: the shoves it suffered as { by, t }, the trees it knows of, the pursuit it is on, the ticks it
  // spent on its own budget and in all, and when its last one ended.
  const state = new Map(
    heat.riders.map((r) => [
      r.id,
      { wrongs: [], trees: [], now: null, spent: 0, total: 0, rested: -Infinity, owed: false },
    ]),
  )
  const log = []
  // Starts a mind's own answer prevented, and answers of a mind that a pursuit dropped.
  const mind = { prevented: 0, dropped: 0 }
  let next = 0
  let drawn = false
  const of = (rider) => state.get(rider.id)

  // The last shove on a rider that counts by now, by `by` or by anyone who is no crew-mate.
  const wrong = (rider, by = null) =>
    of(rider).wrongs.findLast(
      (w) => heat.clock - w.t >= delay && (by ? w.by === by : !mates(rider, byId.get(w.by))),
    )
  const fresh = (w) => !!w && heat.clock - w.t < within
  const left = (rider) => of(rider).spent < budget * 60 - 1e-6 && of(rider).total < cap * 60 - 1e-6
  const seeks = (rider) => has.has('go-player') && grudges(rider, difficulty) && left(rider)

  // Whom a rider may go after now, the first choice first.
  function targets(rider) {
    const you = byId.get(PLAYER)
    const free = of(rider).total < cap * 60 - 1e-6
    if (you) {
      if (has.has('go-player-back') && free && fresh(wrong(rider, PLAYER))) return [[you, 'earned']]
      if (seeks(rider)) return [[you, 'seed']]
    }
    if (has.has('go-back') && free) {
      const last = wrong(rider)
      if (fresh(last)) return [[byId.get(last.by), 'earned']]
    }
    if (!has.has('go-rival') || !left(rider)) return []
    const gap = (o) => Math.abs(o.race.d - rider.race.d)
    return heat.riders
      .filter((o) => rivals(rider, o) && gap(o) <= range)
      .sort((a, b) => gap(a) - gap(b))
      .map((o) => [o, 'listed'])
  }

  // Whether another rider is where this one is or means to be.
  const taken = (d, x, ...two) =>
    heat.riders.some(
      (o) =>
        !two.includes(o) &&
        o.race.phase === 'ski' &&
        !o.race.line &&
        Math.abs(o.race.d - d) < P.traffic.along &&
        Math.abs(o.race.lateral - x) < P.traffic.across,
    )
  // The side of the target to ride on: the one the rider is on, else the other, else null.
  function sideOf(rider, target) {
    const b = target.race
    const own = rider.race.lateral - b.lateral >= 0 ? 1 : -1
    const free = (side) => {
      const x = b.lateral + side * P.aside
      return Math.abs(x) <= P.edge && !taken(b.d, x, rider, target)
    }
    return [own, -own].find(free) ?? null
  }
  // A tree on the piste that the rider knows of, close ahead of either.
  function treeAhead(rider, target) {
    const held = (holds(rider) ?? []).filter((h) => h.kind === 'avoid' && h.line === -1)
    return [...of(rider).trees, ...held].some((t) =>
      [rider.race, target.race].some(
        (r) => t.d >= r.d && t.d - r.d <= P.tree.ahead && Math.abs(t.x - r.lateral) <= P.tree.across,
      ),
    )
  }
  function rough(d, x) {
    if (!course.snow) return false
    const s = course.snow.sample(d + P.snow.ahead, x)
    return s.ice > P.snow.ice || s.well > P.snow.well
  }

  // The side a pursuit of `target` would start on, or null: every rule but the rider's own choice.
  function start(rider, target) {
    const a = rider.race
    const b = target.race
    if (mates(rider, target) || !(a.balance > P.balance) || heat.clock - of(rider).rested < P.rest)
      return null
    if ([a, b].some((r) => !skis(r) || r.air || r.line) || Math.abs(b.d - a.d) > range) return null
    if (a.elapsed < P.elapsed) return null
    if ([a.d, a.d + P.clear.on, b.d].some((d) => unclear(course, d))) return null
    if (treeAhead(rider, target) || taken(a.d, a.lateral, rider, target)) return null
    const side = sideOf(rider, target)
    if (side === null) return null
    return rough(a.d, a.lateral) || rough(b.d, b.lateral + side * P.aside) ? null : side
  }
  // Under `one`, no other of the player's rivals is on its way, and none who could start is nearer.
  function turn(rider, target) {
    const group = heat.riders.filter((r) => r !== rider && grudges(r, difficulty) && on(r))
    if (group.some((r) => of(r).now)) return false
    const gap = (r) => Math.abs(target.race.d - r.race.d)
    const first = (r) => gap(r) < gap(rider) || (gap(r) === gap(rider) && before(r, rider))
    return !group.some((r) => first(r) && seeks(r) && start(r, target) !== null)
  }
  const before = (a, b) => heat.riders.indexOf(a) < heat.riders.indexOf(b)

  // Why a pursuit is over by what the riders do, or null.
  function over(rider, p) {
    const a = rider.race
    const b = p.target.race
    if (p.kind === 'earned' ? !fresh(wrong(rider, p.target.id)) : !left(rider)) return 'time'
    if (of(rider).total >= cap * 60 - 1e-6) return 'time'
    if (a.down) return 'down'
    if (b.down) return 'target down'
    for (const [r, who] of [
      [a, ''],
      [b, 'target '],
    ]) {
      if (r.phase !== 'ski') return who + (r.phase === 'done' ? 'finished' : 'at a range')
      if (r.line) return who + 'on a fork'
      const why = unclear(course, r.d)
      if (why) return why
    }
    if (a.balance < P.drop) return 'balance'
    if (treeAhead(rider, p.target)) return 'tree'
    return p.away >= P.lost.for * 60 ? 'lost' : null
  }
  function finish(rider, why) {
    const s = of(rider)
    const { target, row, ticks, side } = s.now
    row.end = { tick: heat.ticks, t: heat.clock, d: rider.race.d }
    Object.assign(row, { why, s: ticks * dt, side })
    row.beside = s.now.beside * dt
    s.now = null
    s.rested = heat.clock
    return target
  }

  // What the rider does on this tick to get to the target and stay there.
  function steer(rider, p) {
    const a = rider.race
    const b = p.target.race
    const gap = b.d - a.d
    if (Math.abs(gap) > P.turn) p.side = sideOf(rider, p.target) ?? p.side
    const want = b.speed + clamp(P.gain * gap, P.slower, P.faster)
    if (a.speed >= want || !(a.boost > 0)) p.boost = false
    else if (a.speed < want - P.boost) p.boost = true
    if (a.speed <= want) p.brake = false
    else if (gap < P.brake.gap && a.speed > want + P.brake.over) p.brake = true
    const inputs = {
      aim: { at: b.lateral + p.side * P.aside + lead * b.v },
      tuck: a.speed < want,
      boost: p.boost,
      brake: p.brake,
    }
    const ready =
      p.beside * dt >= P.beside.shove - 1e-6 && a.canShove && !(a.shoveWait > 0) && a.balance > P.balance
    const side = ready && [1, -1].find((s) => inReach(rider, heat, s) === p.target)
    return side ? { name: 'shove', inputs: { ...inputs, shove: side } } : { name: 'settle', inputs }
  }

  return {
    log,
    mind,
    // Whether the policy must ask on this tick, at its own decision or not.
    active: (rider) => !!of(rider).now || of(rider).owed,
    pursuing: (rider) => of(rider).now?.target ?? null,
    // Reads what the update did. Call it once after every update.
    watch() {
      for (; next < heat.events.length; next++) {
        const e = heat.events[next]
        if (e.kind === 'shove') {
          of({ id: e.victim }).wrongs.push({ by: e.actor, t: e.t })
          const p = of({ id: e.actor }).now
          if (p?.target.id === e.victim) p.row.shoves.push(e.t)
        } else if (e.kind === 'tree' && e.line === -1)
          for (const r of heat.riders) {
            const away = e.d - r.race.d
            const sees = !r.race.line && away <= VIEW.ahead && -away <= VIEW.behind
            if (r.id === e.rider || sees) of(r).trees.push({ d: e.d, x: e.ax })
          }
      }
      for (const r of heat.riders) {
        const s = of(r)
        const p = s.now
        if (!p) continue
        p.ticks++
        s.total++
        if (p.kind !== 'earned') s.spent++
        if (beside(r.race, p.target.race)) {
          p.beside++
          p.row.met ??= heat.clock - p.row.start.t
        }
        p.away = Math.abs(p.target.race.d - r.race.d) > P.lost.gap ? p.away + 1 : 0
        // The policy asks nothing of a rider at a range or past the finish.
        if (r.race.phase !== 'ski') {
          finish(r, r.race.phase === 'done' ? 'finished' : 'at a range')
          s.owed = true
        }
      }
    },
    // What a pursuit makes of this tick: { name, inputs }; null to leave it to the ties; or { release: true } to
    // leave it to them over RELEASE. choice: the rule's tactic at the rider's own decision, else undefined.
    // own: what its mind answered, or null.
    decide(rider, view, choice, own = null) {
      const s = of(rider)
      const owed = s.owed
      s.owed = false
      // The policy resets the brake at a decision of its own; between two the release does.
      const release = choice === undefined ? { release: true } : null
      const p = s.now
      if (p) {
        if (p.kind === 'seed' && has.has('go-player-back') && fresh(wrong(rider, PLAYER))) {
          p.kind = 'earned'
          p.row.earned = heat.clock
        }
        const stands = own && (own.name === 'recover' || own.inputs.forks === false)
        const why = over(rider, p) ?? (STAND.includes(choice) ? 'choice' : stands ? 'mind' : null)
        if (why) {
          finish(rider, why)
          return release
        }
        if (own) mind.dropped++
        return steer(rider, p)
      }
      if (choice === undefined) return owed ? release : null
      if (!rider.persona || !on(rider) || STAND.includes(choice) || drawn) return null
      for (const [target, kind] of targets(rider)) {
        const side = start(rider, target)
        if (side === null || (one && !turn(rider, target))) continue
        if (own && own.name !== 'shove' && own.name !== 'block') {
          mind.prevented++
          return null
        }
        if (redraw) {
          drawn = true
          for (const r of heat.riders) if (r.id !== PLAYER) r.random()
          return null
        }
        if (own) mind.dropped++
        const at = { tick: heat.ticks, t: heat.clock, d: rider.race.d }
        const row = { rider: rider.id, target: target.id, kind, start: at, gap: target.race.d - at.d }
        Object.assign(row, { met: null, earned: null, shoves: [] })
        log.push(row)
        s.now = { target, kind, side, row, ticks: 0, beside: 0, away: 0, boost: false, brake: false }
        return steer(rider, s.now)
      }
      return null
    },
    // Ends what still runs once the heat is over.
    close() {
      for (const r of heat.riders) if (of(r).now) finish(r, 'heat over')
      return log
    },
  }
}
