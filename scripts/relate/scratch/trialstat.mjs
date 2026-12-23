// SCRATCH Q6 and Q8: what the verdict adds to sending everyone. The same rider, seed and half, in the arm
// that follows the verdict (firm) and the arm that sends all four (firmall). Intervals over heats.
// node trialstat.mjs <file...>
import { readFileSync } from 'node:fs'
import { ci, fmt, mean } from './lib.mjs'
const rows = process.argv.slice(2).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse))
const at = new Map(rows.map((r) => [[r.arm, r.c, r.seed, r.half].join('|'), r]))
const keys = ['place', 'time', 'net', 'falls', 'cut']
const pct = (x) => (100 * x).toFixed(0) + '%'
const go = (name, pick) => {
  const all = rows.filter((r) => r.arm === 'firm' && r.on.length === 4 && pick(r.c)).map((f) => ({ f, a: at.get(['firmall', f.c, f.seed, f.half].join('|')) })).filter((p) => p.a)
  if (!all.length) return
  const verdict = all.map(({ f, a }) => ({ f, a, take: new Map(f.trial.map((t) => [t[0], t[2]])), gap: f.trial.map((t) => t[1]), lag: f.trial.map((t) => t[3]) }))
  const asked = verdict.flatMap((v) => [...v.take.values()])
  const gaps = verdict.flatMap((v) => v.gap).sort((x, y) => x - y)
  console.log(`== ${name} split heats ${all.length} | verdicts ${asked.length} of ${all.length * 4} riders, go ${pct(mean(asked.map(Number)))}; metres left at the turn that asked p10/50/90 ${[0.1, 0.5, 0.9].map((q) => gaps[Math.floor(q * gaps.length)]).join('/')}`)
  const show = (label, who) => {
    const by = new Map()
    for (const v of verdict) for (const id of v.f.on) if (who(v, id)) { const k = v.f.c + v.f.seed; (by.get(k) ?? by.set(k, []).get(k)).push([v.f.out[id], v.a.out[id]]) }
    const n = [...by.values()].flat().length
    if (by.size > 3) console.log(`   ${label} n=${n}: entered ${pct(mean([...by.values()].flat().map(([f]) => f.cut)))} following, ${pct(mean([...by.values()].flat().map(([, a]) => a.cut)))} sent | following minus sent: ` + keys.map((k) => `${k} ${fmt(ci([...by.values()].map((ps) => mean(ps.map(([f, a]) => f[k] - a[k])))))}`).join('  '))
  }
  show('all four', () => true)
  show('told to stay', (v, id) => v.take.get(id) === false)
  show('told to go', (v, id) => v.take.get(id) === true)
}
go('all', () => true)
for (const c of new Set(rows.map((r) => r.c))) go(c, (x) => x === c)
