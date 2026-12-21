import { statement } from './index.js'

// One line through a shortcut, in its own lane numbering (#151). On a
// narrowing approach the marks the rider remembers at the gate matter too.
export const conditions = statement(
  'mind.shortcut',
  `MATCH (s:Spot)<-[:ABOUT]-(b:Belief)
   WHERE s.run = $run AND s.lane = $lane AND b.kind IN ['ice','well']
   WITH sum(b.conf) AS ice
   OPTIONAL MATCH (scar:Scar)
   WHERE scar.run = $run AND point.distance(scar.at, point({x: $d, y: $x})) < 30
   RETURN ice, count(scar) AS scars`,
  'read',
  0.5,
)

// The centre line has no lateral choice, so its temporary edge carries
// the sum of the prices into its cells. The whole piste remains available.
export const tryLine = statement(
  'mind.tryLine',
  `MATCH (a:MCell {id: $entry}), (b:MCell {id: $to})
   CREATE (a)-[:MGLIDE {cost: $cost}]->(b)`,
  'write',
  0.5,
)

// Checksum inputs for tests only. Cover every label, property and endpoint,
// including parallel edges with otherwise identical properties.
export const allNodes = /* @__PURE__ */ statement(
  'check.nodes',
  'MATCH (n) RETURN id(n) AS id, labels(n) AS labels, properties(n) AS props ORDER BY id',
  'read',
  null,
)
export const allEdges = /* @__PURE__ */ statement(
  'check.edges',
  'MATCH (a)-[r]->(b) RETURN id(r) AS id, id(a) AS src, id(b) AS dst, type(r) AS kind, properties(r) AS props ORDER BY id',
  'read',
  null,
)
