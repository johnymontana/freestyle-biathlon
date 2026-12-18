import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildCourseGraph } from '../scripts/relate/course-graph.mjs'
import { describe, lintCourse } from '../scripts/relate/course-lint.mjs'
import { loadEngine, rows } from '../scripts/relate/engine.mjs'
import { flight, touchdown } from '../src/freestyle.js'
import { lines, makeCourse } from '../src/geo.js'
import { courseLattice, STEP } from '../src/lattice.js'
import * as course from '../src/relate/statements/course.js'
import { grid } from './grid.js'

const engine = await loadEngine()
// Current violations, kept until a follow-up moves the layouts; the lint must not move them.
const known = JSON.parse(readFileSync(new URL('./fixtures/course-lint-known.json', import.meta.url), 'utf8'))
const lattices = lines.map((line) => courseLattice(makeCourse(grid, line.id)))

test('every rule on all 13 courses finds exactly the known violations', () => {
  const found = lattices.flatMap((lattice) => {
    const db = buildCourseGraph(engine, lattice)
    try {
      return lintCourse(db, lattice)
    } finally {
      db.free()
    }
  })
  assert.equal(lattices.length, 13)
  assert.deepEqual(found.map(describe).sort(), known.map(describe).sort())
})

test('the touchdown helper caps forward speed on a slope and leaves it where the cap does not bind', () => {
  const flat = flight(30, null, false, 0, 1000)
  assert.equal(touchdown(flat, 100, 30, 0), 100 + 30 * flat.duration)
  assert.equal(flat.forward, 30)

  const steep = flight(30, null, false, 0, 1000)
  const land = touchdown(steep, 100, 30, 0.5)
  assert.equal(steep.forward, 30 / Math.hypot(1, 0.5))
  assert.ok(steep.forward < 30)
  assert.equal(land, 100 + steep.forward * steep.duration)

  // A short landing zone already holds forward below the slope's run, so the cap leaves it.
  const short = flight(30, null, false, 0, 20)
  const forward = short.forward
  touchdown(short, 0, 30, 0.5)
  assert.equal(short.forward, forward)
})

test('a gate whose cells cannot be reached from the gate before it fails the reachability rule', () => {
  const lattice = structuredClone(lattices.find((l) => l.meta.id === 'rising-wolf'))
  const gates = lattice.features.filter((f) => f.kind === 'gate' && f.line === -1).sort((a, b) => a.d - b.d)
  const [before, gate] = gates.slice(2, 4)
  const cut = new Set(
    lattice.cells
      .filter(
        (c) =>
          c.line === -1 && c.station === Math.round(gate.d / STEP) && Math.abs(c.x - gate.ax) <= gate.width,
      )
      .map((c) => c.id),
  )
  lattice.edges = lattice.edges.filter((e) => !cut.has(e[1]))
  const db = buildCourseGraph(engine, lattice)
  try {
    assert.deepEqual(rows(db, course.lintGateReach), [
      {
        course: 'rising-wolf',
        run: 13,
        rule: 'gate-reach',
        position: `line -1 gate d ${gate.d} from gate d ${before.d}`,
      },
    ])
  } finally {
    db.free()
  }
})
