// The course graph (#39): one store per course lattice from src/relate/lattice.js.
// scripts/relate/course-graph.mjs runs the schema and loads in this order.
import { statement } from './index.js'

export const cellIdUnique = statement(
  'cellIdUnique',
  'CREATE CONSTRAINT cell_id FOR (c:Cell) REQUIRE c.id IS UNIQUE',
  'schema',
  null,
)
export const cellStationIndex = statement(
  'cellStationIndex',
  'CREATE INDEX cell_station FOR (c:Cell) ON (c.station)',
  'schema',
  null,
)
export const cellPosIndex = statement(
  'cellPosIndex',
  'CREATE POINT INDEX cell_pos FOR (c:Cell) ON (c.pos)',
  'schema',
  null,
)
export const featureDIndex = statement(
  'featureDIndex',
  'CREATE INDEX feat_d FOR (f:Feature) ON (f.d)',
  'schema',
  null,
)

export const loadCourse = statement(
  'loadCourse',
  `CREATE (:Course {id: $id, run: $run, name: $name, level: $level, region: $region, west: $west,
    difficulty: $difficulty, length: $length, drop: $drop, stations: $stations,
    format: $format, latticeHash: $hash})`,
  'write',
  null,
)

// Batches of 1,000.
export const loadCells = statement(
  'loadCells',
  `UNWIND $cells AS c
   CREATE (:Cell {id: c.id, key: c.key, station: c.station, lane: c.lane, d: c.d, x: c.x, grade: c.grade,
     ice: c.ice, powder: c.powder, moguls: c.moguls, well: c.well, line: c.line,
     pos: point({x: c.wx, y: c.wz})})`,
  'write',
  null,
)

// Batches of 2,000. Each endpoint has its own MATCH ... WHERE so EXPLAIN shows a
// cell_id seek for both; it runs within 10% of the inline-property form.
export const loadGlides = statement(
  'loadGlides',
  `UNWIND $edges AS e
   MATCH (a:Cell) WHERE a.id = e.from
   MATCH (b:Cell) WHERE b.id = e.to
   CREATE (a)-[:GLIDE {fast: e.fast, safe: e.safe, show: e.show, risk: e.risk}]->(b)`,
  'write',
  null,
)

export const loadFeatures = statement(
  'loadFeatures',
  `UNWIND $features AS f
   CREATE (:Feature {id: f.id, kind: f.kind, d: f.d, x: f.x, ax: f.ax, line: f.line, width: f.width,
     large: f.large})`,
  'write',
  null,
)
export const loadTrees = statement(
  'loadTrees',
  'UNWIND $trees AS t CREATE (:Tree {d: t.d, x: t.x, radius: t.radius, trunk: t.trunk, line: t.line})',
  'write',
  null,
)
export const loadGlades = statement(
  'loadGlades',
  'UNWIND $glades AS g CREATE (:Glade {i: g.i, name: g.name, side: g.side, enter: g.enter, exit: g.exit})',
  'write',
  null,
)

// Links each feature to the nearest cell on its line at its station.
// The station rounding mirrors stationAt in src/relate/lattice.js.
export const linkFeatures = statement(
  'linkFeatures',
  `MATCH (f:Feature)
   MATCH (c:Cell) WHERE c.station = toInteger(round(f.d / toFloat($step))) AND c.line = f.line
   WITH f, c ORDER BY abs(c.x - f.ax)
   WITH f, head(collect(c)) AS c
   CREATE (f)-[:ON]->(c)`,
  'write',
  null,
)

// src/relate/pack.js compares these with the current lattice before it uses a pack (#44).
export const readCourse = statement(
  'readCourse',
  'MATCH (c:Course) RETURN c.run AS run, c.format AS format, c.latticeHash AS hash',
  'read',
  null,
)

export const cellNeighbours = statement(
  'cellNeighbours',
  `MATCH (a:Cell)-[g:GLIDE]->(b:Cell) WHERE a.id = $id
   RETURN b.id AS id, g.fast AS fast, g.safe AS safe, g.show AS show, g.risk AS risk ORDER BY id`,
  'read',
  0.2,
)

// Eight stations of 10 m: the next 80 m after $station.
export const iceAhead = statement(
  'iceAhead',
  `MATCH (c:Cell) WHERE c.station > $station AND c.station <= $station + 8 AND c.ice > $ice
   RETURN c.id AS id ORDER BY id`,
  'read',
  1,
)

export const cellsWithin = statement(
  'cellsWithin',
  `MATCH (c:Cell) WHERE point.distance(c.pos, point({x: $x, y: $y})) < $radius
   RETURN c.id AS id ORDER BY id`,
  'read',
  0.5,
)

export const nextGate = statement(
  'nextGate',
  `MATCH (f:Feature) WHERE f.kind = 'gate' AND f.d > $d
   RETURN f.id AS id, f.d AS d, f.x AS x ORDER BY f.d LIMIT 1`,
  'read',
  0.3,
)

// $weight names a GLIDE cost: 'fast', 'safe' or 'show'. Budget is for a full course.
export const cheapestPath = statement(
  'cheapestPath',
  `MATCH (a:Cell {id: $from}), (b:Cell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'GLIDE>', $weight) YIELD path, weight
   RETURN weight, [n IN nodes(path) | n.id] AS ids`,
  'read',
  5,
)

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
     MATCH (to:Cell) WHERE to.station = toInteger(round(b.d / toFloat($step))) AND to.line = b.line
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
   MATCH (a:Cell) WHERE a.station = 0 AND a.lane = 4
   MATCH (b:Cell) WHERE b.station = k.stations - 1 AND b.lane = 4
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
   WITH k, g, toInteger(ceil(g.enter / toFloat($step))) AS first, toInteger(floor(g.exit / toFloat($step))) AS last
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

