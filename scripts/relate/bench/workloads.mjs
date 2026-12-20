// The Relate benchmark suite from the feasibility study (#26), shared by
// node.mjs and bench.html. No Node imports, so it runs on a page too.
// env: { RelateDb, isWasmTrap, memory, quick, grid, packs, first, initMs, log }
// Statements stay here until the catalog holds them. Node defines __RELATE__ before importing
// this module, because engine.js reads it.
import { lines, makeCourse } from '../../../src/geo.js'
import { randomFrom } from '../../../src/botany.js'
import { createEngine } from '../../../src/relate/engine.js'
import { CENTRE_LANE, cellId, courseLattice, latticeHash } from '../../../src/relate/lattice.js'
import { batches, execute, now } from '../../../src/relate/execute.js'
import { openWorld } from '../../../src/relate/pack.js'
import * as courseCatalog from '../../../src/relate/statements/course.js'
import { sample, sampleStats } from '../measure.mjs'

// The course whose pack the start-up workload opens.
export const PACK_COURSE = 'rising-wolf'

const r4 = (v) => Math.round(v * 10000) / 10000
const r1 = (v) => Math.round(v * 10) / 10

// Median, 95th percentile and worst case of samples in ms, rounded for the table.
export function stats(samples) {
  const { median, p95, worst } = sampleStats(samples)
  return { median: r4(median), p95: r4(p95), worst: r4(worst) }
}

const WARMUP = [
  ['CREATE CONSTRAINT k_id FOR (k:K) REQUIRE k.id IS UNIQUE', null],
  ['UNWIND range(1, 200) AS i CREATE (:K {id: i, s: i % 20})', null],
  [
    'UNWIND range(1, 199) AS i MATCH (a:K), (b:K) WHERE a.id = i AND b.id = i + 1 CREATE (a)-[:N {c: 1.5}]->(b)',
    null,
  ],
  ['MATCH (a:K {id: $a})-[:N*1..4]->(b) RETURN b.id AS id', { a: 5 }],
  [
    "MATCH (a:K {id: 1}), (b:K {id: 150}) CALL apoc.algo.dijkstra(a, b, 'N>', 'c') YIELD weight RETURN weight",
    null,
  ],
  ['MERGE (k:K {id: $id}) ON CREATE SET k.s = 1 ON MATCH SET k.s = k.s + 1', { id: 7 }],
  [
    'MATCH (k:K) WHERE k.s = $s RETURN COLLECT { MATCH (k)-[:N]->(n) RETURN n.id } AS next, k.id AS id',
    { s: 3 },
  ],
  ['MATCH (k:K {id: $id}) SET k.t = $t', { id: 9, t: 1.5 }],
  ['MATCH (k:K) RETURN k.s AS s, count(*) AS n, avg(k.id) AS mean ORDER BY n DESC LIMIT 5', null],
]

const DJ =
  "MATCH (a:Cell {id: $a}), (b:Cell {id: $b}) CALL apoc.algo.dijkstra(a, b, 'GLIDE>', $w) YIELD path, weight RETURN weight, [n IN nodes(path) | n.lane] AS lanes"
const SEE =
  'MATCH (c:Cell) WHERE c.station >= $s AND c.station < $s + 8 AND c.lane >= $l - 1 AND c.lane <= $l + 1 AND c.ice > 0.3 RETURN c.key AS key, c.station AS st, c.lane AS lane, c.ice AS ice ORDER BY c.ice DESC LIMIT 2'
const OBSERVE =
  "MERGE (s:Spot {key: $spot}) ON CREATE SET s.run = $run, s.station = $st, s.lane = $lane MERGE (b:Belief {key: $key}) ON CREATE SET b.kind = $kind, b.conf = $conf, b.t = $t, b.source = 'saw' ON MATCH SET b.conf = (b.conf + $conf) / 2, b.t = $t MERGE (b)-[:ABOUT]->(s)"
const EPISODE = 'CREATE (:Episode {heat: $heat, kind: $kind, station: $st, outcome: $outcome, v: $v})'
const GRUDGE =
  'MATCH (:Self)-[f:FEELS]->(r:Rival {id: $id}) SET f.grudge = f.grudge + $d, f.losses = f.losses + 1'
const DECIDE =
  'MATCH (me:Self) RETURN COLLECT { MATCH (s:Spot)<-[:ABOUT]-(b:Belief) WHERE s.station >= $s AND s.station < $s + 8 AND s.run = $run RETURN {st: s.station, lane: s.lane, kind: b.kind, conf: b.conf} } AS beliefs, COLLECT { MATCH (a:Step {station: $s})-[:THEN*0..4]->(n:Step) RETURN {st: n.station, lane: n.lane, action: n.action} } AS steps, COLLECT { MATCH (me)-[f:FEELS]->(r:Rival) WHERE r.id IN $near RETURN {id: r.id, grudge: f.grudge, respect: f.respect} } AS feelings'
