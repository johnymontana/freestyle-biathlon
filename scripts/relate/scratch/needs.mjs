// SCRATCH Q6: which part of the trial's price is wrong. By course: predicted saving, the same without the
// ice and scar charges, and what riders who got in really saved. node needs.mjs [files=worth,worth3]
import { readFileSync } from 'node:fs'
import { OUT, mean, sd, courseOf } from './lib.mjs'
const read = (f) => readFileSync(OUT + f + '.jsonl', 'utf8').trim().split('\n').map(JSON.parse)
const files = (process.argv[2] ?? 'worth,worth3').split(',')
const real = new Map()
for (const h of files.flatMap(read)) for (const r of h.riders) if (r.firm) real.set([h.c, h.i, h.seed, r.id].join('|'), r)
const corr = (u, v) => { const mu = mean(u), mv = mean(v); return u.reduce((s, x, i) => s + (x - mu) * (v[i] - mv), 0) / Math.sqrt(u.reduce((s, x) => s + (x - mu) ** 2, 0) * v.reduce((s, x) => s + (x - mv) ** 2, 0)) }
const all = []
for (const h of read('knows')) {
  if (h.at !== 200) continue
  for (const t of h.trial) {
    const g = courseOf(h.c).glades.find((x) => x.type === 'shortcut' && Math.abs(x.enter - (t.d + t.gap)) < 1)
    const r = real.get([h.c, g?.i, h.seed, t.rider].join('|'))
    if (r) all.push({ c: h.c, r, t, ice: t.cost - t.base - t.penalty, got: r.piste.rejoin - r.firm.rejoin, in: r.firm.in && !r.piste.in, forkFall: r.firm.fork })
  }
}
for (const [c, v] of Map.groupBy(all, (x) => x.c)) {
  const e = v.filter((x) => x.in)
  const drop = (f) => corr(e.map(f), e.map((x) => x.got)).toFixed(2)
  console.log(`${c.padEnd(15)} predicted ${mean(e.map((x) => x.t.saving)).toFixed(2)}  charge for ice ${mean(e.map((x) => x.ice)).toFixed(2)} (sd ${sd(e.map((x) => x.ice)).toFixed(2)})  scars and traffic ${mean(e.map((x) => x.t.penalty)).toFixed(2)}  without both ${mean(e.map((x) => x.t.saving + x.ice + x.t.penalty)).toFixed(2)}  realised ${mean(e.map((x) => x.got)).toFixed(2)} (sd ${sd(e.map((x) => x.got)).toFixed(2)}) n=${e.length}  falls in the fork per entry ${mean(e.map((x) => x.forkFall)).toFixed(3)}  riders better off ${(100 * mean(e.map((x) => +(x.got > 0)))).toFixed(0)}%  r with predicted ${drop((x) => x.t.saving)} dry ${drop((x) => x.t.saving + x.ice + x.t.penalty)}; r of ice charge with fork falls ${corr(e.map((x) => x.ice), e.map((x) => x.forkFall)).toFixed(2)}`)
}
