// SCRATCH Q5: for whom. Firm against held, riders who got in, by course. node forwhom.mjs [files]
import { readFileSync, existsSync } from 'node:fs'
import { OUT, mean, sd } from './lib.mjs'
import { formed } from '../../../src/rivals/policy.js'
const files = (process.argv[2] ?? 'worth,worth3').split(',').filter((f) => existsSync(OUT + f + '.jsonl'))
const rows = files.flatMap((f) => readFileSync(OUT + f + '.jsonl', 'utf8').trim().split('\n').map(JSON.parse)).flatMap((h) => h.riders.filter((r) => r.firm).map((r) => ({ k: h.c + ' ' + h.i, seed: h.seed, ...r })))
const corr = (u, v) => { const mu = mean(u), mv = mean(v); return u.reduce((s, x, i) => s + (x - mu) * (v[i] - mv), 0) / Math.sqrt(u.reduce((s, x) => s + (x - mu) ** 2, 0) * v.reduce((s, x) => s + (x - mv) ** 2, 0)) }
for (const [k, v] of Map.groupBy(rows, (r) => r.k)) {
  const e = v.filter((r) => r.firm.in && !r.piste.in).map((r) => ({ ...r, got: r.piste.rejoin - r.firm.rejoin, fin: r.piste.time - r.firm.time }))
  const fell = e.filter((r) => r.firm.fork), not = e.filter((r) => !r.firm.fork)
  const by = [...Map.groupBy(e, (r) => r.id)].map(([id, g]) => ({ id, s: g[0].skill, n: g.length, got: mean(g.map((r) => r.got)), sd: sd(g.map((r) => r.got)), f: mean(g.map((r) => r.firm.fork)) })).sort((a, b) => a.got - b.got)
  const within = Math.sqrt(mean(by.map((b) => b.sd ** 2))), between = sd(by.map((b) => b.got))
  console.log(`${k.padEnd(18)} n=${e.length} better off ${(100 * mean(e.map((r) => +(r.got > 0)))).toFixed(0)}% at the rejoin, ${(100 * mean(e.map((r) => +(r.fin > 0)))).toFixed(0)}% at the finish | fell in fork ${(100 * fell.length / e.length).toFixed(0)}%, saved ${fell.length ? mean(fell.map((r) => r.got)).toFixed(2) : '-'} s against ${mean(not.map((r) => r.got)).toFixed(2)} | saving r with skill ${corr(e.map((r) => r.skill), e.map((r) => r.got)).toFixed(2)} risk ${corr(e.map((r) => r.risk), e.map((r) => r.got)).toFixed(2)}; fork falls r with skill ${corr(e.map((r) => r.skill), e.map((r) => r.firm.fork)).toFixed(2)} risk ${corr(e.map((r) => r.risk), e.map((r) => r.firm.fork)).toFixed(2)}`)
  console.log(`      sd of saving: between riders' means ${between.toFixed(2)}, within a rider ${within.toFixed(2)} (chance alone gives between about ${(within / Math.sqrt(mean(by.map((b) => b.n)))).toFixed(2)}) | ` + by.map((b) => `${b.id.slice(6)}(skill ${b.s}) ${b.got.toFixed(1)}s/${b.f.toFixed(1)}f`).join(' '))
}
