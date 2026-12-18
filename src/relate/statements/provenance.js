import { statement } from './index.js'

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
