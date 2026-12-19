import { rows } from '../scripts/relate/engine.mjs'

// The first value of the first row of a count query. Lifts the statement timeout first, as
// engine.transaction does for src/relate/pack.js, so a cold count on a page-engine handle
// cannot fail with "query timed out".
export function count(db, text) {
  db.setStatementTimeout(0)
  return Object.values(rows(db, { name: 'count', text })[0])[0]
}
