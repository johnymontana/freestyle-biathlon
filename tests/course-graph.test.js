import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCourseGraph } from '../scripts/relate/course-graph.mjs'
import { assertBudget, loadEngine, rows, run } from '../scripts/relate/engine.mjs'
import { sampleStats } from '../scripts/relate/measure.mjs'
import { randomFrom } from '../src/botany.js'
import { lines, makeCourse } from '../src/geo.js'
import { CENTRE_LANE, PROFILES, cellId, courseLattice, latticeHash } from '../src/relate/lattice.js'
import * as course from '../src/relate/statements/course.js'
import { grid } from './grid.js'

const engine = await loadEngine()
const q = (text) => ({ name: 'test', text })
// All 14 courses build in about 3 seconds.
const graphs = await Promise.all(
  lines.map(async (line) => {
    const lattice = courseLattice(makeCourse(grid, line.id))
    return { lattice, db: await buildCourseGraph(engine, lattice), hash: await latticeHash(lattice) }
  }),
)
const rw = graphs.find((g) => g.lattice.meta.id === 'rising-wolf')

test('node counts by label and relationship counts equal the lattice arrays', () => {
  for (const { lattice: l, db } of graphs) {
    const labels = Object.fromEntries(
      rows(db, q('MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n')).map((r) => [r.label, r.n]),
    )
    const expected = {
      Course: 1,
      Cell: l.cells.length,
      Feature: l.features.length,
      Tree: l.trees.length,
      Glade: l.glades.length,
    }
    assert.deepEqual(labels, Object.fromEntries(Object.entries(expected).filter(([, n]) => n > 0)))
    const types = Object.fromEntries(
      rows(db, q('MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS n')).map((r) => [r.type, r.n]),
    )
    assert.deepEqual(types, { GLIDE: l.edges.length, ON: l.features.length })
  }
})

test(':Course carries the permanent id and run, region, west and the lattice hash', () => {
  for (const { lattice: l, db, hash } of graphs) {
    const [c] = rows(
      db,
      q(
        'MATCH (c:Course) RETURN c.id AS id, c.run AS run, c.region AS region, c.west AS west, c.latticeHash AS hash',
      ),
    )
    const { id, run, region, west } = l.meta
    assert.deepEqual(c, { id, run, region, west, hash })
  }
})

test('every gate, jump and crystal has one :ON cell on its line within 2.5 m of its ax', () => {
  for (const { lattice: l, db } of graphs) {
    const found = rows(
      db,
      q(`MATCH (f:Feature) RETURN f.id AS id, f.kind AS kind, f.line AS line, f.ax AS ax,
         COLLECT { MATCH (f)-[:ON]->(c:Cell) RETURN {line: c.line, x: c.x} } AS on`),
    )
    assert.equal(found.length, l.features.length)
    for (const f of found) {
      assert.ok(['gate', 'jump', 'gem'].includes(f.kind))
      assert.equal(f.on.length, 1, `${l.meta.id} feature ${f.id}`)
      assert.equal(f.on[0].line, f.line)
      assert.ok(Math.abs(f.on[0].x - f.ax) <= 2.5, `${l.meta.id} feature ${f.id}`)
    }
  }
})

// Shortest path cost by one pass in station order; edges only go forward one station.
function cheapest(l, from, to, weight) {
  const dist = new Float64Array(l.cells.length).fill(Infinity)
  dist[from] = 0
  const edges = l.edges.toSorted((a, b) => l.cells[a.from].station - l.cells[b.from].station)
  for (const e of edges) dist[e.to] = Math.min(dist[e.to], dist[e.from] + e[weight])
  return dist[to]
}

test('read statements match a JavaScript scan of the lattice for 20 sampled inputs', () => {
  const { lattice: l, db } = rw
  const rnd = randomFrom(39)
  const pick = (n) => Math.floor(rnd() * n)
  const ids = (list) => list.map((c) => c.id).sort((a, b) => a - b)
  const stations = l.meta.stations
  const features = l.features.map((f, id) => ({ id, ...f }))
  for (let i = 0; i < 20; i++) {
    const id = pick(l.cells.length)
    assert.deepEqual(
      rows(db, course.cellNeighbours, { id }),
      l.edges
        .filter((e) => e.from === id)
        .sort((a, b) => a.to - b.to)
        .map(({ to, fast, safe, show, risk }) => ({ id: to, fast, safe, show, risk })),
    )

    const station = pick(stations)
    const ice = [0, 0.1, 0.3, 0.5][i % 4]
    assert.deepEqual(
      rows(db, course.iceAhead, { station, ice }).map((r) => r.id),
      ids(l.cells.filter((c) => c.station > station && c.station <= station + 8 && c.ice > ice)),
    )

    const at = l.cells[pick(l.cells.length)]
    const [x, y, radius] = [at.wx + rnd() * 6 - 3, at.wz + rnd() * 6 - 3, 5 + pick(20)]
    assert.deepEqual(
      rows(db, course.cellsWithin, { x, y, radius }).map((r) => r.id),
      ids(l.cells.filter((c) => Math.hypot(c.wx - x, c.wz - y) < radius)),
    )

    const d = rnd() * l.meta.length
    const gate = features.filter((f) => f.kind === 'gate' && f.d > d).sort((a, b) => a.d - b.d)[0]
    assert.deepEqual(rows(db, course.nextGate, { d }), gate ? [{ id: gate.id, d: gate.d, x: gate.x }] : [])

    // At least eight stations apart, so every piste lane is reachable.
    const s = pick(stations - 21)
    const [from, to] = [cellId(s, pick(9)), cellId(s + 8 + pick(13), pick(9))]
    const weight = PROFILES[i % PROFILES.length]
    const [path] = rows(db, course.cheapestPath, { from, to, weight })
    assert.ok(Math.abs(path.weight - cheapest(l, from, to, weight)) < 1e-9)
    assert.deepEqual([path.ids[0], path.ids.at(-1)], [from, to])
  }
})

