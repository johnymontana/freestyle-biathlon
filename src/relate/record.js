// What a turn leaves in a rider's mind (#59): the events it witnessed, its crashes, the snow it saw
// or found missing, how its last tactic paid and the intent it took up. One turn makes one record.
// The race worker writes a record in one transaction, all of it or nothing (recordTurn). Without a
// worker the page writes the same record a statement at a time (applyRecord), so that no single
// call holds up a frame. Shared by the page and the worker: import nothing more
// of the game here. ./feelings.js brings the cast, for who resents the player, and ./learn.js the rivals'
// own learning.
import { reactToSeen } from './feelings.js'
import { revise } from './history.js'
import { LANES } from './lanes.js'
import { learn } from './learn.js'
import { priceOf, repriceMany } from './pricing.js'
import { isOpen } from './seed.js'
import { absent } from './statements/history.js'
import { recordStrike } from './statements/holds.js'
import { recordSnow } from './statements/record.js'
import * as catalog from './statements/mind.js'
import { TACTIC_NAMES } from './tactic-names.js'

// What a belief can be about. #208 appends race-knowledge kinds here.
export const BELIEF_KINDS = Object.freeze(['ice', 'powder', 'well', 'crossing', 'goodLine', 'shortcut'])
// How the rider came to believe it.
export const BELIEF_SOURCES = Object.freeze(['saw', 'told', 'scouted', 'crashed'])

// How a rider can know of a struck tree, the surest first. Nothing writes 'told' yet.
export const STRIKE_SOURCES = Object.freeze(['crashed', 'saw', 'mark', 'told'])
// Strikes nearer to each other than this, in metres along and across, are at one trunk. A strike is
// logged at the edge the rider slid off, so one trunk struck on both sides gives two places 1.6 m
// apart. The next trunk on any piste stands much further off.
export const SAME_TRUNK = Object.freeze({ along: 3, across: 2 })

// A belief's key: one belief of each kind per spot.
export const beliefKey = (kind, spot) => kind + '@' + spot

// Relate returns COLLECT rows in no promised order; a decision reads them in one fixed order so a
// heat repeats from its seed.
export const byKey =
  (...keys) =>
  (a, b) => {
    for (const k of keys) {
      const x = a[k] ?? ''
      const y = b[k] ?? ''
      if (x < y) return -1
      if (x > y) return 1
    }
    return 0
  }

// Records the intent the rider now holds (#201): `it` from intent() in src/rivals/intent.js, at
// heat clock t. A mind has nodes for the range's tactics too, which no intent may name. Such a name is a
// fault of the caller and refused here, since the statement lets go of the old intent first. As with any
// record that fails, its turn's is then sent again until the intent is let go (HAND_ONS in ./minds.js),
// and with a worker a good strike in that record goes with it.
export async function intend(engine, mind, it, t) {
  const { tactic, target, lane, expiry, reason } = it
  if (!TACTIC_NAMES.includes(tactic)) throw new Error(`an intent cannot name ${tactic}`)
  if (!isOpen(mind)) return null
  const rows = await engine.call(mind.handle, catalog.intends, { tactic, target, lane, expiry, reason, t })
  return rows?.length ? true : null
}

// The race situation and the riders in view, on the Self and its NEAR links. No race decision reads
// them, so a turn writes them only while a debug view is attached (field.watch in ./minds.js).
async function writeTraffic(engine, mind, { situation, near }, t, stale) {
  // Keep the complete snapshot in the graph without writing unchanged fields.
  // A missed turn must leave the baseline at the last successful write.
  const s = {}
  for (const key of Object.keys(situation))
    if (situation[key] !== mind.situation?.[key]) s[key] = situation[key]
  // Keep every visible id so that an empty update still retains the NEAR link.
  // Compare by rider, since a change of order does not replace a link.
  let same = near.length === mind.inView?.length
  let changed = false
  const updates = near.map((n) => {
    const previous = mind.inView?.find((p) => p.id === n.id)
    if (!previous) same = false
    const changes = {}
    for (const key of ['along', 'across', 'closing', 'tow'])
      if (n[key] !== previous?.[key]) {
        changes[key] = n[key]
        changed = true
      }
    return [n.id, changes]
  })
  const params = { s, t }
  if (!same || changed) params.changes = Object.fromEntries(updates)
  if (!same) params.ids = Object.keys(params.changes)
  const statement = same ? (changed ? catalog.refreshNear : catalog.situation) : catalog.perceive
  try {
    if ((await engine.call(mind.handle, statement, params)) === null) return null
    mind.situation = { ...situation }
    mind.inView = near.map((n) => ({ ...n }))
  } catch (error) {
    // A superseded traffic snapshot can be replaced next turn. The
    // events and snow below may be out of view by then.
    if (!stale?.(statement, error)) throw error
  }
  return true
}

