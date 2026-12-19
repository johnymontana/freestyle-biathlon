// The heat event graph (#64): one small relate per heat, written from heat.events and
// heat.splits by src/relate/heat-graph.js. Rider <-BY- Event -NEXT-> Event, one LAST per
// rider, Event -PASSED-> Rider for overtakes, and Split -OF-> Rider.
import { statement } from './index.js'

export const riderId = statement(
  'heatGraph.riderId',
  'CREATE CONSTRAINT rider_id FOR (r:Rider) REQUIRE r.id IS UNIQUE',
  'schema',
  null,
)
export const eventT = statement(
  'heatGraph.eventT',
  'CREATE INDEX event_t FOR (e:Event) ON (e.t)',
  'schema',
  null,
)
export const eventKind = statement(
  'heatGraph.eventKind',
  'CREATE INDEX event_kind FOR (e:Event) ON (e.kind)',
  'schema',
  null,
)
export const eventSeq = statement(
  'heatGraph.eventSeq',
  'CREATE INDEX event_seq FOR (e:Event) ON (e.seq)',
  'schema',
  null,
)
export const splitMark = statement(
  'heatGraph.splitMark',
  'CREATE INDEX split_mark FOR (s:Split) ON (s.mark)',
  'schema',
  null,
)

export const schema = [riderId, eventT, eventKind, eventSeq, splitMark]

// $riders: [{id, name, player}].
export const loadRiders = statement(
  'heatGraph.loadRiders',
  'UNWIND $riders AS r CREATE (:Rider {id: r.id, name: r.name, player: r.player})',
  'write',
  null,
)

// One event: append it to its rider's chain and move the LAST pointer. `seq` is the heat's.
export const insertEvent = statement(
  'heatGraph.insertEvent',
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
  'heatGraph.linkPassed',
  'MATCH (e:Event {seq: $seq}), (b:Rider {id: $passed}) CREATE (e)-[:PASSED]->(b)',
  'write',
  1,
)

// $splits: [{rider, mark, d, t}]. A split's place is derived when read, so it is written once.
// The predicate stays in WHERE (relatedb/relate#2165).
export const loadSplits = statement(
  'heatGraph.loadSplits',
  `UNWIND $splits AS s MATCH (r:Rider) WHERE r.id = s.rider
   CREATE (:Split {mark: s.mark, d: s.d, t: s.t})-[:OF]->(r)`,
  'write',
  10,
)

// Reads. Riders are returned by id; callers name them from the heat.

// The order at one split mark so far, by arrival time then distance, with each rider's place.
// Once every rider has passed the mark it matches the pos the heat gives. $mark: metres from the start.
export const standingsAtMark = statement(
  'heatGraph.standingsAtMark',
  `MATCH (s:Split)-[:OF]->(r:Rider) WHERE s.mark = $mark
   WITH s, r ORDER BY s.t, s.d DESC, r.id
   WITH collect({rider: r.id, t: s.t}) AS arrivals
   UNWIND range(0, size(arrivals) - 1) AS i
   RETURN arrivals[i].rider AS rider, i + 1 AS pos, arrivals[i].t AS t`,
  'read',
  1,
)

// Each rider's latest split, and its gap to the first rider through that mark.
export const liveGaps = statement(
  'heatGraph.liveGaps',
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
  'heatGraph.whoPassedWhom',
  `MATCH (a:Rider)<-[:BY]-(e:Event)-[:PASSED]->(b:Rider) WHERE e.kind = 'overtake'
   RETURN a.id AS rider, b.id AS passed, count(*) AS passes ORDER BY passes DESC, rider, passed LIMIT 5`,
  'read',
  1,
)

// Pairs that have each passed the other, listed once, top three.
export const duels = statement(
  'heatGraph.duels',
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
  'heatGraph.stompThenPass',
  `MATCH (e1:Event {kind: 'lock'})-[:NEXT*1..4]->(e2:Event {kind: 'overtake'})-[:BY]->(r:Rider)
   WHERE e2.t - e1.t < 8
   RETURN r.id AS rider, e1.t AS stompAt, e2.t AS passAt ORDER BY passAt, stompAt, rider LIMIT 5`,
  'read',
  1,
)

// Events in the two seconds up to $t, counted by kind.
export const recent = statement(
  'heatGraph.recent',
  `MATCH (e:Event) WHERE e.t > $t - 2 AND e.t <= $t
   RETURN e.kind AS kind, count(*) AS n ORDER BY n DESC, kind`,
  'read',
  1,
)

// One rider's events in order. $rider: the rider id.
export const timeline = statement(
  'heatGraph.timeline',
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
