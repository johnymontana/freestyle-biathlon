// SCRATCH: split field, payoffs only, no Relate. Four riders have the feature and four the control,
// then the halves swap on the same seed. node split.mjs <arm,...> <rules> <firstSeed> <seeds> [courses] [rate]
// Arms: learn, table:<file>, always:<tactic>, never:shove, explore; whole:<arm> gives it to all eight.
import { readFileSync, writeFileSync } from 'node:fs'
import { pool, race, courseOf, FIVE, OUT, outcomes, payoffField, payoffTable, halfOf } from './lib.mjs'
const [arms, rules, first, count, list = 'five', rate = '5'] = process.argv.slice(2)
const courses = list === 'five' ? FIVE : list.split(',')
const tables = new Map()
const tableOf = (f) => tables.get(f) ?? tables.set(f, JSON.parse(readFileSync(OUT + f + '.json'))).get(f)
const feature = (arm) => {
  const [kind, x] = arm.split(':')
  if (kind === 'learn') return () => ({ mode: 'learn' })
  if (kind === 'explore') return () => ({ mode: 'explore' })
  if (kind === 'table') return () => ({ mode: 'learn', table: payoffTable(tableOf(x)) })
  // The best mean in the table, with no exploration noise and no veto of a thin sample.
  if (kind === 'greedy') {
    const t = tableOf(x)
    return () => ({
      mode: 'force',
      force: (o) => {
        const m = new Map(t.map(([k, v]) => [k, v]))
        return o.choices.map((c) => [c, m.get([o.context, c, o.target].join('|'))]).filter(([, v]) => v && v.n >= 10).sort((a, b) => b[1].mean - a[1].mean)[0]?.[0]
      },
    })
  }
  // SKEPTIC: own takes the best mean in the rider's own record, over all opponents; pair prefers its record against this opponent.
  if (kind === 'own' || kind === 'pair') {
    const t = tableOf(x)
    return (id) => ({
      mode: 'force',
      force: (o) =>
        o.choices
          .map((c) => {
            const m = t[id] ?? {}
            const p = kind === 'pair' ? m[[o.context, c, o.target].join('|')] : null
            return [c, p?.n >= 5 ? p : m[[o.context, c, '*'].join('|')]]
          })
          .filter(([, v]) => v && v.n >= 10)
          .sort((a, b) => b[1].mean - a[1].mean)[0]?.[0],
    })
  }
  if (kind === 'always') return () => ({ mode: 'force', force: (o) => (o.rule === 'shove' ? null : x) })
  if (kind === 'never') return () => ({ mode: 'force', force: (o) => (o.rule === 'shove' ? 'settle' : null) })
  throw new Error(arm)
}
const jobs = []
for (const c of courses)
  for (let seed = +first; seed < +first + +count; seed++) {
    jobs.push({ c, seed, arm: 'control' })
    for (const arm of arms.split(',')) for (const half of [0, 1, 2]) jobs.push({ c, seed, arm, half })
  }
const rows = await pool(import.meta.url, jobs, ({ c, seed, arm, half }) => {
  const { heat } = race(courseOf(c), seed, rules, {
    bind(h, brains) {
      const on = arm === 'control' ? new Set() : half === 2 ? new Set(brains.keys()) : halfOf([...brains.keys()], seed, half)
      const of = arm === 'control' ? null : feature(arm)
      return payoffField(h, brains, { rate: +rate, of: (id) => (on.has(id) ? of(id) : { mode: 'silent' }) })
    },
  })
  const on = arm === 'control' ? [] : half === 2 ? null : [...halfOf(heat.riders.map((r) => r.id), seed, half)]
  return { c, seed, arm, half, on, out: outcomes(heat), intents: heat.intents.filter((i) => i.reason === 'payoff').length, winner: heat.standings()[0].id }
})
writeFileSync(`${OUT}split-${arms.replaceAll(/[:,]/g, '_')}-r${rules}-${first}-${count}-rate${rate}${list === 'five' ? '' : '-' + courses[0]}.jsonl`, rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
console.log('done', arms, rules, first, count, rows.length)
