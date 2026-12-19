import { statement } from './index.js'

// Course lint (#35). Each rule returns one row per offence and nothing for a clean course.
// Positions compare in the course frame: features use ax, cells and trees store absolute x.

// Consecutive gates on one line: the next gate's cells within its width are reachable
// from the cell under the gate before it.
export const lintGateReach = statement(
  'lintGateReach',
  `MATCH (k:Course)
   MATCH (a:Feature)-[:ON]->(from:Cell) WHERE a.kind = 'gate'
   MATCH (b:Feature) WHERE b.kind = 'gate' AND b.line = a.line AND b.d > a.d
   WITH k, a, from, b ORDER BY b.d
   WITH k, a, from, head(collect(b)) AS b
   WHERE NOT EXISTS {
     MATCH (to:Cell) WHERE to.station = toInteger(round(b.d / toFloat(k.step))) AND to.line = b.line
       AND abs(to.x - b.ax) <= b.width
     CALL apoc.algo.dijkstra(from, to, 'GLIDE>', 'fast') YIELD path
     RETURN path
   }
   RETURN k.id AS course, k.run AS run, 'gate-reach' AS rule,
     'line ' + b.line + ' gate d ' + b.d + ' from gate d ' + a.d AS position
   ORDER BY b.line, b.d`,
  'read',
  null,
)

// The centre lane at the start reaches the centre lane at the finish under every weight.
export const lintStartFinish = statement(
  'lintStartFinish',
  `MATCH (k:Course)
   MATCH (a:Cell) WHERE a.station = 0 AND a.lane = k.centreLane
   MATCH (b:Cell) WHERE b.station = k.stations - 1 AND b.lane = k.centreLane
   UNWIND ['fast', 'safe', 'show'] AS weight
   WITH k, a, b, weight
   WHERE NOT EXISTS {
     CALL apoc.algo.dijkstra(a, b, 'GLIDE>', weight) YIELD path
     RETURN path
   }
   RETURN k.id AS course, k.run AS run, 'start-finish' AS rule, weight AS position
   ORDER BY weight`,
  'read',
  null,
)

// Each fork has a path from the piste into its first station, through the fork
// to its last station and back onto the piste.
export const lintForkPassable = statement(
  'lintForkPassable',
  `MATCH (k:Course)
   MATCH (g:Glade)
   WITH k, g, toInteger(ceil(g.enter / toFloat(k.step))) AS first, toInteger(floor(g.exit / toFloat(k.step))) AS last
   WHERE NOT EXISTS {
     MATCH (p:Cell)-[:GLIDE]->(e:Cell) WHERE p.line = -1 AND e.line = g.i AND e.station = first
     MATCH (x:Cell)-[:GLIDE]->(q:Cell) WHERE q.line = -1 AND x.line = g.i AND x.station = last
     CALL apoc.algo.dijkstra(e, x, 'GLIDE>', 'fast') YIELD path
     RETURN path
   }
   RETURN k.id AS course, k.run AS run, 'fork-passable' AS rule, g.name AS position
   ORDER BY g.i`,
  'read',
  null,
)

// No crystal within a tree's radius + 1.0 m on the same line.
export const lintGemTree = statement(
  'lintGemTree',
  `MATCH (k:Course)
   MATCH (f:Feature) WHERE f.kind = 'gem'
   MATCH (t:Tree) WHERE t.line = f.line AND sqrt((t.d - f.d) ^ 2 + (t.x - f.ax) ^ 2) < t.radius + 1.0
   RETURN k.id AS course, k.run AS run, 'gem-tree' AS rule,
     'line ' + f.line + ' gem d ' + f.d + ' x ' + f.ax + ' tree d ' + t.d + ' x ' + t.x AS position
   ORDER BY f.line, f.d, t.d`,
  'read',
  null,
)

// $landings: [{line, d, lo, hi}], one per jump, keyed by its line and take-off d. The
// cells on the jump's line between lo and hi and within its width must have ice < 0.5.
// One row per jump that has any icy cell there.
export const lintJumpIce = statement(
  'lintJumpIce',
  `MATCH (k:Course)
   UNWIND $landings AS l
   MATCH (f:Feature) WHERE f.kind = 'jump' AND f.line = l.line AND f.d = l.d
   MATCH (c:Cell) WHERE c.line = f.line AND c.d >= l.lo AND c.d <= l.hi
     AND abs(c.x - f.ax) <= f.width AND c.ice >= 0.5
   WITH k, f, min(c.d) AS from, max(c.d) AS to
   RETURN k.id AS course, k.run AS run, 'jump-ice' AS rule,
     'line ' + f.line + ' jump d ' + f.d + ' lands on ice at d ' + from + ' to ' + to AS position
   ORDER BY f.line, f.d`,
  'read',
  null,
)

// No tree within 1.5 m of a gate's centre line, from one station before the gate to one after.
export const lintGateTree = statement(
  'lintGateTree',
  `MATCH (k:Course)
   MATCH (f:Feature) WHERE f.kind = 'gate'
   MATCH (t:Tree) WHERE t.line = f.line AND abs(t.d - f.d) <= 10 AND abs(t.x - f.ax) < 1.5
   RETURN k.id AS course, k.run AS run, 'gate-tree' AS rule,
     'line ' + f.line + ' gate d ' + f.d + ' x ' + f.ax + ' tree d ' + t.d + ' x ' + t.x AS position
   ORDER BY f.line, f.d, t.d`,
  'read',
  null,
)

// The rules in report order. Each takes the same parameters, $landings from
// scripts/relate/course-lint.mjs; the station size and centre lane are read from :Course.
export const rules = [
  lintGateReach,
  lintStartFinish,
  lintForkPassable,
  lintGemTree,
  lintJumpIce,
  lintGateTree,
]
