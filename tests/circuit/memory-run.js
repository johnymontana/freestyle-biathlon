// Keep the course and WASM instance for all three passes. Start each pass with a
// fresh event and carry its causes across the same twelve heats. After each heat
// closes its minds, count the bytes the engine's allocator still has in use.
import assert from 'node:assert/strict'
import { makeCourse } from '../../src/geo.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { loadEngine } from '../../scripts/relate/engine.mjs'
import { grid, heatSetup } from '../../scripts/relate/heat-runner.mjs'
import { census } from '../../scripts/relate/memory-probe/heap.mjs'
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
// The allocator's heap starts where the module's initial memory ends. The census
// throws if the pages past it do not add up, so a new allocator fails the test.
const origin = memory.buffer.byteLength
const inUse = () => {
  const { used, live, bigFree } = census(memory.buffer, origin)
  return { used, live, bigFree }
}
// As the race worker records a turn: whole, in one transaction.
const engine = await mindEngine({ worker: true })
const world = await courseWorld(engine, course)
let event
const heats = []
try {
  for (let i = 0; i < 36; i++) {
    const seed = (i % 12) + 1
    if (seed === 1) event = {}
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
    const restored = riders.reduce((n, { mind }) => n + mind.social.causes.length, 0)
    assert.equal(restored > 0, seed > 1)
    // Writes of a struck tree to the riders' graphs. One seen struck and then seen to bring its rider
    // down is written twice, to the same Strike.
    const strikes = field.stats.calls['mind.recordStrike']?.length ?? 0
    const work = { seed, turns, revisions, restored, strikes }
    if (i >= 12) assert.deepEqual(work, heats[i % 12].work)
    heats.push({ work, opened, end: mib(), ...inUse() })
  }
} finally {
  await world.free()
}
console.log(JSON.stringify({ heats, closed: inUse() }))
