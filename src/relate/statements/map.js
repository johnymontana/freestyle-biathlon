// One rider's private piste (#50). These share the mind's handle and seed transaction.
import { statement } from './index.js'

export const cellId = statement(
  'map.cellId',
  'CREATE CONSTRAINT mcell_id FOR (c:MCell) REQUIRE c.id IS UNIQUE',
  'schema',
  null,
)

export const loadCells = statement(
  'map.loadCells',
  'UNWIND $cells AS c CREATE (n:MCell) SET n = c',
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

// A shortcut only has a price during a trial. The ordinary route planner
// and snow updates traverse MGLIDE exclusively.
export const loadCut = statement(
  'map.loadCut',
  `MATCH (a:MCell {id: $entry}), (b:MCell {id: $to})
   CREATE (a)-[:MCUT]->(b)`,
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
   SET e.base = b, e.cost = b * coalesce(c.ice, 1) * coalesce(c.well, 1)
                       * coalesce(c.powder, 1) * coalesce(c.goodLine, 1)`,
  'write',
  0.5,
)

export const shortest = statement(
  'map.replan',
  `MATCH (a:MCell {id: $from}), (b:MCell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>', 'cost') YIELD path, weight
   RETURN weight, [n IN nodes(path) | n.lane] AS lanes`,
  'read',
  0.5,
)

// The forward path from the sign to this merge spans one fork. The fifth
// argument supplies the trial price only for the unpriced MCUT. All the
// piste edges have their own costs, including previous snow updates.
export const trialRoute = statement(
  'map.trialRoute',
  `MATCH (t:Trial), (a:MCell {id: $from}), (b:MCell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'MGLIDE>|MCUT>', 'cost', t.cost) YIELD path, weight
   RETURN weight, length(path) AS hops`,
  'read',
  0.5,
)
