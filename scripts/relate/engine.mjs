// The only Node module that imports @relate/relate-wasm. Scripts and tests run Cypher through it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

export class RelateError extends Error {
  constructor(message, statement, detail) {
    super(message)
    this.name = 'RelateError'
    this.statement = statement
    this.detail = detail
  }
}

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

const encode = (params) => (params == null ? null : JSON.stringify(params))

function parse(statement, json) {
  const envelope = JSON.parse(json)
  if (envelope.error) throw new RelateError(envelope.error, statement, envelope)
  return envelope
}

// Runs one statement. `statement` is { name, text } from the catalog.
export function run(db, statement, params) {
  return parse(statement, db.execute(statement.text, encode(params)))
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
  times.sort((a, b) => a - b)
  return times[Math.floor(n / 2)]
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
