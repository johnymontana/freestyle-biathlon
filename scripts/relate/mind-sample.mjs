// Measure the live query mix, write count and WASM high-water mark with seven
// private minds. Pipe a format 2 capture to the existing inspector, for example
//   node scripts/relate/mind-sample.mjs > glacier-rush-heat-sample.json
//   node scripts/relate/load-capture.mjs glacier-rush-heat-sample.json
// Metrics go to stderr. Use --heats 3 to measure reuse in one WASM instance.
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { captureHeat, captureText } from '../../src/heat-capture.js'
import { loadEngine } from './engine.mjs'
import { grid, heatSetup } from './heat-runner.mjs'
import { sampleStats } from './measure.mjs'
import { courseWorld, mindEngine, runMindHeat } from './minds-runner.mjs'
import { watchMoves } from './mind-measures.mjs'

const { values } = parseArgs({
  options: {
    heats: { type: 'string', default: '1' },
    seed: { type: 'string', default: '1' },
  },
})
const count = Number(values.heats)
const first = Number(values.seed)
if (![count, first].every((n) => Number.isSafeInteger(n) && n > 0))
  throw new Error('heats and seed must be positive integers')

const { memory } = await loadEngine()
const mib = () => memory.buffer.byteLength / 1048576
const engine = await mindEngine()
const course = makeCourse(grid, 'rising-wolf')
const world = await courseWorld(engine, course)
let writes = 0
const call = engine.call
engine.call = (handle, statement, ...rest) => {
  if (statement.kind === 'write') writes++
  return call(handle, statement, ...rest)
}
try {
  for (let seed = first; seed < first + count; seed++) {
    const settings = { seed, riders: 8, rules: '2', level: 'average', difficulty: 'normal', policy: 'mind' }
    const setup = heatSetup(course, settings)
    const entries = setup.make()
    const moves = watchMoves(entries.brains)
    const before = mib()
    let opened
    writes = 0
    const { heat, field } = await runMindHeat(course, entries, {
      seed,
      rules: settings.rules,
      start: setup.start,
      engine,
      world,
      lines: setup.lines,
      brains: entries.brains,
      ...setup.options,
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
        end: mib(),
        growthMiB: mib() - opened,
        // Ordinary writes go through engine.call. A speculative write
        // goes through tx.call and never becomes part of the stored graph.
        writes,
        trialWrites: calls['mind.tryLine']?.count ?? 0,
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
