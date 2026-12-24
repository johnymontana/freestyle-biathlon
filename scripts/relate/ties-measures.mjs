// What happened between each pair of riders in a heat, for the ties experiment (./ties.mjs). Outcomes
// come from the heat's events and from where the riders were on each tick. The chances and the choices
// changed are counts of what a rule could do, and no evidence of an effect.
import { contact } from '../../src/heat.js'
import { shove } from '../../src/race.js'
import { towShare } from '../../src/speed.js'
import { PLAYER, TIES, createTies, grudges, lineKey, mates, rivals, skis } from './stand-in-ties.mjs'
import { PURSUIT, beside, together } from './stand-in-pursuit.mjs'
import { passObserver, riderOutcomes } from './split-field.mjs'

const dt = 1 / 60
// Decisions this many seconds apart belong to one episode.
const EPISODE = 1

const bump = (o, key, by = 1) => (o[key] = (o[key] ?? 0) + by)

// Watches one heat: decided(rider, view, taken) on every choice a rider takes up, each(heat) after every
// update, then result(heat).
export function tieObserver() {
  // What each rider holds now, and by 'actor>other' what the one did to the other.
  const held = new Map()
  const pairs = {}
  const add = (a, b, key, by) => bump((pairs[a + '>' + b] ??= {}), key, by)
  const passes = passObserver()
  // What riders did to the one they have a feud with, whether an arm acts on it or not: bold riders
  // shove, meek ones never do by the rule.
  const target = { bold: {}, meek: {} }
  let feuds = null
  let next = 0
  function against(a, b, key, by) {
    if (feuds.feud(a, b)) bump(target[a.persona.aggression >= 0.5 ? 'bold' : 'meek'], key, by)
  }
  return {
    decided(rider, view, taken) {
      held.set(rider.id, taken)
    },
    each(heat) {
      passes.each(heat)
      feuds ??= createTies(heat, {})
      feuds.watch()
      for (; next < heat.events.length; next++) {
        const e = heat.events[next]
        const find = (id) => heat.riders.find((r) => r.id === id)
        if (e.kind === 'shove') against(find(e.actor), find(e.victim), 'shoves')
        if (e.kind === 'fall' && e.cause === 'knockdown') against(find(e.actor), find(e.rider), 'knockdowns')
        if (e.kind === 'overtake') against(find(e.rider), find(e.passed), 'passed')
      }
      for (const r of heat.riders) {
        const a = r.race
        if (!skis(a)) continue
        // The rider whose wake it is in: the strongest, then the nearest.
        let wake = null
        for (const o of heat.riders) {
          const b = o.race
          if (o === r || !skis(b) || lineKey(a) !== lineKey(b)) continue
          const gap = b.d - a.d
          const across = b.lateral - a.lateral
          if (!a.air && !b.air) {
            const share = towShare(gap, across)
            if (share > 0 && !(wake && (wake.share > share || (wake.share === share && wake.gap <= gap))))
              wake = { o, share, gap }
          }
          // o rides dead ahead of r, close enough to be in its way.
          if (gap > 0 && gap < TIES.block.to && Math.abs(across) < contact.core) add(o.id, r.id, 'front', dt)
        }
        if (wake) add(wake.o.id, r.id, 'tow', wake.share * dt)
        if (wake) against(wake.o, r, 'tow', wake.share * dt)
        // The rider this one covers with a block, a tow included. On a fork a rider keeps to its line.
        const it = held.get(r.id)
        const covered = it?.name === 'block' && !a.line ? heat.riders[it.inputs.aim?.follow] : null
        if (covered && skis(covered.race) && !covered.race.line && covered.race.d <= a.d)
          add(r.id, covered.id, 'block', dt)
      }
    },
    result(heat) {
      const falls = { piste: {}, fork: {} }
      const own = {}
      let overtakes = 0
      for (const e of heat.events) {
        if (e.kind === 'shove') add(e.actor, e.victim, 'shoves')
        else if (e.kind === 'bump') add(e.rider, e.other, 'bumps')
        else if (e.kind === 'overtake') {
          overtakes++
          add(e.rider, e.passed, 'passed')
        } else if (e.kind === 'fall') {
          bump(falls[e.line === -1 ? 'piste' : 'fork'], e.cause ?? 'unknown')
          if (e.line !== -1) bump(own, e.rider)
          if (e.cause === 'knockdown') add(e.actor, e.rider, 'knockdowns')
        }
      }
      for (const p of Object.values(pairs))
        for (const k of ['front', 'tow', 'block']) if (p[k]) p[k] = Math.round(p[k] * 1000) / 1000
      return {
        falls,
        fallsTotal: heat.events.filter((e) => e.kind === 'fall').length,
        overtakes,
        pairs,
        target,
        riders: riderOutcomes(heat, passes.made).map(({ id, position, finishTime, ...r }) => ({
          id,
          position,
          time: finishTime,
          falls: r.falls,
          forkFalls: own[id] ?? 0,
          made: r.overtakesMade,
          suffered: r.overtakesSuffered,
          passes: r.passesOnSnow,
        })),
      }
    },
  }
}

