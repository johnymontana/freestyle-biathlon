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
    seeds: { type: 'string', default: '1-40' }, out: { type: 'string' }, minutes: { type: 'string', default: '4.5' }, passages: { type: 'boolean' }, workers: { type: 'string', default: '4' } } })
  const [lo, hi] = v.seeds.split('-').map(Number)
  if (lo < 1 || hi > 100) throw new Error('tuning seeds 1 to 100 only')
  mkdirSync(v.out, { recursive: true })
  const file = (t) => `${v.out}/${t.arm}.${t.course}.${t.rules}.jsonl`
  const todo = []
  for (const arm of v.arms.split(',')) for (const course of v.courses.split(',')) for (const rules of v.rules.split(',')) {
    const f = file({ arm, course, rules })
    const done = new Set(existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').map((l) => +/"seed":(\d+)/.exec(l)[1]) : [])
    for (let seed = lo; seed <= hi; seed++) if (!done.has(seed)) todo.push({ arm, course, rules, seed, passages: !!v.passages && arm === 'control' })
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
