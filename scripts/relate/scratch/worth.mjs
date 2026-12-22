// SCRATCH Q5: each rider in turn set up early for a shortcut, or held on the piste, on the same seed.
// node worth.mjs <courses> <firstSeed> <seeds> [ahead] [across]
import { appendFileSync } from 'node:fs'
import { pool, courseOf, OUT, heatSetup } from './lib.mjs'
import { forkRace, forksOf } from './forklib.mjs'
const [list, first, count, ahead = '175', across = '6.5', file = 'worth'] = process.argv.slice(2)
const jobs = []
for (const c of list.split(',')) for (const g of forksOf(courseOf(c))) for (let s = +first; s < +first + +count; s++) jobs.push({ c, seed: s, i: g.i })
const rows = await pool(import.meta.url, jobs, ({ c, seed, i }) => {
  const course = courseOf(c)
  const g = course.glades[i]
  const base = forkRace(course, seed, '3', g, () => null)
  const riders = base.heat.riders.map((r) => {
    const early = forkRace(course, seed, '3', g, (id) => (id === r.id ? { arm: 'early', ahead: +ahead, across: +across } : null)).out[r.id]
    const firm = forkRace(course, seed, '3', g, (id) => (id === r.id ? { arm: 'early', firm: true, ahead: +ahead, across: +across } : null)).out[r.id]
    const piste = forkRace(course, seed, '3', g, (id) => (id === r.id ? { arm: 'piste', ahead: +ahead } : null)).out[r.id]
    const { skill, risk, aggression } = r.persona
    return { id: r.id, skill, risk, aggression, natural: base.out[r.id], early, firm, piste }
  })
  return { c, seed, i, riders }
})
appendFileSync(OUT + file + '.jsonl', rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
console.log('done', list, rows.length)
