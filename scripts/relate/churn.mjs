// Minimal fixed-size reproduction for #31. Run every mode in a fresh process
// because WASM memory is a shared high-water mark and never shrinks.
import assert from 'node:assert/strict'
import { counts, inspect, replace, seed, update } from '../../src/relate/statements/churn.js'
import { loadEngine, rows, run, withDb } from './engine.mjs'

const mode = process.argv[2]
const query = new Map([
  ['read', inspect],
  ['update', update],
  ['replace', replace],
  ['rollback', replace],
]).get(mode)
if (!query) throw new Error('Usage: node scripts/relate/churn.mjs read|update|replace|rollback')
const { RelateDb, memory } = await loadEngine()
const mib = () => memory.buffer.byteLength / 1048576
const initialMiB = mib()
withDb(new RelateDb(), (db) => {
  run(db, seed)
  const seededMiB = mib()
  const samples = []
  let previous = 0
  for (const calls of [500, 2000, 5000]) {
    for (let i = previous + 1; i <= calls; i++) {
      if (mode === 'rollback') db.begin()
      try {
        run(db, query, { i })
      } finally {
        if (mode === 'rollback') db.rollback()
      }
    }
    previous = calls
    const growthMiB = mib() - seededMiB
    const [size] = rows(db, counts)
    assert.deepEqual(size, { nodes: 2, edges: 1 })
    assert.deepEqual(rows(db, inspect), [
      { t: mode === 'update' ? calls : 0, seq: mode === 'replace' ? calls : 0 },
    ])
    samples.push({ calls, ...size, growthMiB })
  }
  console.log(JSON.stringify({ mode, initialMiB, seededMiB, samples }))
})
