// SCRATCH: node run.mjs --arms a,b --courses x,y --rules 2,3 --seeds 1-40 --out DIR [--minutes 4.5] [--passages]
// Appends one line a heat to DIR/<arm>.<course>.<rules>.jsonl, skips heats already there, and exits 3
// when the time ran out with heats left, so a loop can take the CPU lock in short turns.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { parseArgs } from 'node:util'
if (!isMainThread) {
  const { race } = await import('./lib.mjs')
  parentPort.on('message', async (t) => {
    const at = performance.now()
    try {
      const row = await race(t.course, t.rules, t.seed, t.arm, { passages: t.passages })
      parentPort.postMessage({ t, row, ms: performance.now() - at })
    } catch (error) {
      parentPort.postMessage({ t, error: String(error.stack) })
    }
  })
} else {
  const { values: v } = parseArgs({ options: { arms: { type: 'string' }, courses: { type: 'string' }, rules: { type: 'string', default: '3,2' },
    seeds: { type: 'string', default: '1-40' }, out: { type: 'string' }, minutes: { type: 'string', default: '4.5' }, passages: { type: 'boolean' }, own: { type: 'boolean' }, workers: { type: 'string', default: '4' } } })
  // Every ticket for the lock works through one list, jobs.txt (arms courses rules seeds), so the
  // command-line choices only matter with --own.
  const jobs = v.own ? [[v.arms, v.courses, v.rules, v.seeds]]
    : readFileSync(new URL('./jobs.txt', import.meta.url), 'utf8').trim().split('\n').map((l) => l.split(' '))
  mkdirSync(v.out, { recursive: true })
  const file = (t) => `${v.out}/${t.arm}.${t.course}.${t.rules}.jsonl`
  const todo = []
  const have = new Map()
  for (const [arms, courses, ruleList, seeds] of jobs) {
    const [lo, hi] = seeds.split('-').map(Number)
    if (!(lo >= 20001 && hi <= 20999)) throw new Error('skeptic: verification seeds 20001 to 20999 only')
    // Seed first, so a list cut short leaves every arm with the same seeds.
    for (let seed = lo; seed <= hi; seed++) for (const arm of arms.split(',')) for (const course of courses.split(',')) for (const rules of ruleList.split(',')) {
      const f = file({ arm, course, rules })
      if (!have.has(f)) have.set(f, new Set(existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').map((l) => +/"seed":(\d+)/.exec(l)[1]) : []))
      if (!have.get(f).has(seed)) todo.push({ arm, course, rules, seed, passages: arm === 'control' && !courses.startsWith('logan') })
    }
  }
  const stop = Date.now() + Number(v.minutes) * 60000
  let bad = 0, n = 0, ms = 0
  await Promise.all(Array.from({ length: Math.min(Number(v.workers), todo.length) }, () => new Promise((resolve) => {
    const w = new Worker(new URL(import.meta.url))
    const next = () => {
      const t = Date.now() < stop && bad < 5 ? todo.shift() : null
      if (!t) return w.terminate().then(resolve)
      w.postMessage(t)
    }
    w.on('message', ({ t, row, error, ms: took }) => {
      if (error) { bad++; console.error(t, error) } else { appendFileSync(file(t), JSON.stringify(row) + '\n'); n++; ms += took }
      next()
    })
    w.on('error', (e) => { bad++; console.error(e); resolve() })
    next()
  })))
  console.log(`${n} heats, ${Math.round(ms / Math.max(1, n))} ms each, ${todo.length} left, ${bad} bad`)
  process.exit(bad ? 1 : todo.length ? 3 : 0)
}