const TELL =
  'MATCH (b:Belief)-[:ABOUT]->(s:Spot) WHERE b.conf > 0.5 AND s.run = 13 RETURN b.key AS key, b.kind AS kind, b.conf AS conf, s.key AS spot, s.station AS station, s.lane AS lane ORDER BY b.t DESC LIMIT $k'
const HEAR =
  'UNWIND $facts AS f MERGE (s:Spot {key: f.spot}) ON CREATE SET s.run = 13, s.station = f.station, s.lane = f.lane MERGE (b:Belief {key: f.key}) ON CREATE SET b.kind = f.kind, b.conf = f.conf * $trust, b.t = $t, b.source = $from ON MATCH SET b.conf = CASE WHEN f.conf * $trust > b.conf THEN f.conf * $trust ELSE b.conf END MERGE (b)-[:ABOUT]->(s)'
const INSERT =
  'MATCH (r:Rider {id: $rider}) OPTIONAL MATCH (r)-[l:LAST]->(p:Event) CREATE (e:Event {seq: $seq, t: $t, d: $d, x: $x, kind: $kind, msg: $msg, score: $score})-[:BY]->(r), (r)-[:LAST]->(e) FOREACH (x IN CASE WHEN p IS NULL THEN [] ELSE [p] END | CREATE (x)-[:NEXT]->(e)) DELETE l'
const PASSED = 'MATCH (e:Event {seq: $seq}), (b:Rider {id: $passed}) CREATE (e)-[:PASSED]->(b)'
const POLL = 'MATCH (e:Event) WHERE e.t > $t - 2 AND e.t <= $t RETURN e.kind AS kind, count(*) AS n'

const NAMES = ['Ada', 'Bjorn', 'Chen', 'Dara', 'Eli', 'Freya', 'Gus', 'Hana']
const EVENT_KINDS = ['trick', 'trick', 'trick', 'score', 'boost', 'hit', 'jump', 'lock', 'land', 'gem']
const BELIEF_KINDS = ['ice', 'powder', 'well', 'crossing', 'goodLine', 'shortcut']

// A synthetic eight-rider heat: splits every 50 m, overtakes where positions
// change between splits, and about one scoring event per rider per second.
function makeHeat(length, rnd) {
  const riders = NAMES.map((name, i) => ({
    id: 'r' + i,
    name,
    persona: { skill: rnd(), risk: rnd(), aggression: rnd(), accuracy: rnd(), flair: rnd() },
    speed: 17 + rnd() * 4,
    score: 0,
  }))
  const marks = Math.floor(length / 50)
  const times = riders.map((r) => {
    let t = 0
    return Array.from({ length: marks + 1 }, (_, m) => (m ? (t += 50 / (r.speed * (0.85 + rnd() * 0.3))) : 0))
  })
  const splits = []
  const events = []
  let order = riders.map((_, i) => i)
  for (let m = 0; m <= marks; m++) {
    const next = order.toSorted((a, b) => times[a][m] - times[b][m])
    next.forEach((i, pos) => {
      splits.push({ rider: riders[i].id, mark: m, d: m * 50, t: r4(times[i][m]), pos: pos + 1 })
      for (const j of order.slice(0, order.indexOf(i)))
        if (next.indexOf(j) > pos)
          events.push({
            rider: riders[i].id,
            passed: riders[j].id,
            t: r4(times[i][m]),
            d: m * 50,
            x: 0,
            kind: 'overtake',
            msg: '',
            score: 0,
          })
    })
    order = next
  }
  riders.forEach((r, i) => {
    r.time = r4(times[i][marks])
    events.push({ rider: r.id, t: 0, d: 0, x: 0, kind: 'go', msg: 'Go!', score: 0 })
    for (let t = 0.5 + rnd(); t < r.time; t += 0.6 + rnd() * 0.8) {
      r.score += Math.floor(rnd() * 900)
      const kind = EVENT_KINDS[Math.floor(rnd() * EVENT_KINDS.length)]
      events.push({
        rider: r.id,
        t: r4(t),
        d: r1((t / r.time) * length),
        x: r1(rnd() * 16 - 8),
        kind,
        msg: '',
        score: r.score,
      })
    }
    events.push({
      rider: r.id,
      t: r.time,
      d: r1(length),
      x: 0,
      kind: 'finish',
      msg: 'Finish',
      score: r.score,
    })
  })
  events.sort((a, b) => a.t - b.t).forEach((e, seq) => (e.seq = seq))
  return { riders, events, splits }
}

