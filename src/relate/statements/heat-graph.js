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

// Stories (#65). Each read returns the stories that became true after $since, the heat time
// before which a story is too old to tell, as rows of {kind, t, ...riders}; t is when it became
// true. Places are by order of arrival at a split, so a rider not yet through a mark is behind.

// The leader at the latest common split mark (one every rider has passed) against the one at the
// common mark before it. t is when the later mark became common.
export const storyLeadChange = statement(
  'heatGraph.storyLeadChange',
  `MATCH (r:Rider) WITH count(r) AS n
   MATCH (s:Split)-[:OF]->(r:Rider)
   WITH n, s, r ORDER BY s.mark, s.t, s.d DESC, r.id
   WITH n, s.mark AS mark, collect(r.id) AS ids, max(s.t) AS known
   WHERE size(ids) = n
   WITH mark, ids[0] AS leader, known ORDER BY mark
   WITH collect({mark: mark, leader: leader, known: known}) AS marks
   UNWIND range(CASE WHEN size(marks) > 1 THEN size(marks) - 1 ELSE 1 END, size(marks) - 1) AS i
   WITH marks[i] AS m, marks[i - 1].leader AS was
   WHERE m.known > $since AND m.leader <> was
   RETURN 'leadChange' AS kind, m.known AS t, m.mark AS mark, m.leader AS rider, was AS other ORDER BY t`,
  'read',
  2,
)

// Every lead change at a common mark, for the results.
const leadChanges = `MATCH (r:Rider) WITH count(r) AS n
   MATCH (s:Split)-[:OF]->(r:Rider)
   WITH n, s, r ORDER BY s.mark, s.t, s.d DESC, r.id
   WITH n, s.mark AS mark, collect(r.id) AS ids, max(s.t) AS known
   WHERE size(ids) = n
   WITH mark, ids[0] AS leader, known ORDER BY mark
   WITH collect({mark: mark, leader: leader, known: known}) AS marks
   UNWIND range(1, size(marks) - 1) AS i
   WITH marks[i] AS m, marks[i - 1].leader AS was
   WHERE m.known > $since AND m.leader <> was
   RETURN 'leadChange' AS kind, m.known AS t, m.mark AS mark, m.leader AS rider, was AS other ORDER BY t`

// A pass back within 20 s of being passed by the same rider: the pair has traded places twice.
export const storyDuel = statement(
  'heatGraph.storyDuel',
  `MATCH (a:Rider)<-[:BY]-(e2:Event)-[:PASSED]->(b:Rider)
   WHERE e2.kind = 'overtake' AND e2.t > $since
   MATCH (b)<-[:BY]-(e1:Event)-[:PASSED]->(a)
   WHERE e1.kind = 'overtake' AND e1.t < e2.t AND e2.t - e1.t <= 20
   WITH DISTINCT e2, a, b
   RETURN 'duel' AS kind, e2.t AS t, e2.seq AS seq, a.id AS rider, b.id AS other ORDER BY t`,
  'read',
  1,
)

// Three or more places gained between the first split after a rider's last range and its latest.
export const storyComeback = statement(
  'heatGraph.storyComeback',
  `MATCH (x:Event)-[:BY]->(r:Rider) WHERE x.kind IN ['exit', 'sweep']
   WITH r, max(x.t) AS left
   MATCH (s:Split)-[:OF]->(r) WHERE s.t >= left
   WITH r, left, min(s.mark) AS first, max(s.mark) AS last
   WHERE last > first
   MATCH (l:Split)-[:OF]->(r) WHERE l.mark = last AND l.t > $since
   MATCH (f:Split)-[:OF]->(r) WHERE f.mark = first
   OPTIONAL MATCH (a:Split) WHERE a.mark = first AND a.t < f.t
   WITH r, left, l, last, count(a) AS was
   OPTIONAL MATCH (b:Split) WHERE b.mark = last AND b.t < l.t
   WITH r, left, l, was, count(b) AS now
   WHERE was - now >= 3
   RETURN 'comeback' AS kind, l.t AS t, left, r.id AS rider, was + 1 AS from, now + 1 AS place ORDER BY t`,
  'read',
  2,
)

// A timed landing, then within the rider's next four events a pass inside 8 s.
export const storyStompPass = statement(
  'heatGraph.storyStompPass',
  `MATCH (e1:Event)-[:NEXT*1..4]->(e2:Event)-[:BY]->(r:Rider)
   WHERE e1.kind = 'lock' AND e2.kind = 'overtake' AND e2.t > $since AND e2.t - e1.t < 8
   MATCH (e2)-[:PASSED]->(b:Rider)
   WITH DISTINCT e2, r, b
   RETURN 'stompPass' AS kind, e2.t AS t, e2.seq AS seq, r.id AS rider, b.id AS other ORDER BY t`,
  'read',
  1,
)

