import { REASONS } from '../../src/rivals/intent.js'
import { stationAt } from '../../src/relate/lattice.js'
import { laneAt } from '../../src/relate/senses.js'
import { LAG } from '../../src/relate/minds.js'
import { HOLDS } from '../../src/rivals/holds.js'
import { mind as mindView } from '../../src/relate/statements/graph-view.js'
import { SOURCES, strikeOf } from './stand-in.mjs'

// Observe only the headless brains. Count each logged turn at most once, even if a
// held intent supplies the same input over many ticks. Between policy decisions
// compare with the held tactic, which could itself be a graph choice.
export function watchMoves(brains) {
  const tactics = new Set()
  const vetoes = new Set()
  const lanes = new Set()
  for (const brain of brains.values()) {
    const { due, inputs, lane } = brain
    let entry
    brain.due = function (rider, heat) {
      const changed = due.call(this, rider, heat)
      if (changed) entry = heat.intents.at(-1)
      return changed
    }
    brain.inputs = function (rider, view, heat, choice) {
      const rule = choice ?? rider.tactic
      const own = inputs.call(this, rider, view, heat, choice)
      if (entry?.reason === 'piste' && own?.inputs.forks === false) vetoes.add(entry)
      else if (entry && own && rule && own.name !== rule) tactics.add(entry)
      return own
    }
    brain.lane = function (rider, heat) {
      const offset = lane.call(this, rider, heat)
      if (entry && offset !== null && laneAt(offset) !== laneAt(rider.race.lateral)) lanes.add(entry)
      return offset
    }
  }
  return (heat, stats) => {
    const reasons = Object.fromEntries(REASONS.map((r) => [r, 0]))
    for (const it of heat.intents) reasons[it.reason]++
    const changed = Object.groupBy(tactics, (entry) => entry.reason)
    const { turns, late, skipped, errors, finished, onTime, missed, records } = stats
    return {
      turns,
      late,
      skipped,
      errors,
      // Each finished turn's record: committed whole, failed, empty for want of anything to say, or
      // unread because its decision read failed. The four add up to the finished turns.
      finished,
      onTime,
      missed,
      recordsCommitted: records?.committed,
      recordsFailed: records?.failed,
      recordsEmpty: records?.empty,
      recordsUnread: records?.unread,
      observationsDropped: records?.dropped,
      intents: heat.intents.length,
      reasons,
      tacticChanges: tactics.size,
      laneChanges: lanes.size,
      // Executor diagnostics only. Compare ridden lanes and outcomes separately.
      pisteVetoes: vetoes.size,
      payoffTacticChanges: changed.payoff?.length ?? 0,
      grudgeTacticChanges: changed.grudge?.length ?? 0,
      respectTacticChanges: changed.respect?.length ?? 0,
      moves: new Set([...tactics, ...lanes, ...vetoes]).size,
    }
  }
}

// Pooled counts and fractions of all turns started (including silent turns).
export function moveSummary(heats) {
  const sum = (read) => (heats ? heats.reduce((s, h) => s + read(h), 0) : null)
  const turns = sum((h) => h.turns)
  const rate = (n, d) => (d ? Math.round((n / d) * 1e6) / 1e6 : null)
  const out = {
    turns,
    turnsPerHeat: rate(turns, heats?.length),
    intentsPerHeat: rate(
      sum((h) => h.intents),
      heats?.length,
    ),
  }
  for (const reason of REASONS) {
    const key = 'intent.' + reason
    out[key] = sum((h) => h.reasons[reason])
    out[key + 'Share'] = rate(out[key], turns)
  }
  for (const key of [
    'tacticChanges',
    'laneChanges',
    'payoffTacticChanges',
    'pisteVetoes',
    'grudgeTacticChanges',
    'respectTacticChanges',
    'moves',
    'late',
    'skipped',
    'errors',
  ]) {
    out[key] = sum((h) => h[key])
    if (!['skipped', 'errors'].includes(key)) out[key + 'Share'] = rate(out[key], turns)
  }
  // Left out of compare's older saved baselines, so absent counts as none.
  for (const key of [
    'finished',
    'onTime',
    'missed',
    'recordsCommitted',
    'recordsFailed',
    'recordsEmpty',
    'recordsUnread',
    'observationsDropped',
  ])
    out[key] = sum((h) => h[key] ?? 0)
  // Of the finished turns that had something to record, those that committed all of it.
  out.commitShare = rate(out.recordsCommitted, out.recordsCommitted + out.recordsFailed)
  return out
}

// First lane actually ridden at each piste station. Compare by distance, not
// clock time. Keep all observed lanes separately for the old diversity measure.
// places: each rider's distance after every tick, by tick, for inForce().
export function lineObserver() {
  const lanes = new Map()
  const ridden = Object.create(null)
  const places = Object.create(null)
  function each(heat) {
    for (const { id, race } of heat.riders) {
      ;(places[id] ??= [])[heat.ticks] = race.d
      if (race.phase !== 'ski' || race.line) continue
      const station = stationAt(race.d)
      const lane = laneAt(race.lateral)
      if (!lanes.has(station)) lanes.set(station, new Set())
      lanes.get(station).add(lane)
      const path = (ridden[id] ??= [])
      path[station] ??= lane
    }
  }
  return { each, lanes, ridden, places }
}

