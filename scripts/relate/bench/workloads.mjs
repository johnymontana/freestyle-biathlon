// The Relate benchmark suite from the feasibility study (#26), shared by
// node.mjs and bench.html. No Node imports, so it runs on a page too.
// env: { RelateDb, memory, now, quick, grid, initMs, log }
// Statements stay here until the catalog holds them.
import { lines, makeCourse } from '../../../src/geo.js'
import { cellId, courseLattice } from '../../../src/lattice.js'

const r4 = (v) => Math.round(v * 10000) / 10000
const r1 = (v) => Math.round(v * 10) / 10
const lcg = (seed) => {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Median, 95th percentile and worst case of samples in ms.
export function stats(samples) {
  const s = Float64Array.from(samples).sort()
  const at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]
  return { median: r4(at(0.5)), p95: r4(at(0.95)), worst: r4(s[s.length - 1]) }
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

export async function runAll(env) {
  const { RelateDb, memory, now, grid, initMs, log = () => {}, quick = false } = env
  const K = quick ? 0.25 : 1
  const rows = []
  const row = (workload, measure, s, note) => rows.push({ workload, measure, ...s, note })
  const single = (ms) => stats([ms])
  const mib = () => r1(memory.buffer.byteLength / 1048576)
  const q = (db, text, params) => {
    const envelope = JSON.parse(db.execute(text, params == null ? null : JSON.stringify(params)))
    if (envelope.error) throw new Error(`${envelope.error} :: ${text.slice(0, 200)}`)
    return envelope
  }
  const bench = (fn, n = 1000, warm = 100) => {
    n = Math.max(20, Math.round(n * K))
    warm = Math.max(5, Math.round(warm * K))
    for (let i = 0; i < warm; i++) fn(i)
    const out = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      const t = now()
      fn(i + warm)
      out[i] = now() - t
    }
    return stats(out)
  }
  const timed = (fn) => {
    const t = now()
    fn()
    return now() - t
  }

  // ---------- Start-up: first use of each statement shape, then again ----------
  {
    const script = () =>
      timed(() => {
        const db = new RelateDb()
        for (const [text, params] of WARMUP) q(db, text, params)
        db.free()
      })
    if (initMs != null) row('Start-up', 'compile and instantiate', single(initMs))
    row('Start-up', 'first warm-up', single(script()))
    row('Start-up', 'later warm-ups', stats([script(), script(), script()]))
    row('Start-up', 'open one pack', {}, 'no course pack in the repository yet')
    log('start-up done')
  }

  // ---------- Memory baseline ----------
  row('Memory', 'engine baseline', {}, `${mib()} MiB`)

  // ---------- Boundary ----------
  {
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

  // ---------- Lattice ----------
  const lattices = lines.map((line) => courseLattice(makeCourse(grid, line.id)))
  const rw = lattices.find((l) => l.meta.id === 'rising-wolf')
  const { stations, run, length } = rw.meta
  const lattice = new RelateDb()
  {
    let m0 = mib()
    const buildMs = timed(() => {
      q(lattice, 'CREATE CONSTRAINT cell_id FOR (c:Cell) REQUIRE c.id IS UNIQUE')
      q(lattice, 'CREATE INDEX cell_station FOR (c:Cell) ON (c.station)')
      q(lattice, 'CREATE POINT INDEX cell_pos FOR (c:Cell) ON (c.pos)')
      q(lattice, 'CREATE INDEX feat_d FOR (f:Feature) ON (f.d)')
      q(
        lattice,
        'CREATE (:Course {id: $id, run: $run, name: $name, level: $level, region: $region, difficulty: $difficulty, length: $length, drop: $drop, stations: $stations})',
        rw.meta,
      )
      for (let i = 0; i < rw.cells.length; i += 1000)
        q(
          lattice,
          'UNWIND $cells AS c CREATE (:Cell {id: c.id, key: c.key, run: $run, station: c.station, lane: c.lane, d: c.d, x: c.x, grade: c.grade, ice: c.ice, powder: c.powder, moguls: c.moguls, well: c.well, line: c.line, pos: point({x: c.wx, y: c.wz})})',
          { cells: rw.cells.slice(i, i + 1000), run },
        )
      for (let i = 0; i < rw.edges.length; i += 2000)
        q(
          lattice,
          'UNWIND $edges AS e MATCH (a:Cell), (b:Cell) WHERE a.id = e[0] AND b.id = e[1] CREATE (a)-[:GLIDE {fast: e[2], safe: e[3], show: e[4], risk: e[5]}]->(b)',
          { edges: rw.edges.slice(i, i + 2000) },
        )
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
    })
    row('Lattice', `build Rising Wolf (${rw.cells.length} cells, ${rw.edges.length} edges)`, single(buildMs))
    row('Memory', 'one lattice', {}, `${r1(mib() - m0)} MiB`)
    const start = cellId(0, 4)
    const last = cellId(stations - 1, 4)
    const st = (i) => 10 + ((i * 7) % (stations - 40))
    row(
      'Lattice',
      'full Dijkstra',
      bench((i) => q(lattice, DJ, { a: start, b: last, w: ['fast', 'safe', 'show'][i % 3] }), 60, 6),
    )
    row(
      'Lattice',
      '200 m replan',
      bench((i) => q(lattice, DJ, { a: cellId(st(i), 4), b: cellId(st(i) + 20, 4), w: 'safe' }), 300, 30),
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
  }

  // ---------- Minds: eight riders, each with its own store ----------
  const heat = makeHeat(length, lcg(4242))
  function mindData(i) {
    const rnd = lcg(900 + i * 17)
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
    for (let s = 0; s < stations; s++) {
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
  function seedMind(db, d) {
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
  const minds = []
  {
    const m0 = mib()
    const seedMs = heat.riders.map((_, i) => {
      const db = new RelateDb()
      minds.push(db)
      return timed(() => seedMind(db, mindData(i)))
    })
    row('Minds', 'seed a mind', stats(seedMs))
    row('Memory', 'eight minds', {}, `${r1(mib() - m0)} MiB`)
    const db = minds[0]
    row(
      'Minds',
      'one-call decision',
      bench(
        (i) => q(db, DECIDE, { s: (i * 3) % 170, run: 13, near: ['r1', 'r' + (2 + (i % 5))] }),
        2000,
        200,
      ),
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
  }

  // ---------- Heat graph ----------
  const hdb = new RelateDb()
  {
    const m0 = mib()
    q(hdb, 'CREATE CONSTRAINT rider_id FOR (r:Rider) REQUIRE r.id IS UNIQUE')
    q(hdb, 'CREATE INDEX event_t FOR (e:Event) ON (e.t)')
    q(hdb, 'CREATE INDEX event_seq FOR (e:Event) ON (e.seq)')
    q(hdb, 'CREATE INDEX split_mark FOR (s:Split) ON (s.mark)')
    q(hdb, 'UNWIND $rs AS r CREATE (:Rider {id: r.id, name: r.name})', { rs: heat.riders })
    const insert = heat.events.map((e) =>
      timed(() => {
        q(hdb, INSERT, e)
        if (e.kind === 'overtake') q(hdb, PASSED, e)
      }),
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
  }

  // ---------- Career: many heats in one store ----------
  {
    const career = new RelateDb()
    q(career, 'CREATE CONSTRAINT rider_id FOR (r:Rider) REQUIRE r.id IS UNIQUE')
    q(career, 'CREATE INDEX heat_n FOR (h:Heat) ON (h.n)')
    q(career, 'UNWIND $rs AS r CREATE (:Rider {id: r.id, name: r.name})', { rs: heat.riders })
    const heats = quick ? 50 : 200
    const rnd = lcg(4242)
    const buildMs = timed(() => {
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
    })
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

  // ---------- Frame: a minute of race frames on one thread ----------
  {
    const events = heat.events
    const lastStation = stations - 1
    const frames = quick ? 1200 : 3600
    // Staggered: one rider thinks per frame. Bunched: all eight think every eighth frame.
    const pass = (stagger, base) => {
      const per = new Float64Array(frames)
      let ev = 0
      for (let f = 0; f < frames; f++) {
        const t = f / 60
        const thinkers = stagger ? [f % 8] : f % 8 === 0 ? [0, 1, 2, 3, 4, 5, 6, 7] : []
        const t0 = now()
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
            q(lattice, DJ, { a: cellId(s, 4), b: cellId(s + 20, 4), w: 'safe' })
        }
        while (ev < events.length && events[ev].t <= t) {
          const e = { ...events[ev++] }
          e.seq += base
          q(hdb, INSERT, e)
          if (e.kind === 'overtake') q(hdb, PASSED, e)
        }
        if (f % 30 === 0) q(hdb, POLL, { t })
        per[f] = now() - t0
      }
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

  for (const m of minds) m.free()
  hdb.free()
  lattice.free()
  return { quick, rows, memEndMiB: mib() }
}
