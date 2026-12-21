import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { graphRows, openGraph, packReads } from '../scripts/relate/explore-store.js'
import { readCapture } from '../src/heat-capture.js'
import { inspection, rowLimit } from '../src/relate/statements/explore.js'

const { explain } = await import('../src/relate/engine.js')
const engine = await mindEngine({ timeoutMs: 5000 })

async function checkReads(handle, reads) {
  for (const { statement, params } of reads) {
    const query = inspection(statement.text)
    const plan = explain(handle, query.explain, params)
    assert.ok(plan.root, statement.name)
    const rows = await engine.call(handle, query.read, params)
    assert.ok(rows.length <= rowLimit, statement.name)
    if (statement.name === 'explore.links') {
      const { nodes, edges } = graphRows(rows)
      assert.ok(nodes.length && edges.length)
      for (const edge of edges) {
        assert.ok(nodes.some((n) => n.id === edge.from))
        assert.ok(nodes.some((n) => n.id === edge.to))
      }
    }
  }
}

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
