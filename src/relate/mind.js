// A mind per AI rider (#58): what it believes about the snow, the plan it means to ride and
// how it feels about its rivals, in one small relate of its own. The game loop carries facts
// in; no mind reads the course graph or another mind. Every call goes through the engine from
// src/relate/engine.js and resolves to null once the engine has failed, including when it is
// given the null mind that createMind resolves to then.
import { randomFrom } from '../botany.js'
import { round } from './lattice.js'
import { STEP, clamp } from '../terrain.js'
import { lineSteps } from './lines.js'
import { closeOnce, isOpen, openSeeded } from './seed.js'
import { TACTIC_NAMES } from '../rivals/intent.js'
import { BLIND_MAP, mapGrid, mapSteps, repriceMany } from './map.js'
import { shortcutSpots } from './shortcut.js'
import { crewSteps, reactToSeen } from './feelings.js'
import { revise } from './history.js'
import { absent } from './statements/history.js'
import { learningSchema } from './statements/learn.js'
import * as catalog from './statements/mind.js'
import { cellSpeed } from '../../scripts/relate/scratch/truth.mjs'

// What a belief can be about. #208 appends race-knowledge kinds here.
export const BELIEF_KINDS = Object.freeze(['ice', 'powder', 'well', 'crossing', 'goodLine', 'shortcut'])
// How the rider came to believe it.
export const BELIEF_SOURCES = Object.freeze(['saw', 'told', 'scouted', 'crashed'])

const clamp01 = (v) => clamp(v, 0, 1)

// A belief's key: one belief of each kind per spot.
export const beliefKey = (kind, spot) => kind + '@' + spot

// The baked line a persona rides: show-offs take the show line, the cautious the safe one.
function chooseLine(persona) {
  if (persona.flair > 0.6) return 'show'
  if (persona.risk < 0.35) return 'safe'
  return 'fast'
}

// The baked line a rider rides: persona.line when set, else the one its traits choose.
export const profileOf = (persona) => persona.line ?? chooseLine(persona)

// The share of the course's hazards a rider already knows, from 15% for a novice to 90% for an expert.
export const scoutingFor = (persona) => round(0.15 + 0.75 * clamp01(persona.skill), 3)

// The lattice cell fields a rider scouts, in draw order: a cell counts above `min`, and the rider
// recalls it with `recall` times its scouting. Deep powder is everywhere on some runs, so a rider
// recalls only the deepest, and less of it.
const HAZARDS = [
  { kind: 'ice', min: 0.3, recall: 1 },
  { kind: 'well', min: 0.2, recall: 1 },
  { kind: 'powder', min: 0.6, recall: 0.25 },
]

// What a rider knows before the start: each hazard cell with probability `scouting`, drawn with
// the rider's seeded generator, plus the line it means to ride. Confidence grows with skill.
export function scoutBeliefs(lattice, steps, { persona, scouting, seed }) {
  const random = randomFrom(seed)
  const firm = 0.6 + 0.4 * clamp01(persona.skill)
  const run = lattice.meta.run
  const beliefs = []
  const add = (cell, kind, conf) => {
    if (!BELIEF_KINDS.includes(kind)) throw new Error(`unknown belief kind ${kind}`)
    beliefs.push({
      key: beliefKey(kind, cell.key),
      spot: cell.key,
      run,
      station: cell.station,
      lane: cell.lane,
      kind,
      conf: round(clamp01(conf) * firm, 3),
      t: 0,
      source: 'scouted',
    })
  }
  for (const cell of lattice.cells)
    for (const { kind, min, recall } of HAZARDS)
      if (cell[kind] > min && random() < scouting * recall) add(cell, kind, cell[kind])
  const at = new Map(lattice.cells.map((c) => [c.station + ':' + c.lane, c]))
  for (const step of steps) {
    const cell = at.get(step.station + ':' + step.lane)
    if (!cell)
      throw new Error(`the baked line leaves the lattice at station ${step.station}, lane ${step.lane}`)
    if (step.action === 'fork') add(cell, 'shortcut', 1)
    else if (random() < scouting) add(cell, 'goodLine', 1)
  }
  return beliefs
}

