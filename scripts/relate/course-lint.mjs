// Runs the course lint rules (#35) on a course graph built by buildCourseGraph.
import { landingWindow } from '../../src/freestyle.js'
import { STEP } from '../../src/terrain.js'
import { branch, fallLoss } from '../../src/speed.js'
import { wipeout } from '../../src/race.js'
import * as course from '../../src/relate/statements/course.js'
import { rows } from './engine.mjs'

// Where each jump can touch down: landingWindow at the grade of the take-off cell.
export function landings(lattice) {
  return lattice.features
    .filter((f) => f.kind === 'jump')
    .map((f) => {
      const { grade } = lattice.cells.find((c) => c.line === f.line && c.station === Math.round(f.d / STEP))
      const [lo, hi] = landingWindow(f, grade, f.line >= 0, STEP / 2)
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
    ...lintBranches(lattice),
  ]
}

// Fastest 'fast' cost from any piste cell at station a to any at station b. With fork set, the
// path must take that fork: piste cells strictly between a and b are closed.
function fastest(lattice, a, b, fork = null) {
  const best = new Map()
  for (const c of lattice.cells) if (c.line < 0 && c.station === a) best.set(c.id, 0)
  const open = (c) =>
    c.station <= b && (fork === null ? c.line < 0 : c.line === fork || c.station === a || c.station === b)
  const out = Map.groupBy(lattice.edges, (e) => e[0])
  const cells = lattice.cells
    .filter((c) => c.station >= a && c.station <= b)
    .sort((p, q) => p.station - q.station)
  for (const c of cells) {
    const t = best.get(c.id)
    if (t === undefined) continue
    for (const e of out.get(c.id) ?? []) {
      const n = lattice.cells[e[1]]
      if (open(n) && t + e[2] < (best.get(n.id) ?? Infinity)) best.set(n.id, t + e[2])
    }
  }
  let time = Infinity
  for (const c of lattice.cells)
    if (c.line < 0 && c.station === b) time = Math.min(time, best.get(c.id) ?? Infinity)
  return time
}

// Fork branches (#151, ADR 0038), from the lattice estimate: each fork rejoins the piste; every
// course offers at least two risky branches; a clean shortcut or air line gains branchGain
// seconds over the piste, and a fall there loses more than it gains.
export const branchGain = [1, 4]
export function branchTimes(lattice) {
  return lattice.glades.map((g) => {
    const a = Math.ceil(g.enter / STEP) - 1
    const b = Math.floor(g.exit / STEP) + 1
    const piste = fastest(lattice, a, b)
    const fork = fastest(lattice, a, b, g.i)
    const { recovery = null } = branch[g.type] ?? {}
    const v = ((b - a) * STEP) / fork
    const loss = fallLoss(v, {
      recovery: recovery ?? wipeout.recovery,
      decay: wipeout.decay,
      stand: wipeout.standSpeed,
    })
    return { glade: g, piste, fork, gain: piste - fork, loss }
  })
}
export const lintBranches = (lattice) => checkBranches(lattice, branchTimes(lattice))
export function checkBranches(lattice, times) {
  const { id, run } = lattice.meta
  const found = []
  const offence = (rule, position) => found.push({ course: id, run, rule, position })
  const risky = times.filter((t) => t.glade.type !== 'safe')
  if (risky.length < 2) offence('branch-count', `${risky.length} risky branches`)
  for (const { glade, fork, gain, loss } of times) {
    const where = `${glade.name} (${glade.type})`
    if (!Number.isFinite(fork)) offence('branch-rejoin', where)
    else if (glade.type !== 'safe') {
      if (gain < branchGain[0] || gain > branchGain[1])
        offence('branch-gain', `${where} gains ${gain.toFixed(1)} s`)
      if (gain >= loss)
        offence('branch-fall', `${where} gains ${gain.toFixed(1)} s, a fall loses ${loss.toFixed(1)} s`)
    }
  }
  return found
}

export const describe = (v) => `${v.course} (run ${v.run}) ${v.rule}: ${v.position}`
