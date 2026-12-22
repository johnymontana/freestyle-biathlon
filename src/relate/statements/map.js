// One rider's private piste (#50). These share the mind's handle.
import { statement } from './index.js'

export const cellId = statement(
  'map.cellId',
  'CREATE CONSTRAINT mcell_id FOR (c:MCell) REQUIRE c.id IS UNIQUE',
  'schema',
  null,
)

// Create the properties with the cell. A separate SET appends an
// extra operation per property to the in-memory write-ahead log.
export const loadCells = statement(
  'map.loadCells',
  `UNWIND $cells AS c
   CREATE (:MCell {id: c.id, ice: c.ice, well: c.well, powder: c.powder, goodLine: c.goodLine, tree: c.tree, snow: c.snow})`,
  'write',
  null,
)

// Seek the batch's distinct endpoints once. Looking up both ends of every
// edge separately in a transaction rescans its pending inserts in Relate 1.7.
// Edge offsets refer to this batch in ascending lattice id order.
export const loadEdges = statement(
  'map.loadEdges',
  `MATCH (c:MCell) WHERE c.id IN $ids
   WITH c ORDER BY c.id WITH collect(c) AS cells
   UNWIND $edges AS e WITH cells[e[0]] AS a, cells[e[1]] AS b, e
   CREATE (a)-[:MGLIDE {base: e[2], cost: e[3]}]->(b)`,
  'write',
  null,
)

// Enter the strip just before its first station and leave after its last.
// Each station has one incoming edge that a trial can price by cell key.
// The two MCUT edges keep the ordinary planner and piste repricer out.
export const loadCut = statement(
  'map.loadCut',
  `MATCH (a:MCell {id: $entry}), (b:MCell {id: $to})
   UNWIND range($first - 1, $last) AS station
   CREATE (c:CutCell {entry: $entry, station: station, key: toString($entry) + ':' + toString(station)})
   WITH a, b, c ORDER BY c.station
   WITH a, b, collect(c) AS cells
   WITH a, b, cells[0] AS gate, last(cells) AS exitCell, cells
   CREATE (a)-[:MCUT]->(gate), (exitCell)-[:MCUT {cost: $unit}]->(b)
   WITH cells UNWIND range(1, size(cells)-1) AS i
   WITH cells[i-1] AS src, cells[i] AS dst
   CREATE (src)-[:MGLIDE {cost: $unit}]->(dst)`,
  'write',
  null,
)

// Each sighting replaces that kind's multiplier, never compounding the cost
// when the same patch comes into view again.
export const changeCost = statement(
  'map.reprice',
  `UNWIND $changes AS p MATCH (c:MCell) WHERE c.id = p.id
   SET c += p.factors
   WITH c MATCH (c)<-[e:MGLIDE]-()
   WITH c, e, coalesce(e.base, e.cost) AS b
   WITH e, b, b * coalesce(c.ice, 1) * coalesce(c.well, 1)
                * coalesce(c.powder, 1) * coalesce(c.goodLine, 1) * coalesce(c.tree, 1) * coalesce(c.snow, 1) AS price
   WHERE e.cost <> price
   FOREACH (_ IN CASE WHEN e.base IS NULL THEN [1] ELSE [] END | SET e.base = b)
   SET e.cost = price`,
  'write',
  0.5,
)

// Piste ids are station × 9 + lane (cellId in lattice.js).
export const shortest = statement(
  'map.replan',
  `MATCH (a:MCell {id: $from}), (b:MCell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>', 'cost') YIELD path, weight
   RETURN weight, [n IN nodes(path) | n.id % 9] AS lanes`,
  'read',
  0.5,
)

// Dijkstra skips unpriced edges without a default weight. Only the trial
// opens the entrance. Before and after it, both planners see the piste.
export const trialRoute = statement(
  'map.trialRoute',
  `MATCH (a:MCell {id: $from}), (b:MCell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>|MCUT>', 'cost') YIELD path, weight
   RETURN weight, length(path) AS hops`,
  'read',
  0.5,
)
