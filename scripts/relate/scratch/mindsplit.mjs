// SCRATCH: split field with full minds. node mindsplit.mjs <arm,...> <rules> <fps> <first> <seeds> <courses> <halves=0,1>
// Every rider has a mind. On riders have the feature, off riders have payoffs or trials off; the rest is alike.
import { appendFileSync, readFileSync } from 'node:fs'
import { pool, courseOf, OUT, outcomes, payoffTable, halfOf, heatSetup } from './lib.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../minds-runner.mjs'
import { courseLattice } from '../../../src/relate/lattice.js'
globalThis.SCRATCH_TRIAL = !!process.env.PRICE
const [arms, rules, fps, first, count, list, halves = '0,1'] = process.argv.slice(2)
const table = (f) => JSON.parse(readFileSync(OUT + f + '.json'))
const draw = { at: 200, ahead: 175, across: 6.5 }
const sides = (arm) => {
  const [kind, x] = arm.split(':')
  if (kind === 'fresh') return [() => ({ payoffs: true, table: payoffTable() }), () => ({ payoffs: false })]
  if (kind === 'table') { const t = table(x); return [() => ({ payoffs: true, table: payoffTable(t) }), () => ({ payoffs: false })] }
  if (kind === 'late') return [() => ({ payoffs: true }), () => ({ payoffs: false })]
  if (kind === 'draw') return [() => ({ trials: true, draw: { ...draw, margin: +(x ?? 0) } }), () => ({ trials: false })]
  if (kind === 'firm') return [() => ({ trials: true, draw: { ...draw, firm: true, margin: +(x ?? 0) } }), () => ({ trials: false })]
  if (kind === 'firmall') return [() => ({ trials: true, draw: { ...draw, firm: true, all: true } }), () => ({ trials: false })]
  // SKEPTIC: everyone sent at 150 m, and everyone held on the piste whatever the verdict.
  if (kind === 'firm150') return [() => ({ trials: true, draw: { ...draw, ahead: 150, firm: true, all: true } }), () => ({ trials: false })]
  if (kind === 'stayall') return [() => ({ trials: true, draw: { ...draw, firm: true, none: true } }), () => ({ trials: false })]
  if (kind === 'drawall') return [() => ({ trials: true, draw: { ...draw, all: true } }), () => ({ trials: false })]
  if (kind === 'veto') return [() => ({ trials: true }), () => ({ trials: false })]
  throw new Error(arm)
}
const jobs = []
for (const c of list.split(',')) for (let seed = +first; seed < +first + +count; seed++) for (const arm of arms.split(',')) for (const half of halves.split(',').map(Number)) jobs.push({ c, seed, arm, half })
let engine
const worlds = new Map()
const rows = await pool(import.meta.url, jobs, async ({ c, seed, arm, half }) => {
  engine ??= await mindEngine()
  const course = courseOf(c)
  if (!worlds.has(c)) worlds.set(c, { world: await courseWorld(engine, course), lattice: courseLattice(course) })
  const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
  const entries = setup.make()
  const ids = entries.map((e) => e.id)
  // half 2: every rider has it. half 3: none has.
  const on = half === 2 ? new Set(ids) : half === 3 ? new Set() : halfOf(ids, seed, half)
  const [yes, no] = sides(arm)
  const trial = []
  // SKEPTIC: when each rider passes the merge of the last fork with a sign, and falls between 200 m out and there.
  const g = course.glades.filter((x) => x.type === 'shortcut').at(-1), rejoin = {}
  const { heat, field } = await runMindHeat(course, entries, {
    seed, rules, fps, start: setup.start, engine, ...worlds.get(c), lines: setup.lines, brains: entries.brains, ...setup.options,
    each: (h) => { for (const r of h.riders) if (rejoin[r.id] == null && r.race.d >= g.exit + 5) rejoin[r.id] = h.clock },
    per: (id) => (on.has(id) ? yes() : no()),
    onTrial: (t) => trial.push([t.rider, +t.gap.toFixed(1), t.take, +(t.now - t.clock).toFixed(3), t.saving == null ? null : +t.saving.toFixed(3)]),
  })
  const reasons = {}
  for (const i of heat.intents) reasons[i.reason] = (reasons[i.reason] ?? 0) + 1
  return { c, seed, rules, fps, arm, half, on: [...on], out: outcomes(heat), intents: reasons.payoff ?? 0, turns: field.stats.turns, late: field.stats.late, trial, rejoin, through: Object.fromEntries(ids.map((id) => [id, heat.events.filter((e) => e.kind === 'fall' && e.rider === id && e.d >= g.enter - 200 && e.d < g.exit + 5).length])) }
})
appendFileSync(`${OUT}mind-r${rules}-${fps}.jsonl`, rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
console.log('done', arms, rules, fps, list, first, count, rows.length)
