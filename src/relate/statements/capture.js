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

// Format 2 keeps intentions separate from scored events and their NEXT chains. seq is an intent's
// place in the log, which its holds are tied to it by, and holds the number of them, null for none.
export const intentSeq = statement(
  'capture.intentSeq',
  'CREATE INDEX intent_seq FOR (i:Intent) ON (i.seq)',
  'schema',
  null,
)
export const loadIntents = statement(
  'capture.loadIntents',
  `UNWIND $intents AS i MATCH (r:Rider) WHERE r.id = i.rider
   CREATE (:Intent {seq:i.seq, tick:i.tick, t:i.t, reason:i.reason, tactic:i.tactic,
                    lane:i.lane, target:i.target, expiry:i.expiry, watchCounter:i.watchCounter,
                    holds:i.holds})-[:BY]->(r)`,
  'write',
  10,
)

// The holds an intent carries (src/rivals/holds.js), each a node of its own, after loadIntents and
// loadEvents. $holds: [{intent, n, kind, line, d, x, side, from, to, lo, hi, drop, keys, cause, how,
// rider, t, event, heat, trunk, fork, saves}], null where a hold has no such field. intent is the
// seq of its intent and n its place among that intent's holds. From keys on it is the hold's cause:
// cause is its kind, and keys the names it had, so that one given as null (whose strike left a mark)
// reads back as null and one never given stays away. event is the seq of the strike that taught it.
// The edge says that, so it is no property.
export const loadHolds = statement(
  'capture.loadHolds',
  `UNWIND $holds AS h MATCH (i:Intent) WHERE i.seq = h.intent
   CREATE (i)-[:HOLDS]->(b:Hold {n: h.n, kind: h.kind, line: h.line, d: h.d, x: h.x, side: h.side,
     from: h.from, to: h.to, lo: h.lo, hi: h.hi, drop: h.drop, keys: h.keys, cause: h.cause,
     how: h.how, rider: h.rider, t: h.t, heat: h.heat, trunk: h.trunk, fork: h.fork, saves: h.saves})
   WITH b, h
   OPTIONAL MATCH (e:Event) WHERE e.seq = h.event
   FOREACH (x IN CASE WHEN e IS NULL THEN [] ELSE [e] END | CREATE (b)-[:BECAUSE]->(x))`,
  'write',
  10,
)

// The log in order, each intent with its holds in theirs: {hold, event}, the properties loadHolds
// gave it and the seq of its event or null. readIntents in scripts/relate/explore-capture.js turns
// the rows back into the intents of the file. Most intents carry none, so the count on the intent
// spares them the subquery: asking it of each took four times as long as a log without holds.
export const intentLog = statement(
  'capture.intentLog',
  `MATCH (i:Intent)-[:BY]->(r:Rider)
   RETURN i.tick AS tick, i.t AS t, r.id AS rider, i.reason AS reason, i.tactic AS tactic,
          i.lane AS lane, i.target AS target, i.expiry AS expiry, i.watchCounter AS watchCounter,
          i.seq AS seq,
          CASE WHEN i.holds IS NULL THEN []
          ELSE COLLECT { MATCH (i)-[:HOLDS]->(h:Hold)
                         OPTIONAL MATCH (h)-[:BECAUSE]->(e:Event)
                         WITH h, e ORDER BY h.n
                         RETURN {hold: properties(h), event: e.seq} } END AS holds
   ORDER BY seq`,
  'read',
  5,
)

// Who decided to go round a struck tree, and why: one row for each strike and each rider that took
// up a hold because of it, with who struck, how the rider knew (null in a capture that does not
// say) and when it first decided. A hold is a decision and not a turn of the skis: a rider that
// would have passed clear anyway has one too.
export const becauseOf = statement(
  'capture.becauseOf',
  `MATCH (r:Rider)<-[:BY]-(i:Intent)-[:HOLDS]->(h:Hold)-[:BECAUSE]->(e:Event)-[:BY]->(who:Rider)
   WHERE h.kind = 'avoid' AND h.drop IS NULL
   WITH e, who, r, h, i ORDER BY i.seq
   WITH e, who, r, head(collect({how: h.how, t: i.t})) AS first
   RETURN e.seq AS strike, e.t AS struckAt, who.id AS struckBy, first.how AS how,
          r.id AS rider, first.t AS decidedAt
   ORDER BY strike, decidedAt, rider`,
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