// The tick at which what a turn read takes effect, and where the rider is as it does: LAG ticks after the
// turn began, or the tick after its read came back when that is later. read: { d, tick } of a row
// (learned() in ./stand-in.mjs), whose turn began when the rider was last at d. path: that rider's places.
export function inForce({ d, tick }, path) {
  let began = tick
  while (began > 0 && path[began] !== d) began--
  const from = Math.max((path[began] === d ? began : tick) + LAG, tick + 1)
  return { tick: from, d: path[from - 1] ?? path.at(-1) }
}

// The bounds of graph.mind (src/relate/statements/graph-view.js): the stations of one view and the most
// trunks, strikes and relationships in it.
const SEEN = { stations: 8, trunks: 6, strikes: 11, edges: 300 }

// The trunks a rider's graph holds, read with the statement the graph view draws them with, one view after
// another down the course, once the heat is over. A view that reaches a bound could be hiding something, so
// it throws and does not undercount. rider: { id, mind } of minds() in src/relate/minds.js.
// -> [{ d, x, source, at, strikes }] by distance: the surest way it knew the trunk, the heat clock of
// the turn that first perceived it, and the event numbers of the strikes there.
export async function trunksIn(engine, { id, mind }) {
  const trunks = []
  for (let s = 0; s < mind.stations; s += SEEN.stations) {
    // No map cell has a number below zero, so the view leaves those out.
    const [row] = (await engine.call(mind.handle, mindView, { s, first: -2, last: -1 })) ?? []
    if (!row) throw new Error(`the graph of ${id} could not be read`)
    const having = (label) => row.nodes.filter((n) => n.labels.includes(label))
    const [places, strikes] = [having('Trunk'), new Map(having('Strike').map((n) => [n.id, n.properties]))]
    if (places.length >= SEEN.trunks || strikes.size >= SEEN.strikes || row.edges.length >= SEEN.edges)
      throw new Error(`more in the graph of ${id} at station ${s} than one view shows`)
    const learned = new Map(
      row.edges.filter((e) => e.type === 'LEARNED').map((e) => [e.end_node, e.properties]),
    )
    for (const place of places) {
      const there = row.edges
        .filter((e) => e.type === 'AT' && e.end_node === place.id)
        .map((e) => e.start_node)
      const knew = there.map((k) => learned.get(k))
      const { d, x } = place.properties
      trunks.push({
        d,
        x,
        source: SOURCES.find((how) => knew.some((k) => k.how === how)),
        at: Math.min(...knew.map((k) => k.t)),
        strikes: new Set(there.map((k) => strikes.get(k).seq).sort((a, b) => a - b)),
      })
    }
  }
  return trunks.sort((a, b) => a.d - b.d || a.x - b.x)
}

// The decisions of a heat's riders to go round a tree, from its log of intents: one for each hold for a
// trunk, with t the heat clock when an intent first carried it, tick that tick and how the rider knew
// of the tree. A decision is no turn of the skis: a rider that would pass clear anyway is left alone. It
// is a diagnostic, and no evidence of an effect.
export function decisions(intents) {
  const taken = new Map()
  for (const { rider, t, tick, holds = [] } of intents)
    for (const { kind, d, x, cause } of holds) {
      const key = [rider, d, x].join()
      if (kind === 'avoid' && !taken.has(key))
        taken.set(key, { rider, d, x, how: cause?.how ?? null, t, tick })
    }
  return [...taken.values()]
}

// What treeFalls() takes as learned, for riders that learned from their own graphs. known: by rider id,
// the trunks of trunksIn(). since is the first event after the turn that perceived the trunk, and force
// where the rider was as it took up the hold for it, or null: a rider that never did may still have had
// the row, on a turn that began after the trunk was behind it.
export function learnedFrom(known, { events, intents }, places) {
  const holds = new Map(decisions(intents).map((h) => [[h.rider, h.d, h.x].join(), h]))
  return Object.entries(known).flatMap(([knower, trunks]) =>
    trunks.map(({ at, ...trunk }) => {
      const after = events.findIndex((e) => e.t > at)
      const held = holds.get([knower, trunk.d, trunk.x].join())
      const path = places[knower]
      return {
        knower,
        ...trunk,
        since: after < 0 ? events.length : after,
        force: held ? { tick: held.tick, d: path[held.tick - 1] ?? path.at(-1) } : null,
      }
    }),
  )
}

