// SCRATCH (skeptic of analysis O, never merged). Own recorder. Verification pool seeds 20001-20999 only.
//   node sk-race.mjs OUT course[,course] rules first count arm,arm...
// v2: the frozen control as compare.mjs races it. mind, mapoff: compare.mjs's arms.
// prevA, prevB (1 fall in 5 prevented), prev40: control with falls prevented. add3: control with about 3 extra falls a heat.
import { appendFileSync, writeFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { makeCourse } from '../../../src/geo.js'
import { Race, rulesetOf } from '../../../src/race.js'
import { randomFrom } from '../../../src/botany.js'
import { courseLattice } from '../../../src/relate/lattice.js'
import { grid, heatSetup, runHeat } from '../heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../minds-runner.mjs'
const [out, courses, rules, f0, n0, arms, fps = 'unpaced'] = process.argv.slice(2)
const first = +f0, count = +n0
if (first < 20001 || first + count - 1 > 20999) throw new Error('verification pool only')
let prevent = null
const orig = Race.prototype.fall
Race.prototype.fall = function (cause) {
  const would = this.ruleset.falls && this.phase === 'ski' && !this.down && !(this.protect > 0) && !this.air
  if (prevent && would && prevent.rnd() < prevent.p) {
    prevent.n++
    this.balance = Math.max(this.balance, 0.6)
    this.protect = 2.4
    return false
  }
  return orig.call(this, cause)
}
const KIND = { prevA: [0.2, 11], prevB: [0.2, 12], prev40: [0.4, 13] }
async function one(engine, world, lattice, course, seed, arm) {
  const minded = arm === 'mind' || arm === 'mapoff'
  const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: minded ? 'mind' : rulesetOf(rules).range === 2 ? 'v3' : 'v2' })
  const entries = setup.make()
  const extra = arm === 'add3' ? randomFrom(Math.imul(seed, 32452843) + 5) : null
  let added = 0, seen = 0
  const ev = []
  const each = (heat) => {
    if (extra)
      for (const r of heat.riders) {
        const k = r.race
        if (extra() < 6.5e-5 && k.phase === 'ski' && !k.down && !k.air && !(k.protect > 0) && k.fall('tree')) added++
      }
    for (; seen < heat.events.length; seen++) {
      const e = heat.events[seen]
      if (['fall', 'miss', 'gate-miss', 'overtake'].includes(e.kind)) {
        const at = (id) => { const k = heat.riders.find((r) => r.id === id).race; return k.phase !== 'ski' ? 'r' : k.line ? 'k' : k.down ? 'd' : 's' }
        ev.push([e.kind, e.t, e.rider, e.passed ?? e.cause ?? null, Math.round(e.d), e.kind === 'overtake' ? at(e.rider) + at(e.passed) : ''])
      }
    }
  }
  prevent = KIND[arm] ? { p: KIND[arm][0], rnd: randomFrom(Math.imul(seed, 49979687) + KIND[arm][1]), n: 0 } : null
  const base = { seed, rules, start: setup.start, each, ...setup.options }
  const { heat } = minded
    ? await runMindHeat(course, entries, { ...base, engine, world, lattice, map: true, fps, lines: setup.lines, brains: entries.brains, routes: arm !== 'mapoff' })
    : runHeat(course, entries, base)
  const row = { course: course.id, km: +course.km, rules, fps, seed, arm, prevented: prevent?.n ?? 0, added, ids: heat.riders.map((r) => r.id), finish: heat.riders.map((r) => r.finishedAt), ev }
  prevent = null
  return row
}
if (isMainThread) {
  writeFileSync(out, '')
  await Promise.all([0, 1, 2, 3].map((i) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: i, argv: process.argv.slice(2) })
    w.on('message', (m) => (m === 'done' ? ok() : appendFileSync(out, m + '\n')))
    w.once('error', no)
  })))
  console.log('end', out)
} else {
  const engine = await mindEngine()
  for (const id of courses.split(',')) {
    const course = makeCourse(grid, id), lattice = courseLattice(course), world = await courseWorld(engine, course)
    for (let s = first + workerData; s < first + count; s += 4)
      for (const arm of arms.split(',')) parentPort.postMessage(JSON.stringify(await one(engine, world, lattice, course, s, arm)))
    await world.free()
  }
  parentPort.postMessage('done')
}
