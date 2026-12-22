// SCRATCH: a silent field races exactly as the control policy.
import { race, courseOf, payoffField, heatSetup, runHeat, outcomes } from './lib.mjs'
for (const [id, rules, policy] of [['rising-wolf', '3', 'v3'], ['logan-pass', '3', 'v3'], ['lake-mcdonald', '2', 'v2']]) {
  const course = courseOf(id)
  const s = heatSetup(course, { seed: 3, riders: 8, rules, difficulty: 'normal', policy })
  const { heat } = runHeat(course, s.make(), { seed: 3, rules, start: s.start, ...s.options })
  const t = performance.now()
  const b = race(course, 3, rules, { bind: (h, br) => payoffField(h, br) })
  const { intents, ...x } = b.heat
  console.log(id, rules, JSON.stringify(outcomes(heat)) === JSON.stringify(outcomes(b.heat)) && JSON.stringify(heat.events) === JSON.stringify(b.heat.events), 'ms', performance.now() - t)
}