// The first three through the mark before a range against the first three through the mark after
// it. $ranges: [{range, before, after}], one small row per range. t is when the third rider passed
// the later mark.
export const storyRangeSwing = statement(
  'heatGraph.storyRangeSwing',
  `UNWIND $ranges AS g
   MATCH (s:Split)-[:OF]->(r:Rider) WHERE s.mark = g.after
   WITH g.range AS range, g.before AS before, s, r ORDER BY s.t, s.d DESC, r.id
   WITH range, before, collect(r.id) AS ids, collect(s.t) AS times
   WHERE size(ids) >= 3 AND times[2] > $since
   MATCH (s:Split)-[:OF]->(r:Rider) WHERE s.mark = before
   WITH range, ids[0..3] AS now, times[2] AS t, s, r ORDER BY s.t, s.d DESC, r.id
   WITH range, now, t, collect(r.id)[0..3] AS was
   WHERE was <> now
   RETURN 'rangeSwing' AS kind, t, range, now AS riders, was AS before ORDER BY t`,
  'read',
  2,
)

export const stories = Object.freeze({
  storyLeadChange,
  storyDuel,
  storyComeback,
  storyStompPass,
  storyRangeSwing,
})

// Results (#66), read once the whole field has finished.

// Candidates for the key moments, each with a time, its riders and what happened: lead changes at
// common marks, passes the player made or suffered, duels, the best scoring landing or rush, and
// clean sweeps. The caller ranks them.
export const resultLeadChanges = statement('heatGraph.resultLeadChanges', leadChanges, 'read', 3)
export const resultPlayerPasses = statement(
  'heatGraph.resultPlayerPasses',
  `MATCH (a:Rider)<-[:BY]-(e:Event)-[:PASSED]->(b:Rider)
   WHERE e.kind = 'overtake' AND (a.player OR b.player)
   RETURN 'pass' AS kind, e.t AS t, e.seq AS seq, a.id AS rider, b.id AS other ORDER BY t`,
  'read',
  3,
)
export const resultDuels = statement('heatGraph.resultDuels', storyDuel.text, 'read', 3)
// The best scoring landings and rushes: an event's score is the rider's running total, so the
// points are its score less the score at the rider's event before it.
export const resultBestScore = statement(
  'heatGraph.resultBestScore',
  `MATCH (p:Event)-[:NEXT]->(e:Event)-[:BY]->(r:Rider)
   WHERE e.kind IN ['land', 'rush']
   WITH e, r, e.score - p.score AS points
   WHERE points > 0
   RETURN 'combo' AS kind, e.t AS t, e.seq AS seq, r.id AS rider, r.player AS player, points, e.msg AS msg
   ORDER BY points DESC, t LIMIT 8`,
  'read',
  3,
)
export const resultSweeps = statement(
  'heatGraph.resultSweeps',
  `MATCH (e:Event)-[:BY]->(r:Rider) WHERE e.kind = 'sweep'
   RETURN 'sweep' AS kind, e.t AS t, e.seq AS seq, r.id AS rider ORDER BY t`,
  'read',
  3,
)

// For each ordered pair that passed at all, how many times the first passed the second.
export const resultHeadToHead = statement(
  'heatGraph.resultHeadToHead',
  `MATCH (a:Rider)<-[:BY]-(e:Event)-[:PASSED]->(b:Rider) WHERE e.kind = 'overtake'
   RETURN a.id AS rider, b.id AS passed, count(*) AS passes ORDER BY rider, passed`,
  'read',
  3,
)

// The player's place at every split mark it passed, by order of arrival there.
export const resultPlaceBySplit = statement(
  'heatGraph.resultPlaceBySplit',
  `MATCH (p:Rider)<-[:OF]-(s:Split) WHERE p.player
   OPTIONAL MATCH (o:Split) WHERE o.mark = s.mark AND o.t < s.t
   WITH s, count(o) AS ahead
   RETURN s.mark AS mark, s.t AS t, ahead + 1 AS pos ORDER BY mark`,
  'read',
  3,
)

export const results = Object.freeze({
  resultLeadChanges,
  resultPlayerPasses,
  resultDuels,
  resultBestScore,
  resultSweeps,
  resultHeadToHead,
  resultPlaceBySplit,
})

// The read statements ask() runs, by name.
export const reads = Object.freeze({
  standingsAtMark,
  liveGaps,
  whoPassedWhom,
  duels,
  stompThenPass,
  recent,
  timeline,
  ...stories,
  ...results,
})