// Synthetic memories for rider i: beliefs over every lattice, a route, episodes and rivals.
function mindData(i, { heat, lattices, rw }) {
  const rnd = randomFrom(900 + i * 17)
  const beliefs = []
  for (const c of lattices)
    for (let k = 0; k < (c === rw ? 200 : 50); k++) {
      const cell = c.cells[Math.floor(rnd() * c.cells.length)]
      const kind =
        cell.ice > 0.3
          ? 'ice'
          : cell.well > 0.2
            ? 'well'
            : BELIEF_KINDS[Math.floor(rnd() * BELIEF_KINDS.length)]
      beliefs.push({
        key: `${kind}@${cell.key}`,
        spot: cell.key,
        run: c.meta.run,
        station: cell.station,
        lane: cell.lane,
        kind,
        conf: Math.round(rnd() * 100) / 100,
        t: Math.floor(rnd() * 40),
        source: rnd() < 0.7 ? 'saw' : 'heard',
      })
    }
  const steps = []
  let lane = 4
  for (let s = 0; s < rw.meta.stations; s++) {
    lane = Math.max(0, Math.min(8, lane + Math.round(rnd() * 2 - 1)))
    steps.push({
      i: s,
      station: s,
      lane,
      action: ['glide', 'tuck', 'carve', 'brake', 'jump'][Math.floor(rnd() * 5)],
    })
  }
  const eps = Array.from({ length: 300 }, () => ({
    heat: Math.floor(rnd() * 40),
    kind: ['crash', 'overtook', 'overtaken', 'stomp', 'missGate'][Math.floor(rnd() * 5)],
    station: Math.floor(rnd() * 180),
    outcome: Math.round((rnd() * 2 - 1) * 100) / 100,
    v: Array.from({ length: 8 }, () => Math.round(rnd() * 1000) / 1000),
  }))
  const rivals = heat.riders
    .filter((_, j) => j !== i)
    .map((r) => ({
      id: r.id,
      name: r.name,
      respect: Math.round(rnd() * 100) / 100,
      grudge: Math.round(rnd() * 100) / 100,
    }))
  return { me: heat.riders[i], beliefs, steps, eps, rivals }
}

function seedMind(q, db, d) {
  q(db, 'CREATE CONSTRAINT spot_key FOR (s:Spot) REQUIRE s.key IS UNIQUE')
  q(db, 'CREATE CONSTRAINT belief_key FOR (b:Belief) REQUIRE b.key IS UNIQUE')
  q(db, 'CREATE INDEX spot_station FOR (s:Spot) ON (s.station)')
  q(db, 'CREATE INDEX step_station FOR (s:Step) ON (s.station)')
  q(db, 'CREATE INDEX step_i FOR (s:Step) ON (s.i)')
  q(db, 'CREATE INDEX rival_id FOR (r:Rival) ON (r.id)')
  q(
    db,
    'CREATE (:Self {id: $id, name: $name, skill: $p.skill, risk: $p.risk, aggression: $p.aggression, accuracy: $p.accuracy, flair: $p.flair})',
    { id: d.me.id, name: d.me.name, p: d.me.persona },
  )
  q(
    db,
    'MATCH (s:Self) UNWIND $rivals AS r CREATE (s)-[:FEELS {respect: r.respect, grudge: r.grudge, wins: 0, losses: 0}]->(:Rival {id: r.id, name: r.name})',
    { rivals: d.rivals },
  )
  q(
    db,
    'UNWIND $bs AS b MERGE (s:Spot {key: b.spot}) ON CREATE SET s.run = b.run, s.station = b.station, s.lane = b.lane MERGE (bl:Belief {key: b.key}) ON CREATE SET bl.kind = b.kind, bl.conf = b.conf, bl.t = b.t, bl.source = b.source MERGE (bl)-[:ABOUT]->(s)',
    { bs: d.beliefs },
  )
  q(
    db,
    'UNWIND $steps AS st CREATE (:Step {i: st.i, station: st.station, lane: st.lane, action: st.action})',
    {
      steps: d.steps,
    },
  )
  q(
    db,
    'UNWIND range(0, $n - 2) AS i MATCH (a:Step), (b:Step) WHERE a.i = i AND b.i = i + 1 CREATE (a)-[:THEN]->(b)',
    { n: d.steps.length },
  )
  q(
    db,
    'UNWIND $eps AS e CREATE (:Episode {heat: e.heat, kind: e.kind, station: e.station, outcome: e.outcome, v: e.v})',
    { eps: d.eps },
  )
}

