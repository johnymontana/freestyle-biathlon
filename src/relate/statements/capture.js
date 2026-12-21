// Loading a whole heat capture (#68) into the heat event graph of #64 at once. The graph is the one
// statements/heat-graph.js describes and src/relate/heat-graph.js writes event by event during a
// heat: Rider <-BY- Event -NEXT-> Event, one LAST per rider, Event -PASSED-> Rider, Split -OF-> Rider.
// Here events arrive in batches of rows that carry only the fields a statement reads
// (relatedb/relate#2209), and the chains are linked once every event is in. Node tooling only:
// scripts/relate/load-capture.mjs runs these; the game never does.
import { statement } from './index.js'

// $events: [{seq, t, d, x, kind, msg, score, rider}]. The predicate stays in WHERE
// (relatedb/relate#2165).
export const loadEvents = statement(
  'capture.loadEvents',
  `UNWIND $events AS e MATCH (r:Rider) WHERE r.id = e.rider
   CREATE (:Event {seq: e.seq, t: e.t, d: e.d, x: e.x, kind: e.kind, msg: e.msg, score: e.score})-[:BY]->(r)`,
  'write',
  10,
)

// Each rider's events in seq order become its NEXT chain, and its last event its LAST.
export const linkLast = statement(
  'capture.linkLast',
  `MATCH (r:Rider)<-[:BY]-(e:Event)
   WITH r, max(e.seq) AS seq
   MATCH (r)<-[:BY]-(e:Event) WHERE e.seq = seq
   CREATE (r)-[:LAST]->(e)`,
  'write',
  10,
)
export const linkNext = statement(
  'capture.linkNext',
  `MATCH (r:Rider)<-[:BY]-(e:Event)
   WITH r, e ORDER BY e.seq
   WITH r, collect(e) AS chain
   UNWIND range(1, size(chain) - 1) AS i
   WITH chain[i - 1] AS a, chain[i] AS b
   CREATE (a)-[:NEXT]->(b)`,
  'write',
  20,
)

// $passes: [{seq, passed}] for the overtakes, after loadEvents.
export const linkPasses = statement(
  'capture.linkPasses',
  `UNWIND $passes AS p
   MATCH (e:Event) WHERE e.seq = p.seq
   MATCH (b:Rider) WHERE b.id = p.passed
   CREATE (e)-[:PASSED]->(b)`,
  'write',
  5,
)

// Rows per batch: small enough that no parameter strains wasm memory.
export const BATCH = 500

// Format 2 keeps intentions separate from scored events and their NEXT chains.
export const loadIntents = statement(
  'capture.loadIntents',
  `UNWIND $intents AS i MATCH (r:Rider) WHERE r.id = i.rider
   CREATE (:Intent {seq:i.seq, tick:i.tick, t:i.t, reason:i.reason, tactic:i.tactic,
                    lane:i.lane, target:i.target, expiry:i.expiry, action:i.action})-[:BY]->(r)`,
  'write',
  10,
)
export const intentLog = statement(
  'capture.intentLog',
  `MATCH (i:Intent)-[:BY]->(r:Rider)
   RETURN i.tick AS tick, i.t AS t, r.id AS rider, i.reason AS reason, i.tactic AS tactic,
          i.lane AS lane, i.target AS target, i.expiry AS expiry, i.action AS action, i.seq AS seq ORDER BY seq`,
  'read',
  5,
)
export const eventCount = statement('capture.eventCount', 'MATCH (e:Event) RETURN count(e) AS n', 'read', 1)
export const eventKinds = statement(
  'capture.eventKinds',
  'MATCH (e:Event) RETURN e.kind AS kind, count(*) AS n ORDER BY n DESC, kind',
  'read',
  2,
)
