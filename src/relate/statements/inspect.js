// Pause-time reads only (#62). Each result is plain data and can be kept
// through a replay after the corresponding graph has closed.
import { statement } from './index.js'

export const ahead = statement(
  'inspect.ahead',
  `MATCH (b:Belief)-[:ABOUT]->(s:Spot)
   WHERE s.run = $run AND s.station >= $station
   WITH b, s ORDER BY b.conf DESC, s.station, b.key LIMIT 10
   RETURN b.key AS key, b.kind AS kind, b.conf AS conf, b.source AS source, b.t AS t,
          s.station AS station, s.lane AS lane`,
  'read',
  3,
)

// Keep the full marker copy in one list. inspectMind restores field names
// after the worker sends the rows so the camera can move without more reads.
export const snow = statement(
  'inspect.snow',
  `MATCH (b:Belief)-[:ABOUT]->(s:Spot)
   WHERE s.run = $run
   RETURN collect([b.key, b.kind, b.conf, b.source, b.t, s.station, s.lane]) AS facts`,
  'read',
  3,
)

export const tips = statement(
  'inspect.tips',
  `MATCH (b:Belief {source: 'told'})-[:HEARD_FROM]->(r:Rival)
   MATCH (b)-[:ABOUT]->(s:Spot)
   RETURN b.key AS key, b.kind AS kind, b.conf AS conf, b.source AS source, b.t AS t,
          s.station AS station, s.lane AS lane, r.id AS teller
   ORDER BY t DESC, key, teller`,
  'read',
  3,
)

export const feelings = statement(
  'inspect.feelings',
  `MATCH (:Self)-[f:FEELS]->(r:Rival)
   RETURN r.id AS id, r.name AS name, f.respect AS respect, f.grudge AS grudge,
          f.trust AS trust, f.mate AS mate ORDER BY id`,
  'read',
  3,
)

export const plan = statement(
  'inspect.plan',
  `MATCH (s:Step) WHERE s.station >= $station
   RETURN s.station AS station, s.lane AS lane, s.action AS action ORDER BY station LIMIT 10`,
  'read',
  3,
)

// #61 adds episodes. Until one is recorded this returns no rows.
export const episodes = statement(
  'inspect.episodes',
  `MATCH (e:Episode)
   RETURN e.heat AS heat, e.station AS station, e.kind AS kind, e.action AS action, e.outcome AS outcome
   ORDER BY heat DESC, station DESC LIMIT 5`,
  'read',
  3,
)

export const counts = statement(
  'inspect.counts',
  'MATCH (n) RETURN labels(n)[0] AS label, count(n) AS n ORDER BY label',
  'read',
  3,
)

// The latest 400 revisions are already bounded by #380. Keep their sequence
// order, including changes made in the same turn.
export const revisions = statement(
  'inspect.revisions',
  `MATCH (r:Revision) OPTIONAL MATCH (r)-[:BECAUSE]->(who:Rival)
   RETURN r.belief AS key, r.seq AS seq, r.t AS t, r.cause AS cause, r.from AS prior,
          r.conf AS conf, coalesce(who.id, r.rival) AS teller, r.event AS event ORDER BY seq`,
  'read',
  3,
)
