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
   FOREACH (s IN $scars | CREATE (:Scar {tactic: $tactic, run: $run, at: point({x: s.d, y: s.x})}))
   RETURN p.n AS n`,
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

// The ranking of learnedIntent in src/rivals/learn.js, made in the graph: one row, the tactic to
// race with the evidence for it. That is $rule when nothing beats it or the evidence is too thin
// (ready is false). A cancelled shove needs its own record and corroboration: an earlier heat,
// three samples or two that cost half a place each. Untried choices stay in with no samples.
// $roll is the turn's seeded draw, offset per choice, so a re-run ranks the same. p and scars stay
// nodes until the last step, so a caller can also be shown what the choice rests on.
export const choice = statement(
  'mind.choice',
  `UNWIND range(0, size($choices) - 1) AS i
   WITH i, $choices[i] AS tactic
   OPTIONAL MATCH (p:Payoff) WHERE p.key = $context + '|' + tactic + '|' + $target
   OPTIONAL MATCH (s:Scar)
   WHERE p IS NOT NULL AND s.run = $run AND s.tactic = tactic
     AND point.distance(s.at, point({x: $d, y: $x})) < 30
   WITH i, tactic, p, collect(s) AS scars
   WITH collect({i: i, tactic: tactic, p: p, n: coalesce(p.n, 0), mean: coalesce(p.mean, 0), scars: scars}) AS options
   WITH options, reduce(n = 0.0, o IN options | n + o.n) AS seen,
        head([o IN options WHERE o.tactic = $rule | o.p]) AS usual
   WITH options, coalesce(usual.past, false) AS past,
        CASE WHEN $rule <> 'shove' THEN seen >= 1
             ELSE seen >= 1.5 AND usual IS NOT NULL AND (coalesce(usual.past, false)
                  OR usual.n >= 3 OR (usual.n >= 2 AND usual.mean <= -0.5)) END AS ready
   UNWIND options AS o
   WITH o, past, ready WHERE ready OR o.tactic = $rule
   WITH o, past, ready,
        o.mean + CASE WHEN o.tactic = $rule THEN 0.1 / (o.n + 1) ELSE 0 END
        + 0.2 * $risk * (1 / sqrt(o.n + 0.25) + ((($roll + o.i / toFloat(size($choices))) % 1) - 0.5))
        - 0.5 * size(o.scars) AS score
   RETURN o.tactic AS tactic, o.n AS n, o.mean AS expected, size(o.scars) AS scars, score, past, ready
   ORDER BY score DESC, o.tactic = $rule DESC, o.i LIMIT 1`,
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
