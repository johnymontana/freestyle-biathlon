// The only Node module that imports @relate/relate-wasm. Scripts and tests run Cypher through it.
// It also owns the native relate CLI path (cliVersion, cliQuery, cliClone), re-exported from cli.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { RelateError, batches, execute, withDb } from '../../src/relate/execute.js'
import { sample, sampleStats } from './measure.mjs'

export { RelateError, batches, withDb }
export { cliClone, cliQuery, cliVersion } from './cli.mjs'
export { isWasmTrap } from '@relate/relate-wasm/trap.js'

const require = createRequire(import.meta.url)

let loading

// Loads the WebAssembly build once per process.
export function loadEngine() {
  loading ??= (async () => {
    const mod = await import('@relate/relate-wasm')
    const bytes = readFileSync(require.resolve('@relate/relate-wasm/relate_bg.wasm'))
    const { memory } = await mod.default({ module_or_path: bytes })
    return { RelateDb: mod.RelateDb, memory }
  })()
  return loading
}

// Runs one statement. `statement` is { name, text } from the catalog.
export function run(db, statement, params) {
  return execute(db, statement, params)
}

export function rows(db, statement, params) {
  return run(db, statement, params).rows
}

// A new RelateDb with `steps`, [statement, params] pairs, run in order. When a step throws,
// the handle is freed and that step's error rethrown, even if free() throws too, so a caller
// gets a complete graph or the first error.
export function buildDb(engine, steps) {
  const db = new engine.RelateDb()
  try {
    for (const [statement, params] of steps) run(db, statement, params)
    return db
  } catch (error) {
    try {
      db.free()
    } catch {
      // After a wasm trap free() throws too (relatedb/relate#2209); keep the first error.
    }
    throw error
  }
}

// Runs several statements in order and returns their envelopes.
export function script(db, statements, params) {
  return statements.map((statement) => run(db, statement, params))
}

// Median of `n` timed calls after `warm` warm-ups, in ms.
export function measure(fn, n = 200, warm = 20) {
  return sampleStats(sample(fn, n, warm)).median
}

// Fails a test when the median of `samples` calls, after `warmup` uncounted ones, exceeds
// budgetMs * factor. The factor defaults to RELATE_BUDGET_FACTOR or 6, for slow CI machines.
export function assertBudget(
  name,
  fn,
  budgetMs,
  { factor = Number(process.env.RELATE_BUDGET_FACTOR ?? 6), samples = 200, warmup = 20 } = {},
) {
  const median = measure(fn, samples, warmup)
  assert.ok(
    median <= budgetMs * factor,
    `${name}: median ${median.toFixed(3)} ms exceeds ${budgetMs} ms x ${factor}`,
  )
  return median
}
