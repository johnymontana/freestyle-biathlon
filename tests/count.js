import { rows } from '../scripts/relate/engine.mjs'

// The first value of the first row of a count query. Lifts the statement timeout first, as
// engine.transaction does for src/relate/pack.js, so a cold count on a page-engine handle
// cannot fail with "query timed out".
export function count(db, text) {
  db.setStatementTimeout(0)
  return Object.values(rows(db, { name: 'count', text })[0])[0]
}

// The rows of a test query on a handle, with the statement timeout lifted as count() does.
export function read(db, text, params) {
  db.setStatementTimeout(0)
  return rows(db, { name: 'test', text }, params)
}

// A RelateDb whose every statement traps, as a failed wasm instance does.
export class TrappingDb {
  setStatementTimeout() {}
  begin() {}
  rollback() {}
  execute() {
    throw new WebAssembly.RuntimeError('unreachable')
  }
}