// The world graph for Rising Wolf, opened the way the game does: createEngine and openWorld from
// pack.js. Two paths, each timed from the course to a checked handle:
// - pack: build and hash the lattice, fetch and gunzip the pack, openBundle, read its :Course.
// - built: build and hash the lattice, then load the course graph in the page, one statement or
//   batch per macrotask (courseGraphSteps). It holds no baked lines; the pack does.
// The first open in a page pays for compiling the shared JavaScript and statements, so `first`
// ('pack', 'built' or 'parts', default 'pack') picks which path runs first; the other cold row
// then runs on warm code. A by-part row splits one pack open. `packs` maps pack paths to URL
// loaders. Heap notes are wasm memory growth, a lower bound: it never shrinks.
async function openWorlds({ RelateDb, isWasmTrap, grid, packs, first = 'pack', row, single, mib }) {
  const engine = createEngine({ RelateDb, isWasmTrap })
  let trapped = false
  engine.onFailure(() => (trapped = true))
  // A trap ends the one wasm instance, so the rest of the run cannot go on.
  const alive = () => {
    if (trapped) throw new Error('Relate trapped opening the world graph')
  }
  const course = makeCourse(grid, PACK_COURSE)
  const label = (path) => `${path === 'pack' ? 'open one pack' : 'build in the page'} (${PACK_COURSE})`
  const paths = {
    async pack() {
      await timed('pack', packs)
    },
    async built() {
      // No pack paths, so openWorld builds the graph in the page.
      await timed('built', {})
    },
    async parts() {
      const ms = await packParts(engine, course, packs, alive)
      const total = Object.values(ms).reduce((a, b) => a + b, 0)
      const note = Object.entries(ms)
        .map(([part, v]) => `${part} ${r1(v)}`)
        .join(', ')
      const when = first === 'parts' ? '; first open in this page' : '; on warm code, so compare the warm row'
      row('Start-up', `${label('pack')}, by part`, single(total), `${note} ms${when}`)
    },
  }
  const tag = (path) => (path === first ? '; first open in this page' : '')
  async function timed(path, found) {
    const open = async () => {
      const world = await openWorld(engine, course, found)
      alive()
      if (!world) throw new Error('the world graph did not open')
      await world.free()
      if (world.source !== path) throw new Error(`expected a ${path} world, got ${world.source}`)
      return world.ms
    }
    const m0 = mib()
    const cold = await open()
    // Wasm memory never shrinks, so only the first open's growth is its own.
    const heap = path === first ? `heap grew ${r1(mib() - m0)} MiB` : 'heap reuses the first open'
    row('Start-up', `${label(path)}, cold`, single(cold), heap + tag(path))
    const warm = []
    for (let i = 0; i < 3; i++) warm.push(await open())
    row('Start-up', `${label(path)}, warm`, stats(warm))
  }
  for (const path of [first, ...Object.keys(paths).filter((p) => p !== first)]) await paths[path]()
}

// One pack open in parts, with openWorld's steps and checks: the lattice, the hash, the fetch
// (gunzip only for gzip bytes), openBundle, then the :Course read in a transaction checked
// against the lattice. pack.js keeps these steps private, so they are repeated here and timed
// one by one. Returns { part: ms }.
async function packParts(engine, course, packs, alive) {
  const ms = {}
  let t = now()
  const lap = (part) => {
    const at = now()
    ms[part] = at - t
    t = at
  }
  const lattice = courseLattice(course)
  lap('lattice')
  const hash = await latticeHash(lattice)
  lap('hash')
  const load = packs?.['../assets/packs/' + course.id + '.rl.gz']
  if (!load) throw new Error(`no pack for ${course.id}`)
  const response = await fetch(await load())
  if (!response.ok) throw new Error(`pack fetch failed: HTTP ${response.status}`)
  let bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const body = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(body).arrayBuffer())
  }
  lap('fetch and gunzip')
  const handle = engine.openBundle(bytes)
  alive()
  lap('open bundle')
  try {
    const [found] = await engine.transaction(handle, (tx) => tx.call(courseCatalog.readCourse))
    alive()
    lap('first read')
    if (found?.run !== lattice.meta.run || found.format !== lattice.format || found.hash !== hash)
      throw new Error('the pack does not match the lattice: rebuild it (pnpm relate:packs)')
  } finally {
    await engine.free(handle)
  }
  return ms
}

