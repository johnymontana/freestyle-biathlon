// SCRATCH (analysis C, never merged): shared pieces for the payoff and shortcut measurements.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
globalThis.__RELATE__ ??= false
import { makeCourse } from '../../../src/geo.js'
import { randomFrom } from '../../../src/botany.js'
import { grid, heatSetup, runHeat } from '../heat-runner.mjs'
import { mindSeed } from '../../../src/relate/seed.js'
import { scheduler } from '../../../src/relate/scheduler.js'
import { perceive } from '../../../src/rivals/perceive.js'
import { contest, learnedIntent } from '../../../src/rivals/learn.js'
import { intent } from '../../../src/rivals/intent.js'
const { holders, LAG } = await import('../../../src/relate/minds.js')
export { grid, heatSetup, runHeat, makeCourse, randomFrom }

// mind.report and mind.rank in JavaScript: the same mean, count, scars within 30 m on this run.
export function payoffTable(prior = null) {
  const rows = new Map()
  for (const [k, v] of prior ?? []) rows.set(k, { ...v })
  const scars = []
  return {
    rows,
    report(o) {
      const p = rows.get(o.key)
      if (p) {
        p.mean = (p.mean * p.n + o.gain) / (p.n + 1)
        p.n++
      } else rows.set(o.key, { n: 1, mean: o.gain, past: false })
      for (const s of o.scars) scars.push({ tactic: o.tactic, ...s })
    },
    rank({ context, target, d, x }) {
      const out = []
      for (const tactic of ['draft', 'settle', 'shove', 'slingshot', 'undercut', 'block', 'send', 'conserve', 'recover']) {
        const p = rows.get([context, tactic, target].join('|'))
        if (!p) continue
        const near = scars.filter((s) => s.tactic === tactic && Math.hypot(s.d - d, s.x - x) < 30).length
        out.push({ tactic, n: p.n, expected: p.mean, scars: near, past: p.past })
      }
      return out
    },
  }
}

// A field with no Relate that holds only the payoff part of a turn, with the mind's scheduler,
// lag, holders, contest, scoring and seeds. of(id) names what a rider does:
// { mode: 'silent' | 'learn' | 'explore' | 'force', table, force: (opportunity, rider, heat) => tactic }.
// silent: the race is the control's, and outcomes are only heard.
export function payoffField(heat, brains, { of = () => ({}), rate = 5, onTurn, onOutcome } = {}) {
  const states = heat.riders
    .filter((r) => brains.has(r.id))
    .map((rider) => ({
      rider,
      random: randomFrom(mindSeed(heat.seed, rider.id)),
      reports: [],
      pending: null,
      opts: { mode: 'silent', ...of(rider.id) },
      table: null,
      drawn: new Map(),
      since: 0,
    }))
  for (const s of states) {
    s.table = s.opts.table ?? payoffTable()
    s.reports.push = (o) => {
      onOutcome?.(o, s.rider, heat)
      s.table.report(o)
      return 0
    }
  }
  const byId = new Map(states.map((s) => [s.rider.id, s]))
  const hold = holders((heat.intents ??= []), byId)
  const plan = scheduler(states.length, { rate, budgetMs: Infinity })
  const field = {
    states,
    frame() {
      const i = plan.pick({
        clock: heat.clock,
        due: (k) => states[k].rider.race.phase === 'ski' && !states[k].pending,
      })
      if (i === null) return
      const s = states[i]
      const { rider, opts } = s
      const opportunity = contest(rider, heat, perceive(rider, heat, { since: heat.events.length }))
      const roll = s.random()
      let it = null
      let rows = []
      if (opportunity) {
        rows = s.table.rank(opportunity)
        const learned = rows.length ? { ...opportunity, rows } : null
        if (opts.mode === 'learn') it = learnedIntent(learned, rider.persona, roll, heat.clock)
        else if (opts.mode === 'explore' || opts.mode === 'force') {
          let tactic
          if (opts.mode === 'force') tactic = opts.force(opportunity, rider, heat)
          else {
            // One draw per opponent holds for three seconds, so a move has time to work.
            const key = opportunity.target + (opportunity.rule === 'shove' ? 's' : 'p')
            const old = s.drawn.get(key)
            if (old && heat.clock < old.until) tactic = old.tactic
            else {
              const all = opportunity.rule === 'shove' ? opportunity.choices : ['draft', 'slingshot', 'undercut']
              tactic = all[Math.floor(roll * all.length)]
              s.drawn.set(key, { tactic, until: heat.clock + 3 })
            }
          }
          if (tactic && tactic !== opportunity.rule && opportunity.choices.includes(tactic))
            it = intent({ tactic, reason: 'payoff', target: opportunity.target, expiry: heat.clock + 0.5 })
        }
      }
      onTurn?.({ s, rider, opportunity, rows, roll, it, heat })
      s.pending = { due: heat.ticks + LAG, it }
    },
    due(rider, h) {
      const s = byId.get(rider.id)
      if (!s?.pending || h.ticks < s.pending.due) return false
      const { it } = s.pending
      s.pending = null
      hold.take(rider, it, h)
      return it !== null
    },
    inputs: hold.inputs,
    lane: hold.lane,
  }
  heat.minded = true
  for (const b of brains.values()) b.field = field
  return field
}

