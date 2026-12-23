// Paired comparison for #60. Each seed races the same two cast riders twice.
// Wren, the expert who mentors Tobin, goes first. A pursuit gap limits direct
// racing between the pair. Only their starting feelings change in the rematch.
// The two race with the mind that steers round ice and wells it believes in (PRESENT). By default a mind
// no longer does, so what one hears could not change its falls.
//   node scripts/relate/gossip.mjs [--seeds 20]
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { persona } from '../../src/rivals/personas.js'
import { minded } from '../../src/rivals/minded.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { resent } from '../../src/relate/mind.js'
import { heard } from '../../src/relate/statements/mind.js'
import { PRESENT } from './comparison-plan.mjs'
import { rows } from './engine.mjs'
import { grid, linesFor } from './heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from './minds-runner.mjs'

const { values } = parseArgs({ options: { seeds: { type: 'string', default: '20' } } })
const seeds = Number(values.seeds)
if (!Number.isSafeInteger(seeds) || seeds < 1) throw new Error('--seeds needs a positive integer')
const scout = persona('rider-01')
const learner = persona('rider-04')
const course = makeCourse(grid, 'rising-wolf')
const lines = linesFor(course)
const lattice = courseLattice(course)
const engine = await mindEngine()
const world = await courseWorld(engine, course)
if (!world) throw new Error('Rising Wolf world did not open')

async function trial(seed, grudge) {
  const riders = [scout, learner].map((p) => ({
    id: p.id,
    name: p.name,
    persona: p,
    drive: minded(p, lines),
  }))
  let learned
  const { heat, field } = await runMindHeat(course, riders, {
    ...PRESENT,
    engine,
    world,
    seed,
    lines,
    lattice,
    start: { type: 'pursuit', delays: { [learner.id]: 20 } },
    async onOpen(field) {
      if (!grudge) return
      for (const { id, mind } of field.minds())
        await resent(engine, mind, id === scout.id ? learner.id : scout.id, 0.7)
    },
    each(heat, field) {
      if (learned !== undefined || !heat.ticks) return
      if (!field.paddock) throw new Error('No paddock at the start')
      // Read before Tobin starts, while direct sight has yet to change a tip.
      const { mind } = field.minds().find((r) => r.id === learner.id)
      learned = rows(mind.handle, heard).length
    },
  })
  if (field.failed || field.stats.errors) throw new Error('A mind failed on seed ' + seed)
  const falls = heat.events.filter((e) => e.kind === 'fall' && e.rider === learner.id)
  return { learned, falls: falls.length, balance: falls.filter((e) => e.cause === 'balance').length }
}

try {
  const trials = []
  for (let seed = 1; seed <= seeds; seed++) {
    trials.push({ seed, friend: await trial(seed, false), grudge: await trial(seed, true) })
  }
  function totals(side) {
    const total = (k) => trials.reduce((n, t) => n + t[side][k], 0)
    return {
      learned: total('learned'),
      falls: total('falls'),
      balance: total('balance'),
      fallsPerHeat: total('falls') / seeds,
    }
  }
  console.log(
    JSON.stringify(
      {
        seeds,
        scout: scout.id,
        listener: learner.id,
        friend: totals('friend'),
        grudge: totals('grudge'),
        trials,
      },
      null,
      2,
    ),
  )
} finally {
  await world.free()
}
