import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { lines, makeCourse } from '../src/geo.js'
import {
  PROFILES,
  canonical,
  cellId,
  courseLattice,
  edgePrice,
  laneSpread,
  latticeHash,
} from '../src/relate/lattice.js'
import { branch, branchTypes } from '../src/speed.js'
import { STEP } from '../src/terrain.js'
import { grid } from './grid.js'

const started = performance.now()
const lattices = lines.map((line) => courseLattice(makeCourse(grid, line.id)))
const elapsed = performance.now() - started
const byRun = (run) => lattices.find((l) => l.meta.run === run)

test('all 14 lattices build in under 3 seconds', () => {
  assert.equal(lattices.length, 14)
  assert.ok(elapsed < 3000, `${elapsed.toFixed(0)} ms`)
})

// The study counted 5,581, 10,877 and 92,686 edges. Its piste loop also linked
// lane 8 to lane 9, the first lane of fork 0, at every station of that fork:
// 28, 48 and 423 extra edges. Piste lanes link only to piste lanes here.
test('cell and edge counts match the study, less its piste-to-fork edges', () => {
  const size = (l) => [l.cells.length, l.edges.length]
  assert.deepEqual(size(byRun(13)), [2015, 5553])
  assert.deepEqual(size(byRun(7)), [3939, 10829])
  assert.deepEqual(size(byRun(14)), [2245, 6183])
  // The study's 13 courses.
  const study = lattices.filter((l) => l.meta.run <= 13)
  const total = study.reduce(([c, e], l) => [c + l.cells.length, e + l.edges.length], [0, 0])
  assert.deepEqual(total, [33517, 92263])
})

test('cells use the permanent run in unique keys and meta keeps region and west', () => {
  for (const l of lattices) {
    const line = lines.find((x) => x.id === l.meta.id)
    assert.equal(l.meta.run, line.run)
    assert.deepEqual([l.meta.region, l.meta.west], [line.region, line.west])
    assert.equal(new Set(l.cells.map((c) => c.key)).size, l.cells.length)
    for (const c of l.cells) {
      assert.equal(c.key, `r${line.run}:s${c.station}:l${c.lane}`)
      if (c.line === -1) assert.equal(cellId(c.station, c.lane), c.id)
    }
  }
})

test('every edge advances one station and every non-final cell has a way on', () => {
  for (const l of lattices) {
    const out = new Set()
    for (const { from, to } of l.edges) {
      assert.equal(l.cells[to].station, l.cells[from].station + 1)
      out.add(from)
    }
    const last = l.meta.stations - 1
    for (const c of l.cells) if (c.station < last) assert.ok(out.has(c.id), c.key)
  }
})

test('every edge names its ends, a cost for each profile and its risk', () => {
  const keys = ['from', 'to', ...PROFILES, 'risk'].sort()
  for (const l of lattices)
    for (const e of l.edges) {
      assert.deepEqual(Object.keys(e).sort(), keys)
      for (const name of PROFILES) assert.ok(Number.isFinite(e[name]) && e[name] >= 0)
    }
})

test('the edge price is the mean drain over the lanes a rider may take, in seconds of recovery', () => {
  const { narrow, drain, recovery } = branch.shortcut
  const lanes = 20000
  for (const off of [0, 0.5, 1, 2, 3, 4]) {
    let sum = 0
    for (let i = 0; i < lanes; i++)
      sum += Math.max(0, Math.abs(off + laneSpread * ((2 * i + 1) / lanes - 1)) - narrow)
    const mean = (sum / lanes) * drain * recovery
    assert.ok(Math.abs(edgePrice('shortcut', off) - mean) < 1e-6, `${off} m`)
  }
  // Nothing while every lane stays on the narrow line, so the middle of a shortcut costs its skiing time.
  assert.equal(edgePrice('shortcut', narrow - laneSpread), 0)
  assert.ok(edgePrice('shortcut', 2) > 0.5)
  for (const type of branchTypes)
    if (branch[type].narrow === Infinity) assert.equal(edgePrice(type, 4), 0, type)
})

test('laneSpread is the lane the rival policy draws', () => {
  // The policy is frozen and keeps the constant to itself.
  const policy = readFileSync(new URL('../src/rivals/policy.js', import.meta.url), 'utf8')
  assert.equal(Number(/^const LANE_SPREAD = ([\d.]+)$/m.exec(policy)[1]), laneSpread)
})

test('canonical orders object keys by key', () => {
  assert.equal(canonical({ 'a!': 1, a: 2, b: { d: 1, c: 2 } }), '{"a":2,"a!":1,"b":{"c":2,"d":1}}')
})

test('each fork has fork-in edges from its own side and merge edges to the centre', () => {
  for (const l of lattices) {
    for (const g of l.glades) {
      const into = l.edges.filter(({ from, to }) => l.cells[from].line === -1 && l.cells[to].line === g.i)
      const back = l.edges.filter(({ from, to }) => l.cells[from].line === g.i && l.cells[to].line === -1)
      assert.equal(into.length, 15)
      assert.equal(back.length, 15)
      for (const { from } of into) assert.ok(l.cells[from].x * g.side > 4.7)
      for (const { to } of back) assert.ok(Math.abs(l.cells[to].x) <= 2.5)
    }
  }
})

test('every crystal lies within 2.45 m of a cell on its line', () => {
  for (const l of lattices) {
    const crystals = l.features.filter((f) => f.kind === 'gem')
    assert.ok(crystals.length > 0)
    for (const f of crystals) {
      const near = l.cells.some(
        (c) => c.line === f.line && Math.abs(c.d - f.d) <= STEP / 2 && Math.abs(c.x - f.ax) < 2.45,
      )
      assert.ok(near, `${l.meta.id} crystal at ${f.d}`)
    }
  }
})

test('the hash is stable per course and differs between courses', async () => {
  const first = await latticeHash(byRun(1))
  assert.equal(await latticeHash(courseLattice(makeCourse(grid, 'logan-pass'))), first)
  assert.notEqual(first, await latticeHash(byRun(2)))
  assert.match(first, /^[0-9a-f]{64}$/)
})