// One turn's perception (#202): `seen` from src/rivals/perceive.js, and `saw`, the snow the rider
// saw from src/relate/senses.js, as [{ kind, spot, station, lane, conf }]. The witnessed events
// and the snow are written only when there are any, and the situation only when it is given.
// `progress` is told of each part once it is in the graph.
export async function perceive(engine, mind, { situation, near, seen }, saw, t, crashes = [], progress) {
  if (!isOpen(mind)) return null
  for (const b of saw) if (!BELIEF_KINDS.includes(b.kind)) throw new Error(`unknown belief kind ${b.kind}`)
  // Finish a committed observation before another can supersede its price.
  if (mind.unpriced && !(await finishChange(engine, mind))) return null
  if (situation && !(await writeTraffic(engine, mind, { situation, near }, t, progress?.stale))) return null
  if (seen.length && !(await engine.call(mind.handle, catalog.witness, { seen }))?.length) return null
  progress?.witnessed()
  if (seen.length && !(await reactToSeen(engine, mind, seen, progress?.felt))) return null
  // The witnessing write comes first so a crash can name its Seen event.
  for (const hit of crashes) {
    if ((await crashed(engine, mind, hit, progress)) === null) return null
  }
  if (saw.length) {
    const rows = saw.map((b) => ({ ...b, key: beliefKey(b.kind, b.spot), run: mind.run, t }))
    const placed = mind.whole && mind.map && mind.reprices !== false && pricedAtOnce(mind.map, rows)
    const changes = await engine.call(mind.handle, placed ? recordSnow : catalog.sawSnow, {
      saw: placed || rows,
    })
    if (changes?.length !== rows.length) return null
    progress?.looked?.()
    // Assign sequence numbers in cell order regardless of graph return order.
    mind.unpriced = { beliefs: placed ? null : changes, revision: [changes.toSorted(byKey('key')), 'saw', t] }
    return finishChange(engine, mind)
  }
  progress?.looked?.()
  return true
}

// A whole record can take the sightings and their prices in one statement, which costs the engine
// less than two (recordSnow). Not when two of them land on one cell of a coarse map: the stronger
// must count, and only prices() compares them. -> the rows with their cells, or null.
function pricedAtOnce(map, rows) {
  const placed = rows.map((b) => ({ ...b, ...priceOf(map, b) }))
  const once = new Set(placed.map((b) => b.kind + b.cell)).size === placed.length
  return once && placed.every((b) => b.cell !== null && (b.kind === 'ice' || b.kind === 'well'))
    ? placed
    : null
}

// One outstanding price per mind. Repeating the belief write could
// average a sighting twice or lose the old confidence of a crash.
export async function finishChange(engine, mind) {
  const { beliefs, revision } = mind.unpriced
  if (beliefs && mind.map && !(await repriceMany(engine, mind, beliefs))) return null
  mind.unpriced = null
  return revise(engine, mind, ...revision)
}

export function recordChange(engine, mind, row, station, lane, kind, ...reason) {
  mind.unpriced = { beliefs: [{ station, lane, kind, conf: row.conf }], revision: [row, ...reason] }
  return finishChange(engine, mind)
}

// recordChange for callers whose false means that there was nothing to change: null unless it is whole.
const wholeChange = async (...change) => (await recordChange(...change)) || null

// Reaching a spot and seeing no such hazard invalidates a prior tip or scouting.
export async function disprove(engine, mind, { kind, spot, station, lane, t }) {
  if (!isOpen(mind)) return null
  if (mind.unpriced && !(await finishChange(engine, mind))) return null
  const rows = await engine.call(mind.handle, absent, { key: beliefKey(kind, spot), t })
  if (!rows?.length) return rows && false
  return wholeChange(engine, mind, rows[0], station, lane, kind, 'nothing-there', t)
}

// A crash can establish a new belief or restore one the rider dismissed.
export async function crashed(engine, mind, { kind, spot, station, lane, t, event }, progress) {
  if (!BELIEF_KINDS.includes(kind)) throw new Error(`unknown belief kind ${kind}`)
  if (!isOpen(mind)) return null
  if (mind.unpriced && !(await finishChange(engine, mind))) return null
  const params = { key: beliefKey(kind, spot), spot, run: mind.run, st: station, lane, kind, t }
  const rows = await engine.call(mind.handle, catalog.crashed, params)
  // The statement always answers with the belief, so no row is a failed write.
  if (!rows?.length) return null
  progress?.crashed()
  if (rows[0].from === rows[0].conf) return false
  return wholeChange(engine, mind, rows[0], station, lane, kind, 'crashed', t, null, event)
}

// Metres between stations: STEP in src/terrain.js, which the worker must not load.
const STEP = 10

// The lattice cell of a place on the piste, by the names courseLattice gives it.
function pisteCell({ run, stations }, { d, x }) {
  const station = Math.min(stations - 1, Math.round(d / STEP))
  const lane = LANES.reduce((best, at, i) => (Math.abs(at - x) < Math.abs(LANES[best] - x) ? i : best), 0)
  return { station, lane, spot: `r${run}:s${station}:l${lane}` }
}

