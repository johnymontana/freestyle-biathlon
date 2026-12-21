// Paired three-heat events for #379. An aggressive rival starts with a
// grudge against Wren. Wren advances with her pupil, who reaches the final
// with a crewmate. Only the option to pass on a tip changes in the rematch.
//   node scripts/relate/retelling.mjs [--seeds 20]
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { Heat } from '../../src/heat.js'
import { minded } from '../../src/rivals/minded.js'
import { persona } from '../../src/rivals/personas.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { resent } from '../../src/relate/mind.js'
import { openMinds } from '../../src/relate/minds.js'
import { ask } from '../../src/relate/paddock.js'
import { paddockSession } from '../../src/relate/gossip.js'
import { grid, LIMIT, linesFor } from './heat-runner.mjs'
import { courseWorld, mindEngine } from './minds-runner.mjs'

const { values } = parseArgs({ options: { seeds: { type: 'string', default: '20' } } })
const seeds = Number(values.seeds)
if (!Number.isSafeInteger(seeds) || seeds < 1) throw new Error('--seeds needs a positive integer')
const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const lines = linesFor(course)
const engine = await mindEngine()
const world = await courseWorld(engine, course)
if (!world) throw new Error('Rising Wolf world did not open')
const order = ['rider-02', 'rider-01', 'rider-04', 'rider-11']

async function circuit(seed, retelling) {
  const session = paddockSession({ retelling })
  const event = {}
  const heats = []
  try {
    for (let i = 0; i < 3; i++) {
      const riders = order.slice(i, i + 2).map((id) => {
        const p = persona(id)
        return { id, name: p.name, persona: p, drive: minded(p, lines) }
      })
      const heat = new Heat(course, riders, { rules: '2', seed: 3 * (seed - 1) + i + 1 })
      const field = await openMinds(engine, heat, {
        event,
        lines,
        lattice,
        world: () => world,
        budgetMs: Infinity,
        paddockSession: session,
      })
      if (!field) throw new Error('Minds unavailable')
      try {
        if (i === 0) await resent(engine, field.minds()[0].mind, order[1], 0.6)
        while (!heat.done && heat.clock < LIMIT) {
          field.frame()
          await field.settle()
          heat.update(1 / 60, new Set(), 0)
        }
        if (!heat.done || !field.paddock || field.failed || field.stats.errors)
          throw new Error('Incomplete heat ' + heat.seed)
        // Match only exact cells whose listener disproved a tip in play.
        // One fall can disprove several kinds of claim.
        const stories = await field.tipStories(-1, 0)
        const received = await ask(engine, field.paddock, 'relay')
        const start = engine.elapsed()
        await field.finishPaddock()
        const finishMs = engine.elapsed() - start
        field.remember()
        heats.push({
          seed: heat.seed,
          falls: heat.events.filter((e) => e.kind === 'fall').length,
          secondHandTips: received.filter((tip) => tip.chain.length > 1).length,
          falseTipFalls: new Set(stories.map((s) => s.seq)).size,
          secondHandFalls: new Set(stories.filter((s) => s.chain.length > 2).map((s) => s.seq)).size,
          finishMs,
        })
      } finally {
        await field.close()
      }
    }
    return heats
  } finally {
    await session.close()
  }
}

try {
  const trials = []
  for (let seed = 1; seed <= seeds; seed++) {
    trials.push({
      seed,
      withRetelling: await circuit(seed, true),
      withoutRetelling: await circuit(seed, false),
    })
  }
  function summarize(name) {
    const heats = trials.flatMap((t) => t[name])
    const sum = (k) => heats.reduce((total, h) => total + h[k], 0)
    return {
      heats: heats.length,
      falls: sum('falls'),
      secondHandTips: sum('secondHandTips'),
      falseTipFalls: sum('falseTipFalls'),
      secondHandFalls: sum('secondHandFalls'),
      maxFinishMs: Math.max(...heats.map((h) => h.finishMs)),
    }
  }
  console.log(
    JSON.stringify(
      {
        seeds,
        order,
        withRetelling: summarize('withRetelling'),
        withoutRetelling: summarize('withoutRetelling'),
        trials,
      },
      null,
      2,
    ),
  )
} finally {
  await world.free()
}
