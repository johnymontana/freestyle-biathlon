// The course graph (#39): one store per course lattice from src/lattice.js.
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
   MATCH (a:Cell) WHERE a.id = e[0]
   MATCH (b:Cell) WHERE b.id = e[1]
   CREATE (a)-[:GLIDE {fast: e[2], safe: e[3], show: e[4], risk: e[5]}]->(b)`,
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
export const linkFeatures = statement(
  'linkFeatures',
  `MATCH (f:Feature)
   MATCH (c:Cell) WHERE c.station = toInteger(round(f.d / 10.0)) AND c.line = f.line
   WITH f, c ORDER BY abs(c.x - f.ax)
   WITH f, head(collect(c)) AS c
   CREATE (f)-[:ON]->(c)`,
  'write',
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