// One strike the rider learned of at heat clock `now`, as perceive() in src/rivals/perceive.js
// reports it: { seq, how, mine, rider, line, d, x, t, fall }. What was written goes on mind.struck,
// for the caller to take: { seq, how, fall } as reported, and `d`, where its trunk is.
export async function strike(engine, mind, { seq, how, mine, rider, line, d, x, t, fall }, now) {
  const sure = STRIKE_SOURCES.indexOf(how)
  if (sure < 0) throw new Error(`unknown strike source ${how}`)
  if (line !== -1) throw new Error('only trunks on the piste are remembered')
  if (!isOpen(mind)) return null
  const mm = (v) => Math.round(v * 1000)
  const rows = await engine.call(mind.handle, recordStrike, {
    // Event numbers repeat every heat.
    heat: mind.social?.heat ?? 1,
    seq,
    run: mind.run,
    line,
    d,
    x,
    key: [mind.run, line, mm(d), mm(x)].join(':'),
    ...pisteCell(mind, { d, x }),
    ...SAME_TRUNK,
    how,
    sure,
    mine,
    rider,
    t,
    fall,
    now,
  })
  if (!rows?.length) return null
  ;(mind.struck ??= []).push({ seq, how, fall, d: rows[0].d })
  return true
}

// A record: what one turn has to write. `t` is the heat clock of its snapshot. An intent taken over
// from a dropped record carries its own.
export const hasWork = (r) =>
  !!(r.traffic || r.seen.length || r.felt.length || r.crashes.length || r.saw.length) ||
  !!(r.absent.length || r.report || r.intent || r.strikes?.length)

// The observations in a record, for the count of what a rider learned and its graph never got. The
// traffic is superseded by the next turn's and does not count. An intent counts too, but not here: a
// newer one supersedes it (dropOldest and dropBacklog in ./minds.js).
export const observations = (r) =>
  r.seen.length +
  r.felt.length +
  r.crashes.length +
  r.saw.length +
  r.absent.length +
  (r.strikes?.length ?? 0) +
  (r.report ? 1 : 0)

// Writes a record in order, taking each part out of it once that part is in the graph. After a
// failure the record holds just what is still to write. `stale` as perceive's progress takes it.
export async function applyRecord(engine, mind, r, stale) {
  while (r.strikes?.length) {
    if ((await strike(engine, mind, r.strikes[0], r.t)) === null) return null
    r.strikes.shift()
  }
  if (r.felt.length && !(await reactToSeen(engine, mind, [...r.felt], () => r.felt.shift()))) return null
  const { situation, near } = r.traffic ?? {}
  const done = await perceive(engine, mind, { situation, near, seen: r.seen }, r.saw, r.t, [...r.crashes], {
    stale,
    // A copy, since perceive still walks the list it was given while felt() empties this one.
    witnessed: () => ([r.felt, r.seen, r.traffic] = [[...r.seen], [], null]),
    felt: () => r.felt.shift(),
    crashed: () => r.crashes.shift(),
    looked: () => (r.saw = []),
  })
  if (!done) return null
  while (r.absent.length) {
    if ((await disprove(engine, mind, { ...r.absent[0], t: r.t })) === null) return null
    r.absent.shift()
  }
  if (r.report && (await learn(engine, mind, r.report)) === null) return null
  r.report = null
  if (r.intent && (await intend(engine, mind, r.intent, r.intent.t ?? r.t)) === null) return null
  r.intent = null
  return true
}

// What a transaction needs to know of a mind beside its graph, small enough for a message.
export const mindView = ({ id, run, stations, map, reprices, history, revisionSeq, social }) => ({
  id,
  run,
  stations,
  map,
  reprices,
  history,
  revisionSeq,
  social: social && { team: social.team, heat: social.heat },
})

// Writes `records`, oldest first, in one transaction on `handle`. The caller gives a copy of both, so
// nothing it holds has moved if this throws. -> what the page takes over after the commit: the
// revision count, the causes felt, the strikes written (as strike() lists them) and [name, ms] of
// each statement. Null once the engine has failed.
export async function recordTurn(engine, handle, { mind, records }) {
  const calls = []
  const fresh = []
  const strikes = []
  const view = {
    ...mind,
    handle,
    whole: true,
    struck: strikes,
    social: mind.social && { ...mind.social, fresh },
  }
  const written = await engine.transaction(handle, async (tx) => {
    const one = {
      async call(_, statement, params) {
        const ms = []
        const rows = await tx.call(statement, params, ms)
        calls.push([statement.name, ms[0]])
        return rows
      },
    }
    for (const r of records)
      if (!(await applyRecord(one, view, r))) throw new Error('mind.record: a statement wrote too little')
    return true
  })
  return written && { revisionSeq: view.revisionSeq, fresh, strikes, calls }
}
