// Development explorer only (#382). These never run on a game handle.
import { statement } from './index.js'

export const sample = statement('explore.links', 'MATCH (a)-[r]->(b) RETURN a, r, b LIMIT 24', 'read', null)

export const tip = statement(
  'explore.tip',
  `MATCH (c:Claim)
   OPTIONAL MATCH (c)-[:HEARD_FROM]->(o:Claim)
   RETURN c.key AS key, c.spot AS spot, o.key IS NOT NULL AS told
   ORDER BY told DESC, key LIMIT 1`,
  'read',
  null,
)

export const belief = statement(
  'explore.belief',
  `MATCH (b:Belief)-[:WAS]->(r:Revision)
   RETURN b.key AS key ORDER BY r.t DESC, key LIMIT 1`,
  'read',
  null,
)

// #23 rule 3 exception: the dev page can supply the text. The outer LIMIT
// applies even to statements that already have their own ORDER BY or LIMIT.
export const rowLimit = 1000
export function inspection(text) {
  const body = text.trim().replace(/;$/, '')
  const query = `CALL () {\n${body}\n} RETURN * LIMIT ${rowLimit}`
  return {
    read: statement('explore.query', query, 'read', null),
    explain: statement('explore.plan', 'EXPLAIN ' + query, 'read', null),
  }
}
