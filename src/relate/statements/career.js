// The career store (#70, #71, ADR 0047): one durable relate owned by src/relate/career-worker.js.
// The page names these statements; the worker never runs text it is sent.
import { LABELS, MOMENTS, SHAPE, TRAITS_PER_RIDER, TYPES } from '../career-shape.js'
import { statement } from './index.js'

// The schema, the file shape and the limits live apart from the statements, so the page's career
// module reads them without the statement helper.
export { KEEP_HEATS, LABELS, MOMENTS, SCHEMA, SHAPE, TRAITS_PER_RIDER, TYPES } from '../career-shape.js'

export const readMeta = statement(
  'career.readMeta',
  'MATCH (m:Meta) RETURN m.schema AS schema, m.engine AS engine LIMIT 1',
  'read',
  0.5,
)
export const engineVersion = statement(
  'career.engineVersion',
  "CALL dbms.components() YIELD name, versions WITH name, versions WHERE name = 'Relate' RETURN versions[0] AS version",
  'read',
  null,
)
// Run last in each migration's transaction.
export const writeMeta = statement(
  'career.writeMeta',
  'MERGE (m:Meta) SET m.schema = $schema, m.engine = $engine',
  'write',
  0.5,
)

// Forward-only migrations: migrations[v] takes a store from schema v to v + 1, in one transaction.
export const migrations = Object.freeze([
  Object.freeze([
    statement(
      'career.riderId',
      'CREATE CONSTRAINT rider_id FOR (r:Rider) REQUIRE r.id IS UNIQUE',
      'schema',
      null,
    ),
    statement('career.heatN', 'CREATE INDEX heat_n FOR (h:Heat) ON (h.n)', 'schema', null),
    statement('career.heatRun', 'CREATE INDEX heat_run FOR (h:Heat) ON (h.run)', 'schema', null),
  ]),
  Object.freeze([
    statement(
      'career.memoryRider',
      'CREATE CONSTRAINT memory_rider FOR (m:MindMemory) REQUIRE m.rider IS UNIQUE',
      'schema',
      null,
    ),
  ]),
])

// Row dump (ADR 0047): the in-memory fallback is saved to IndexedDB in the format of the career
// export (#73). Nodes are { id, label, props }, relationships { a, b, type, props }.
export const dumpNodes = statement(
  'career.dumpNodes',
  'MATCH (n) RETURN id(n) AS id, labels(n)[0] AS label, properties(n) AS props ORDER BY id',
  'read',
  null,
)
export const dumpRels = statement(
  'career.dumpRels',
  'MATCH (a)-[r]->(b) RETURN id(a) AS a, id(b) AS b, type(r) AS type, properties(r) AS props',
  'read',
  null,
)

// Restore: one statement per label and per type, fixed text built from the lists above, never
// from the dump. A node statement returns each row's key with the engine's id for the new node,
// and the relationships are linked by those ids. Types without properties set none.
const restoreNode = (label) =>
  statement(
    `career.restoreNodes.${label}`,
    `UNWIND $rows AS row CREATE (n:${label}) SET n = row.props RETURN row.k AS k, id(n) AS id`,
    'write',
    null,
  )
const restoreRel = (type, [from, to]) =>
  statement(
    `career.restoreRels.${type}`,
    `UNWIND $rows AS row
     MATCH (a:${from}) WHERE id(a) = row.a
     MATCH (b:${to}) WHERE id(b) = row.b
     CREATE (a)-[r:${type}]->(b)${Object.keys(SHAPE.types[type]).length ? ' SET r = row.props' : ''}`,
    'write',
    null,
  )
const fromEntries = (keys, make) => Object.freeze(Object.fromEntries(keys.map((k) => [k, make(k)])))
export const restore = Object.freeze({
  nodes: fromEntries(LABELS, restoreNode),
  rels: fromEntries(Object.keys(TYPES), (type) => restoreRel(type, TYPES[type])),
})

// Clears the live career inside a restore's transaction (#73), before the backup's rows go in.
export const clearCareer = statement('career.clear', 'MATCH (n) DETACH DELETE n', 'write', null)
// Node and relationship counts, for the check after a restore loads.
export const sizes = statement(
  'career.sizes',
  `CALL { MATCH (n) RETURN count(n) AS nodes }
   CALL { MATCH ()-[r]->() RETURN count(r) AS rels }
   RETURN nodes, rels`,
  'read',
  null,
)

// $riders: [{ id, name, kind }], kind 'ai' | 'player' | 'imported'. Adds riders not yet known and
// renames known ones. The id test sits in WHERE (relatedb/relate#2165).
export const saveRiders = statement(
  'career.saveRiders',
  `UNWIND $riders AS r
   OPTIONAL MATCH (x:Rider) WHERE x.id = r.id
   WITH r, x
   FOREACH (_ IN CASE WHEN x IS NULL THEN [1] ELSE [] END | CREATE (:Rider {id: r.id, name: r.name, kind: r.kind}))
   FOREACH (y IN CASE WHEN x IS NULL THEN [] ELSE [x] END | SET y.name = r.name)`,
  'write',
  2,
)
export const riders = statement(
  'career.riders',
  'MATCH (r:Rider) RETURN r.id AS id, r.name AS name, r.kind AS kind ORDER BY id',
  'read',
  0.5,
)

