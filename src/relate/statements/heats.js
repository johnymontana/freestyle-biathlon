import { statement } from './index.js'

// Simulated heats (#34): Heat <-IN- Run <-BY- Event, loaded from a heats file by scripts/relate/heats-graph.mjs.
export const eventKindIndex = statement(
  'heats.eventKindIndex',
  'CREATE INDEX event_kind FOR (e:Event) ON (e.kind)',
  'schema',
  null,
)
export const heatCourseIndex = statement(
  'heats.heatCourseIndex',
  'CREATE INDEX heat_course FOR (h:Heat) ON (h.course)',
  'schema',
  null,
)
export const runKeyIndex = statement(
  'heats.runKeyIndex',
  'CREATE INDEX run_key FOR (r:Run) ON (r.key)',
  'schema',
  null,
)

// $heats: one row per heat, with its key, its riders (each with its run key) and its race-quality
// measures (scripts/relate/race-quality.mjs). buildHeatGraph refuses heats files without them.
export const loadHeats = statement(
  'heats.loadHeats',
  `UNWIND $heats AS h
   CREATE (x:Heat {key: h.key, course: h.course, run: h.run, km: h.km, seed: h.seed, riders: size(h.riders),
     rules: h.rules, start: h.start, player: h.player,
     passesOnSnow: h.quality.passesOnSnow, closePasses: h.quality.closePasses, leadChanges: h.quality.leadChanges,
     firstToSecond: h.quality.firstToSecond, firstToLast: h.quality.firstToLast, within30: h.quality.within30,
     falls: h.quality.falls, rangePasses: h.quality.rangePasses,
     range1Passes: h.quality.range1Passes, range2Passes: h.quality.range2Passes, unfinished: h.quality.unfinished})
   WITH x, h UNWIND h.riders AS r
   CREATE (:Run {key: r.key, rider: r.id, name: r.name, place: r.place, player: r.player,
     within30: r.within30,
     skill: r.skill, risk: r.risk, aggression: r.aggression, accuracy: r.accuracy, flair: r.flair,
     time: r.time, score: r.score, gates: r.gates, hits: r.hits, bulls: r.bulls, tricks: r.tricks,
     stomps: r.stomps, woods: r.woods, gems: r.gems, passes: r.passes, treeHits: r.treeHits})-[:IN]->(x)`,
  'write',
  null,
)

// $events: batches of 2,000, each with ev.run, its run's key (runKey in
// scripts/relate/heats-graph.mjs), and ev.station, its lattice station (stationAt). Rider
// interaction (ADR 0030) keeps its fields: a fall's cause and actor, a bump's other rider, closing
// speed and rear, and a fork's branch. A field an event lacks is not stored.
// The predicate stays in WHERE (relatedb/relate#2165); EXPLAIN shows a run_key seek.
export const loadEvents = statement(
  'heats.loadEvents',
  `UNWIND $events AS ev
   MATCH (r:Run) WHERE r.key = ev.run
   CREATE (:Event {t: ev.t, d: ev.d, x: ev.x, kind: ev.kind, msg: ev.msg, score: ev.score,
     speed: ev.speed, station: ev.station, hit: ev.hit, range: ev.range,
     cause: ev.cause, actor: ev.actor, other: ev.other, closing: ev.closing, rear: ev.rear,
     branch: ev.branch})-[:BY]->(r)`,
  'write',
  null,
)

export const byRiskAppetite = statement(
  'heats.byRiskAppetite',
  `MATCH (r:Run)
   WITH CASE WHEN r.risk < 0.35 THEN 'cautious' WHEN r.risk < 0.65 THEN 'balanced' ELSE 'bold' END AS appetite, r
   RETURN appetite, count(*) AS runs, round(avg(r.score)) AS meanScore,
     round(avg(r.woods) * 10) / 10 AS forks, round(avg(r.treeHits) * 100) / 100 AS treeHits
   ORDER BY meanScore`,
  'read',
  5,
)

export const overtakesPerKm = statement(
  'heats.overtakesPerKm',
  `MATCH (h:Heat)<-[:IN]-(:Run)<-[:BY]-(e:Event {kind: 'overtake'})
   WITH h.course AS course, h.km AS km, count(DISTINCT h) AS heats, count(e) AS passes
   RETURN course, round(10.0 * passes / heats / km) / 10 AS passesPerKm ORDER BY passesPerKm DESC, course`,
  'read',
  5,
)

export const treeStrikesByCourse = statement(
  'heats.treeStrikesByCourse',
  `MATCH (r:Run)-[:IN]->(h:Heat)
   RETURN h.course AS course, count(r) AS runs, sum(r.treeHits) AS strikes,
     round(avg(r.treeHits) * 100) / 100 AS perRun
   ORDER BY perRun DESC, course`,
  'read',
  5,
)

// $course: a course id. A station is a lattice station (STEP metres, stationAt).
export const strikeStations = statement(
  'heats.strikeStations',
  `MATCH (e:Event {kind: 'tree'})-[:BY]->(:Run)-[:IN]->(h:Heat)
   WHERE h.course = $course
   RETURN e.station AS station, count(e) AS strikes ORDER BY strikes DESC, station LIMIT 10`,
  'read',
  5,
)