// SCRATCH (an-hazards): what a rider is given to know of the course before the start.
//   none         no snow or line beliefs at all
//   oracle       every ice, well and powder cell at confidence 1, piste and forks
//   oracle-trees the same, and every piste tree priced as close to impassable
//   trees        scouted beliefs as they are, and only the trees priced on a public map
//   undefined    the product: a seeded share of the hazards
export function treeCells(lattice) {
  const out = []
  for (const t of lattice.trees) {
    if (t.line !== -1) continue
    const lane = laneOfTree(t.x)
    for (const station of new Set([Math.ceil(t.d / STEP), Math.round(t.d / STEP)]))
      out.push({ station, lane, kind: 'tree', conf: 1 })
  }
  return out
}
// Each cell at the time ride() really takes over it, against the same cell bare: ice fast, powder and
// wells slow. conf carries the extra share of time.
export const snowCells = (lattice) =>
  lattice.cells
    .filter((c) => c.line === -1)
    .map((c) => ({
      station: c.station,
      lane: c.lane,
      kind: 'snow',
      conf: cellSpeed({ grade: c.grade, ice: 0, powder: 0, well: 0 }) / cellSpeed(c) - 1,
    }))
    .filter((c) => c.conf > 0.001)
const laneOfTree = (x) => clamp(Math.round((x + 10) / 2.5), 0, 8)
export function knowledge(lattice, beliefs, know) {
  if (know === 'none') return beliefs.filter((b) => b.kind === 'shortcut')
  if (know !== 'oracle' && know !== 'oracle-trees') return beliefs
  const out = beliefs.filter((b) => b.kind === 'shortcut' || b.kind === 'goodLine')
  for (const cell of lattice.cells)
    for (const { kind, min } of HAZARDS)
      if (cell[kind] > min)
        out.push({
          key: beliefKey(kind, cell.key),
          spot: cell.key,
          run: lattice.meta.run,
          station: cell.station,
          lane: cell.lane,
          kind,
          conf: 1,
          t: 0,
          source: 'scouted',
        })
  return out
}

// The seeding statements as [statement, params] pairs, run in this order by openSeeded. The
// first decision on a handle is cold, so warm it here, outside the race timeout.
// `lattice` is courseLattice(course), shared by every mind in a heat; `lines` is the course's
// baked lines from loadLines; `rivals` is [{id, name, respect?, grudge?}].
export function seedSteps(
  persona,
  { lattice, lines, rivals = [], scouting = scoutingFor(persona), seed, map = false, social, know, onKnown },
) {
  if (!Number.isInteger(seed)) throw new Error("a mind needs the rider's integer seed")
  // The hash itself is async, so the lines are checked against what seeding reads from the lattice.
  if (lines.run !== lattice.meta.run || lines.latticeHash == null)
    throw new Error(`baked lines for run ${lines.run} do not fit run ${lattice.meta.run}`)
  const profile = profileOf(persona)
  const line = lines.lines[profile]
  if (!line) throw new Error(`no baked ${profile} line`)
  if (lines.step !== STEP || line.lane.length !== lattice.meta.stations)
    throw new Error(`baked lines for run ${lines.run} are stale: rebake them (pnpm relate:bake)`)
  const steps = lineSteps(lattice, lines, profile)
  const beliefs = knowledge(lattice, scoutBeliefs(lattice, steps, { persona, scouting, seed }), know)
  onKnown?.(beliefs)
  const priced = map === BLIND_MAP ? [] : [...beliefs]
  if (know === 'trees' || know === 'oracle-trees' || know === 'true') priced.push(...treeCells(lattice))
  if (know === 'true') priced.push(...snowCells(lattice))
  const { id, name, skill, risk, aggression, accuracy, flair } = persona
  return [
    ...[...catalog.schema, ...learningSchema].map((s) => [s]),
    [catalog.seedTactics, { names: TACTIC_NAMES }],
    [catalog.createSelf, { id, name, skill, risk, aggression, accuracy, flair }],
    [
      catalog.loadRivals,
      {
        rivals: rivals.map((r) => ({
          id: r.id,
          name: r.name,
          respect: r.respect ?? 0.5,
          grudge: r.grudge ?? 0,
          trust: r.trust ?? 0.5,
          mate: r.mate ?? false,
        })),
      },
    ],
    ...(social ? crewSteps(social) : []),
    [catalog.loadBeliefs, { beliefs }],
    ...(map ? mapSteps(lattice, persona, priced) : []),
    [catalog.loadSteps, { steps }],
    [catalog.indexPlan],
    [catalog.turn, turnWindow(0, lattice.meta.run, [])],
    // The wider inspection read is useful in development and tooling only.
    ...(import.meta.env?.PROD ? [] : [[catalog.decide, { s: 0, run: lattice.meta.run, near: [] }]]),
  ]
}