// One bounded, independently versioned row set per rival in the same store.
// The latest set replaces the previous heat's in the heat's own transaction.
export const saveRivals = statement(
  'career.saveRivals',
  `UNWIND $memories AS row
   MATCH (r:Rider) WHERE r.id = row.rider AND r.kind = 'ai'
   OPTIONAL MATCH (m:MindMemory) WHERE m.rider = row.rider
   WITH row, m
   FOREACH (_ IN CASE WHEN m IS NULL THEN [1] ELSE [] END |
     CREATE (:MindMemory {rider: row.rider, version: row.version, rows: row.rows}))
   FOREACH (old IN CASE WHEN m IS NULL THEN [] ELSE [m] END |
     SET old.version = row.version, old.rows = row.rows)`,
  'write',
  5,
)
export const loadRivals = statement(
  'career.loadRivals',
  `MATCH (m:MindMemory) WHERE m.rider IN $ids
   RETURN m.rider AS rider, m.version AS version, m.rows AS rows`,
  'read',
  3,
)
export const forgetRivals = statement(
  'career.forgetRivals',
  'MATCH (m:MindMemory) WHERE $id IS NULL OR m.rider = $id DELETE m',
  'write',
  2,
)

export const nextHeat = statement(
  'career.nextHeat',
  'MATCH (h:Heat) RETURN coalesce(max(h.n), 0) + 1 AS n',
  'read',
  0.5,
)

// One heat and its placings. $order: [{ id, pos, time, score }]; the rider test sits in WHERE
// (relatedb/relate#2165).
export const recordPlacings = statement(
  'career.recordPlacings',
  `CREATE (h:Heat {n: $n, run: $run, course: $course, at: $at, seed: $seed})
   WITH h UNWIND $order AS o
   MATCH (r:Rider) WHERE r.id = o.id
   CREATE (r)-[:RODE {pos: o.pos, time: o.time, score: o.score}]->(h)`,
  'write',
  2,
)

// Head-to-head: every rider placed ahead of another in heat $n beat them once more.
export const recordBeats = statement(
  'career.recordBeats',
  `MATCH (h:Heat {n: $n})<-[a:RODE]-(w:Rider), (h)<-[b:RODE]-(l:Rider)
   WHERE a.pos < b.pos
   MERGE (w)-[x:BEAT]->(l) ON CREATE SET x.n = 1 ON MATCH SET x.n = x.n + 1`,
  'write',
  3,
)

// $moments: [{ kind, t, d, by, passed, cause, other }], at most MOMENTS. passed names the rider
// passed, cause and other a fall's cause and the rider it is put down to; each is null otherwise.
export const recordMoments = statement(
  'career.recordMoments',
  `MATCH (h:Heat {n: $n})
   UNWIND $moments AS m
   MATCH (b:Rider) WHERE b.id = m.by
   CREATE (x:Moment {kind: m.kind, t: m.t, d: m.d, cause: m.cause, other: m.other})-[:IN]->(h), (x)-[:BY]->(b)
   WITH x, m WHERE m.passed IS NOT NULL
   MATCH (p:Rider) WHERE p.id = m.passed
   CREATE (x)-[:PASSED]->(p)`,
  'write',
  3,
)

// A tour heat's stop, by the site id of src/flight-sites.js.
export const recordStop = statement(
  'career.recordStop',
  `MATCH (h:Heat {n: $n})
   MERGE (s:Stop {site: $site})
   CREATE (h)-[:AT_STOP]->(s)`,
  'write',
  1,
)

// $traits: [{ id, skill, risk, aggression, accuracy, flair, mistake, form }] as each rival raced heat $n.
export const recordTraits = statement(
  'career.recordTraits',
  `UNWIND $traits AS t
   MATCH (r:Rider) WHERE r.id = t.id
   CREATE (r)-[:PERSONA]->(:Trait {skill: t.skill, risk: t.risk, aggression: t.aggression,
     accuracy: t.accuracy, flair: t.flair, mistake: t.mistake, form: t.form, asOf: $n})`,
  'write',
  2,
)

// Keeps each rider's latest TRAITS_PER_RIDER snapshots.
export const pruneTraits = statement(
  'career.pruneTraits',
  `MATCH (r:Rider)-[:PERSONA]->(t:Trait)
   WITH r, t ORDER BY t.asOf DESC
   WITH r, collect(t) AS ts
   WITH ts[$keep..] AS old
   UNWIND old AS t
   DETACH DELETE t`,
  'write',
  4,
)

