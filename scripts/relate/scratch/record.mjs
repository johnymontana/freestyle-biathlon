// SCRATCH: control heats (silent field) and randomised heats, with every contest and scored outcome.
// node record.mjs <silent|explore> <rules> <firstSeed> <seeds>
import { writeFileSync } from 'node:fs'
import { pool, race, courseOf, FIVE, OUT, outcomes, payoffField } from './lib.mjs'
import { learnedIntent } from '../../../src/rivals/learn.js'
const [mode, rules, first, count] = process.argv.slice(2)
const jobs = FIVE.flatMap((c) => Array.from({ length: +count }, (_, i) => ({ c, seed: +first + i })))
const rows = await pool(import.meta.url, jobs, ({ c, seed }) => {
  const contests = []
  const scored = []
  const { heat, field } = race(courseOf(c), seed, rules, {
    bind: (h, brains) =>
      payoffField(h, brains, {
        of: () => ({ mode }),
        onTurn({ rider, opportunity: o, rows, roll, it, heat }) {
          if (!o) return
          const would = learnedIntent(rows.length ? { ...o, rows } : null, rider.persona, roll, heat.clock)
          const near = rows.filter((r) => o.choices.includes(r.tactic)).reduce((s, r) => s + r.n, 0)
          contests.push([+heat.clock.toFixed(2), rider.id, o.target, o.context, o.rule, o.choices.join(','), rows.length, near, would?.tactic ?? null, it?.tactic ?? null])
        },
        onOutcome: (o, rider, heat) =>
          scored.push([+heat.clock.toFixed(2), rider.id, o.target, o.context, o.tactic, +o.gain.toFixed(4), o.places, +o.seconds.toFixed(3), +o.spent.toFixed(1), o.fell ? 1 : 0]),
      }),
  })
  const held = field.states.map((s) => ({ id: s.rider.id, rows: [...s.table.rows].map(([k, v]) => [k, v.n, +v.mean.toFixed(3)]) }))
  return { c, seed, rules, contests, scored, held, out: outcomes(heat), intents: heat.intents.filter((i) => i.reason === 'payoff').length }
})
writeFileSync(`${OUT}${mode}-r${rules}-${first}.jsonl`, rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
console.log(mode, rules, first, count, rows.length, 'contest turns', rows.reduce((s, r) => s + r.contests.length, 0), 'scored', rows.reduce((s, r) => s + r.scored.length, 0))
