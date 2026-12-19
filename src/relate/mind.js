// A mind per AI rider (#58): what it believes about the snow, the plan it means to ride and
// how it feels about its rivals, in one small relate of its own. The game loop carries facts
// in; no mind reads the course graph or another mind. Every call goes through the engine from
// src/relate/engine.js and resolves to null once the engine has failed.
import { randomFrom } from '../botany.js'
import * as catalog from './statements/mind.js'

// What a belief can be about. #208 appends race-knowledge kinds here.
export const BELIEF_KINDS = Object.freeze(['ice', 'powder', 'well', 'crossing', 'goodLine', 'shortcut'])
// How the rider came to believe it.
export const BELIEF_SOURCES = Object.freeze(['saw', 'told', 'scouted', 'crashed'])

const r3 = (v) => Math.round(v * 1000) / 1000
const clamp01 = (v) => Math.max(0, Math.min(1, v))

// A belief's key: one belief of each kind per spot.
export const beliefKey = (kind, spot) => kind + '@' + spot

// The baked line a persona rides: show-offs take the show line, the cautious the safe one.
export function chooseLine(persona) {
  if (persona.flair > 0.6) return 'show'
  if (persona.risk < 0.35) return 'safe'
  return 'fast'
}

// The share of the course's hazards a rider already knows, from 15% for a novice to 90% for an expert.
export const scoutingFor = (persona) => r3(0.15 + 0.75 * clamp01(persona.skill))

// One step per station of the chosen baked line from src/lines.js. The action is 'jump' where
// the line takes a jump, 'fork' where it enters a glade, else 'ride'.
export function planSteps(lattice, lines, profile) {
  const line = lines.lines[profile]
  const jumpAt = new Set(line.jumps.map((id) => Math.round(lattice.features[id].d / lines.step)))
  return line.lane.map((lane, i) => ({
    i,
    station: i,
    lane,
    action: jumpAt.has(i) ? 'jump' : line.glade[i] >= 0 && line.glade[i - 1] < 0 ? 'fork' : 'ride',
  }))
}

// What a rider knows before the start: each hazard cell with probability `scouting`, drawn with
// the rider's seeded generator, plus the line it means to ride. Confidence grows with skill.
export function scoutBeliefs(lattice, steps, { persona, scouting, seed }) {
  const random = randomFrom(seed)
  const firm = 0.6 + 0.4 * clamp01(persona.skill)
  const run = lattice.meta.run
  const beliefs = []
  const add = (cell, kind, conf) =>
    beliefs.push({
      key: beliefKey(kind, cell.key),
      spot: cell.key,
      run,
      station: cell.station,
      lane: cell.lane,
      kind,
      conf: r3(clamp01(conf) * firm),
      t: 0,
      source: 'scouted',
    })
  for (const cell of lattice.cells) {
    if (cell.ice > 0.3 && random() < scouting) add(cell, 'ice', cell.ice)
    if (cell.well > 0.2 && random() < scouting) add(cell, 'well', cell.well)
    // Deep powder is everywhere on some runs, so a rider recalls only the deepest, and fewer of it.
    if (cell.powder > 0.6 && random() < scouting / 4) add(cell, 'powder', cell.powder)
  }
  const at = new Map(lattice.cells.map((c) => [c.station + ':' + c.lane, c]))
  for (const step of steps) {
    const cell = at.get(step.station + ':' + step.lane)
    if (!cell) continue
    if (step.action === 'fork') add(cell, 'shortcut', 1)
    else if (random() < scouting) add(cell, 'goodLine', 1)
  }
  return beliefs
}

// The seeding statements as [statement, params] pairs, run in this order in one transaction.
// `lattice` is courseLattice(course), shared by every mind in a heat; `lines` is the course's
// baked lines from loadLines; `rivals` is [{id, name, respect?, grudge?}].
export function seedSteps(persona, { lattice, lines, rivals = [], scouting = scoutingFor(persona), seed }) {
  if (!Number.isInteger(seed)) throw new Error("a mind needs the rider's integer seed")
  if (lines.run !== lattice.meta.run || lines.latticeHash == null)
    throw new Error(`baked lines for run ${lines.run} do not fit run ${lattice.meta.run}`)
  const profile = persona.line ?? chooseLine(persona)
  if (!lines.lines[profile]) throw new Error(`no baked ${profile} line`)
  const steps = planSteps(lattice, lines, profile)
  const { id, name, skill, risk, aggression, accuracy, flair } = persona
  return [
    ...catalog.schema.map((s) => [s]),
    [catalog.createSelf, { id, name, skill, risk, aggression, accuracy, flair }],
    [
      catalog.loadRivals,
      {
        rivals: rivals.map((r) => ({
          id: r.id,
          name: r.name,
          respect: r.respect ?? 0.5,
          grudge: r.grudge ?? 0,
        })),
      },
    ],
    [catalog.loadBeliefs, { beliefs: scoutBeliefs(lattice, steps, { persona, scouting, seed }) }],
    [catalog.loadSteps, { steps }],
    [catalog.linkSteps, { n: steps.length }],
  ]
}

// -> { handle, id, run, line }, or null when the engine has failed. `persona` carries the
// rider's id and name beside its traits; persona.line overrides the chosen baked line.
export async function createMind(engine, persona, options) {
  const steps = seedSteps(persona, options)
  const handle = engine.create()
  if (!handle) return null
  let seeded = null
  try {
    seeded = await engine.transaction(handle, async (tx) => {
      for (const [statement, params] of steps) if ((await tx.call(statement, params)) === null) return null
      // The first decision and grudge on a handle are cold; take them here, outside the race timeout.
      // No rival has the empty id, so the grudge changes nothing.
      const run = options.lattice.meta.run
      if ((await tx.call(catalog.decide, { s: 0, run, near: [] })) === null) return null
      return (await tx.call(catalog.resent, { id: '', d: 0 })) !== null
    })
  } finally {
    if (!seeded) await engine.free(handle)
  }
  if (!seeded) return null
  return { handle, id: persona.id, run: options.lattice.meta.run, line: persona.line ?? chooseLine(persona) }
}

// -> { beliefs, steps, feelings }: beliefs about the next eight stations of `run`, the next five
// plan steps from `station` in order, and feelings about the rider ids in `near`.
export async function decide(engine, mind, { station, run, near = [] }) {
  const rows = await engine.call(mind.handle, catalog.decide, { s: station, run, near })
  if (!rows) return null
  const [{ beliefs, steps, feelings }] = rows
  return { beliefs, steps: steps.toSorted((a, b) => a.i - b.i), feelings }
}

// `belief`: { kind, spot, station, lane, conf, t, source }, where spot is a lattice cell key.
export async function observe(engine, mind, { kind, spot, station, lane, conf, t, source }) {
  if (!BELIEF_KINDS.includes(kind)) throw new Error(`unknown belief kind ${kind}`)
  if (!BELIEF_SOURCES.includes(source)) throw new Error(`unknown belief source ${source}`)
  const params = { key: beliefKey(kind, spot), spot, run: mind.run, st: station, lane, kind, conf, t, source }
  const rows = await engine.call(mind.handle, catalog.observe, params)
  return rows && true
}

// The rider holds `amount` more grudge against a rival who beat it.
export async function resent(engine, mind, rivalId, amount) {
  const rows = await engine.call(mind.handle, catalog.resent, { id: rivalId, d: amount })
  return rows && true
}

export function freeMind(engine, mind) {
  return engine.free(mind.handle)
}
