// Bakes a fast, a safe and a show line for every course (#40) and writes them to
// src/assets/lines/<id>.json, which the game loads without Relate:
//   pnpm relate:bake
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { STEP, courseLattice } from '../../src/lattice.js'
import * as course from '../../src/relate/statements/course.js'
import { buildCourseGraph } from './course-graph.mjs'
import { loadEngine, rows, run } from './engine.mjs'
import { grid } from './heat-runner.mjs'
import { latticeHash } from './lattice-hash.mjs'

export const PROFILES = ['fast', 'safe', 'show']
const r3 = (v) => Math.round(v * 1000) / 1000

// Bakes the three lines into a course graph from buildCourseGraph and reads them back.
export function bakeLines(db, lattice) {
  const stations = lattice.meta.stations
  run(db, course.lineProfileIndex)
  for (const profile of PROFILES) run(db, course.bakeLine, { profile, from: 4, to: (stations - 1) * 9 + 4 })
  run(db, course.linkLineJumps)
  return Object.fromEntries(
    PROFILES.map((profile) => {
      const via = rows(db, course.readLine, { profile })
      const line = {
        cost: r3(via[0].cost),
        lane: via.map((c) => c.lane),
        x: via.map((c) => c.x),
        glade: via.map((c) => c.line),
        jumps: rows(db, course.readLineJumps, { profile }).map((j) => j.id),
      }
      return [profile, line]
    }),
  )
}

// The JSON for one course, as src/lines.js reads it.
export function bakeCourse(engine, lattice) {
  const db = buildCourseGraph(engine, lattice)
  const { id, run } = lattice.meta
  return { format: 1, id, run, latticeHash: latticeHash(lattice), step: STEP, lines: bakeLines(db, lattice) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const engine = await loadEngine()
  const dir = new URL('../../src/assets/lines/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  for (const { id } of lines.toSorted((a, b) => a.run - b.run)) {
    const baked = bakeCourse(engine, courseLattice(makeCourse(grid, id)))
    writeFileSync(new URL(id + '.json', dir), JSON.stringify(baked) + '\n')
    console.log(`${baked.run} ${id}: ${PROFILES.map((p) => p + ' ' + baked.lines[p].cost).join(', ')}`)
  }
}
