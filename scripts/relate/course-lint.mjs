// Runs the course lint rules (#35) on a course graph built by buildCourseGraph.
import { flight } from '../../src/freestyle.js'
import { STEP } from '../../src/lattice.js'
import * as course from '../../src/relate/statements/course.js'
import { clamp } from '../../src/terrain.js'
import { rows } from './engine.mjs'

// Where each jump can touch down: from flight() at the steady speed Race carries on that
// grade (no tuck or boost, +2 on a fork), without and with a preloaded take-off.
export function landings(lattice) {
  return lattice.features
    .filter((f) => f.kind === 'jump')
    .map((f) => {
      const { grade } = lattice.cells.find((c) => c.line === f.line && c.station === Math.round(f.d / STEP))
      const speed = 21 + clamp(grade, -0.25, 0.6) * 24 + (f.line >= 0 ? 2 : 0)
      const touchdown = (preload) => {
        const a = flight(speed, f, preload, 0, f.limit - f.d)
        return f.d + a.forward * a.duration
      }
      const [near, far] = [touchdown(false), touchdown(true)].sort((a, b) => a - b)
      return { line: f.line, d: f.d, lo: near - STEP / 2, hi: far + STEP / 2 }
    })
}

// Returns every offence as { course, run, rule, position }.
export function lintCourse(db, lattice) {
  return [
    ...rows(db, course.lintGateReach),
    ...rows(db, course.lintStartFinish),
    ...rows(db, course.lintForkPassable),
    ...rows(db, course.lintGemTree),
    ...rows(db, course.lintJumpIce, { landings: landings(lattice) }),
    ...rows(db, course.lintGateTree),
  ]
}

export const describe = (v) => `${v.course} (run ${v.run}) ${v.rule}: ${v.position}`
