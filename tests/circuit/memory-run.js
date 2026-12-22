// One WASM instance per process. Keep the course, engine and Circuit event alive
// across heats, but release all seven private stores at each finish.
import assert from 'node:assert/strict'
import { makeCourse } from '../../src/geo.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { loadEngine } from '../../scripts/relate/engine.mjs'
import { grid, heatSetup } from '../../scripts/relate/heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../../scripts/relate/minds-runner.mjs'

const mode = process.argv[2]
assert.ok(['on', 'off'].includes(mode))
const history = mode === 'on'
const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const setup = heatSetup(course, {
  seed: 1,
  riders: 8,
  rules: '2',
  level: 'average',
  difficulty: 'normal',
  policy: 'mind',
})
const { memory } = await loadEngine()
const mib = () => memory.buffer.byteLength / 1048576
const engine = await mindEngine()
const world = await courseWorld(engine, course)
const event = {}
const heats = []
try {
  for (let seed = 1; seed <= 12; seed++) {
    const entries = setup.make()
    let opened
    const { field } = await runMindHeat(course, entries, {
      seed,
      start: setup.start,
      ...setup.options,
      engine,
      world,
      lattice,
      event,
      history,
      lines: setup.lines,
      brains: entries.brains,
      onOpen(field) {
        opened = mib()
      },
      each(heat, field) {
        if (heat.done) field.remember()
      },
    })
    const { turns, late, errors } = field.stats
    const riders = field.minds()
    assert.equal(riders.length, 7)
    assert.ok(riders.every(({ mind }) => mind.closed))
    assert.ok(turns > 1000)
    assert.equal(late + errors, 0)
    const revisions = riders.reduce((n, { mind }) => n + (mind.revisionSeq ?? 0), 0)
    assert.equal(revisions > 0, history)
    if (seed > 1) assert.ok(riders.some(({ mind }) => mind.social.causes.length))
    heats.push({ seed, opened, end: mib(), turns, revisions })
  }
  console.log(JSON.stringify(heats))
} finally {
  await world.free()
}
