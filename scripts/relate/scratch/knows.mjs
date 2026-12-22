// SCRATCH Q6: the trial's own figures for every rider at two distances, then the race of each rider set
// up early and held on the piste, with minds, on the same seed. node knows.mjs <course> <first> <seeds> <riders=8>
import { appendFileSync } from 'node:fs'
import { pool, courseOf, OUT, outcomes, heatSetup } from './lib.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../minds-runner.mjs'
import { courseLattice } from '../../../src/relate/lattice.js'
globalThis.SCRATCH_TRIAL = true
const [list, first, count, race = '1'] = process.argv.slice(2)
const jobs = []
for (const c of list.split(',')) for (let seed = +first; seed < +first + +count; seed++) for (const at of [200, 78]) jobs.push({ c, seed, at })
let engine
const worlds = new Map()
const rows = await pool(import.meta.url, jobs, async ({ c, seed, at }) => {
  engine ??= await mindEngine()
  const course = courseOf(c)
  if (!worlds.has(c)) worlds.set(c, { world: await courseWorld(engine, course), lattice: courseLattice(course) })
  const setup = heatSetup(course, { seed, riders: 8, rules: '3', difficulty: 'normal', policy: 'mind' })
  const entries = setup.make()
  const trial = []
  const { heat } = await runMindHeat(course, entries, {
    seed, rules: '3', start: setup.start, engine, ...worlds.get(c), lines: setup.lines, brains: entries.brains, ...setup.options,
    // Every rider asks but none is drawn: a margin nothing meets, and no veto is followed below.
    per: () => ({ trials: true, payoffs: false, draw: { at, ahead: 0, across: 0, all: true } }),
    onTrial: ({ persona, ...t }) => trial.push({ ...t, skill: persona.skill, risk: persona.risk }),
  })
  return { c, seed, at, trial, out: outcomes(heat) }
})
appendFileSync(OUT + 'knows.jsonl', rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
console.log('done', list, rows.length)
