// A belief stays the head. A revision remembers the value it replaced,
// even when several intervening sightings were too small to record (#380).
import { statement } from './index.js'

export const historySchema = [
  statement('mind.revisionSeq', 'CREATE INDEX revision_seq FOR (r:Revision) ON (r.seq)', 'schema', null),
  statement('mind.revisionT', 'CREATE INDEX revision_t FOR (r:Revision) ON (r.t)', 'schema', null),
]

const capBelief = 'CALL (rev) { MATCH (rev)-[:BEFORE*8]->(tail:Revision) DETACH DELETE tail }'
const capMind = 'CALL () { MATCH (old:Revision) WITH old ORDER BY old.seq DESC SKIP 400 DETACH DELETE old }'

// One call only on a material change. WAS reaches the latest revision. Along
// each BEFORE chain the oldest revision is the tail, so both caps prune tails.
const append = (match, fields) => `${match}
   OPTIONAL MATCH (b)-[w:WAS]->(prev:Revision)
   DELETE w
   CREATE (b)-[:WAS]->(rev:Revision {t: $t, cause: $cause, ${fields}})
   FOREACH (p IN CASE WHEN prev IS NULL THEN [] ELSE [prev] END | CREATE (rev)-[:BEFORE]->(p))
   WITH rev`
const single = append(
  'MATCH (b:Belief {key: $key})',
  'seq: $seq, belief: $key, from: $from, conf: $conf, source: $source, event: $event',
)
const local = append(
  'UNWIND $changes AS c MATCH (b:Belief) WHERE b.key = c.key',
  'seq: c.seq, belief: c.key, from: c.from, conf: c.conf, source: c.source',
)

const teller = 'CALL (rev) { MATCH (r:Rival) WHERE r.id = $rival CREATE (rev)-[:BECAUSE]->(r) }'
const witness = 'CALL (rev) { MATCH (s:Seen) WHERE s.seq = $event CREATE (rev)-[:BECAUSE]->(s) }'
const revision = (name, ...clauses) =>
  statement(name, [...clauses, 'RETURN rev.seq AS seq'].join('\n   '), 'write', 7)

// Avoid looking up an absent cause. Until the 401st change, the entire
// mind fits, but a single belief can already need its oldest revision removed.
export const reviseLocal = revision('mind.reviseLocal', local, capBelief)
export const reviseTold = revision('mind.reviseTold', single, teller, capBelief)
export const reviseSeen = revision('mind.reviseSeen', single, witness, capBelief)
export const revise = revision('mind.revise', single, teller, witness, capBelief, 'WITH rev', capMind)

export const beliefHistory = /* @__PURE__ */ statement(
  'mind.beliefHistory',
  `MATCH (:Belief {key: $key})-[:WAS]->(:Revision)-[:BEFORE*0..7]->(r:Revision)
   OPTIONAL MATCH (r)-[:BECAUSE]->(who:Rival)
   RETURN r.seq AS seq, r.from AS from, r.conf AS conf, r.t AS t, r.source AS source,
          coalesce(who.id, r.rival) AS rival, r.cause AS cause, r.event AS event ORDER BY seq`,
  'read',
  1,
)

export const changedMind = /* @__PURE__ */ statement(
  'mind.changedMind',
  `MATCH (r:Revision)
   WHERE r.t >= $since AND (r.from > 0.5) <> (r.conf > 0.5)
   RETURN r.belief AS belief, r.seq AS seq, r.from AS from, r.conf AS conf,
          r.cause AS cause, r.t AS t ORDER BY seq`,
  'read',
  1,
)

// An absent hazard is evidence only at a cell the rider has reached.
// Keep the original source so failed tips can still be attributed (#60).
export const absent = statement(
  'mind.absent',
  `MATCH (b:Belief {key: $key})
   WITH b, b.conf AS prior WHERE prior > 0.1
   SET b.conf = 0.1, b.t = $t, b.doubt = true
   RETURN b.key AS key, prior AS from, b.conf AS conf, b.source AS source`,
  'write',
  1,
)

// All claims are new beliefs and the caller's sequence has not reached the
// cap. There cannot be an earlier revision to unlink or a tail to trim.
export const firstTips = statement(
  'mind.firstTips',
  `MATCH (who:Rival {id: $rival})
   UNWIND $changes AS c
   MATCH (b:Belief) WHERE b.key = c.key
   CREATE (b)-[:WAS]->(:Revision {seq: c.seq, belief: c.key, from: 0,
     conf: c.conf, t: $t, source: 'told', cause: 'told'})-[:BECAUSE]->(who)
   RETURN count(*) AS added`,
  'write',
  4,
)

// A pair shares the same teller and timestamp. Trim the whole mind once.
export const reviseTips = statement(
  'mind.reviseTips',
  `MATCH (who:Rival {id: $rival})
   UNWIND $changes AS c
   MATCH (b:Belief) WHERE b.key = c.key
   OPTIONAL MATCH (b)-[w:WAS]->(prev:Revision)
   DELETE w
   CREATE (b)-[:WAS]->(rev:Revision {seq: c.seq, belief: c.key, from: c.from,
     conf: c.conf, t: $t, source: 'told', cause: c.cause})-[:BECAUSE]->(who)
   FOREACH (p IN CASE WHEN prev IS NULL THEN [] ELSE [prev] END | CREATE (rev)-[:BEFORE]->(p))
   WITH rev
   ${capBelief}
   WITH count(*) AS added
   ${capMind}
   RETURN added`,
  'write',
  4,
)