function startup(ctx) {
  const { RelateDb, initMs, log, row, single, q } = ctx
  const script = () =>
    sample(
      () => {
        const db = new RelateDb()
        for (const [text, params] of WARMUP) q(db, text, params)
        db.free()
      },
      1,
      0,
    )[0]
  if (initMs != null) row('Start-up', 'compile and instantiate', single(initMs))
  row('Start-up', 'first warm-up', single(script()))
  row('Start-up', 'later warm-ups', stats([script(), script(), script()]))
  log('start-up done')
}

function memoryBaseline({ row, mib }) {
  row('Memory', 'engine baseline', {}, `${mib()} MiB`)
}

function boundary({ RelateDb, log, row, bench, q }) {
  const db = new RelateDb()
  row(
    'Boundary',
    'RETURN 1',
    bench(() => q(db, 'RETURN 1 AS n'), 5000, 500),
  )
  row(
    'Boundary',
    'one parameter',
    bench((i) => q(db, 'RETURN $a + 1 AS n', { a: i }), 5000, 500),
  )
  for (const n of [10, 100, 1000])
    row(
      'Boundary',
      `${n} rows`,
      bench(() => q(db, "UNWIND range(1, $n) AS i RETURN i, i * 2 AS j, 'abc' AS s", { n }), 400, 40),
    )
  db.free()
  log('boundary done')
}

function latticeSuite(ctx) {
  const { RelateDb, grid, log, row, single, mib, bench, q } = ctx
  const lattices = lines.map((line) => courseLattice(makeCourse(grid, line.id)))
  const rw = lattices.find((l) => l.meta.id === 'rising-wolf')
  const { stations, run, length } = rw.meta
  const lattice = new RelateDb()
  let m0 = mib()
  const buildMs = sample(
    () => {
      q(lattice, 'CREATE CONSTRAINT cell_id FOR (c:Cell) REQUIRE c.id IS UNIQUE')
      q(lattice, 'CREATE INDEX cell_station FOR (c:Cell) ON (c.station)')
      q(lattice, 'CREATE POINT INDEX cell_pos FOR (c:Cell) ON (c.pos)')
      q(lattice, 'CREATE INDEX feat_d FOR (f:Feature) ON (f.d)')
      q(
        lattice,
        'CREATE (:Course {id: $id, run: $run, name: $name, level: $level, region: $region, difficulty: $difficulty, length: $length, drop: $drop, stations: $stations})',
        rw.meta,
      )
      for (const [text, params] of batches(
        'UNWIND $cells AS c CREATE (:Cell {id: c.id, key: c.key, run: $run, station: c.station, lane: c.lane, d: c.d, x: c.x, grade: c.grade, ice: c.ice, powder: c.powder, moguls: c.moguls, well: c.well, line: c.line, pos: point({x: c.wx, y: c.wz})})',
        'cells',
        rw.cells,
        1000,
      ))
        q(lattice, text, { ...params, run })
      for (const [text, params] of batches(
        'UNWIND $edges AS e MATCH (a:Cell), (b:Cell) WHERE a.id = e.from AND b.id = e.to CREATE (a)-[:GLIDE {fast: e.fast, safe: e.safe, show: e.show, risk: e.risk}]->(b)',
        'edges',
        rw.edges,
        2000,
      ))
        q(lattice, text, params)
      q(
        lattice,
        'UNWIND $fs AS f CREATE (:Feature {run: $run, kind: f.kind, d: f.d, x: f.x, line: f.line, width: f.width})',
        { fs: rw.features, run },
      )
      q(
        lattice,
        'UNWIND $ts AS t CREATE (:Tree {run: $run, d: t.d, x: t.x, radius: t.radius, line: t.line})',
        {
          ts: rw.trees,
          run,
        },
      )
      q(
        lattice,
        'UNWIND $gs AS g CREATE (:Glade {run: $run, i: g.i, name: g.name, side: g.side, enter: g.enter, exit: g.exit})',
        { gs: rw.glades, run },
      )
    },
    1,
    0,
  )[0]
  row(
    'Lattice',
    `build Rising Wolf (${rw.cells.length} cells, ${rw.edges.length} edges)`,
    single(buildMs),
    'Relate inserts only, bench statements, lattice built beforehand',
  )
  row('Memory', 'one lattice', {}, `${r1(mib() - m0)} MiB`)
  const start = cellId(0, CENTRE_LANE)
  const last = cellId(stations - 1, CENTRE_LANE)
  const st = (i) => 10 + ((i * 7) % (stations - 40))
  row(
    'Lattice',
    'full Dijkstra',
    bench((i) => q(lattice, DJ, { a: start, b: last, w: ['fast', 'safe', 'show'][i % 3] }), 60, 6),
  )
  row(
    'Lattice',
    '200 m replan',
    bench(
      (i) => q(lattice, DJ, { a: cellId(st(i), CENTRE_LANE), b: cellId(st(i) + 20, CENTRE_LANE), w: 'safe' }),
      300,
      30,
    ),
  )
  const mid = rw.cells[Math.floor(rw.cells.length / 2)]
  row(
    'Lattice',
    'point-index radius 15 m',
    bench(
      (i) =>
        q(
          lattice,
          'MATCH (c:Cell) WHERE point.distance(c.pos, point({x: $x, y: $y})) < 15 RETURN count(*) AS n',
          {
            x: mid.wx + (i % 20),
            y: mid.wz,
          },
        ),
      500,
      50,
    ),
  )
  row(
    'Lattice',
    'next gate',
    bench(
      (i) =>
        q(
          lattice,
          "MATCH (f:Feature) WHERE f.run = $run AND f.d > $d AND f.kind = 'gate' RETURN f.d AS d, f.x AS x ORDER BY f.d LIMIT 1",
          { run, d: (i * 37) % (length - 200) },
        ),
      500,
      50,
    ),
  )
  log('lattice done')
  return { lattices, rw, lattice }
}