// -> { handle, id, run, line }, or null when the engine has failed. `persona` carries the
// rider's id and name beside its traits; persona.line overrides the chosen baked line.
export async function createMind(engine, persona, options) {
  const handle = await openSeeded(engine, seedSteps(persona, options))
  return (
    handle && {
      handle,
      id: persona.id,
      run: options.lattice.meta.run,
      stations: options.lattice.meta.stations,
      shortcutSpots: shortcutSpots(options.lattice),
      line: profileOf(persona),
      ...(options.social && { social: options.social }),
      ...(options.map && { map: mapGrid(options.lattice, persona, options.map) }),
      ...(options.history === false && { history: false }),
      closed: false,
    }
  )
}

// Relate returns COLLECT rows in no promised order; a decision reads them in one fixed order so a
// heat repeats from its seed.
const byKey =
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

// -> { beliefs, steps, feelings, near, situation }: beliefs about the next eight stations of
// `run`, the next five plan steps from `station` in order, feelings about the rider ids in
// `near`, and the riders in view at the last perception with the feelings about each and the
// situation written then (#202).
export async function decide(engine, mind, { station, run, near = [] }) {
  if (!isOpen(mind)) return null
  const rows = await engine.call(mind.handle, catalog.decide, { s: station, run, near })
  // No row means no Self: a mind whose seeding did not finish has nothing to decide with.
  if (!rows?.length) return null
  const [row] = rows
  return {
    beliefs: row.beliefs.toSorted(byKey('st', 'lane', 'kind')),
    steps: row.steps.toSorted((a, b) => a.i - b.i),
    feelings: row.feelings.toSorted(byKey('id')),
    near: row.near.toSorted(byKey('id')),
    situation: row.situation,
  }
}

// The plan and snow probes use the same four keys. Keep the run restriction
// in the graph even when two courses use the same station numbers.
export function turnWindow(s, run, near) {
  return { s, end: s + 4, window: [s, s + 1, s + 2, s + 3], runs: [run], near }
}

// Join the four visible riders to this mind's feelings before recording the snapshot.
export async function readTurn(engine, mind, station, near) {
  if (!isOpen(mind)) return null
  const params = turnWindow(
    station,
    mind.run,
    near.map((n) => n.id),
  )
  const rows = await engine.call(mind.handle, catalog.turn, params)
  if (!rows?.length) return null
  const { beliefs, lanes, feelings } = rows[0]
  return {
    beliefs,
    steps: lanes.map((lane, i) => ({ st: station + i, lane })),
    near: near.map((n) => ({ ...n, ...feelings.find((f) => f.id === n.id) })).sort(byKey('id')),
  }
}

// Records the intent the rider now holds (#201): `it` from intent() in src/rivals/intent.js, at
// heat clock t.
export async function intend(engine, mind, it, t) {
  if (!isOpen(mind)) return null
  const { tactic, target, lane, expiry, reason } = it
  const rows = await engine.call(mind.handle, catalog.intends, { tactic, target, lane, expiry, reason, t })
  return rows && true
}

