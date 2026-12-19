import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildCourseGraph } from '../scripts/relate/course-graph.mjs'
import { checkBranches, describe, lintCourse } from '../scripts/relate/course-lint.mjs'
import { loadEngine, rows } from '../scripts/relate/engine.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/lattice.js'
import { STEP } from '../src/terrain.js'
import * as course from '../src/relate/statements/course.js'
import { grid } from './grid.js'

const engine = await loadEngine()
// Violations kept on purpose (none today); the lint must not move them.
const known = JSON.parse(readFileSync(new URL('./fixtures/course-lint-known.json', import.meta.url), 'utf8'))
const lattices = lines.map((line) => courseLattice(makeCourse(grid, line.id)))

test('every rule on all 13 courses finds exactly the known violations', async () => {
  const found = []
  for (const lattice of lattices) {
    const db = await buildCourseGraph(engine, lattice)
    try {
      found.push(...lintCourse(db, lattice))
    } finally {
      db.free()
    }
  }
  assert.equal(lattices.length, 13)
  assert.deepEqual(found.map(describe).sort(), known.map(describe).sort())
})

test('a gate whose cells cannot be reached from the gate before it fails the reachability rule', async () => {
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
  const db = await buildCourseGraph(engine, lattice)
  try {
    assert.deepEqual(rows(db, course.lintGateReach, { step: STEP }), [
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

test('the branch rules flag too few risky forks, a gain out of band and a fall that pays', () => {
  const lattice = {
    meta: { id: 'toy', run: 99 },
    glades: [{ i: 0, name: 'Toy', type: 'shortcut' }],
  }
  const times = (gain, loss, fork = 10) => [
    { glade: lattice.glades[0], piste: fork + gain, fork, gain, loss },
  ]
  const rules = (t) => checkBranches(lattice, t).map((v) => v.rule)
  assert.deepEqual(rules(times(2, 4)), ['branch-count'])
  assert.deepEqual(rules(times(5, 6)), ['branch-count', 'branch-gain'])
  assert.deepEqual(rules(times(3, 2)), ['branch-count', 'branch-fall'])
  assert.deepEqual(rules(times(2, 4, Infinity)), ['branch-count', 'branch-rejoin'])
})
