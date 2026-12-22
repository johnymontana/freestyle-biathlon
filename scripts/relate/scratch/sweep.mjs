// SCRATCH Q7: half the field set up early at each distance and offset, halves swapped, against the
// natural race of the same seed. node sweep.mjs <courses> <firstSeed> <seeds> [aheads] [acrosses]
import { appendFileSync } from 'node:fs'
import { pool, courseOf, OUT, halfOf } from './lib.mjs'
import { forkRace, forksOf } from './forklib.mjs'
const [list, first, count, aheads = '125,150,175,200', offs = '5.5,6.5,7.5', firm = ''] = process.argv.slice(2)
const jobs = []
for (const c of list.split(',')) for (const g of forksOf(courseOf(c))) for (let s = +first; s < +first + +count; s++) jobs.push({ c, seed: s, i: g.i })
const rows = await pool(import.meta.url, jobs, ({ c, seed, i }) => {
  const course = courseOf(c)
  const g = course.glades[i]
  const base = forkRace(course, seed, '3', g, () => null)
  const ids = base.heat.riders.map((r) => r.id)
  const arms = {}
  for (const ahead of aheads.split(',').map(Number))
    for (const across of offs.split(',').map(Number)) {
      const out = {}
      for (const half of [0, 1]) {
        const on = halfOf(ids, seed, half)
        const r = forkRace(course, seed, '3', g, (id) => (on.has(id) ? { arm: 'early', ahead, across, firm: !!firm } : null)).out
        for (const id of on) out[id] = r[id]
      }
      arms[ahead + '/' + across + (firm ? '/firm' : '')] = out
    }
  return { c, seed, i, base: base.out, arms }
})
appendFileSync(OUT + 'sweep.jsonl', rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
console.log('done', list, rows.length)
