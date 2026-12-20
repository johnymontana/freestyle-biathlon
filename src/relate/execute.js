// Runs one statement on a RelateDb handle. Shared by the browser engine, the
// Node gateway and the bench, so it imports no Relate build.

export class RelateError extends Error {
  constructor(message, statement, detail) {
    super(message)
    this.name = 'RelateError'
    this.statement = statement
    this.detail = detail
  }
}

// `statement` is { name, text } from the catalog. Returns the envelope.
export function execute(db, statement, params) {
  const envelope = JSON.parse(db.execute(statement.text, params == null ? null : JSON.stringify(params)))
  if (envelope.error != null)
    throw new RelateError(`${statement.name}: ${envelope.error}`, statement, envelope)
  return envelope
}

// Runs fn(db) and frees `db` after it, whether fn returns or throws. When fn throws, the handle
// is still freed but a throw from free() is dropped, so the caller sees fn's error: after a wasm
// trap free() throws "attempted to take ownership of Rust value while it was borrowed", which
// would otherwise replace the trap (relatedb/relate#2209). Synchronous fn only.
export function withDb(db, fn) {
  let out
  try {
    out = fn(db)
  } catch (error) {
    try {
      db.free()
    } catch {
      // The first error is the one that matters.
    }
    throw error
  }
  db.free()
  if (typeof out?.then === 'function')
    throw new Error('withDb takes a synchronous fn: the handle is already freed')
  return out
}

// Splits `items` into [statement, { [key]: rows }] steps of at most `size` rows each
// (Infinity for one step), for chunked UNWIND loads.
export function batches(statement, key, items, size) {
  const steps = []
  for (let i = 0; i < items.length; i += size) steps.push([statement, { [key]: items.slice(i, i + size) }])
  return steps
}

// The one clock for timing Relate work.
export const now = () => performance.now()