// What a player sees of the riders ahead: this far down the course, on the same snow.
const SEEN = 40
// A pass between a pursuer and its target counts as a swap until this long after the pursuit.
const SWAP = 1

// What passed between any two riders and what of it the player could see, whether a pursuit runs or not.
// near: seconds beside, within 5 m along and 3 m across, and beside in the player's view, by pair, and under
// 'last' for each rider and the last to shove it who is no crew-mate. shoves: [t, actor, victim, seen, last],
// where last is the time of the victim's own shove on the actor if that was the last on it by no crew-mate.
// felled: the same for knockdowns, without last. unsteady: [actor, rider] of falls from lost balance that
// name another rider.
export function pursuitObserver() {
  const near = {}
  const last = new Map()
  const [shoves, felled, unsteady] = [[], [], []]
  let next = 0
  let pairs = null
  const short = (id) => (id === PLAYER ? id : id.slice(-2))
  const add = (key, slot) => ((near[key] ??= [0, 0, 0])[slot] += 1)
  return {
    each(heat) {
      const you = heat.riders.find((r) => r.id === PLAYER)?.race
      const inView = (line, d) =>
        !!you && skis(you) && line === lineKey(you) && d >= you.d && d - you.d <= SEEN
      for (; next < heat.events.length; next++) {
        const e = heat.events[next]
        const other = e.actor !== PLAYER && (e.victim ?? e.rider) !== PLAYER
        const seen = other && inView(e.line, e.d) ? 1 : 0
        if (e.kind === 'shove') {
          const [a, b] = [e.actor, e.victim].map((id) => heat.riders.find((r) => r.id === id))
          const was = last.get(a.id)
          shoves.push([
            Math.round(e.t * 1000) / 1000,
            short(a.id),
            short(b.id),
            seen,
            was?.by === b ? was.t : null,
          ])
          if (!mates(a, b)) last.set(b.id, { by: a, t: e.t })
        } else if (e.kind === 'fall' && e.actor) {
          const two = [short(e.actor), short(e.rider)]
          if (e.cause === 'knockdown') felled.push([e.t, ...two, seen])
          else if (e.cause === 'balance') unsteady.push(two)
        }
      }
      pairs ??= heat.riders.flatMap((a, i) => heat.riders.slice(i + 1).map((b) => [a, b]))
      for (const [a, b] of pairs) {
        if (!together(a.race, b.race, PURSUIT.near)) continue
        const by = beside(a.race, b.race)
        const seen = by && a.id !== PLAYER && b.id !== PLAYER && inView(lineKey(a.race), a.race.d)
        const keys = [short(a.id) + '-' + short(b.id)]
        if (last.get(a.id)?.by === b) keys.push('last')
        if (last.get(b.id)?.by === a) keys.push('last')
        for (const key of keys) {
          add(key, 1)
          if (by) add(key, 0)
          if (seen) add(key, 2)
        }
      }
    },
    // pursuits: the log of createPursuits.
    result(heat, pursuits) {
      const swap = (e) =>
        pursuits.some(
          (p) =>
            [p.rider, p.target].includes(e.rider) &&
            [p.rider, p.target].includes(e.passed) &&
            e.t >= p.start.t &&
            e.t <= p.end.t + SWAP,
        )
      const seconds = ([key, ticks]) => [key, ticks.map((n) => Math.round(n * dt * 1000) / 1000)]
      return {
        near: Object.fromEntries(Object.entries(near).map(seconds)),
        ...{ shoves, felled, unsteady, pursuits },
        swaps: heat.events.filter((e) => e.kind === 'overtake' && swap(e)).length,
      }
    },
  }
}