function mindsSuite(ctx, { heat, lattices, rw }) {
  const { RelateDb, log, row, mib, bench, q } = ctx
  const minds = []
  const m0 = mib()
  const data = heat.riders.map((_, i) => {
    minds.push(new RelateDb())
    return mindData(i, { heat, lattices, rw })
  })
  row('Minds', 'seed a mind', stats(sample((i) => seedMind(q, minds[i], data[i]), data.length, 0)))
  row('Memory', 'eight minds', {}, `${r1(mib() - m0)} MiB`)
  const db = minds[0]
  row(
    'Minds',
    'one-call decision',
    bench((i) => q(db, DECIDE, { s: (i * 3) % 170, run: 13, near: ['r1', 'r' + (2 + (i % 5))] }), 2000, 200),
  )
  row(
    'Minds',
    'observe',
    bench((i) => {
      const spot = `r13:s${i % 180}:l${i % 9}`
      q(db, OBSERVE, {
        spot,
        run: 13,
        st: i % 180,
        lane: i % 9,
        key: 'ice@' + spot,
        kind: 'ice',
        conf: 0.8,
        t: 41,
      })
    }),
  )
  row(
    'Minds',
    'episode',
    bench((i) =>
      q(db, EPISODE, {
        heat: 41,
        kind: 'crash',
        st: i % 180,
        outcome: -0.5,
        v: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8],
      }),
    ),
  )
  row(
    'Minds',
    'grudge',
    bench((i) => q(db, GRUDGE, { id: 'r' + (1 + (i % 7)), d: 0.05 })),
  )
  for (const k of [5, 20, 100])
    row(
      'Minds',
      `gossip of ${k} facts`,
      bench(
        (i) => {
          const facts = q(minds[i % 8], TELL, { k }).rows
          q(minds[(i + 1) % 8], HEAR, { facts, trust: 0.6, t: 42, from: 'r' + (i % 8) })
        },
        200,
        20,
      ),
    )
  log('minds done')
  return minds
}