// A heat of eight minded riders on `rules` with a field made by bind(heat, brains), or none.
export function race(course, seed, rules, { bind = () => null, wrap = () => {}, each = () => {}, start } = {}) {
  const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
  const entries = setup.make()
  wrap(entries.brains)
  let field
  const { heat } = runHeatWith(course, entries, setup, seed, rules, (h) => (field = bind(h, entries.brains)), each)
  return { heat, field, setup }
}

import { Heat } from '../../../src/heat.js'
import { LIMIT } from '../heat-runner.mjs'
function runHeatWith(course, entries, setup, seed, rules, open, each) {
  const heat = new Heat(course, entries, { seed, rules, start: setup.start, ...setup.options })
  const field = open(heat)
  while (heat.clock < LIMIT && !heat.done) {
    field?.frame()
    heat.update(1 / 60, new Set(), 0)
    each(heat)
  }
  if (!heat.done) throw new Error('unfinished ' + course.id + ' ' + seed)
  return { heat }
}

// What happened to each rider.
export function outcomes(heat) {
  const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
  const n = (kind, key, id) => heat.events.filter((e) => e.kind === kind && e[key] === id).length
  return Object.fromEntries(
    heat.riders.map((r) => [
      r.id,
      {
        place: place.get(r.id),
        time: r.finishedAt,
        net: n('overtake', 'rider', r.id) - n('overtake', 'passed', r.id),
        made: n('overtake', 'rider', r.id),
        falls: n('fall', 'rider', r.id),
        shoves: n('shove', 'rider', r.id),
        shoved: n('shove', 'victim', r.id),
        tow: r.towSeconds,
        gates: r.race.gates,
        cut: heat.events.some((e) => e.kind === 'fork' && e.branch === 'shortcut' && e.rider === r.id) ? 1 : 0,
      },
    ]),
  )
}

// Four of the eight riders, drawn per seed. half 1 is the complement.
export function halfOf(ids, seed, half) {
  const random = randomFrom(Math.imul(seed, 104729) + 17)
  const pool = [...ids]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return new Set(half ? pool.slice(4) : pool.slice(0, 4))
}

export const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
export const sd = (a) => {
  const m = mean(a)
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1))
}
const T95 = (n) => (n > 100 ? 1.97 : n > 60 ? 1.99 : n > 35 ? 2.02 : n > 18 ? 2.09 : n > 9 ? 2.23 : 2.6)
export const ci = (a) => ({ n: a.length, m: mean(a), h: (T95(a.length) * sd(a)) / Math.sqrt(a.length) })
export const fmt = ({ m, h }, k = 2) => `${m >= 0 ? '+' : ''}${m.toFixed(k)} [${(m - h).toFixed(k)}, ${(m + h).toFixed(k)}]`

// Runs jobs over 4 workers. The script calls pool(jobs, work): work runs in the workers, in job order
// per worker, and the results come back in job order.
export async function pool(url, jobs, work, workers = 4) {
  if (!isMainThread) {
    const { index, size } = workerData
    for (let i = index; i < jobs.length; i += size) parentPort.postMessage([i, await work(jobs[i])])
    parentPort.postMessage('done')
    await new Promise(() => setInterval(() => {}, 1e6))
  }
  const out = new Array(jobs.length)
  await Promise.all(
    Array.from(
      { length: Math.min(workers, jobs.length) },
      (_, index) =>
        new Promise((resolve, reject) => {
          const w = new Worker(new URL(url), {
            workerData: { index, size: Math.min(workers, jobs.length) },
            argv: process.argv.slice(2),
          })
          w.on('message', (m) => (m === 'done' ? (resolve(), w.terminate()) : (out[m[0]] = m[1])))
          w.once('error', reject)
          w.once('exit', (code) => reject(new Error('worker exited ' + code)))
        }),
    ),
  )
  return out
}
const courses = new Map()
export const courseOf = (id) => courses.get(id) ?? courses.set(id, makeCourse(grid, id)).get(id)
export const FIVE = ['logan-pass', 'rising-wolf', 'lake-mcdonald', 'numa-woods', 'garden-wall']
export const OUT = process.env.SCRATCH_OUT ?? '/tmp/claude-0/s/622987752893/scratchpad/p1b/an-contests-data/'
