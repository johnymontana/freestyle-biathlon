// A mind per AI rider (#58): what it believes about the snow, the plan it means to ride and
// how it feels about its rivals, in one small relate of its own. The game loop carries facts
// in; no mind reads the course graph or another mind. Every call goes through the engine from
// src/relate/engine.js and resolves to null once the engine has failed, including when it is
// given the null mind that createMind resolves to then.
import { randomFrom } from '../botany.js'
import { round } from './lattice.js'
import { STEP, clamp } from '../terrain.js'
import { lineSteps } from './lines.js'
import { openSeeded } from './seed.js'
import * as catalog from './statements/mind.js'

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

// The seeding statements as [statement, params] pairs, run in this order in one transaction. The
// last is one decision: the first on a handle is cold, so it runs here, outside the race timeout.
// `lattice` is courseLattice(course), shared by every mind in a heat; `lines` is the course's
// baked lines from loadLines; `rivals` is [{id, name, respect?, grudge?}].
export function seedSteps(persona, { lattice, lines, rivals = [], scouting = scoutingFor(persona), seed }) {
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
    [catalog.decide, { s: 0, run: lattice.meta.run, near: [] }],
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
      line: profileOf(persona),
      freed: false,
    }
  )
}

// A mind that can still answer: not the null mind of a failed engine, and not yet freed.
const live = (mind) => mind != null && !mind.freed

// -> { beliefs, steps, feelings }: beliefs about the next eight stations of `run`, the next five
// plan steps from `station` in order, and feelings about the rider ids in `near`.
export async function decide(engine, mind, { station, run, near = [] }) {
  if (!live(mind)) return null
  const rows = await engine.call(mind.handle, catalog.decide, { s: station, run, near })
  // No row means no Self: a mind whose seeding did not finish has nothing to decide with.
  if (!rows?.length) return null
  const [{ beliefs, steps, feelings }] = rows
  return { beliefs, steps: steps.toSorted((a, b) => a.i - b.i), feelings }
}

// `belief`: { kind, spot, station, lane, conf, t, source }, where spot is a lattice cell key.
export async function observe(engine, mind, { kind, spot, station, lane, conf, t, source }) {
  if (!BELIEF_KINDS.includes(kind)) throw new Error(`unknown belief kind ${kind}`)
  if (!BELIEF_SOURCES.includes(source)) throw new Error(`unknown belief source ${source}`)
  if (!live(mind)) return null
  const params = { key: beliefKey(kind, spot), spot, run: mind.run, st: station, lane, kind, conf, t, source }
  const rows = await engine.call(mind.handle, catalog.observe, params)
  return rows && true
}

// The rider holds `amount` more grudge against a rival who beat it.
export async function resent(engine, mind, rivalId, amount) {
  if (!live(mind)) return null
  const rows = await engine.call(mind.handle, catalog.resent, { id: rivalId, d: amount })
  return rows && true
}

// Frees the mind's relate once however often it is called, as closeHeatGraph does. A null mind,
// from an engine that had failed, frees nothing.
export async function freeMind(engine, mind) {
  if (!live(mind)) return null
  mind.freed = true
  return engine.free(mind.handle)
}