function heatGraphSuite(ctx, { heat }) {
  const { RelateDb, log, row, mib, bench, q } = ctx
  const hdb = new RelateDb()
  const m0 = mib()
  q(hdb, 'CREATE CONSTRAINT rider_id FOR (r:Rider) REQUIRE r.id IS UNIQUE')
  q(hdb, 'CREATE INDEX event_t FOR (e:Event) ON (e.t)')
  q(hdb, 'CREATE INDEX event_seq FOR (e:Event) ON (e.seq)')
  q(hdb, 'CREATE INDEX split_mark FOR (s:Split) ON (s.mark)')
  q(hdb, 'UNWIND $rs AS r CREATE (:Rider {id: r.id, name: r.name})', { rs: heat.riders })
  const insert = sample(
    (i) => {
      const e = heat.events[i]
      q(hdb, INSERT, e)
      if (e.kind === 'overtake') q(hdb, PASSED, e)
    },
    heat.events.length,
    0,
  )
  q(
    hdb,
    'UNWIND $ss AS s MATCH (r:Rider) WHERE r.id = s.rider CREATE (:Split {mark: s.mark, d: s.d, t: s.t, pos: s.pos})-[:OF]->(r)',
    { ss: heat.splits },
  )
  row('Heat graph', `insert event (${heat.events.length} events)`, stats(insert))
  row('Memory', 'one heat graph', {}, `${r1(mib() - m0)} MiB`)
  row(
    'Heat graph',
    'standings',
    bench(
      (i) =>
        q(hdb, 'MATCH (s:Split {mark: $m})-[:OF]->(r:Rider) RETURN r.name AS name, s.t AS t ORDER BY s.t', {
          m: 1 + (i % 30),
        }),
      1000,
      100,
    ),
  )
  row(
    'Heat graph',
    'live gaps',
    bench(
      () =>
        q(
          hdb,
          'MATCH (r:Rider) CALL (r) { MATCH (s:Split)-[:OF]->(r) RETURN s ORDER BY s.mark DESC LIMIT 1 } RETURN r.name AS name, s.mark AS mark, s.t AS t ORDER BY mark DESC, t',
        ),
      500,
      50,
    ),
  )
  row(
    'Heat graph',
    'duel',
    bench(
      () =>
        q(
          hdb,
          "MATCH (a:Rider)<-[:BY]-(e1:Event {kind: 'overtake'})-[:PASSED]->(b:Rider), (b)<-[:BY]-(e2:Event {kind: 'overtake'})-[:PASSED]->(a) WHERE e2.t > e1.t RETURN a.name AS a, b.name AS b, count(*) AS swaps ORDER BY swaps DESC LIMIT 3",
        ),
      300,
      30,
    ),
  )
  row(
    'Heat graph',
    'story',
    bench(
      () =>
        q(
          hdb,
          "MATCH (e1:Event {kind: 'lock'})-[:NEXT*1..4]->(e2:Event {kind: 'overtake'})-[:BY]->(r:Rider) WHERE e2.t - e1.t < 8 RETURN r.name AS name, e1.t AS stompAt, e2.t AS passAt ORDER BY passAt LIMIT 5",
        ),
      300,
      30,
    ),
  )
  log('heat graph done')
  return hdb
}

function careerSuite(ctx, { heat }) {
  const { RelateDb, quick, log, row, single, bench, q } = ctx
  const career = new RelateDb()
  q(career, 'CREATE CONSTRAINT rider_id FOR (r:Rider) REQUIRE r.id IS UNIQUE')
  q(career, 'CREATE INDEX heat_n FOR (h:Heat) ON (h.n)')
  q(career, 'UNWIND $rs AS r CREATE (:Rider {id: r.id, name: r.name})', { rs: heat.riders })
  const heats = quick ? 50 : 200
  const rnd = randomFrom(4242)
  const buildMs = sample(
    () => {
      for (let n = 0; n < heats; n++) {
        const order = heat.riders
          .map((r) => ({
            id: r.id,
            time: r.time * (0.9 + rnd() * 0.2),
            score: Math.round(r.score * (0.8 + rnd() * 0.4)),
          }))
          .sort((a, b) => a.time - b.time)
          .map((o, i) => ({ ...o, pos: i + 1 }))
        q(
          career,
          'CREATE (h:Heat {n: $n, run: $run}) WITH h UNWIND $order AS o MATCH (r:Rider) WHERE r.id = o.id CREATE (r)-[:RODE {pos: o.pos, time: o.time, score: o.score}]->(h)',
          { n, run: 1 + (n % 13), order },
        )
        q(
          career,
          'MATCH (h:Heat {n: $n})<-[a:RODE]-(w:Rider), (h)<-[b:RODE]-(l:Rider) WHERE a.pos < b.pos MERGE (w)-[x:BEAT]->(l) ON CREATE SET x.n = 1 ON MATCH SET x.n = x.n + 1',
          { n },
        )
      }
    },
    1,
    0,
  )[0]
  row('Career', `${heats} heats`, single(buildMs))
  row(
    'Career',
    'head-to-head',
    bench(
      (i) =>
        q(
          career,
          'MATCH (a:Rider {id: $a})-[x:BEAT]->(b:Rider {id: $b}) OPTIONAL MATCH (b)-[y:BEAT]->(a) RETURN x.n AS wins, y.n AS losses',
          { a: 'r' + (i % 8), b: 'r' + ((i + 3) % 8) },
        ),
      1000,
      100,
    ),
  )
  row(
    'Career',
    'nemesis',
    bench(
      (i) =>
        q(
          career,
          'MATCH (me:Rider {id: $id})<-[x:BEAT]-(r:Rider) OPTIONAL MATCH (me)-[y:BEAT]->(r) RETURN r.name AS name, x.n AS lostTo, coalesce(y.n, 0) AS beat ORDER BY lostTo - coalesce(y.n, 0) DESC LIMIT 1',
          { id: 'r' + (i % 8) },
        ),
      1000,
      100,
    ),
  )
  row(
    'Career',
    'specialist',
    bench(
      () =>
        q(
          career,
          'MATCH (r:Rider)-[x:RODE]->(h:Heat) WITH h.run AS run, r.name AS name, avg(x.pos) AS avgPos WITH run, name, avgPos ORDER BY avgPos WITH run, collect(name)[0] AS best RETURN run, best ORDER BY run',
        ),
      100,
      10,
    ),
  )
  career.free()
  log('career done')
}

