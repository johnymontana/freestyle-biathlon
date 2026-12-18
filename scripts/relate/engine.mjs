// The only Node module that imports @relate/relate-wasm. Scripts and tests run Cypher through it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { RelateError, execute, sampleStats } from '../../src/relate/execute.js'

export { RelateError }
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

// Runs several statements in order and returns their envelopes.
export function script(db, statements, params) {
  return statements.map((statement) => run(db, statement, params))
}

// Median of `n` timed calls after `warm` warm-ups, in ms.
export function measure(fn, n = 200, warm = 20) {
  for (let i = 0; i < warm; i++) fn()
  const times = []
  for (let i = 0; i < n; i++) {
    const start = performance.now()
    fn()
    times.push(performance.now() - start)
  }
  return sampleStats(times).median
}

// Fails a test when the median exceeds budgetMs * factor.
export function assertBudget(name, fn, budgetMs, factor = Number(process.env.RELATE_BUDGET_FACTOR ?? 6)) {
  const median = measure(fn)
  assert.ok(
    median <= budgetMs * factor,
    `${name}: median ${median.toFixed(3)} ms exceeds ${budgetMs} ms x ${factor}`,
  )
  return median
}