test('budgets on Rising Wolf', async () => {
  const { lattice: l, db } = rw
  const stations = l.meta.stations
  // The build is async (it hashes the lattice), so its median of 5 after a warm-up is timed here.
  const builds = []
  for (let i = 0; i < 6; i++) {
    const started = performance.now()
    ;(await buildCourseGraph(engine, l)).free()
    if (i > 0) builds.push(performance.now() - started)
  }
  const { median } = sampleStats(builds)
  const factor = Number(process.env.RELATE_BUDGET_FACTOR ?? 6)
  assert.ok(median <= 600 * factor, `whole build: median ${median.toFixed(3)} ms exceeds 600 ms x ${factor}`)
  const weight = (i) => PROFILES[i % PROFILES.length]
  const full = { from: cellId(0, CENTRE_LANE), to: cellId(stations - 1, CENTRE_LANE) }
  assertBudget(
    'full-course Dijkstra',
    (i) => rows(db, course.cheapestPath, { ...full, weight: weight(i) }),
    course.cheapestPath.budgetMs,
    { samples: 30, warmup: 3 },
  )
  const st = (i) => 10 + ((i * 7) % (stations - 40))
  assertBudget(
    '200 m Dijkstra',
    (i) =>
      rows(db, course.cheapestPath, {
        from: cellId(st(i), CENTRE_LANE),
        to: cellId(st(i) + 20, CENTRE_LANE),
        weight: 'safe',
      }),
    1,
  )
  assertBudget(
    'neighbours',
    (i) => rows(db, course.cellNeighbours, { id: i % l.cells.length }),
    course.cellNeighbours.budgetMs,
  )
  assertBudget(
    'ice ahead',
    (i) => rows(db, course.iceAhead, { station: i % stations, ice: 0.3 }),
    course.iceAhead.budgetMs,
  )
  assertBudget(
    'next gate',
    (i) => rows(db, course.nextGate, { d: (i * 37) % l.meta.length }),
    course.nextGate.budgetMs,
  )
  const mid = l.cells[Math.floor(l.cells.length / 2)]
  assertBudget(
    'radius',
    (i) => rows(db, course.cellsWithin, { x: mid.wx + (i % 20), y: mid.wz, radius: 15 }),
    course.cellsWithin.budgetMs,
  )
})

// The inline form is outside relatedb/relate#2165 (no relationship in its MATCH);
// loadGlides keeps the WHERE form unless it is over twice as slow.
const inlineGlides = q(`UNWIND $edges AS e MATCH (a:Cell {id: e.from}), (b:Cell {id: e.to})
  CREATE (a)-[:GLIDE {fast: e.fast, safe: e.safe, show: e.show, risk: e.risk}]->(b)`)

test('the edge statement seeks cell_id and loads 2,000 rows in one call', () => {
  const { lattice: l } = rw
  const edges = l.edges.slice(0, 2000)
  // The process's CPU time in ms. The engine computes and never waits, so this is a load's cost
  // without the time it spends queueing for a core behind other test files.
  const cpu = () => {
    const { user, system } = process.cpuUsage()
    return (user + system) / 1000
  }
  const load = (statement) => {
    const db = new engine.RelateDb()
    run(db, course.cellIdUnique)
    run(db, course.loadCells, { cells: l.cells })
    const t = cpu()
    const created = run(db, statement, { edges }).stats.relationships_created
    const ms = cpu() - t
    db.free()
    assert.equal(created, 2000)
    return ms
  }

  const db = new engine.RelateDb()
  run(db, course.cellIdUnique)
  const plan = JSON.stringify(JSON.parse(db.classify(course.loadGlides.text, JSON.stringify({ edges }))).plan)
  db.free()
  assert.match(plan, /RANGE INDEX a:Cell\(id\)/)
  assert.match(plan, /RANGE INDEX b:Cell\(id\)/)

  // Compare the forms load by load and hold the median of seven ratios to the limit. The two loads
  // of a pair run back to back, and the form that goes first swaps, so a core that slows down or
  // speeds up spoils a pair or two and not the median. Comparing each form's best time would let
  // one lucky load decide.
  const ratios = []
  for (let i = 0; i < 7; i++) {
    const first = load(i % 2 ? inlineGlides : course.loadGlides)
    const second = load(i % 2 ? course.loadGlides : inlineGlides)
    ratios.push(i % 2 ? second / first : first / second)
  }
  const { median } = sampleStats(ratios)
  assert.ok(
    median <= 2,
    `WHERE over inline: median ${median.toFixed(2)} of ${ratios.map((r) => r.toFixed(2)).join(', ')}`,
  )
})

test.after(() => {
  for (const { db } of graphs) db.free()
})