function frameSuite(ctx, { heat, rw, lattice, minds, hdb }) {
  const { quick, log, row, q } = ctx
  const { stations } = rw.meta
  const events = heat.events
  const lastStation = stations - 1
  const frames = quick ? 1200 : 3600
  // Staggered: one rider thinks per frame. Bunched: all eight think every eighth frame.
  const pass = (stagger, base) => {
    let ev = 0
    const per = sample(
      (f) => {
        const t = f / 60
        const thinkers = stagger ? [f % 8] : f % 8 === 0 ? [0, 1, 2, 3, 4, 5, 6, 7] : []
        for (const r of thinkers) {
          const s = Math.min(lastStation - 22, Math.floor(t * 2.6) + r)
          for (const c of q(lattice, SEE, { s, l: 2 + (r % 5) }).rows)
            q(minds[r], OBSERVE, {
              spot: c.key,
              run: 13,
              st: c.st,
              lane: c.lane,
              key: 'ice@' + c.key,
              kind: 'ice',
              conf: c.ice,
              t: 41,
            })
          q(minds[r], DECIDE, { s, run: 13, near: ['r1', 'r2'] })
          if (f % 60 === r * 7 || (!stagger && f % 64 === 0))
            q(lattice, DJ, { a: cellId(s, CENTRE_LANE), b: cellId(s + 20, CENTRE_LANE), w: 'safe' })
        }
        while (ev < events.length && events[ev].t <= t) {
          const e = { ...events[ev++] }
          e.seq += base
          q(hdb, INSERT, e)
          if (e.kind === 'overtake') q(hdb, PASSED, e)
        }
        if (f % 30 === 0) q(hdb, POLL, { t })
      },
      frames,
      0,
    )
    const share = (ms) => Math.round((per.filter((v) => v > ms).length / frames) * 1000) / 10
    const over = { 1: share(1), 2: share(2), 4: share(4), 8: share(8) }
    const note = `over 1/2/4/8 ms: ${over[1]}% / ${over[2]}% / ${over[4]}% / ${over[8]}%`
    return [stats(per), note, over]
  }
  // Seq offsets keep both passes clear of the events the heat workload wrote.
  for (const [name, stagger, base] of [
    ['staggered', true, 1e6],
    ['bunched', false, 2e6],
  ]) {
    const [s, note, over] = pass(stagger, base)
    row('Frame', `${frames} frames, ${name}`, { ...s, over }, note)
  }
  log('frame done')
}

export async function runAll(env) {
  const { RelateDb, isWasmTrap, memory, grid, packs, first, initMs, log = () => {}, quick = false } = env
  if (first != null && !['pack', 'built', 'parts'].includes(first))
    throw new Error(`unknown first open ${first}: use pack, built or parts`)
  const K = quick ? 0.25 : 1
  const rows = []
  const bench = (fn, n = 1000, warm = 100) => {
    n = Math.max(20, Math.round(n * K))
    warm = Math.max(5, Math.round(warm * K))
    return stats(sample(fn, n, warm))
  }
  const ctx = {
    RelateDb,
    isWasmTrap,
    grid,
    packs,
    first,
    initMs,
    log,
    quick,
    rows,
    bench,
    row: (workload, measure, s, note) => rows.push({ workload, measure, ...s, note }),
    single: (ms) => stats([ms]),
    mib: () => r1(memory.buffer.byteLength / 1048576),
    q: (db, text, params) => execute(db, { name: text.slice(0, 200), text }, params),
  }
  startup(ctx)
  // Before the pack opens, so the baseline stays comparable with earlier runs.
  memoryBaseline(ctx)
  await openWorlds(ctx)
  boundary(ctx)
  const { lattices, rw, lattice } = latticeSuite(ctx)
  const heat = makeHeat(rw.meta.length, randomFrom(4242))
  const minds = mindsSuite(ctx, { heat, lattices, rw })
  const hdb = heatGraphSuite(ctx, { heat })
  careerSuite(ctx, { heat })
  frameSuite(ctx, { heat, rw, lattice, minds, hdb })
  for (const m of minds) m.free()
  hdb.free()
  lattice.free()
  return { quick, rows, memEndMiB: ctx.mib() }
}
