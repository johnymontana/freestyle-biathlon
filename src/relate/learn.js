import { chosenIntent } from '../rivals/learn.js'
import { choice, ranking, report } from './statements/learn.js'
import { isOpen } from './seed.js'

// These two calls run on the paced engine after the current decision.
export async function learn(engine, mind, outcome) {
  if (!outcome || !isOpen(mind)) return null
  const rows = await engine.call(mind.handle, report, { ...outcome, run: mind.run })
  return rows?.length ? rows : null
}

export async function rank(engine, mind, opportunity) {
  if (!opportunity || !isOpen(mind)) return null
  const { context, target, d, x } = opportunity
  const rows = await engine.call(mind.handle, ranking, { context, target, d, x, run: mind.run })
  return rows?.length ? { ...opportunity, rows } : null
}

// The ranking made in the graph -> { target, rule, tactic, n, expected, scars, score, past, ready }
// for chosenIntent. Null without an opportunity, or when the read was dropped or the engine failed.
// `opportunity` is from contest() and `roll` the turn's draw.
export async function choose(engine, mind, opportunity, { risk }, roll) {
  if (!opportunity || !isOpen(mind)) return null
  const { context, target, rule, choices, d, x } = opportunity
  const params = { context, target, rule, choices, d, x, run: mind.run, risk, roll }
  const rows = await engine.call(mind.handle, choice, params)
  return rows?.length ? { target, rule, ...rows[0] } : null
}

// What learnedIntent makes of rank()'s rows, in one step.
export async function payoffIntent(engine, mind, opportunity, persona, roll, clock) {
  return chosenIntent(await choose(engine, mind, opportunity, persona, roll), clock)
}
