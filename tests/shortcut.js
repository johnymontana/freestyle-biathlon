import { readFileSync } from 'node:fs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/relate/lattice.js'
import { createMind, freeMind, observe } from '../src/relate/mind.js'
import { approach, shortcuts } from '../src/relate/shortcut.js'
import { cast } from '../src/rivals/personas.js'
import { grid } from './grid.js'

export const engine = await mindEngine()
export const course = makeCourse(grid, 'rising-wolf')
export const lattice = courseLattice(course)
export const lines = JSON.parse(
  readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)),
)
export const fork = shortcuts(lattice).get(0)
export const persona = cast[4]
export const options = { seed: 4, lattice, lines, map: true, scouting: 0 }

export const proposal = (mind, near = []) =>
  approach(fork, { mind }, { d: 110, lateral: 0 }, { lane: 4 }, near)

// The checksum test and the serial desktop benchmark both exercise a
// transaction with one icy MGLIDE plus the MCUT at the gate.
export async function trialMind(t) {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const cell = lattice.cells.find((c) => c.lane === fork.lane && c.ice > 0.3)
  await observe(engine, mind, { ...cell, kind: 'ice', spot: cell.key, t: 0, source: 'saw', conf: cell.ice })
  return mind
}