// Falls at a tree, and those among them at a trunk that some rider, the same one included, had struck
// earlier in the heat. trees: the lattice's, whose nearest trunk on the same snow is the one struck.
// learned: the trunks the riders knew, from their graphs (learnedFrom() above) or a stand-in's store
// (learned() in ./stand-in.mjs), null for riders that learn of none.
// places: lineObserver()'s, without which the two measures of notice are null too.
//   knownTreeFalls  tree falls at a trunk the falling rider had a row for before it struck, however late
//                   it learned it. What is left of repeatTreeFalls are riders that did not know. In the
//                   candidate’s trunks arm the rows are kept but no rider gets them, so there these three count what
//                   the rider would have known.
//   knownInTimeTreeFalls  those where the row was in force before the trunk came within HOLDS.before, so
//                   the rider had the whole of its dodge. Only these say it knew and hit the trunk anyway.
//   knownNotice     for each known fall, the metres left to the trunk when the row came into force: 0
//                   when it never did.
//   trunksKnown     rows learned by all riders, by source. It says how far the knowledge reached. It is a
//                   diagnostic: no evidence of an effect, and never to be reported as one.
export function treeFalls(events, trees, learned = null, places = null) {
  const struck = new Map()
  const trunkAt = (e) => {
    let best = null
    let nearest = Infinity
    for (const t of trees) {
      const off = Math.abs(t.d - e.d) + Math.abs(t.x - e.ax)
      if (t.line === e.line && off < nearest) [best, nearest] = [t, off]
    }
    return best
  }
  for (const e of events) {
    if (e.kind !== 'tree') continue
    const trunk = trunkAt(e)
    if (!struck.has(trunk)) struck.set(trunk, e.seq)
  }
  const strikes = events
    .filter((e) => e.kind === 'fall' && e.cause === 'tree')
    .map((e) => strikeOf(events, e))
    .filter(Boolean)
  const repeats = strikes.filter((e) => struck.get(trunkAt(e)) < e.seq)
  const known = learned?.map((r) => ({ ...r, trunk: trunkAt({ d: r.d, ax: r.x, line: -1 }) }))
  const rowsFor = (e) =>
    known.filter((r) => r.knower === e.rider && r.since <= e.seq && r.trunk === trunkAt(e))
  const notice = (e, rows) =>
    Math.max(
      0,
      ...rows
        .map((r) => r.force ?? (r.read && inForce(r.read, places[e.rider])))
        .filter(Boolean)
        .map(({ d }) => e.d - d),
    )
  const falls = known && strikes.map((e) => [e, rowsFor(e)]).filter(([, rows]) => rows.length)
  const notices = falls && places ? falls.map(([e, rows]) => notice(e, rows)) : null
  return {
    treeFalls: events.filter((e) => e.kind === 'fall' && e.cause === 'tree').length,
    repeatTreeFalls: repeats.length,
    knownTreeFalls: falls?.length ?? null,
    knownInTimeTreeFalls: notices?.filter((m) => m >= HOLDS.before).length ?? null,
    knownNotice: notices,
    trunksKnown: known
      ? Object.fromEntries(SOURCES.map((s) => [s, known.filter((r) => r.source === s).length]))
      : null,
  }
}

// Falls in the first metres of the course, where the field is still together. A diagnostic for who lines
// up for a fork at the start, and no evidence of an effect on its own.
export const START = 100
export const startFalls = (events) => events.filter((e) => e.kind === 'fall' && e.d <= START).length

// Each rider's finish time by id, in seconds to the millisecond, or null if it did not finish.
export const finishTimes = (riders) =>
  Object.fromEntries(
    riders.map((r) => [r.id, r.finishedAt === null ? null : Math.round(r.finishedAt * 1000) / 1000]),
  )

// Only pair a rider at stations where both races put them on the piste. A fork
// taken in just one race counts as a branch difference, not a row of lane changes.
// Each changed lane is one rider-station observation, not one causal intervention.
export function pairedMoves(pairs) {
  let matchedStations = 0,
    differentLanes = 0,
    differentRiders = 0,
    differentHeats = 0
  let differentShortcuts = 0,
    differentWinners = 0
  let firstLane = null,
    firstShortcut = null
  for (const { seed, on, off } of pairs) {
    if (on.winner !== off.winner) differentWinners++
    const changes = differentLanes
    for (const [rider, path] of Object.entries(on.ridden)) {
      const other = off.ridden[rider]
      const before = differentLanes
      for (let station = 0; station < path.length; station++) {
        const a = path[station],
          b = other[station]
        if (a == null || b == null) continue
        matchedStations++
        if (a === b) continue
        differentLanes++
        firstLane ??= { seed, rider, station, on: a, off: b }
      }
      if (differentLanes !== before) differentRiders++
    }
    if (differentLanes !== changes) differentHeats++
    for (const fork of new Set([...on.shortcuts, ...off.shortcuts])) {
      if (on.shortcuts.includes(fork) === off.shortcuts.includes(fork)) continue
      differentShortcuts++
      firstShortcut ??= { seed, fork, takenWithFeature: on.shortcuts.includes(fork) }
    }
  }
  return {
    matchedStations,
    differentLanes,
    differentRiders,
    differentHeats,
    differentShortcuts,
    differentWinners,
    firstLane,
    firstShortcut,
  }
}
