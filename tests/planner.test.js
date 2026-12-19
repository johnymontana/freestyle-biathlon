import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCourseGraph } from '../scripts/relate/course-graph.mjs'
import { assertBudget, loadEngine, rows } from '../scripts/relate/engine.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { CENTRE_LANE, cellId, courseLattice, round } from '../src/relate/lattice.js'
import { costToGo, line, plan, prepare } from '../src/relate/planner.js'
import * as course from '../src/relate/statements/course.js'
import { grid } from './grid.js'

const lattice = (id) => courseLattice(makeCourse(grid, lines.find((l) => l.id === id).id))

// Edges are written [from, to, fast, safe, show, risk] and mapped to objects below. The cheapest of the four paths
// is 0-1-3-5 for fast, 0-2-3-5 for safe and 0-2-4-5 for show.
const tiny = {
  meta: { stations: 4 },
  cells: [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [2, 0, 0],
    [2, 1, 0],
    [3, 0, 0],
  ].map(([station, lane, x], id) => ({ id, station, lane, x, line: -1 })),
  edges: [
    [0, 1, 1, 5, 3, 0],
    [0, 2, 3, 1, 2, 0],
    [1, 3, 1, 5, 3, 0],
    [1, 4, 4, 1, 4, 0],
    [2, 3, 3, 1, 3, 0],
    [2, 4, 1, 1, 1, 0],
    [3, 5, 1, 1, 1, 0],
    [4, 5, 1, 4, 2, 0],
  ].map(([from, to, fast, safe, show, risk]) => ({ from, to, fast, safe, show, risk })),
}

// A full weight record: every profile, zero unless given.
const w = (weights) => ({ fast: 0, safe: 0, show: 0, ...weights })

test('plan returns the known cheapest path of a 4-station lattice for each weight', () => {
  const g = prepare(tiny)
  assert.deepEqual(plan(g, 0, 5, w({ fast: 1 })), { cost: 3, cells: [0, 1, 3, 5] })
  assert.deepEqual(plan(g, 0, 5, w({ safe: 1 })), { cost: 3, cells: [0, 2, 3, 5] })
  assert.deepEqual(plan(g, 0, 5, w({ show: 1 })), { cost: 5, cells: [0, 2, 4, 5] })
  assert.deepEqual(plan(g, 0, 5, w({ fast: 1, safe: 1 })), { cost: 10, cells: [0, 2, 3, 5] })
  assert.deepEqual(plan(g, 0, 5, w({ fast: 2 })), { cost: 6, cells: [0, 1, 3, 5] })
})

test('plan and costToGo throw a TypeError naming a missing, misspelled or extra weight', () => {
  const g = prepare(tiny)
  assert.throws(() => plan(g, 0, 5, { fst: 1 }), { name: 'TypeError', message: /fst/ })
  assert.throws(() => plan(g, 0, 5, { fast: 1 }), { name: 'TypeError', message: /safe/ })
  assert.throws(() => costToGo(g, 5, { ...w({ fast: 1 }), extra: 1 }), {
    name: 'TypeError',
    message: /extra/,
  })
  assert.throws(() => plan(g, 0, 5, w({ fast: NaN })), { name: 'TypeError', message: /fast/ })
})

test('plan starts from any cell and returns null for unreachable cells', () => {
  const g = prepare(tiny)
  assert.deepEqual(plan(g, 2, 5, w({ fast: 1 })), { cost: 2, cells: [2, 4, 5] })
  assert.deepEqual(plan(g, 3, 3, w({ fast: 1 })), { cost: 0, cells: [3] })
  assert.equal(plan(g, 1, 2, w({ fast: 1 })), null)
  assert.equal(plan(g, 5, 0, w({ fast: 1 })), null)
})

test('costToGo gives each cell its cheapest cost to the target', () => {
  const g = prepare(tiny)
  assert.deepEqual([...costToGo(g, 5, w({ fast: 1 }))], [3, 2, 2, 1, 1, 0])
  assert.deepEqual([...costToGo(g, 4, w({ safe: 1 }))], [2, 1, 1, Infinity, 0, Infinity])
})

test('line gives lane, offset and fork per station', () => {
  const l = {
    cells: [
      { lane: 4, x: 0, line: -1 },
      { lane: 10, x: 3.5, line: 0 },
    ],
  }
  assert.deepEqual(line(l, [0, 1]), { lanes: [4, 10], x: [0, 3.5], glade: [-1, 0] })
})

const engine = await loadEngine()
const cases = await Promise.all(
  ['rising-wolf', 'lake-mcdonald'].map(async (id) => {
    const l = lattice(id)
    return { l, g: prepare(l), db: await buildCourseGraph(engine, l) }
  }),
)
const full = (l) => [cellId(0, CENTRE_LANE), cellId(l.meta.stations - 1, CENTRE_LANE)]

test('plan costs equal the Relate cheapestPath on Rising Wolf and Lake McDonald', () => {
  for (const { l, g, db } of cases)
    for (const weight of ['fast', 'safe', 'show']) {
      const [from, to] = full(l)
      const [path] = rows(db, course.cheapestPath, { from, to, weight })
      assert.equal(
        round(plan(g, from, to, w({ [weight]: 1 })).cost, 3),
        round(path.weight, 3),
        `${l.meta.id} ${weight}`,
      )
    }
})

test('a plan changes at most one lane per station outside fork entries and exits', () => {
  for (const { l, g } of cases)
    for (const weights of [{ fast: 1 }, { safe: 1 }, { show: 1 }]) {
      const { cells } = plan(g, ...full(l), w(weights))
      for (let i = 1; i < cells.length; i++) {
        const [a, b] = [l.cells[cells[i - 1]], l.cells[cells[i]]]
        if (a.line === b.line) assert.ok(Math.abs(a.lane - b.lane) <= 1, `${l.meta.id} station ${a.station}`)
      }
    }
})

test('raising safe moves the line off a cell whose ice was raised', () => {
  const l = lattice('rising-wolf')
  const [from, to] = full(l)
  const mid = plan(prepare(l), from, to, w({ fast: 1 })).cells[Math.floor(l.meta.stations / 2)]
  const icy = {
    ...l,
    cells: l.cells.map((c) => (c.id === mid ? { ...c, ice: 1 } : c)),
    edges: l.edges.map((e) => (e.to === mid ? { ...e, safe: e.fast * 10, risk: 3 } : e)),
  }
  const g = prepare(icy)
  assert.ok(plan(g, from, to, w({ fast: 1 })).cells.includes(mid))
  assert.ok(!plan(g, from, to, w({ fast: 1, safe: 1 })).cells.includes(mid))
})

test('planner takes under its budgets on Lake McDonald', () => {
  const { l, g } = cases[1]
  const [from, to] = full(l)
  const weights = [{ fast: 1 }, { safe: 1 }, { show: 1 }].map(w)
  assertBudget('full plan', (i) => plan(g, from, to, weights[i % 3]), 1, { factor: 1 })
  const st = (i) => 10 + ((i * 7) % (l.meta.stations - 40))
  assertBudget(
    '200 m replan',
    (i) => plan(g, cellId(st(i), CENTRE_LANE), cellId(st(i) + 20, CENTRE_LANE), weights[i % 3]),
    0.1,
    { factor: 1 },
  )
})
