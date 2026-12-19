// A rider's mind (#58): one small relate per AI rider. It refers to places by the lattice
// cell key from #45 and never holds :Cell nodes, so no query in it reaches course ground truth.
// Later issues add labels (Tactic #201; Context, Payoff and Scar #203) beside these, not in place of them.
import { statement } from './index.js'

export const spotKey = statement(
  'mind.spotKey',
  'CREATE CONSTRAINT spot_key FOR (s:Spot) REQUIRE s.key IS UNIQUE',
  'schema',
  null,
)
export const beliefKey = statement(
  'mind.beliefKey',
  'CREATE CONSTRAINT belief_key FOR (b:Belief) REQUIRE b.key IS UNIQUE',
  'schema',
  null,
)
export const spotStation = statement(
  'mind.spotStation',
  'CREATE INDEX spot_station FOR (s:Spot) ON (s.station)',
  'schema',
  null,
)
export const stepStation = statement(
  'mind.stepStation',
  'CREATE INDEX step_station FOR (s:Step) ON (s.station)',
  'schema',
  null,
)
export const stepI = statement('mind.stepI', 'CREATE INDEX step_i FOR (s:Step) ON (s.i)', 'schema', null)
export const rivalId = statement(
  'mind.rivalId',
  'CREATE INDEX rival_id FOR (r:Rival) ON (r.id)',
  'schema',
  null,
)

export const schema = [spotKey, beliefKey, spotStation, stepStation, stepI, rivalId]

// The persona: each trait from 0 to 1.
export const createSelf = statement(
  'mind.createSelf',
  `CREATE (:Self {id: $id, name: $name, skill: $skill, risk: $risk, aggression: $aggression,
     accuracy: $accuracy, flair: $flair})`,
  'write',
  null,
)

// $rivals: [{id, name, respect, grudge}].
export const loadRivals = statement(
  'mind.loadRivals',
  `MATCH (s:Self) UNWIND $rivals AS r
   CREATE (s)-[:FEELS {respect: r.respect, grudge: r.grudge, wins: 0, losses: 0}]->(:Rival {id: r.id, name: r.name})`,
  'write',
  null,
)

// $beliefs: [{key, spot, run, station, lane, kind, conf, t, source}]. A spot may carry several kinds.
export const loadBeliefs = statement(
  'mind.loadBeliefs',
  `UNWIND $beliefs AS b
   MERGE (s:Spot {key: b.spot}) ON CREATE SET s.run = b.run, s.station = b.station, s.lane = b.lane
   MERGE (bl:Belief {key: b.key}) ON CREATE SET bl.kind = b.kind, bl.conf = b.conf, bl.t = b.t, bl.source = b.source
   MERGE (bl)-[:ABOUT]->(s)`,
  'write',
  2,
)

// $steps: [{i, station, lane, action}], one per station of the rider's baked line.
export const loadSteps = statement(
  'mind.loadSteps',
  'UNWIND $steps AS st CREATE (:Step {i: st.i, station: st.station, lane: st.lane, action: st.action})',
  'write',
  null,
)

// $n: the number of steps. The predicates stay in WHERE (relatedb/relate#2165).
export const linkSteps = statement(
  'mind.linkSteps',
  `UNWIND range(0, $n - 2) AS i
   MATCH (a:Step) WHERE a.i = i
   MATCH (b:Step) WHERE b.i = i + 1
   CREATE (a)-[:THEN]->(b)`,
  'write',
  null,
)

// The one-call decision: beliefs about the next eight stations of $run, the next five plan
// steps from $s, and feelings about the riders in $near. Each part is a map so later
// issues can add keys, and new parts are new columns.
export const decide = statement(
  'mind.decide',
  `MATCH (me:Self)
   RETURN
     COLLECT { MATCH (s:Spot)<-[:ABOUT]-(b:Belief)
               WHERE s.station >= $s AND s.station < $s + 8 AND s.run = $run
               RETURN {st: s.station, lane: s.lane, kind: b.kind, conf: b.conf} } AS beliefs,
     COLLECT { MATCH (a:Step {station: $s})-[:THEN*0..4]->(n:Step)
               RETURN {i: n.i, st: n.station, lane: n.lane, action: n.action} } AS steps,
     COLLECT { MATCH (me)-[f:FEELS]->(r:Rival) WHERE r.id IN $near
               RETURN {id: r.id, grudge: f.grudge, respect: f.respect} } AS feelings`,
  'read',
  2,
)

// A new belief, or a seen one again: confidence moves halfway to the new reading.
export const observe = statement(
  'mind.observe',
  `MERGE (s:Spot {key: $spot}) ON CREATE SET s.run = $run, s.station = $st, s.lane = $lane
   MERGE (b:Belief {key: $key}) ON CREATE SET b.kind = $kind, b.conf = $conf, b.t = $t, b.source = $source
     ON MATCH SET b.conf = (b.conf + $conf) / 2, b.t = $t
   MERGE (b)-[:ABOUT]->(s)`,
  'write',
  1,
)

// $id: the rival; $d: how much the grudge grows.
export const resent = statement(
  'mind.resent',
  `MATCH (:Self)-[f:FEELS]->(r:Rival {id: $id})
   SET f.grudge = f.grudge + $d, f.losses = f.losses + 1`,
  'write',
  0.5,
)
