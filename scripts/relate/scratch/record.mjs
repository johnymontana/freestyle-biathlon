// SCRATCH (analysis O, never merged): race the control, the full mind and other arms on tuning seeds and
// keep every fall, miss, gate miss and overtake, 1 s samples, held lanes and attack decisions.
//   node record.mjs --out FILE.jsonl --courses rising-wolf --rules 2 --first 1 --count 25 --arms control,mind
// Arms: v2 (the frozen control as compare.mjs races it), control (the minded policy with no mind, which must

import { appendFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { makeCourse } from '../../../src/geo.js'
import { Race, rulesetOf } from '../../../src/race.js'
import { randomFrom } from '../../../src/botany.js'
import { courseLattice } from '../../../src/relate/lattice.js'
import { grid, heatSetup, runHeat } from '../heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../minds-runner.mjs'

const { values: v } = parseArgs({
  options: {
    out: { type: 'string' }, courses: { type: 'string', default: 'rising-wolf' }, rules: { type: 'string', default: '2' },
    first: { type: 'string', default: '1' }, count: { type: 'string', default: '25' },
    arms: { type: 'string', default: 'control,mind' }, fps: { type: 'string', default: 'unpaced' }, workers: { type: 'string', default: '4' },
  },
})
const [first, count] = [+v.first, +v.count]
if (first < 1 || first + count - 1 > 100) throw new Error('tuning seeds 1 to 100 only')
const ATTACK = new Set(['draft', 'slingshot', 'undercut', 'shove'])
const r2 = (x) => Math.round(x * 100) / 100

// Prevents a share of falls at the moment the rider would go down: it stays up, steadied and protected
// for as long as the fall and its protection would have lasted. Own random stream.
let suppress = null
const fall = Race.prototype.fall
Race.prototype.fall = function (cause) {
  if (suppress && this.phase === 'ski' && !this.down && !(this.protect > 0) && !this.air && this.ruleset.falls && suppress.random() < suppress.share) {
    suppress.n++
    this.balance = Math.max(this.balance, 0.6)
    this.protect = 2.4
    return false
  }
  return fall.call(this, cause)
}

function recorder(brains) {
  const ev = [], samples = [], decisions = [], state = new Map()
  let seen = 0, next = 0, held = 0, free = 0
  const last = new Map()
  const of = (id) => state.get(id) ?? state.set(id, { lane: -99, reason: null, entry: null }).get(id)
  for (const [id, b] of brains ?? []) {
    const { due, inputs, lane } = b
    b.due = function (rider, heat) { const c = due.call(this, rider, heat); if (c) of(id).entry = heat.intents.at(-1); return c }
    b.inputs = function (rider, view, heat, choice) {
      const own = inputs.call(this, rider, view, heat, choice)
      const rule = choice ?? rider.tactic
      const s = of(id)
      if (ATTACK.has(rule) || (own && ATTACK.has(own.name)))
        decisions.push([r2(heat.clock), heat.riders.indexOf(rider), rule, own && own.name !== rule ? own.name : 0, own && own.name !== rule ? s.entry?.reason : 0, view.ahead?.i ?? -1, view.ahead ? r2(view.ahead.gap) : -1])
      return own
    }
    b.lane = function (rider, heat) { const o = lane.call(this, rider, heat); if (o !== null) { const s = of(id); s.lane = heat.ticks; s.reason = s.entry?.reason } return o }
  }
  function each(heat) {
    const rs = heat.riders
    const idx = new Map(rs.map((r, i) => [r.id, i]))
    const holds = (r) => heat.ticks - of(r.id).lane <= 1
    for (; seen < heat.events.length; seen++) {
      const e = heat.events[seen]
      if (e.kind === 'fall') ev.push(['f', r2(e.t), idx.get(e.rider), r2(e.d), e.cause, e.actor ? idx.get(e.actor) : -1])
      else if (e.kind === 'miss') ev.push(['m', r2(e.t), idx.get(e.rider), r2(e.d)])
      else if (e.kind === 'gate-miss') ev.push(['g', r2(e.t), idx.get(e.rider), r2(e.d)])
      else if (e.kind === 'overtake') {
        const [A, B] = [rs[idx.get(e.rider)], rs[idx.get(e.passed)]]
        const st = (r) => (r.race.phase !== 'ski' ? 'r' : r.race.line ? 'k' : r.race.down ? 'd' : 's')
        ev.push(['o', r2(e.t), idx.get(e.rider), r2(e.d), idx.get(e.passed), st(A) + st(B), r2(Math.abs(A.race.lateral - B.race.lateral)), A.tactic ?? '', holds(A) ? 1 : 0, holds(B) ? 1 : 0, r2(A.race.speed - B.race.speed)])
      }
    }
    for (const r of rs) {
      const p = last.get(r.id)
      if (p !== undefined && r.race.phase === 'ski' && !r.race.line && !r.race.down) holds(r) ? (held += r.race.d - p) : (free += r.race.d - p)
      last.set(r.id, r.race.d)
    }
    if (heat.clock >= next) {
      next++
      samples.push(rs.map((r) => [Math.round(r.race.d * 10) / 10, (r.race.phase === 'done' ? 'x' : r.race.phase !== 'ski' ? 'r' : r.race.line ? 'k' : r.race.down ? 'd' : 's') + (holds(r) ? '1' : '0'), r2(r.race.speed), r2(r.race.lateral)]))
    }
  }
  return { each, done: (heat) => ({ ev, samples, decisions, held: r2(held), free: r2(free), finish: heat.riders.map((r) => r2(r.finishedAt)), ids: heat.riders.map((r) => r.id), personas: heat.riders.map((r) => r.persona && [r.persona.skill, r.persona.risk, r.persona.aggression].map(r2)) }) }
}

async function heatOf(engine, world, lattice, course, seed, arm) {
  const rules = v.rules
  const policy = arm === 'v2' ? (rulesetOf(rules).range === 2 ? 'v3' : 'v2') : 'mind'
  const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy })
  const entries = setup.make()
  const rec = recorder(entries.brains)
  const base = { seed, rules, start: setup.start, each: rec.each, ...setup.options }
  suppress = arm.startsWith('supp') ? { share: parseInt(arm.slice(4)) / 100, random: randomFrom(Math.imul(seed, 15485863) + 7 + 1009 * (arm.endsWith('b') ? 1 : arm.endsWith('c') ? 2 : 0)), n: 0 } : null
  let heat
  if (['v2', 'control'].includes(arm) || suppress) ({ heat } = runHeat(course, entries, base))
  else ({ heat } = await runMindHeat(course, entries, { ...base, engine, world, lattice, map: true, learning: null, fps: v.fps, lines: setup.lines, brains: entries.brains, routes: !['map', 'none'].includes(arm), trials: !['trials', 'none'].includes(arm) }))
  const out = { course: course.id, km: +course.km, ranges: course.ranges.map(r2), rules, seed, arm, fps: v.fps, stopped: suppress?.n ?? 0, ...rec.done(heat) }
  suppress = null
  return out
}

if (isMainThread) {
  writeFileSync(v.out, '')
  await Promise.all(Array.from({ length: Math.min(+v.workers, count) }, (_, i) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: i, argv: process.argv.slice(2) })
    w.on('message', (m) => (m === 'done' ? ok() : appendFileSync(v.out, m + '\n')))
    w.once('error', no)
  })))
  console.log('end', v.out)
} else {
  const engine = await mindEngine()
  for (const id of v.courses.split(',')) {
    const course = makeCourse(grid, id)
    const lattice = courseLattice(course)
    const world = await courseWorld(engine, course)
    for (let s = first + workerData; s < first + count; s += +v.workers)
      for (const arm of v.arms.split(',')) parentPort.postMessage(JSON.stringify(await heatOf(engine, world, lattice, course, s, arm)))
    await world.free()
  }
  parentPort.postMessage('done')
}
