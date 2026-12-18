import { statement } from './index.js'

// Writes, run in this order by scripts/relate/provenance.mjs. Row-variable predicates stay in WHERE (relatedb/relate#2165).
export const loadBuilds = statement(
  'provenance.loadBuilds',
  `UNWIND $builds AS b
   CREATE (:Build {name: b.name})`,
  'write',
  null,
)

// $assets: [{path, build}]
export const loadAssets = statement(
  'provenance.loadAssets',
  `UNWIND $assets AS a
   MATCH (b:Build) WHERE b.name = a.build
   CREATE (:Asset {path: a.path})-[:IN_BUILD]->(b)`,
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

// Every statement reads the Asset-FROM-Source, Source-CREDITED_BY-Credit and Asset-IN_BUILD-Build graph.
export const assetsWithoutSource = statement(
  'provenance.assetsWithoutSource',
  `MATCH (a:Asset)-[:IN_BUILD]->(:Build)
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

export const unusedSources = statement(
  'provenance.unusedSources',
  `MATCH (s:Source)
   OPTIONAL MATCH (a:Asset)-[:FROM]->(s)
   WITH s, count(a) AS shipped WHERE shipped = 0
   RETURN s.name AS source ORDER BY source`,
  'read',
  5,
)