// Baked lines (#40). scripts/relate/bake.mjs runs these after the course graph, in this order.
export const lineProfileIndex = statement(
  'lineProfileIndex',
  'CREATE INDEX line_profile FOR (l:Line) ON (l.profile)',
  'schema',
  null,
)

// $profile names a GLIDE cost: 'fast', 'safe' or 'show'. $from is cell 4 and $to is
// cell (stations - 1) * 9 + 4.
export const bakeLine = statement(
  'bakeLine',
  `MATCH (a:Cell) WHERE a.id = $from
   MATCH (b:Cell) WHERE b.id = $to
   CALL apoc.algo.dijkstra(a, b, 'GLIDE>', $profile) YIELD path, weight
   CREATE (l:Line {profile: $profile, cost: weight})
   WITH l, nodes(path) AS ns UNWIND range(0, size(ns) - 1) AS i
   WITH l, i, ns[i] AS n CREATE (l)-[:VIA {i: i}]->(n)`,
  'write',
  null,
)

export const linkLineJumps = statement(
  'linkLineJumps',
  `MATCH (l:Line)-[v:VIA]->(:Cell)<-[:ON]-(j:Feature) WHERE j.kind = 'jump'
   CREATE (l)-[:TAKES {i: v.i}]->(j)`,
  'write',
  null,
)

export const readLine = statement(
  'readLine',
  `MATCH (l:Line)-[v:VIA]->(c:Cell) WHERE l.profile = $profile
   RETURN l.cost AS cost, c.station AS station, c.lane AS lane, c.x AS x, c.line AS line ORDER BY v.i`,
  'read',
  null,
)

export const readLineJumps = statement(
  'readLineJumps',
  `MATCH (l:Line)-[t:TAKES]->(j:Feature) WHERE l.profile = $profile
   RETURN j.id AS id ORDER BY t.i, id`,
  'read',
  null,
)

// Par, pass zones and pinch points (#41). scripts/relate/bake.mjs runs these after the lines.
// $ids: the cell ids scripts/relate/bake.mjs zones() finds from the fast cost-to-go.
export const markPassZones = statement(
  'markPassZones',
  'UNWIND $ids AS id MATCH (c:Cell) WHERE c.id = id SET c:PassZone',
  'write',
  null,
)
export const markPinches = statement(
  'markPinches',
  'UNWIND $ids AS id MATCH (c:Cell) WHERE c.id = id SET c:Pinch',
  'write',
  null,
)

// $crashes and $passes: one count per cell, indexed by cell id.
export const setCellCounts = statement(
  'setCellCounts',
  'MATCH (c:Cell) SET c.crashes = $crashes[c.id], c.passes = $passes[c.id]',
  'write',
  null,
)

// $splits: [{mark, d, expert, field}], one per 50 m mark from the start.
export const loadPar = statement(
  'loadPar',
  `MATCH (k:Course)
   UNWIND $splits AS s
   CREATE (x:Split {mark: s.mark, d: s.d})
   CREATE (x)-[:PAR {profile: 'expert', t: s.expert}]->(k)
   CREATE (x)-[:PAR {profile: 'field', t: s.field}]->(k)`,
  'write',
  null,
)

// $profile: 'expert' or 'field'.
export const readPar = statement(
  'readPar',
  `MATCH (x:Split)-[p:PAR]->(:Course) WHERE p.profile = $profile
   RETURN p.t AS t ORDER BY x.mark`,
  'read',
  null,
)

// The ten cells with the most tree strikes.
export const readHot = statement(
  'readHot',
  `MATCH (c:Cell) WHERE c.crashes > 0
   RETURN c.station AS station, c.lane AS lane, c.crashes AS crashes
   ORDER BY crashes DESC, station, lane LIMIT 10`,
  'read',
  null,
)

// Trick fits (#42). scripts/relate/bake.mjs runs these after the par, in this order.
// $combos: each distinct list of move names, keys of moves in src/freestyle.js.
export const loadCombos = statement(
  'loadCombos',
  'UNWIND $combos AS moves CREATE (:Combo {moves: moves})',
  'write',
  null,
)

// $fits: [{id, speed, i, moves, score, margin}], the best three per jump feature id and
// speed ('slow', 'typical' or 'fast'), i from 0 for the best.
export const loadFits = statement(
  'loadFits',
  `UNWIND $fits AS f
   MATCH (j:Feature) WHERE j.id = f.id
   MATCH (c:Combo) WHERE c.moves = f.moves
   CREATE (j)-[:FITS {speed: f.speed, score: f.score, margin: f.margin, i: f.i}]->(c)`,
  'write',
  null,
)

export const readFits = statement(
  'readFits',
  `MATCH (j:Feature)-[r:FITS]->(c:Combo)
   RETURN j.id AS id, r.speed AS speed, r.i AS i, c.moves AS moves, r.score AS score, r.margin AS margin
   ORDER BY id, speed, i`,
  'read',
  null,
)

// The jumps a baked line takes that allow a three-move combination with at least 0.2 s of
// margin at any approach speed. $profile: 'fast', 'safe' or 'show'.
export const threeMoveJumps = statement(
  'threeMoveJumps',
  `MATCH (l:Line)-[:TAKES]->(j:Feature)-[r:FITS]->(c:Combo)
   WHERE l.profile = $profile AND size(c.moves) = 3 AND r.margin >= 0.2
   RETURN DISTINCT j.id AS id ORDER BY id`,
  'read',
  null,
)
