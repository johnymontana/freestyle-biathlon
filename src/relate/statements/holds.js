// The trees on the piste a rider knows somebody struck, and how it came to know each. A Trunk is a
// struck place, a Strike one event of the heat that taught it, and LEARNED how this rider found out.
// Only a strike the rider perceived is ever written: no statement here lists the course's trees.
import { statement } from './index.js'

export const trunkKey = statement(
  'mind.trunkKey',
  'CREATE CONSTRAINT trunk_key FOR (p:Trunk) REQUIRE p.key IS UNIQUE',
  'schema',
  null,
)
export const strikeSeq = statement(
  'mind.strikeSeq',
  'CREATE INDEX strike_seq FOR (s:Strike) ON (s.seq)',
  'schema',
  null,
)

// One strike, inside the turn's record (../record.js), which alone may send it.
// $heat, $seq: the tree event. $run, $line, $d, $x: where it left the rider standing. $key, $spot,
// $station, $lane: the names of that place, should it be new. $along, $across: strikes nearer to
// each other than this are at one trunk. $how, $sure, $now: how this rider knows, the rank of that
// (0 the surest) and when it learned it. $mine, $rider, $t, $fall: whether it was the rider's own,
// or whose, when, and the event of the fall. A mark in the bark tells none of these: false and
// nulls. They are added if the rider sees the strike as well.
// One call per strike: two new strikes at one trunk in one UNWIND could each miss the other. That
// also keeps every step at one row, which the MERGE on coalesce(known, $key) relies on: an inline
// map that reads a row variable can match wrongly over many rows (relatedb/relate#2165).
// tests/timing/record.test.js reads the budget: what a call may take at the median on a machine like the one
// it was set on, and twice that before the test fails.
export const recordStrike = statement(
  'mind.recordStrike',
  `MATCH (me:Self)
   OPTIONAL MATCH (:Strike {heat: $heat, seq: $seq})-[:AT]->(at:Trunk)
   OPTIONAL MATCH (near:Trunk)
   WHERE near.run = $run AND near.line = $line
     AND abs(near.d - $d) < $along AND abs(near.x - $x) < $across
   WITH me, at, near
   ORDER BY (near.d - $d) * (near.d - $d) + (near.x - $x) * (near.x - $x), near.key
   WITH me, at.key AS held, head(collect(near.key)) AS nearest
   WITH me, coalesce(held, nearest) AS known
   MERGE (p:Trunk {key: coalesce(known, $key)})
     ON CREATE SET p.run = $run, p.line = $line, p.d = $d, p.x = $x
   FOREACH (_ IN CASE WHEN known IS NULL THEN [1] ELSE [] END |
     MERGE (spot:Spot {key: $spot})
       ON CREATE SET spot.run = $run, spot.station = $station, spot.lane = $lane
     MERGE (p)-[:ON]->(spot))
   MERGE (s:Strike {heat: $heat, seq: $seq})
   SET s.t = coalesce(s.t, $t), s.fall = coalesce(s.fall, $fall)
   MERGE (s)-[:AT]->(p)
   MERGE (me)-[k:LEARNED]->(s)
     ON CREATE SET k.how = $how, k.sure = $sure, k.t = $now
     ON MATCH SET k.how = CASE WHEN $sure < k.sure THEN $how ELSE k.how END,
                  k.sure = CASE WHEN $sure < k.sure THEN $sure ELSE k.sure END
   WITH me, p, s
   OPTIONAL MATCH (r:Rival) WHERE r.id = $rider
   FOREACH (_ IN CASE WHEN $mine THEN [1] ELSE [] END | MERGE (s)-[:BY]->(me))
   FOREACH (o IN CASE WHEN r IS NULL THEN [] ELSE [r] END | MERGE (s)-[:BY]->(o))
   RETURN s.seq AS seq, p.d AS d`,
  'write',
  4,
)

// mind.turn and one column more, so a turn still sends one read: the trunks beyond $d and no
// further than $to on the rider's run and $line. Each is a place to go round with its reason from
// the same walk: the surest way the rider knows it, then the earliest strike. rider and t are null
// where all it has seen is a mark. The first three columns must stay those of mind.turn. The budget is
// read as that of mind.recordStrike is.
export const turnAhead = statement(
  'mind.turnAhead',
  `MATCH (me:Self)
   RETURN
     COLLECT { MATCH (b:Belief) WHERE b.st IN $window AND b.run IN $runs
               RETURN b {.st, .lane, .kind, .conf} } AS beliefs,
     me.lineLanes[$s..$end] AS lanes,
     COLLECT { MATCH (me)-[f:FEELS]->(r) WHERE r.id IN $near
               RETURN f {id: r.id, .grudge, .respect, .mate} } AS feelings,
     COLLECT { MATCH (me)-[k:LEARNED]->(s:Strike)-[:AT]->(p:Trunk)
               WHERE p.run IN $runs AND p.line = $line AND p.d > $d AND p.d <= $to
               OPTIONAL MATCH (s)-[:BY]->(who)
               WITH p, k, s, who ORDER BY k.sure, s.heat, s.seq
               WITH p, head(collect({how: k.how, rider: who.id, t: s.t, seq: s.seq, heat: s.heat, trunk: p.key})) AS why
               RETURN {d: p.d, x: p.x, why: why} } AS trunks`,
  'read',
  2,
)

export const holdsSchema = [trunkKey, strikeSeq]
