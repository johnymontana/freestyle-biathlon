import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { latticeHash } from '../scripts/relate/lattice-hash.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/lattice.js'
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
    assert.equal(baked.format, 1)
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

test('loadLines returns null for an unknown course id or format', async () => {
  const files = Object.fromEntries(
    courses.map(({ baked }) => ['./assets/lines/' + baked.id + '.json', async () => baked]),
  )
  assert.equal(await loadLines({ id: 'no-such-run' }, files), null)
  assert.equal(await loadLines({ id: 'rising-wolf' }), null) // Node has no import.meta.glob
  assert.equal((await loadLines({ id: 'rising-wolf' }, files)).run, 13)
  const future = { './assets/lines/rising-wolf.json': async () => ({ format: 2 }) }
  assert.equal(await loadLines({ id: 'rising-wolf' }, future), null)
})
