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
    format: $format, latticeHash: $hash, step: $step, centreLane: $centreLane})`,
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
  'UNWIND $glades AS g CREATE (:Glade {i: g.i, name: g.name, side: g.side, type: g.type, enter: g.enter, exit: g.exit})',
  'write',
  null,
)

// Links each feature to the nearest cell on its line at its station, chosen by reduce
// rather than by row order before collect, which Cypher does not promise to keep.
// The station rounding mirrors stationAt in src/relate/lattice.js, with the step stored on :Course.
export const linkFeatures = statement(
  'linkFeatures',
  `MATCH (k:Course)
   MATCH (f:Feature)
   MATCH (c:Cell) WHERE c.station = toInteger(round(f.d / toFloat(k.step))) AND c.line = f.line
   WITH f, collect(c) AS cells
   WITH f, reduce(best = head(cells), c IN cells |
     CASE WHEN abs(c.x - f.ax) < abs(best.x - f.ax) THEN c ELSE best END) AS c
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

export const cellNeighbours = /* @__PURE__ */ statement(
  'cellNeighbours',
  `MATCH (a:Cell)-[g:GLIDE]->(b:Cell) WHERE a.id = $id
   RETURN b.id AS id, g.fast AS fast, g.safe AS safe, g.show AS show, g.risk AS risk ORDER BY id`,
  'read',
  0.2,
)

// Eight stations of 10 m: the next 80 m after $station.
export const iceAhead = /* @__PURE__ */ statement(
  'iceAhead',
  `MATCH (c:Cell) WHERE c.station > $station AND c.station <= $station + 8 AND c.ice > $ice
   RETURN c.id AS id ORDER BY id`,
  'read',
  1,
)

export const cellsWithin = /* @__PURE__ */ statement(
  'cellsWithin',
  `MATCH (c:Cell) WHERE point.distance(c.pos, point({x: $x, y: $y})) < $radius
   RETURN c.id AS id ORDER BY id`,
  'read',
  0.5,
)

export const nextGate = /* @__PURE__ */ statement(
  'nextGate',
  `MATCH (f:Feature) WHERE f.kind = 'gate' AND f.d > $d
   RETURN f.id AS id, f.d AS d, f.x AS x ORDER BY f.d LIMIT 1`,
  'read',
  0.3,
)

// $weight names a GLIDE cost: 'fast', 'safe' or 'show'. Budget is for a full course.
export const cheapestPath = /* @__PURE__ */ statement(
  'cheapestPath',
  `MATCH (a:Cell {id: $from}), (b:Cell {id: $to})
   CALL apoc.algo.dijkstra(a, b, 'GLIDE>', $weight) YIELD path, weight
   RETURN weight, [n IN nodes(path) | n.id] AS ids`,
  'read',
  5,
)

// Baked lines (#40). scripts/relate/bake.mjs runs these after the course graph, in this order.
export const lineProfileIndex = /* @__PURE__ */ statement(
  'lineProfileIndex',
  'CREATE INDEX line_profile FOR (l:Line) ON (l.profile)',
  'schema',
  null,
)