// One turn's perception (#202): `seen` from src/rivals/perceive.js, and `saw`, the snow the rider
// saw from src/relate/senses.js, as [{ kind, spot, station, lane, conf }]. The witnessed events
// and the snow are written only when there are any, each in a call of its own.
export async function perceive(engine, mind, { situation, near, seen }, saw, t, crashes = [], progress) {
  if (!isOpen(mind)) return null
  for (const b of saw) if (!BELIEF_KINDS.includes(b.kind)) throw new Error(`unknown belief kind ${b.kind}`)
  // Finish a committed observation before another can supersede its price.
  if (mind.unpriced && !(await finishChange(engine, mind))) return null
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
    if (!progress?.stale?.(statement, error)) throw error
  }
  if (seen.length && (await engine.call(mind.handle, catalog.witness, { seen })) === null) return null
  progress?.witnessed()
  if (seen.length && !(await reactToSeen(engine, mind, seen))) return null
  // The witnessing write comes first so a crash can name its Seen event.
  for (const hit of crashes) {
    if ((await crashed(engine, mind, hit, progress)) === null) return null
  }
  if (saw.length) {
    const rows = saw.map((b) => ({ ...b, key: beliefKey(b.kind, b.spot), run: mind.run, t }))
    const changes = await engine.call(mind.handle, catalog.sawSnow, { saw: rows })
    if (!changes) return null
    progress?.looked?.()
    // Assign sequence numbers in cell order regardless of graph return order.
    mind.unpriced = { beliefs: changes, revision: [changes.toSorted(byKey('key')), 'saw', t] }
    return finishChange(engine, mind)
  }
  progress?.looked?.()
  return true
}

// One outstanding price per mind. Repeating the belief write could
// average a sighting twice or lose the old confidence of a crash.
async function finishChange(engine, mind) {
  const { beliefs, revision } = mind.unpriced
  if (mind.map && !(await repriceMany(engine, mind, beliefs))) return null
  mind.unpriced = null
  return revise(engine, mind, ...revision)
}

function recordChange(engine, mind, row, station, lane, kind, ...reason) {
  mind.unpriced = { beliefs: [{ station, lane, kind, conf: row.conf }], revision: [row, ...reason] }
  return finishChange(engine, mind)
}

// Reaching a spot and seeing no such hazard invalidates a prior tip or scouting.
export async function disprove(engine, mind, { kind, spot, station, lane, t }) {
  if (!isOpen(mind)) return null
  if (mind.unpriced && !(await finishChange(engine, mind))) return null
  const rows = await engine.call(mind.handle, absent, { key: beliefKey(kind, spot), t })
  if (!rows?.length) return rows && false
  return recordChange(engine, mind, rows[0], station, lane, kind, 'nothing-there', t)
}

// A crash can establish a new belief or restore one the rider dismissed.
export async function crashed(engine, mind, { kind, spot, station, lane, t, event }, progress) {
  if (!BELIEF_KINDS.includes(kind)) throw new Error(`unknown belief kind ${kind}`)
  if (!isOpen(mind)) return null
  if (mind.unpriced && !(await finishChange(engine, mind))) return null
  const params = { key: beliefKey(kind, spot), spot, run: mind.run, st: station, lane, kind, t }
  const rows = await engine.call(mind.handle, catalog.crashed, params)
  if (rows) progress?.crashed()
  if (!rows?.length || rows[0].from === rows[0].conf) return rows && false
  return recordChange(engine, mind, rows[0], station, lane, kind, 'crashed', t, null, event)
}

// `spot` is a lattice cell key. An optional rival id or witnessed event
// sequence links the revision to the teller or event that prompted it.
export async function observe(engine, mind, { kind, spot, station, lane, conf, t, source, rival, event }) {
  if (!BELIEF_KINDS.includes(kind)) throw new Error(`unknown belief kind ${kind}`)
  if (!BELIEF_SOURCES.includes(source)) throw new Error(`unknown belief source ${source}`)
  if (!isOpen(mind)) return null
  if (mind.unpriced && !(await finishChange(engine, mind))) return null
  const params = { key: beliefKey(kind, spot), spot, run: mind.run, st: station, lane, kind, conf, t, source }
  const rows = await engine.call(mind.handle, catalog.observe, params)
  if (!rows?.length) return null
  let cause = source === 'scouted' ? 'saw' : source
  if (source === 'told' && rows[0].previous === 'told') cause = 'retold'
  return recordChange(engine, mind, rows[0], station, lane, kind, cause, t, rival, event)
}

// The rider holds `amount` more grudge against a rival who beat it.
export async function resent(engine, mind, rivalId, amount) {
  if (!isOpen(mind)) return null
  const rows = await engine.call(mind.handle, catalog.resent, { id: rivalId, d: amount })
  return rows && true
}

// Frees the mind's relate once however often it is called, through closeOnce as closeHeatGraph does. A null mind,
// from an engine that had failed, frees nothing.
export async function freeMind(engine, mind) {
  return closeOnce(engine, mind)
}
