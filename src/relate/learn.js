import { ranking, report } from './statements/learn.js'
import { isOpen } from './seed.js'

// These two calls run on the paced engine after the current decision.
export async function learn(engine, mind, outcome) {
  if (!outcome || !isOpen(mind)) return null
  return engine.call(mind.handle, report, { ...outcome, run: mind.run })
}

export async function rank(engine, mind, opportunity) {
  if (!opportunity || !isOpen(mind)) return null
  const { context, target, d, x } = opportunity
  const rows = await engine.call(mind.handle, ranking, { context, target, d, x, run: mind.run })
  return rows?.length ? { ...opportunity, rows } : null
}
