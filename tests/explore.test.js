import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { graphRows, mindReads, openGraph, packReads } from '../scripts/relate/explore-store.js'
import { makeCourse } from '../src/geo.js'
import { readCapture } from '../src/heat-capture.js'
import { courseLattice, LANES } from '../src/relate/lattice.js'
import { createMind, freeMind } from '../src/relate/mind.js'
import { inspection, rowLimit } from '../src/relate/statements/explore.js'
import { startHeat } from '../src/rivals/field.js'
import { grid } from './grid.js'

const { explain } = await import('../src/relate/engine.js')
const engine = await mindEngine({ timeoutMs: 5000 })

async function checkReads(handle, reads) {
  const results = new Map()
  for (const { statement, params: defaults } of reads) {
    // The explorer edits then parses JSON, which drops undefined suggestions.
    const params = JSON.parse(JSON.stringify(defaults))
    for (const [, key] of statement.text.matchAll(/\$(\w+)/g))
      assert.ok(Object.hasOwn(params, key), statement.name + ' $' + key)
    const query = inspection(statement.text)
    const plan = explain(handle, query.explain, params)
    assert.ok(plan.root, statement.name)
    const rows = await engine.call(handle, query.read, params)
    assert.ok(rows.length <= rowLimit, statement.name)
    results.set(statement.name, rows)
    if (statement.name === 'explore.links') {
      const { nodes, edges } = graphRows(rows)
      assert.ok(nodes.length && edges.length)
      for (const edge of edges) {
        assert.ok(nodes.some((n) => n.id === edge.from))
        assert.ok(nodes.some((n) => n.id === edge.to))
      }
    }
  }
  return results
}

test('explorer runs every mind read and plan with the rider’s shortcut suggestions', async () => {
  const course = makeCourse(grid, 'rising-wolf')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const heat = startHeat(course, 1, { seed: 4, lines })
  const rider = heat.riders[1]
  const mind = await createMind(engine, rider.persona, {
    lattice: courseLattice(course),
    lines,
    rivals: [heat.player],
    seed: 4,
    scouting: 1,
    map: true,
  })
  try {
    const results = await checkReads(mind.handle, mindReads(mind, heat, rider))
    assert.ok(results.get('mind.publishClaims').some((claim) => claim.lane >= LANES.length))
    assert.ok(results.get('mind.shortcut')[0].ice > 0)
  } finally {
    await freeMind(engine, mind)
  }
})

test('explorer rejects pack writes and still runs all named reads and plans', async () => {
  const bytes = gunzipSync(readFileSync(new URL('../src/assets/packs/rising-wolf.rl.gz', import.meta.url)))
  const handle = engine.openBundle(bytes)
  try {
    await assert.rejects(engine.call(handle, inspection('CREATE (n:Test) RETURN n').read), /read-only/i)
    const rows = await engine.call(handle, inspection('MATCH (c:Cell) RETURN c.id AS id LIMIT 1100;').read)
    assert.equal(rows.length, 1000)
    await checkReads(handle, packReads)
  } finally {
    await engine.free(handle)
  }
})

test('explorer loads a saved heat with a duel and runs every named read and plan', async () => {
  const log = readCapture({
    format: 1,
    course: { id: 'rising-wolf' },
    seed: 1,
    clock: 4,
    riders: [
      { id: 'a', name: 'Alex', player: true },
      { id: 'b', name: 'Bea' },
    ],
    events: ['a', 'b'].map((rider, seq) => ({
      rider,
      seq,
      passed: rider === 'a' ? 'b' : 'a',
      kind: 'overtake',
      t: seq + 1,
      d: 10,
      x: 0,
      score: 0,
      msg: 'Pass',
    })),
    splits: [],
    result: [],
  })
  const { handle, reads } = await openGraph(engine, null, { source: 'capture', log })
  try {
    await checkReads(handle, reads)
    const duel = reads.find(({ statement }) => statement.name === 'heatGraph.duels')
    assert.deepEqual(await engine.call(handle, duel.statement), [{ a: 'a', b: 'b', passes: 2 }])
  } finally {
    await engine.free(handle)
  }
})
