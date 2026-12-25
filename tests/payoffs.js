// A mind that has raced many heats, for the payoff ranking tests: more than 500 payoffs over seven
// opponents and 16 situations, more than 50 scars, all written by the statements the game uses.
import { readFileSync } from 'node:fs'
import { isWasmTrap, loadEngine, rows } from '../scripts/relate/engine.mjs'
import { randomFrom } from '../src/botany.js'
import { makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/relate/lattice.js'
import { createMind } from '../src/relate/mind.js'
import { decay, report } from '../src/relate/statements/learn.js'
import { statement } from '../src/relate/statements/index.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
export const engine = createEngine({ ...(await loadEngine()), isWasmTrap, timeoutMs: 0 })

const course = makeCourse(grid, 'logan-pass')
const lattice = courseLattice(course)
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
export const persona = {
  id: 'a',
  name: 'A',
  skill: 0.75,
  risk: 0.5,
  aggression: 0.8,
  accuracy: 0.7,
  flair: 0.5,
}
export const RIVALS = ['b', 'c', 'd', 'e', 'f', 'g', 'h']
const SKI = ['front', 'pack'].flatMap((place) =>
  ['close', 'open'].flatMap((gap) => ['groomed', 'wild'].map((snow) => ['ski', place, gap, snow].join('/'))),
)
export const CONTEXTS = [...SKI, ...SKI.map((c) => c.replace('ski', 'leaving'))]
const TACTICS = ['settle', 'draft', 'slingshot', 'undercut', 'shove']
export const pickFrom = (random, list) => list[Math.floor(random() * list.length)]

export const emptyMind = (seed) =>
  createMind(engine, persona, {
    seed,
    map: true,
    lattice,
    lines,
    rivals: RIVALS.map((id) => ({ id, name: id.toUpperCase() })),
  })

const run = lattice.meta.run
export const earn = (mind, { context, target, tactic, gain, scars = [], on = run }) =>
  rows(mind.handle, report, {
    key: [context, tactic, target].join('|'),
    context,
    target,
    tactic,
    gain,
    scars,
    run: on,
  })

const count = statement(
  'check.payoffs',
  `MATCH (p:Payoff)
   RETURN count(p) AS payoffs, sum(CASE WHEN p.past THEN 1 ELSE 0 END) AS past,
          COUNT { MATCH (:Scar) } AS scars`,
  'read',
  null,
)

// Half of the records are at least one heat old, half of those have been added to since. Gains in
// steps of a quarter leave many equal means. One combination in seven has never been tried.
export async function seasonedMind(seed) {
  const mind = await emptyMind(seed)
  const random = randomFrom(seed)
  const spots = []
  const race = (share, scarred) => {
    for (const context of CONTEXTS)
      for (const target of RIVALS)
        for (const tactic of TACTICS) {
          if (random() >= share) continue
          for (let n = pickFrom(random, [1, 1, 2, 3]); n > 0; n--) {
            const scars = []
            if (random() < scarred) {
              scars.push({ d: random() * course.length, x: random() * 16 - 8 })
              spots.push(scars[0])
            }
            const gain =
              random() < 0.5 ? pickFrom(random, [-1, -0.5, -0.25, 0, 0.25, 0.5]) : random() * 3 - 1.8
            earn(mind, { context, target, tactic, gain, scars, on: random() < 0.8 ? run : run + 1 })
          }
        }
  }
  race(0.7, 0.1)
  rows(mind.handle, decay)
  race(0.7, 0.1)
  return { mind, spots, ...rows(mind.handle, count)[0] }
}

// Contests as contest() in src/rivals/learn.js returns them, half of them near a scar.
const CHOICES = [
  ['shove', 'settle'],
  ['draft', 'slingshot'],
  ['draft', 'undercut'],
  ['slingshot', 'undercut'],
  ['draft', 'slingshot', 'undercut'],
]
export function randomContest(random, spots) {
  // As many shoves as passes: only they need corroboration and can be provisional.
  const choices = random() < 0.5 ? CHOICES[0] : pickFrom(random, CHOICES)
  const spot = spots.length && random() < 0.5 ? pickFrom(random, spots) : null
  return {
    context: pickFrom(random, CONTEXTS),
    target: pickFrom(random, RIVALS),
    choices,
    rule: choices[0] === 'shove' ? 'shove' : pickFrom(random, choices),
    d: spot ? spot.d + random() * 60 - 30 : random() * course.length,
    x: spot ? spot.x : random() * 16 - 8,
  }
}
