// A mind per AI rider (#58): what it believes about the snow, the plan it means to ride and
// how it feels about its rivals, in one small relate of its own. The game loop carries facts
// in; no mind reads the course graph or another mind. Every call goes through the engine from
// src/relate/engine.js and resolves to null once the engine has failed, including when it is
// given the null mind that createMind resolves to then.
import { randomFrom } from '../botany.js'
import { HAZARD, round } from './lattice.js'
import { STEP, clamp } from '../terrain.js'
import { lineSteps } from './lines.js'
import { closeOnce, isOpen, openSeeded } from './seed.js'
import { TACTIC_NAMES } from '../rivals/intent.js'
import { rangeTactics } from '../rivals/tactics.js'
import { BLIND_MAP, mapGrid, mapSteps } from './map.js'
import { shortcutSpots } from './shortcut.js'
import { crewSteps } from './feelings.js'
import { BELIEF_KINDS, BELIEF_SOURCES, beliefKey, byKey, finishChange, recordChange } from './record.js'
import { holdsSchema, turnAhead } from './statements/holds.js'
import { learningSchema } from './statements/learn.js'
import * as catalog from './statements/mind.js'

// What a turn records lives apart from the seeding, for the race worker (record.js).
export { BELIEF_KINDS, BELIEF_SOURCES, beliefKey, crashed, disprove, intend, perceive } from './record.js'

// The tactics a mind has a node for: those an intent can name, and the range's, which only the rule takes
// but which earn something too. mind.report writes nothing for a tactic without a node.
const SEEDED_TACTICS = [...TACTIC_NAMES, ...Object.keys(rangeTactics)]

const clamp01 = (v) => clamp(v, 0, 1)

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
  { kind: 'ice', min: HAZARD.ice, recall: 1 },
  { kind: 'well', min: HAZARD.well, recall: 1 },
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

// The seeding statements as [statement, params] pairs, run in this order by openSeeded. The
// first decision on a handle is cold, so warm it here, outside the race timeout.
// `lattice` is courseLattice(course), shared by every mind in a heat; `lines` is the course's
// baked lines from loadLines; `rivals` is [{id, name, respect?, grudge?}].
export function seedSteps(
  persona,
  { lattice, lines, rivals = [], scouting = scoutingFor(persona), seed, map = false, social },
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
  const beliefs = scoutBeliefs(lattice, steps, { persona, scouting, seed })
  const { id, name, skill, risk, aggression, accuracy, flair } = persona
  return [
    ...[...catalog.schema, ...learningSchema, ...holdsSchema].map((s) => [s]),
    [catalog.seedTactics, { names: SEEDED_TACTICS }],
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
    ...(map ? mapSteps(lattice, persona, map === BLIND_MAP ? [] : beliefs) : []),
    [catalog.loadSteps, { steps }],
    [catalog.indexPlan],
    [catalog.turn, turnWindow(0, lattice.meta.run, [])],
    [turnAhead, { ...turnWindow(0, lattice.meta.run, []), line: -1, d: 0, to: 0 }],
    // The wider inspection read is useful in development and tooling only.
    ...(import.meta.env?.PROD ? [] : [[catalog.decide, { s: 0, run: lattice.meta.run, near: [] }]]),
  ]
}

// -> { handle, id, run, line }, or null when the engine has failed. `persona` carries the
// rider's id and name beside its traits; persona.line overrides the chosen baked line. reprices:
// false keeps what the rider learns of the snow out of its map's prices, for a mind that plans no
// route.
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
      ...(options.reprices === false && { reprices: false }),
      ...(options.history === false && { history: false }),
      closed: false,
    }
  )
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
// `ahead`: { d, to, line } to read the known trunks between two distances as well, as `trunks`,
// nearest first: { d, x, why: { how, rider, t, seq, heat, trunk } }.
export async function readTurn(engine, mind, station, near, ahead) {
  if (!isOpen(mind)) return null
  const params = turnWindow(
    station,
    mind.run,
    near.map((n) => n.id),
  )
  const rows = ahead
    ? await engine.call(mind.handle, turnAhead, { ...params, ...ahead })
    : await engine.call(mind.handle, catalog.turn, params)
  if (!rows?.length) return null
  const { beliefs, lanes, feelings, trunks } = rows[0]
  return {
    beliefs,
    steps: lanes.map((lane, i) => ({ st: station + i, lane })),
    near: near.map((n) => ({ ...n, ...feelings.find((f) => f.id === n.id) })).sort(byKey('id')),
    ...(ahead && { trunks: trunks.toSorted(byKey('d', 'x')) }),
  }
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
