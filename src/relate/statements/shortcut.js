import { statement } from './index.js'

// Only ice and well beliefs carry the indexed spot coordinates used by
// mind.turn. As in that read, pass the one run as a list so the
// engine can filter the indexed coordinates together.
// One patch can cover several lanes on the narrow line (#151). Count only
// the strongest belief per station. Keep its lane to see whether
// the rider has a clear straight line. Cypher compares lists in order, so
// max([confidence, -lane]) breaks confidence ties in favour of the lower lane.
// The rider crosses the gate once. Even when earlier heats left several
// scars, charge one recovery and stop searching at the first nearby scar.
// Aggregate first so the scar check also runs when no ice was reported.
export const conditions = statement(
  'mind.shortcut',
  `MATCH (b:Belief)
   WHERE b.run IN $runs AND b.lane IN $lanes AND b.st >= $first AND b.st <= $last
   WITH b.st AS station, max([b.conf, -b.lane]) AS best
   WITH collect([station, $unit + best[0] * $loss]) AS prices, sum(best[0]) AS ice,
        count(DISTINCT CASE WHEN best[0] >= $threshold THEN best[1] END) AS blocked
   RETURN prices, ice, $traffic / 2.0 + $recovery * (
     CASE WHEN EXISTS {
       MATCH (scar:Scar)
       WHERE scar.run IN $runs AND point.distance(scar.at, point({x: $d, y: $x})) < 30
     } THEN 1 ELSE 0 END +
     CASE WHEN blocked = size($lanes) THEN $weave ELSE 0 END
   ) AS penalty`,
  'read',
  0.5,
)

// Each CutCell has exactly one incoming edge. The first is MCUT for the
// entrance, each interior one MGLIDE. Unseen stations use the dry price.
export const tryLine = statement(
  'mind.tryLine',
  `MATCH (c:CutCell)<-[e]-()
   WHERE c.key IN $keys
   SET e.cost = $prices[c.key]`,
  'write',
  0.5,
)

// The trial of a shortcut entered from a jump (../trial.js), once its door has a price. The first plan
// may use the door. If it does, the second is the piste alone, so saves is what the way in is worth in
// seconds. No row when the piste is as quick. OPENS says which fork the door belongs to; it points away
// from the cell, since tryLine prices every edge that comes into one.
export const wayIn = statement(
  'mind.wayIn',
  `MATCH (a:MCell {id: $from}), (b:MCell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>|MCUT>', 'cost') YIELD path, weight
   WITH a, b, weight AS through, nodes(path) AS ns
   UNWIND ns AS n
   MATCH (n)-[:OPENS]->(f:Fork)
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>', 'cost') YIELD weight
   RETURN f.i AS fork, weight - through AS saves`,
  'read',
  null,
)

// A cancelled trial must restore these edges before a queued reader runs.
export const stagedPrices = /* @__PURE__ */ statement(
  'check.cut',
  `MATCH (c:CutCell)<-[e]-()
   WHERE c.entry = $entry AND e.cost IS NOT NULL AND (type(e) = 'MCUT' OR e.cost <> $unit)
   RETURN type(e) AS kind, c.station AS station, e.cost AS cost ORDER BY station`,
  'read',
  null,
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
