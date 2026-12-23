// SKEPTIC: every rider sent with the firm lane at 150 m, against today's race of the same seed, no Relate. node sk-whole.mjs <courses> <first> <seeds>
import { writeFileSync } from 'node:fs'
import { pool, courseOf, OUT } from './lib.mjs'
import { forkRace, forksOf } from './forklib.mjs'
const [list, first, count] = process.argv.slice(2)
const jobs = []
for (const c of list.split(',')) for (let s = +first; s < +first + +count; s++) jobs.push({ c, seed: s })
const rows = await pool(import.meta.url, jobs, ({ c, seed }) => {
  const course = courseOf(c), g = forksOf(course).at(-1)
  return { c, seed, base: forkRace(course, seed, '3', g, () => null).out, all: forkRace(course, seed, '3', g, () => ({ arm: 'early', firm: true, ahead: 150, across: 6.5 })).out }
})
writeFileSync(OUT + 'whole.jsonl', rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
console.log('done whole', rows.length)
