import { statement } from './index.js'

// Writes, run in this order by scripts/relate/provenance.mjs. Row-variable predicates stay in WHERE (relatedb/relate#2165).
// $assets: [{path}], the shipped release.
export const loadAssets = statement(
  'provenance.loadAssets',
  `UNWIND $assets AS a
   CREATE (:Asset {path: a.path})`,
  'write',
  null,
)

// $sources: [{name, licence, thirdParty}]
export const loadSources = statement(
  'provenance.loadSources',
  `UNWIND $sources AS s
   CREATE (:Source {name: s.name, licence: s.licence, thirdParty: s.thirdParty})`,
  'write',
  null,
)

// $credits: [{name, text}], name being the source's.
export const loadCredits = statement(
  'provenance.loadCredits',
  `UNWIND $credits AS c
   MATCH (s:Source) WHERE s.name = c.name
   CREATE (s)-[:CREDITED_BY]->(:Credit {text: c.text})`,
  'write',
  null,
)

// $pairs: [{path, name}]
export const loadAssetSources = statement(
  'provenance.loadAssetSources',
  `UNWIND $pairs AS p
   MATCH (a:Asset) WHERE a.path = p.path
   MATCH (s:Source) WHERE s.name = p.name
   CREATE (a)-[:FROM]->(s)`,
  'write',
  null,
)

// Every statement reads the Asset-FROM-Source and Source-CREDITED_BY-Credit graph.
export const assetsWithoutSource = statement(
  'provenance.assetsWithoutSource',
  `MATCH (a:Asset)
   OPTIONAL MATCH (a)-[:FROM]->(s:Source)
   WITH a, s WHERE s IS NULL
   RETURN a.path AS asset ORDER BY asset`,
  'read',
  5,
)

// $credits is the text of public/credits.txt.
export const missingCredits = statement(
  'provenance.missingCredits',
  `MATCH (a:Asset)-[:FROM]->(s:Source)-[:CREDITED_BY]->(c:Credit)
   WHERE s.thirdParty = true AND NOT $credits CONTAINS c.text
   RETURN a.path AS asset, s.name AS source, c.text AS text ORDER BY asset, text`,
  'read',
  5,
)

// $names: every source name a credit or an asset entry refers to. A name with no :Source
// would otherwise drop out of the loads above unseen.
export const unknownSources = statement(
  'provenance.unknownSources',
  `UNWIND $names AS name
   OPTIONAL MATCH (s:Source) WHERE s.name = name
   WITH name, s WHERE s IS NULL
   RETURN DISTINCT name AS source ORDER BY source`,
  'read',
  5,
)

export const unusedSources = statement(
  'provenance.unusedSources',
  `MATCH (s:Source)
   OPTIONAL MATCH (a:Asset)-[:FROM]->(s)
   WITH s, count(a) AS shipped WHERE shipped = 0
   RETURN s.name AS source ORDER BY source`,
  'read',
  5,
)
