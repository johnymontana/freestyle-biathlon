// The career copy is a projection, never a dump of a live rider graph (#381).
// In particular no turn, sighting, plan, intent, tip audience or Shadow model crosses heats.
import { statement } from './index.js'

export const feelings = statement(
  'memory.feelings',
  `MATCH (:Self)-[f:FEELS]->(r:Rival)
   RETURN r.id AS id, f.respect AS respect, f.grudge AS grudge, f.wins AS wins, f.losses AS losses
   ORDER BY id`,
  'read',
  5,
)
export const loadFeelings =
  !import.meta.env?.PROD &&
  statement(
    'memory.loadFeelings',
    `UNWIND $rows AS x MATCH (r:Rival)<-[f:FEELS]-(:Self) WHERE r.id = x.id
   SET f.respect = x.respect, f.grudge = x.grudge, f.wins = x.wins, f.losses = x.losses`,
    'write',
    20,
  )

// The key includes the opponent, even if that rider sits out the next race.
export const payoffs = statement(
  'memory.payoffs',
  'MATCH (p:Payoff) RETURN p.key AS key, p.n AS n, p.mean AS mean ORDER BY key',
  'read',
  5,
)
export const loadPayoffs = statement(
  'memory.loadPayoffs',
  `UNWIND $rows AS x MATCH (t:Tactic) WHERE t.name = x.tactic
   MERGE (c:Context {key: x.context})
   CREATE (c)<-[:IN]-(p:Payoff {key: x.key, n: x.n, mean: x.mean, past: true})-[:OF]->(t)
   WITH p, x MATCH (r:Rival) WHERE r.id = x.target
   CREATE (p)-[:AGAINST]->(r)`,
  'write',
  25,
)

export const scars = statement(
  'memory.scars',
  `MATCH (s:Scar) WHERE s.run = $run
   RETURN s.tactic AS tactic, s.at.x AS d, s.at.y AS x, coalesce(s.heat, $heat) AS heat
   ORDER BY id(s)`,
  'read',
  5,
)
export const loadScars = statement(
  'memory.loadScars',
  `UNWIND $rows AS x
   CREATE (:Scar {run: x.run, heat: x.heat, tactic: x.tactic, at: point({x: x.d, y: x.x})})`,
  'write',
  15,
)

// Scouting is generated anew. Keep only evidence acquired while racing, including
// explicit corrections to scouting. The canonical key encodes kind, run, station and lane.
export const beliefs = statement(
  'memory.beliefs',
  `MATCH (b:Belief)
   WHERE b.source <> 'scouted' OR b.doubt = true
   RETURN b.key AS key, b.conf AS conf, b.source AS source, coalesce(b.doubt, false) AS doubt,
          CASE WHEN b.source = 'told' THEN b.teller END AS teller
   ORDER BY b.t DESC, key`,
  'read',
  10,
)
const linkChange = `WITH b, x WHERE x.change IS NOT NULL
   CREATE (b)-[:WAS]->(v:Revision) SET v = x.change
   WITH v MATCH (r:Rival) WHERE r.id = v.rival
   CREATE (v)-[:BECAUSE]->(r)`

// The graph is empty at seed time. Each spot and belief occurs exactly once.
export const seedBeliefs = statement(
  'memory.seedBeliefs',
  `UNWIND $rows AS row
   CREATE (s:Spot {key: row.spot, run: row.run, station: row.station, lane: row.lane})
   WITH s, row UNWIND row.facts AS x
   CREATE (s)<-[:ABOUT]-(b:Belief {key: x.key, kind: x.kind, conf: x.conf, source: x.source,
      doubt: x.doubt, teller: x.teller, t: x.t})
   ${linkChange}`,
  'write',
  35,
)

// The standalone restore used by tools must also handle existing beliefs.
export const loadBeliefs =
  !import.meta.env?.PROD &&
  statement(
    'memory.loadBeliefs',
    `UNWIND $rows AS x
   MERGE (s:Spot {key: x.spot}) ON CREATE SET s.run = x.run, s.station = x.station, s.lane = x.lane
   MERGE (b:Belief {key: x.key}) ON CREATE SET b.kind = x.kind
   SET b.conf = x.conf, b.source = x.source, b.doubt = x.doubt, b.teller = x.teller, b.t = -1
   MERGE (b)-[:ABOUT]->(s)
   ${linkChange}`,
    'write',
    35,
  )

// An event sequence belongs to the old heat only. A teller has a permanent id.
// Do not recreate HEARD_FROM: fading between heats never counts as a failed tip.
export const revisions = statement(
  'memory.revisions',
  `MATCH (v:Revision) OPTIONAL MATCH (v)-[:BECAUSE]->(r:Rival)
   RETURN v.seq AS seq, v.belief AS belief, v.from AS from, v.conf AS conf,
          v.source AS source, v.cause AS cause, v.t AS t, coalesce(r.id, v.rival) AS rival
   ORDER BY seq`,
  'read',
  10,
)

// Each of these beliefs has no head yet. Relate can match the whole batch
// before creating any WAS edges. Collect each chain in sequence order,
// then link its newest member to the belief and each to its predecessor.
export const loadRevisions = statement(
  'memory.loadRevisions',
  `UNWIND $rows AS x
   MATCH (b:Belief) WHERE b.key = x.belief
   OPTIONAL MATCH (r:Rival) WHERE r.id = x.rival
   CREATE (v:Revision) SET v = x
   FOREACH (o IN CASE WHEN r IS NULL THEN [] ELSE [r] END | CREATE (v)-[:BECAUSE]->(o))
   WITH b, v ORDER BY v.seq
   WITH b, collect(v) AS chain
   WITH b, chain, last(chain) AS head
   CREATE (b)-[:WAS]->(head)
   WITH chain UNWIND range(1, size(chain) - 1) AS i
   WITH chain[i] AS newer, chain[i-1] AS older
   CREATE (newer)-[:BEFORE]->(older)`,
  'write',
  30,
)
