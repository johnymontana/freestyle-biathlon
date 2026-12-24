// What the comparison reads of a rider's graph once a heat is over. Node tooling only:
// scripts/relate/mind-measures.mjs runs this, and no part of the game imports it.
import { statement } from './index.js'

// Every strike the rider learned of, with its trunk, how it knew and when. No limit, so that a graph with
// more in it than any so far is still counted whole.
export const learnedStrikes = statement(
  'measures.learnedStrikes',
  `MATCH (:Self)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk)
   RETURN p.key AS trunk, p.d AS d, p.x AS x, s.seq AS seq, k.how AS how, k.t AS t
   ORDER BY p.d, p.x, p.key, s.seq`,
  'read',
  null,
)
