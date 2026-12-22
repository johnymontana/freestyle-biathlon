// A fixed-size store for the #31 reproduction. No race or course data.
import { statement } from './index.js'

export const seed = statement(
  'churn.seed',
  'CREATE (:Belief {t: 0})-[:WAS]->(:Revision {seq: 0})',
  'write',
  null,
)

export const inspect = statement(
  'churn.inspect',
  'MATCH (b:Belief)-[:WAS]->(r:Revision) RETURN b.t AS t, r.seq AS seq',
  'read',
  null,
)

export const update = statement('churn.update', 'MATCH (b:Belief) SET b.t = $i', 'write', null)

export const replace = statement(
  'churn.replace',
  `MATCH (b:Belief)-[:WAS]->(r:Revision)
   DETACH DELETE r
   CREATE (b)-[:WAS]->(:Revision {seq: $i})`,
  'write',
  null,
)

export const counts = statement(
  'churn.counts',
  `MATCH (n) WITH count(n) AS nodes
   MATCH ()-[e]->() RETURN nodes, count(e) AS edges`,
  'read',
  null,
)