// $profile names a GLIDE cost: 'fast', 'safe' or 'show'. $from is cell 4 and $to is
// cell (stations - 1) * 9 + 4.
export const bakeLine = /* @__PURE__ */ statement(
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

export const linkLineJumps = /* @__PURE__ */ statement(
  'linkLineJumps',
  `MATCH (l:Line)-[v:VIA]->(:Cell)<-[:ON]-(j:Feature) WHERE j.kind = 'jump'
   CREATE (l)-[:TAKES {i: v.i}]->(j)`,
  'write',
  null,
)

export const readLine = /* @__PURE__ */ statement(
  'readLine',
  `MATCH (l:Line)-[v:VIA]->(c:Cell) WHERE l.profile = $profile
   RETURN l.cost AS cost, c.station AS station, c.lane AS lane, c.x AS x, c.line AS line ORDER BY v.i`,
  'read',
  null,
)

export const readLineJumps = /* @__PURE__ */ statement(
  'readLineJumps',
  `MATCH (l:Line)-[t:TAKES]->(j:Feature) WHERE l.profile = $profile
   RETURN j.id AS id ORDER BY t.i, id`,
  'read',
  null,
)

// Par, pass zones and pinch points (#41). scripts/relate/bake.mjs runs these after the lines.
// $ids: the cell ids scripts/relate/bake.mjs zones() finds from the fast cost-to-go.
export const markPassZones = /* @__PURE__ */ statement(
  'markPassZones',
  'UNWIND $ids AS id MATCH (c:Cell) WHERE c.id = id SET c:PassZone',
  'write',
  null,
)
export const markPinches = /* @__PURE__ */ statement(
  'markPinches',
  'UNWIND $ids AS id MATCH (c:Cell) WHERE c.id = id SET c:Pinch',
  'write',
  null,
)

// $crashes and $passes: one count per cell, indexed by cell id.
export const setCellCounts = /* @__PURE__ */ statement(
  'setCellCounts',
  'MATCH (c:Cell) SET c.crashes = $crashes[c.id], c.passes = $passes[c.id]',
  'write',
  null,
)

// The ten cells with the most tree strikes.
export const readHot = /* @__PURE__ */ statement(
  'readHot',
  `MATCH (c:Cell) WHERE c.crashes > 0
   RETURN c.station AS station, c.lane AS lane, c.crashes AS crashes
   ORDER BY crashes DESC, station, lane LIMIT 10`,
  'read',
  null,
)

// Trick fits (#42). scripts/relate/bake.mjs runs these after the par, in this order.
// $combos: each distinct list of move names, keys of moves in src/freestyle.js.
export const loadCombos = /* @__PURE__ */ statement(
  'loadCombos',
  'UNWIND $combos AS moves CREATE (:Combo {moves: moves})',
  'write',
  null,
)

// $fits: [{id, speed, i, moves, score, margin}], the best three per jump feature id and
// speed ('slow', 'typical' or 'fast'), i from 0 for the best.
export const loadFits = /* @__PURE__ */ statement(
  'loadFits',
  `UNWIND $fits AS f
   MATCH (j:Feature) WHERE j.id = f.id
   MATCH (c:Combo) WHERE c.moves = f.moves
   CREATE (j)-[:FITS {speed: f.speed, score: f.score, margin: f.margin, i: f.i}]->(c)`,
  'write',
  null,
)

export const readFits = /* @__PURE__ */ statement(
  'readFits',
  `MATCH (j:Feature)-[r:FITS]->(c:Combo)
   RETURN j.id AS id, r.speed AS speed, r.i AS i, c.moves AS moves, r.score AS score, r.margin AS margin
   ORDER BY id, speed, i`,
  'read',
  null,
)

// The jumps a baked line takes that allow a three-move combination with at least 0.2 s of
// margin at any approach speed. $profile: 'fast', 'safe' or 'show'.
export const threeMoveJumps = /* @__PURE__ */ statement(
  'threeMoveJumps',
  `MATCH (l:Line)-[:TAKES]->(j:Feature)-[r:FITS]->(c:Combo)
   WHERE l.profile = $profile AND size(c.moves) = 3 AND r.margin >= 0.2
   RETURN DISTINCT j.id AS id ORDER BY id`,
  'read',
  null,
)

// One immutable projection per world, ranked as inView so a rider takes just the first two
// cells within its own sight. No cell outside that window reaches a mind.
export const snow = statement(
  'course.snow',
  `MATCH (c:Cell) WHERE c.line = -1 AND (c.ice > 0.3 OR c.well > 0.2)
   RETURN c.key AS key, c.station AS st, c.lane AS lane, c.ice AS ice, c.well AS well
   ORDER BY c.ice + c.well DESC, key`,
  'read',
  30,
)
