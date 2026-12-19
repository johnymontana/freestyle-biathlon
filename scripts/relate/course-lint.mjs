// Runs the course lint rules (#35) on a course graph built by buildCourseGraph.
import { landingWindow } from '../../src/freestyle.js'
import { stationAt } from '../../src/relate/lattice.js'
import { STEP } from '../../src/terrain.js'
import * as course from '../../src/relate/statements/course.js'
import { rows } from './engine.mjs'

// Where each jump can touch down: landingWindow at the grade of the take-off cell.
export function landings(lattice) {
  return lattice.features
    .filter((f) => f.kind === 'jump')
    .map((f) => {
      const { grade } = lattice.cells.find((c) => c.line === f.line && c.station === stationAt(f.d))
      const [lo, hi] = landingWindow(f, grade, f.line >= 0)
      return { line: f.line, d: f.d, lo, hi }
    })
}

// Returns every offence as { course, run, rule, position }.
export function lintCourse(db, lattice) {
  return [
    ...rows(db, course.lintGateReach, { step: STEP }),
    ...rows(db, course.lintStartFinish),
    ...rows(db, course.lintForkPassable, { step: STEP }),
    ...rows(db, course.lintGemTree),
    ...rows(db, course.lintJumpIce, { landings: landings(lattice) }),
    ...rows(db, course.lintGateTree),
  ]
}

export const describe = (v) => `${v.course} (run ${v.run}) ${v.rule}: ${v.position}`
