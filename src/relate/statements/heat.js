// The heat event graph (#64): one small relate per heat, written from heat.events and
// heat.splits by src/relate/heat-graph.js. Rider <-BY- Event -NEXT-> Event, one LAST per
// rider, Event -PASSED-> Rider for overtakes, and Split -OF-> Rider.
// Not the simulated-heats store in heats.js, which loads whole heats files for balancing.
import { statement } from './index.js'

export const riderId = statement(
  'heat.riderId',
  'CREATE CONSTRAINT rider_id FOR (r:Rider) REQUIRE r.id IS UNIQUE',
  'schema',
  null,
)
export const eventT = statement('heat.eventT', 'CREATE INDEX event_t FOR (e:Event) ON (e.t)', 'schema', null)
export const eventKind = statement(
  'heat.eventKind',
  'CREATE INDEX event_kind FOR (e:Event) ON (e.kind)',
  'schema',
  null,
)
export const eventSeq = statement(
  'heat.eventSeq',
  'CREATE INDEX event_seq FOR (e:Event) ON (e.seq)',
  'schema',
  null,
)
export const splitMark = statement(
  'heat.splitMark',
  'CREATE INDEX split_mark FOR (s:Split) ON (s.mark)',
  'schema',
  null,
)

// A split's key is rider + '@' + mark, so a later rank finds it by one seek.
export const splitKey = statement(
  'heat.splitKey',
  'CREATE CONSTRAINT split_key FOR (s:Split) REQUIRE s.key IS UNIQUE',
  'schema',
  null,
)

export const schema = [riderId, eventT, eventKind, eventSeq, splitMark, splitKey]

// $riders: [{id, name, player}].
export const loadRiders = statement(
  'heat.loadRiders',
  'UNWIND $riders AS r CREATE (:Rider {id: r.id, name: r.name, player: r.player})',
  'write',
  null,
)

// One event: append it to its rider's chain and move the LAST pointer. `seq` is the heat's.
export const insertEvent = statement(
  'heat.insertEvent',
  `MATCH (r:Rider {id: $rider})
   OPTIONAL MATCH (r)-[l:LAST]->(p:Event)
   CREATE (e:Event {seq: $seq, t: $t, d: $d, x: $x, kind: $kind, msg: $msg, score: $score})-[:BY]->(r),
          (r)-[:LAST]->(e)
   FOREACH (x IN CASE WHEN p IS NULL THEN [] ELSE [p] END | CREATE (x)-[:NEXT]->(e))
   DELETE l`,
  'write',
  1.5,
)

// An overtake's passed rider, after insertEvent.
export const linkPassed = statement(
  'heat.linkPassed',
  'MATCH (e:Event {seq: $seq}), (b:Rider {id: $passed}) CREATE (e)-[:PASSED]->(b)',
  'write',
  1,
)

// $splits: [{key, rider, mark, d, t, pos}]. pos is null until every rider has reached the mark.
// The predicate stays in WHERE (relatedb/relate#2165).
export const loadSplits = statement(
  'heat.loadSplits',
  `UNWIND $splits AS s MATCH (r:Rider) WHERE r.id = s.rider
   CREATE (:Split {key: s.key, mark: s.mark, d: s.d, t: s.t, pos: s.pos})-[:OF]->(r)`,
  'write',
  10,
)

// $ranked: [{key, pos}] for splits written before their mark was ranked.
export const rankSplits = statement(
  'heat.rankSplits',
  `UNWIND $ranked AS s
   MATCH (x:Split) WHERE x.key = s.key
   SET x.pos = s.pos`,
  'write',
  15,
)

// Reads. Riders are returned by id; callers name them from the heat.

// The order at one split mark, by arrival time then distance. $mark: metres from the start.
export const standingsAtMark = statement(
  'heat.standingsAtMark',
  `MATCH (s:Split)-[:OF]->(r:Rider) WHERE s.mark = $mark
   RETURN r.id AS rider, s.pos AS pos, s.t AS t ORDER BY t, s.d DESC, rider`,
  'read',
  1,
)

// Each rider's latest split, and its gap to the first rider through that mark.
export const liveGaps = statement(
  'heat.liveGaps',
  `MATCH (r:Rider)<-[:OF]-(s:Split)
   WITH r, max(s.mark) AS mark
   MATCH (r)<-[:OF]-(s:Split) WHERE s.mark = mark
   MATCH (f:Split) WHERE f.mark = mark
   WITH r, s, min(f.t) AS lead
   RETURN r.id AS rider, s.mark AS mark, s.t AS t, s.t - lead AS gap ORDER BY mark DESC, t, rider`,
  'read',
  2,
)

// Pass counts by ordered pair, top five.
export const whoPassedWhom = statement(
  'heat.whoPassedWhom',
  `MATCH (a:Rider)<-[:BY]-(e:Event)-[:PASSED]->(b:Rider) WHERE e.kind = 'overtake'
   RETURN a.id AS rider, b.id AS passed, count(*) AS passes ORDER BY passes DESC, rider, passed LIMIT 5`,
  'read',
  1,
)

// Pairs that have each passed the other, listed once, top three.
export const duels = statement(
  'heat.duels',
  `MATCH (a:Rider)<-[:BY]-(e1:Event {kind: 'overtake'})-[:PASSED]->(b:Rider),
         (b)<-[:BY]-(e2:Event {kind: 'overtake'})-[:PASSED]->(a)
   WHERE a.id < b.id
   WITH a, b, count(DISTINCT e1) + count(DISTINCT e2) AS passes
   WHERE passes >= 2
   RETURN a.id AS a, b.id AS b, passes ORDER BY passes DESC, a, b LIMIT 3`,
  'read',
  1,
)

// A timed landing ('lock') followed, within the rider's next four events, by a pass inside 8 s.
export const stompThenPass = statement(
  'heat.stompThenPass',
  `MATCH (e1:Event {kind: 'lock'})-[:NEXT*1..4]->(e2:Event {kind: 'overtake'})-[:BY]->(r:Rider)
   WHERE e2.t - e1.t < 8
   RETURN r.id AS rider, e1.t AS stompAt, e2.t AS passAt ORDER BY passAt, stompAt, rider LIMIT 5`,
  'read',
  1,
)

// Events in the two seconds up to $t, counted by kind.
export const recent = statement(
  'heat.recent',
  `MATCH (e:Event) WHERE e.t > $t - 2 AND e.t <= $t
   RETURN e.kind AS kind, count(*) AS n ORDER BY n DESC, kind`,
  'read',
  1,
)

// One rider's events in order. $rider: the rider id.
export const timeline = statement(
  'heat.timeline',
  `MATCH (e:Event)-[:BY]->(r:Rider) WHERE r.id = $rider
   RETURN e.seq AS seq, e.t AS t, e.kind AS kind, e.msg AS msg ORDER BY seq`,
  'read',
  1,
)

// The read statements ask() runs, by name. #65 and #66 add stories and results here.
export const reads = Object.freeze({
  standingsAtMark,
  liveGaps,
  whoPassedWhom,
  duels,
  stompThenPass,
  recent,
  timeline,
})
