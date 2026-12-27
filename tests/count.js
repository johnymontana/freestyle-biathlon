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

// Who has a claim on a spot of a paddock, each with a rider they told of it: [id, told], where told may be null.
const holding = {
  name: 'test.holders',
  text: `MATCH (r:Rider)-[:CLAIMS]->(c:Claim {spot: $spot})
         OPTIONAL MATCH (c)-[:SHARED_WITH]->(l:Rider)
         RETURN r.id AS id, l.id AS told ORDER BY id, told`,
  kind: 'read',
  budgetMs: 5,
}
export async function holders(engine, paddock, spot) {
  return (await engine.call(paddock.handle, holding, { spot })).map(({ id, told }) => [id, told])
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
