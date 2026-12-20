// Shared by the rider-mind tests (#59, #201, #202): a Node engine, Rising Wolf with its world
// relate and baked lines, and a seeded field of cast riders on the minded or v2 policy.
import { readFileSync } from 'node:fs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { cast } from '../src/rivals/personas.js'
import { v2 } from '../src/rivals/policy.js'
import { minded } from '../src/rivals/minded.js'
import { courseLattice } from '../src/relate/lattice.js'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { grid } from './grid.js'

export const dt = 1 / 60
export const course = makeCourse(grid, 'rising-wolf')
export const lattice = courseLattice(course)
export const lines = JSON.parse(
  readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)),
)
export const engine = await mindEngine()
export const world = await courseWorld(engine, course)

// n riders from the cast, on the minded policy or another (v2), in fixed lanes.
export const entries = (n = 8, policy = minded) =>
  cast.slice(0, n).map((p, i) => ({
    id: p.id,
    name: p.name,
    persona: p,
    drive: policy(p, lines),
    lane: (i - (n - 1) / 2) * 2.5,
  }))

// A heat of the minded field through the Node engine; options as runMindHeat takes them.
export const mindHeat = (options = {}, field = entries()) =>
  runMindHeat(course, field, { seed: 4, rules: '2', engine, world, lines, lattice, ...options })

// The same field on policy v2 alone, stepped as runMindHeat steps it.
export function v2Heat({ seed = 4, rules = '2', n = 8 } = {}) {
  const heat = new Heat(course, entries(n, v2), { seed, rules })
  while (!heat.done && heat.clock < 900) heat.update(dt, new Set(), 0)
  return heat
}

// Each rider's finish time, in standings order.
export const finishes = (heat) => heat.standings().map((r) => [r.id, r.finishedAt])