// Deletes heats older than the latest $keep, with their placings, moments and stop links. BEAT
// counts stay on the riders.
export const pruneHeats = statement(
  'career.pruneHeats',
  `MATCH (h:Heat) WHERE h.n <= $last - $keep
   OPTIONAL MATCH (m:Moment)-[:IN]->(h)
   DETACH DELETE m, h`,
  'write',
  4,
)

// Wins and losses between two riders: one row of zeros, not no row, when neither has beaten the
// other or either is not stored yet.
export const headToHead = statement(
  'career.headToHead',
  `OPTIONAL MATCH (:Rider {id: $a})-[x:BEAT]->(:Rider {id: $b})
   OPTIONAL MATCH (:Rider {id: $b})-[y:BEAT]->(:Rider {id: $a})
   RETURN coalesce(x.n, 0) AS wins, coalesce(y.n, 0) AS losses`,
  'read',
  0.5,
)

// The rider with the widest lead over $id in head-to-head counts. No row when nobody leads.
export const nemesis = statement(
  'career.nemesis',
  `MATCH (me:Rider {id: $id})<-[x:BEAT]-(r:Rider)
   OPTIONAL MATCH (me)-[y:BEAT]->(r)
   WITH r, x.n AS lostTo, coalesce(y.n, 0) AS beat
   WHERE lostTo > beat
   RETURN r.id AS id, r.name AS name, lostTo, beat
   ORDER BY lostTo - beat DESC, id LIMIT 1`,
  'read',
  0.5,
)

// A rider's last five heats, newest first.
export const lastFive = statement(
  'career.lastFive',
  `MATCH (r:Rider {id: $id})-[x:RODE]->(h:Heat)
   RETURN h.n AS n, h.run AS run, h.course AS course, x.pos AS pos, x.time AS time, x.score AS score
   ORDER BY n DESC LIMIT 5`,
  'read',
  0.5,
)

// The best rider on one course, keyed by its run number or by its id: most wins, then the lowest
// mean place, then id.
const best = (name, key) =>
  statement(
    name,
    `MATCH (h:Heat {${key}: $${key}})<-[x:RODE]-(r:Rider)
     WITH r, count(x) AS heats, sum(CASE WHEN x.pos = 1 THEN 1 ELSE 0 END) AS wins, avg(x.pos) AS mean
     RETURN r.id AS id, r.name AS name, heats, wins, mean
     ORDER BY wins DESC, mean ASC, id LIMIT 1`,
    'read',
    2,
  )
export const bestOnRun = best('career.bestOnRun', 'run')
export const bestOnCourse = best('career.bestOnCourse', 'course')

// The best rider on every course raced, by run number.
export const specialists = statement(
  'career.specialists',
  `MATCH (h:Heat)<-[x:RODE]-(r:Rider)
   WITH h.run AS run, r, count(x) AS heats, sum(CASE WHEN x.pos = 1 THEN 1 ELSE 0 END) AS wins, avg(x.pos) AS mean
   ORDER BY run, wins DESC, mean ASC, r.id
   WITH run, collect({id: r.id, name: r.name, heats: heats, wins: wins, mean: mean})[0] AS top
   RETURN run, top.id AS id, top.name AS name, top.heats AS heats, top.wins AS wins, top.mean AS mean
   ORDER BY run`,
  'read',
  8,
)

// A heat's moments in race order.
export const heatMoments = statement(
  'career.heatMoments',
  `MATCH (h:Heat {n: $n})<-[:IN]-(m:Moment)-[:BY]->(b:Rider)
   OPTIONAL MATCH (m)-[:PASSED]->(p:Rider)
   RETURN m.kind AS kind, m.t AS t, m.d AS d, b.id AS by, p.id AS passed, m.cause AS cause,
     m.other AS other
   ORDER BY t, id(m)`,
  'read',
  0.5,
)

// Sizes, for the tests and a later settings line.
export const counts = statement(
  'career.counts',
  `CALL { MATCH (n) RETURN count(n) AS nodes }
   CALL { MATCH (h:Heat) RETURN count(h) AS heats }
   CALL { MATCH (m:Moment) RETURN count(m) AS moments }
   CALL { MATCH (r:Rider) RETURN count(r) AS riders }
   RETURN nodes, heats, moments, riders`,
  'read',
  4,
)

// What the page may name. Migrations, the dump and the restore run only inside the worker.
export const catalog = Object.freeze({
  reads: [
    readMeta,
    riders,
    loadRivals,
    nextHeat,
    headToHead,
    nemesis,
    lastFive,
    bestOnRun,
    bestOnCourse,
    specialists,
    heatMoments,
    counts,
  ],
  writes: [
    saveRiders,
    saveRivals,
    forgetRivals,
    recordPlacings,
    recordBeats,
    recordMoments,
    recordStop,
    recordTraits,
    pruneTraits,
    pruneHeats,
  ],
})
