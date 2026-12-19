import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { SEEDS, jumpSpeeds, simulate, zones } from '../scripts/relate/bake.mjs'
import { latticeHash } from '../scripts/relate/lattice-hash.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { LANES, cellId, courseLattice } from '../src/lattice.js'
import { loadLines } from '../src/lines.js'
import { plan, prepare } from '../src/planner.js'
import { grid } from './grid.js'

const read = (id) => JSON.parse(readFileSync(new URL(`../src/assets/lines/${id}.json`, import.meta.url)))
const courses = lines.map(({ id }) => ({ baked: read(id), lattice: courseLattice(makeCourse(grid, id)) }))
const profiles = ['fast', 'safe', 'show']

test('a lines file exists for each of the 13 course ids, with the right run', () => {
  assert.equal(courses.length, 13)
  for (const { baked, lattice } of courses) {
    assert.equal(baked.id, lattice.meta.id)
    assert.equal(baked.run, lattice.meta.run, baked.id)
    assert.equal(baked.format, 2)
    assert.equal(baked.seeds, SEEDS, baked.id)
  }
})

test('each latticeHash matches the lattice built from current code', () => {
  for (const { baked, lattice } of courses)
    assert.equal(
      baked.latticeHash,
      latticeHash(lattice),
      `${baked.id}: the lattice changed since the lines were baked; run pnpm relate:bake`,
    )
})

test('every line costs what plan() finds to three decimals', () => {
  for (const { baked, lattice } of courses) {
    const g = prepare(lattice)
    const to = (lattice.meta.stations - 1) * 9 + 4
    for (const p of profiles) {
      const { cost } = plan(g, 4, to, { [p]: 1 })
      assert.equal(baked.lines[p].cost.toFixed(3), cost.toFixed(3), `${baked.id} ${p}`)
    }
  }
})

test('lines have one entry per station, change one lane at a time and enter forks from their side', () => {
  for (const { baked, lattice } of courses) {
    const { stations } = lattice.meta
    for (const p of profiles) {
      const { lane, x, glade } = baked.lines[p]
      const where = `${baked.id} ${p}`
      assert.equal(lane.length, stations, where)
      assert.equal(x.length, stations, where)
      assert.equal(glade.length, stations, where)
      for (let s = 1; s < stations; s++) {
        const [from, to] = [glade[s - 1], glade[s]]
        if (from === to) assert.ok(Math.abs(lane[s] - lane[s - 1]) <= 1, `${where} station ${s}`)
        else if (to >= 0) {
          const side = lattice.glades[to].side === 1 ? [6, 7, 8] : [0, 1, 2]
          assert.equal(from, -1, `${where} station ${s}`)
          assert.ok(side.includes(lane[s - 1]), `${where} enters fork ${to} from lane ${lane[s - 1]}`)
        }
      }
    }
  }
})

test('the three lines differ on at least 10 of the 13 courses', () => {
  // Lane numbers are unique per cell in a station, forks included.
  const same = ({ fast, safe, show }) =>
    String(fast.lane) === String(safe.lane) && String(fast.lane) === String(show.lane)
  assert.ok(courses.filter(({ baked }) => !same(baked.lines)).length >= 10)
})

test('loadLines accepts formats 1 and 2', async () => {
  for (const format of [1, 2]) {
    const files = { './assets/lines/rising-wolf.json': async () => ({ format, run: 13 }) }
    assert.equal((await loadLines({ id: 'rising-wolf' }, files)).run, 13)
  }
})

test('loadLines returns null for an unknown course id or format', async () => {
  const files = Object.fromEntries(
    courses.map(({ baked }) => ['./assets/lines/' + baked.id + '.json', async () => baked]),
  )
  assert.equal(await loadLines({ id: 'no-such-run' }, files), null)
  assert.equal(await loadLines({ id: 'rising-wolf' }), null) // Node has no import.meta.glob
  assert.equal((await loadLines({ id: 'rising-wolf' }, files)).run, 13)
  const future = { './assets/lines/rising-wolf.json': async () => ({ format: 3 }) }
  assert.equal(await loadLines({ id: 'rising-wolf' }, future), null)
})

test('par.expert has one entry per 50 m mark and never decreases', () => {
  for (const { baked, lattice } of courses) {
    const { expert, field } = baked.par
    assert.equal(expert.length, Math.floor(lattice.meta.length / 50) + 1, baked.id)
    assert.equal(field.length, expert.length, baked.id)
    assert.equal(expert[0], 0, baked.id)
    for (let i = 1; i < expert.length; i++) assert.ok(expert[i] >= expert[i - 1], `${baked.id} mark ${i}`)
  }
})

test('par.expert is at or below par.field at the last mark', () => {
  for (const { baked } of courses) assert.ok(baked.par.expert.at(-1) <= baked.par.field.at(-1), baked.id)
})

test('par times are rounded to 0.01 s and hot keeps at most the ten worst cells', () => {
  const hundredths = (t) => Math.abs(t * 100 - Math.round(t * 100)) < 1e-6
  for (const { baked } of courses) {
    assert.ok([...baked.par.expert, ...baked.par.field].every(hundredths), baked.id)
    assert.ok(baked.hot.length <= 10, baked.id)
    for (let i = 1; i < baked.hot.length; i++) assert.ok(baked.hot[i].crashes <= baked.hot[i - 1].crashes)
  }
})

test('pass zones and pinch points do not overlap and lie inside the course', () => {
  for (const { baked, lattice } of courses) {
    const seen = new Set()
    for (const [from, to] of [...baked.passZones, ...baked.pinches]) {
      assert.ok(from >= 0 && from <= to && to < lattice.meta.stations, `${baked.id} [${from}, ${to}]`)
      for (let s = from; s <= to; s++) {
        assert.ok(!seen.has(s), `${baked.id} station ${s} is in two zones`)
        seen.add(s)
      }
    }
  }
})

test('a hand-made lattice with one narrow corridor yields one pinch point there', () => {
  // Ten stations of nine piste lanes. Any edge to or from a lane other than 4 at
  // stations 4 to 6 costs 10, so only lane 4 is cheap there.
  const stations = 10
  const cells = []
  for (let station = 0; station < stations; station++)
    LANES.forEach((x, lane) => cells.push({ id: cellId(station, lane), station, lane, x, line: -1 }))
  const narrow = (c) => c.lane !== 4 && c.station >= 4 && c.station <= 6
  const edges = []
  for (const a of cells)
    for (const b of cells)
      if (b.station === a.station + 1 && Math.abs(b.lane - a.lane) <= 1) {
        const fast = narrow(a) || narrow(b) ? 10 : 1
        edges.push([a.id, b.id, fast, fast, fast, 0])
      }
  const found = zones({ meta: { stations }, cells, edges })
  assert.deepEqual(found.pinches, [[4, 6]])
  assert.deepEqual(found.cells.pinch, [cellId(4, 4), cellId(5, 4), cellId(6, 4)])
  assert.deepEqual(found.passZones, [[0, 3]])
})

test('jumpSpeeds samples a take-off speed per rider at each jump of a heat', () => {
  const course = makeCourse(grid, 'logan-pass')
  const lattice = courseLattice(course)
  const speeds = jumpSpeeds(lattice, simulate(course, 1))
  const jumps = lattice.features.filter((f) => f.kind === 'jump')
  assert.equal(Object.keys(speeds).length, jumps.length)
  for (const s of Object.values(speeds)) {
    assert.ok(s.length > 0 && s.length <= 8)
    assert.ok(s.every((v, i) => v > 0 && (i === 0 || v >= s[i - 1])))
  }
})