export const scoreSpread = statement(
  'heats.scoreSpread',
  `MATCH (r:Run)-[:IN]->(h:Heat)
   WITH h, max(r.place) AS last
   MATCH (r:Run)-[:IN]->(h) WHERE r.place = 1 OR r.place = last
   WITH h, max(CASE WHEN r.place = 1 THEN r.score END) AS first,
     max(CASE WHEN r.place = last THEN r.score END) AS lastScore
   RETURN h.course AS course, count(*) AS heats, round(avg(first - lastScore)) AS spread
   ORDER BY spread DESC, course`,
  'read',
  5,
)

export const hitsByAccuracy = statement(
  'heats.hitsByAccuracy',
  `MATCH (r:Run)
   WITH CASE WHEN r.accuracy < 0.55 THEN 'low' WHEN r.accuracy < 0.75 THEN 'medium' ELSE 'high' END AS band, r
   RETURN band, count(*) AS runs, round(avg(r.hits) * 10) / 10 AS hits, round(avg(r.bulls) * 10) / 10 AS bulls
   ORDER BY hits`,
  'read',
  5,
)

// Race quality (#154): the mean of each measure per course, rules, start and field size, over
// rival-only heats, so heats under other rules or starts are never blended.
// Heats with a scripted player are left out in WHERE.
// rangeShare pools the passes of all those heats: the share made while the two riders were not both skiing;
// range1Share and range2Share split it by range (#149).
export const quality = statement(
  'heats.quality',
  `MATCH (h:Heat) WHERE h.passesOnSnow IS NOT NULL AND h.player IS NULL
   WITH h.course AS course, h.rules AS rules, h.start AS start, h.riders AS riders, count(h) AS heats,
     avg(h.passesOnSnow) AS passesOnSnow, avg(h.closePasses) AS closePasses, avg(h.leadChanges) AS leadChanges,
     avg(h.firstToSecond) AS firstToSecond, avg(h.firstToLast) AS firstToLast, avg(h.within30) AS within30,
     avg(h.falls) AS falls, sum(h.rangePasses) AS acrossRange, sum(h.rangePasses + h.passesOnSnow) AS passes,
     sum(h.range1Passes) AS acrossRange1, sum(h.range2Passes) AS acrossRange2,
     sum(h.unfinished) AS unfinished
   RETURN course, rules, start, riders, heats,
     round(passesOnSnow * 100) / 100 AS passesOnSnow, round(closePasses * 100) / 100 AS closePasses,
     round(leadChanges * 100) / 100 AS leadChanges, round(firstToSecond * 100) / 100 AS firstToSecond,
     round(firstToLast * 100) / 100 AS firstToLast, round(within30 * 1000) / 1000 AS within30,
     round(falls * 100) / 100 AS falls,
     CASE WHEN passes = 0 THEN 0.0 ELSE round(1000.0 * acrossRange / passes) / 1000 END AS rangeShare,
     CASE WHEN passes = 0 THEN 0.0 ELSE round(1000.0 * acrossRange1 / passes) / 1000 END AS range1Share,
     CASE WHEN passes = 0 THEN 0.0 ELSE round(1000.0 * acrossRange2 / passes) / 1000 END AS range2Share, unfinished
   ORDER BY course, rules, start, riders`,
  'read',
  5,
)

// How a scripted player (scripts/relate/players.mjs) fares against the field, per course, rules,
// start, field size and level. The win-rate bands scale with the field size (#153).
export const playerResults = statement(
  'heats.playerResults',
  `MATCH (r:Run)-[:IN]->(h:Heat) WHERE r.player IS NOT NULL
   RETURN h.course AS course, h.rules AS rules, h.start AS start, h.riders AS riders, r.player AS level,
     count(r) AS heats,
     round(1000.0 * sum(CASE WHEN r.place = 1 THEN 1 ELSE 0 END) / count(r)) / 1000 AS winRate,
     round(avg(r.place) * 100) / 100 AS meanPlace, round(avg(r.within30) * 1000) / 1000 AS within30
   ORDER BY course, rules, start, riders, level`,
  'read',
  5,
)

// Shots at each range (#149), from the shot events of rules 2 heats: shots, misses and the
// share of shots that missed, per course and range. Rules 1 heats log no shot events.
export const shots = statement(
  'heats.shots',
  `MATCH (e:Event)-[:BY]->(:Run)-[:IN]->(h:Heat) WHERE e.kind = 'shot'
   WITH h.course AS course, e.range + 1 AS range, count(e) AS shots,
     sum(CASE WHEN e.hit THEN 0 ELSE 1 END) AS misses
   RETURN course, range, shots, misses, round(1000.0 * misses / shots) / 1000 AS missRate
   ORDER BY course, range`,
  'read',
  5,
)

// The report statements in print order; strikeStations needs $course.
export const reports = [
  byRiskAppetite,
  overtakesPerKm,
  treeStrikesByCourse,
  strikeStations,
  scoreSpread,
  hitsByAccuracy,
  quality,
  playerResults,
  shots,
]
