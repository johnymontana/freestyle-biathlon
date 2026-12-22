// Tactics have one payoff per situation and, for a duel, per opponent (#203).
import { statement } from './index.js'

export const learningSchema = [
  statement(
    'mind.context',
    'CREATE CONSTRAINT context_key FOR (c:Context) REQUIRE c.key IS UNIQUE',
    'schema',
    null,
  ),
  statement(
    'mind.payoff',
    'CREATE CONSTRAINT payoff_key FOR (p:Payoff) REQUIRE p.key IS UNIQUE',
    'schema',
    null,
  ),
  statement('mind.scar', 'CREATE POINT INDEX scar_at FOR (s:Scar) ON (s.at)', 'schema', null),
]

// Update once at the end of the intent. n is the effective sample count after decay.
// Scar coordinates are metres down and across a run, never shared between runs.
export const report = statement(
  'mind.report',
  `MATCH (t:Tactic {name: $tactic})
   OPTIONAL MATCH (r:Rival {id: $target})
   MERGE (c:Context {key: $context})
   MERGE (p:Payoff {key: $key})
     ON CREATE SET p.n = 1, p.mean = $gain
     ON MATCH SET p.mean = (p.mean * p.n + $gain) / (p.n + 1.0), p.n = p.n + 1
   MERGE (p)-[:IN]->(c)
   MERGE (p)-[:OF]->(t)
   FOREACH (o IN CASE WHEN r IS NULL THEN [] ELSE [r] END | MERGE (p)-[:AGAINST]->(o))
   FOREACH (s IN $scars | CREATE (:Scar {tactic: $tactic, run: $run, at: point({x: s.d, y: s.x})}))`,
  'write',
  1,
)

// At most one record per tactic. Filtering by raw gain here could hide the
// best feasible move after accounting for scars and exploration.
export const ranking = statement(
  'mind.rank',
  `MATCH (c:Context {key: $context})<-[:IN]-(p:Payoff)-[:OF]->(t:Tactic)
   MATCH (p)-[:AGAINST]->(r:Rival) WHERE r.id = $target
   OPTIONAL MATCH (s:Scar)
   WHERE s.run = $run AND s.tactic = t.name AND point.distance(s.at, point({x: $d, y: $x})) < 30
   RETURN t.name AS tactic, p.n AS n, p.mean AS expected, count(s) AS scars,
          coalesce(p.past, false) AS past
   ORDER BY tactic`,
  'read',
  1,
)

// Until saved minds (#381), only the multi-heat simulation keeps a mind open.
export const decay = /* @__PURE__ */ statement(
  'mind.decay',
  'MATCH (p:Payoff) SET p.n = p.n * 0.9, p.past = true',
  'write',
  1,
)
