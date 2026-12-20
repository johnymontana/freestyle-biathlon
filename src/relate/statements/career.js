// The career store (#70, #71, ADR 0047): one durable relate owned by src/relate/career-worker.js.
// The page names these statements; the worker never runs text it is sent.
import { statement } from './index.js'

// The schema version this code writes. A store with a newer one opens read-only.
export const SCHEMA = 1

export const LABELS = Object.freeze(['Meta', 'Rider', 'Heat', 'Moment', 'Stop', 'Trait'])
// Each relationship type with the labels at its ends, for the row dump's restore.
export const TYPES = Object.freeze({
  RODE: ['Rider', 'Heat'],
  BEAT: ['Rider', 'Rider'],
  IN: ['Moment', 'Heat'],
  BY: ['Moment', 'Rider'],
  PASSED: ['Moment', 'Rider'],
  AT_STOP: ['Heat', 'Stop'],
  PERSONA: ['Rider', 'Trait'],
})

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
// from the dump. Nodes carry the dump id as _k until the relationships are linked.
const restoreKey = (label) =>
  statement(
    `career.restoreKey.${label}`,
    `CREATE INDEX restore_${label} FOR (n:${label}) ON (n._k)`,
    'schema',
    null,
  )
const dropKey = (label) => statement(`career.dropKey.${label}`, `DROP INDEX restore_${label}`, 'schema', null)
const restoreNode = (label) =>
  statement(
    `career.restoreNodes.${label}`,
    `UNWIND $rows AS row CREATE (n:${label}) SET n = row.props, n._k = row.id`,
    'write',
    null,
  )
const restoreRel = (type, [from, to]) =>
  statement(
    `career.restoreRels.${type}`,
    `UNWIND $rows AS row
     MATCH (a:${from}) WHERE a._k = row.a
     MATCH (b:${to}) WHERE b._k = row.b
     CREATE (a)-[r:${type}]->(b) SET r = row.props`,
    'write',
    null,
  )
const fromEntries = (keys, make) => Object.freeze(Object.fromEntries(keys.map((k) => [k, make(k)])))
export const restore = Object.freeze({
  keys: fromEntries(LABELS, restoreKey),
  drops: fromEntries(LABELS, dropKey),
  nodes: fromEntries(LABELS, restoreNode),
  rels: fromEntries(Object.keys(TYPES), (type) => restoreRel(type, TYPES[type])),
  clearKeys: statement('career.clearKeys', 'MATCH (n) WHERE n._k IS NOT NULL REMOVE n._k', 'write', null),
})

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

// What the page may name. Migrations, the dump and the restore run only inside the worker.
export const catalog = Object.freeze({
  reads: [readMeta, riders],
  writes: [saveRiders],
})
