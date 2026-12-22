// Measure the live query mix, write count and WASM high-water mark with seven
// private minds. Pipe a format 2 capture to the existing inspector, for example
//   node scripts/relate/mind-sample.mjs > glacier-rush-heat-sample.json
//   node scripts/relate/load-capture.mjs glacier-rush-heat-sample.json
// Metrics go to stderr. Compare --heats 3 with --heats 3 --history off in
// separate processes so each run starts with a fresh WASM instance.
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { captureHeat, captureText } from '../../src/heat-capture.js'
import {
  beliefHistory,
  changedMind,
  revise,
  reviseLocal,
  reviseSeen,
  reviseTold,
} from '../../src/relate/statements/history.js'
import { loadEngine, rows } from './engine.mjs'
import { grid, heatSetup } from './heat-runner.mjs'
import { sampleStats } from './measure.mjs'
import { courseWorld, mindEngine, runMindHeat } from './minds-runner.mjs'
import { watchMoves } from './mind-measures.mjs'

const { values } = parseArgs({
  options: {
    history: { type: 'string', default: 'on' },
    heats: { type: 'string', default: '1' },
    seed: { type: 'string', default: '1' },
  },
})
if (!['on', 'off'].includes(values.history)) throw new Error('--history must be on or off')
const count = Number(values.heats)
const first = Number(values.seed)
if (![count, first].every((n) => Number.isSafeInteger(n) && n > 0))
  throw new Error('heats and seed must be positive integers')

const { memory } = await loadEngine()
const mib = () => memory.buffer.byteLength / 1048576
const engine = await mindEngine()
const course = makeCourse(grid, 'rising-wolf')
const world = await courseWorld(engine, course)
const revisionWrites = new Set([revise, reviseLocal, reviseSeen, reviseTold])
let writes = 0,
  sample
const call = engine.call
engine.call = (handle, statement, ...rest) => {
  if (statement.kind === 'write') writes++
  if (revisionWrites.has(statement)) sample ??= { handle, key: rest[0].changes?.[0].key ?? rest[0].key }
  return call(handle, statement, ...rest)
}
try {
  for (let seed = first; seed < first + count; seed++) {
    const settings = { seed, riders: 8, rules: '2', level: 'average', difficulty: 'normal', policy: 'mind' }
    const setup = heatSetup(course, settings)
    const entries = setup.make()
    const moves = watchMoves(entries.brains)
    const before = mib()
    let opened, end
    writes = 0
    sample = null
    let revisions, example
    const { heat, field } = await runMindHeat(course, entries, {
      seed,
      history: values.history === 'on',
      rules: settings.rules,
      start: setup.start,
      engine,
      world,
      lines: setup.lines,
      brains: entries.brains,
      ...setup.options,
      each(heat, field) {
        if (!heat.done) return
        // Exclude the diagnostic reads below from the history-on measurement.
        end = mib()
        const minds = field.minds()
        revisions = minds.map(({ id, mind }) => ({ id, count: mind.revisionSeq ?? 0 }))
        // A revision written inside a transaction can bypass engine.call.
        // Look for a stored crossing even if no individual write was sampled.
        const rider = sample
          ? minds.find(({ mind }) => mind.handle === sample.handle)
          : minds.find(({ mind }) => mind.revisionSeq)
        if (!rider) return
        const { handle } = rider.mind
        const crossings = rows(handle, changedMind, { since: 0 })
        const belief = crossings[0]?.belief ?? sample?.key
        if (belief) {
          example = {
            rider: rider.id,
            belief,
            chain: rows(handle, beliefHistory, { key: belief }),
          }
        }
      },
      onOpen(field) {
        if (field?.minds().length !== 7) throw new Error('Expected seven rider minds')
        opened = mib()
      },
    })
    const stats = field.stats
    const calls = Object.fromEntries(
      Object.entries(stats.calls).map(([name, samples]) => [
        name,
        { count: samples.length, ...sampleStats(samples) },
      ]),
    )
    console.error(
      JSON.stringify({
        seed,
        before,
        opened,
        end,
        growthMiB: end - opened,
        // Ordinary writes go through engine.call. A speculative write
        // goes through tx.call and never becomes part of the stored graph.
        writes,
        trialWrites: calls['mind.tryLine']?.count ?? 0,
        history: values.history,
        revisions,
        example,
        ...moves(heat, stats),
        calls,
      }),
    )
    if (seed === first)
      process.stdout.write(
        captureText(
          captureHeat(heat, { difficulty: settings.difficulty, penalties: setup.options.penalties }),
        ),
      )
  }
} finally {
  await world.free()
}