// How often a tie could act, by kind of pair, in a heat that no tie changes. shadows: arms to ask at every
// decision without following them. player overlaps no other kind; shover is any rider and the last one
// who shoved it, whatever else the two are, and is counted beside the rest.
export function groundObserver(heat, { shadows = [], difficulty } = {}) {
  const kindOf = (a, b) => {
    if (a.id === 'you' || b.id === 'you') {
      const o = a.id === 'you' ? b : a
      return grudges(o, difficulty) ? 'player' : 'player-other'
    }
    return mates(a, b) ? 'mates' : rivals(a, b) ? 'rivals' : 'others'
  }
  const kinds = {}
  const kind = (k) => (kinds[k] ??= { pairs: 0, near: 0, tow: 0, reach: 0, chances: {}, events: {} })
  heat.riders.forEach((a, i) => heat.riders.slice(i + 1).forEach((b) => kind(kindOf(a, b)).pairs++))
  const asked = Object.fromEntries(shadows.map((s) => [s.name, createTies(heat, { ...s, difficulty })]))
  const plain = createTies(heat, { delay: 0 })
  // Any rider and the last one who shoved it, a mate or not.
  const last = new Map()
  let next = 0
  const open = new Map()
  const met = new Set()

  function chance(rider, other, what, name) {
    const labels = [kindOf(rider, other)]
    if (last.get(rider.id) === other.id) labels.push('shover')
    for (const label of labels) {
      const key = [label, rider.id, other.id, what].join()
      const c = (kind(label).chances[what] ??= { decisions: 0, episodes: 0, tactics: {} })
      c.decisions++
      if (!(heat.clock - (open.get(key) ?? -Infinity) <= EPISODE)) c.episodes++
      open.set(key, heat.clock)
      bump(c.tactics, name)
    }
  }
  return {
    decided(rider, view, now) {
      if (!rider.persona) return
      for (const ties of Object.values(asked)) ties.decide(rider, view, now)
      const at = (s) => heat.riders[s.i]
      if (view.canShove) for (const b of view.beside) chance(rider, at(b), 'shove', now.name)
      const { ahead, behind } = view
      if (behind && behind.gap >= 2 && behind.gap <= 12) chance(rider, at(behind), 'block', now.name)
      if (ahead && now.name === 'slingshot') chance(rider, at(ahead), 'pass', now.name)
      if (behind && behind.gap >= 8 && behind.gap <= 20 && !(ahead && ahead.gap < 20))
        chance(rider, at(behind), 'tow', now.name)
    },
    each() {
      plain.watch()
      for (const ties of Object.values(asked)) ties.watch()
      for (; next < heat.events.length; next++) {
        const e = heat.events[next]
        const two = {
          shove: [e.actor, e.victim, 'shoves'],
          fall: e.cause === 'knockdown' && [e.actor, e.rider, 'knockdowns'],
          bump: [e.rider, e.other, 'bumps'],
          overtake: [e.rider, e.passed, 'passes'],
        }[e.kind]
        if (!two) continue
        const [a, b] = two.slice(0, 2).map((id) => heat.riders.find((r) => r.id === id))
        bump(kind(kindOf(a, b)).events, two[2])
        if (last.get(a.id) === b.id || last.get(b.id) === a.id) bump(kind('shover').events, two[2])
        if (e.kind === 'shove') {
          last.set(b.id, a.id)
          const pair = b.id + a.id
          if (!met.has(pair)) kind('shover').pairs++
          met.add(pair)
        }
      }
      heat.riders.forEach((a, i) => {
        if (!skis(a.race)) return
        for (const b of heat.riders.slice(i + 1)) {
          if (!skis(b.race) || lineKey(a.race) !== lineKey(b.race)) continue
          const along = Math.abs(a.race.d - b.race.d)
          if (along > 20) continue
          const across = Math.abs(a.race.lateral - b.race.lateral)
          const labels = [kindOf(a, b)]
          if (last.get(a.id) === b.id || last.get(b.id) === a.id) labels.push('shover')
          for (const k of labels.map(kind)) {
            k.near += dt
            if (towShare(along, across) > 0) k.tow += dt
            if (along < shove.along && across <= shove.across) k.reach += dt
          }
        }
      })
    },
    result: () => ({
      kinds,
      changed: Object.fromEntries(Object.entries(asked).map(([name, { log }]) => [name, countChanges(log)])),
    }),
  }
}

// The choices each arm changed, and in how many episodes.
export function countChanges(log) {
  const out = {}
  const last = new Map()
  for (const { arm, rider, t } of log) {
    const c = (out[arm] ??= { decisions: 0, episodes: 0 })
    c.decisions++
    if (!(t - (last.get(arm + rider) ?? -Infinity) <= EPISODE)) c.episodes++
    last.set(arm + rider, t)
  }
  return out
}
