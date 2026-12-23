// SKEPTIC: does the trial's own price, asked in the same heat, tell who gains by going? Same rider, seed and half: four sent (firmall) against the same four held (stayall).
import { readFileSync } from 'node:fs'
import { ci, fmt, mean, sd } from './lib.mjs'
const rows = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse)
const at = new Map(rows.map((r) => [[r.arm, r.c, r.seed, r.half].join('|'), r]))
const corr = (u, v) => { const mu = mean(u), mv = mean(v); return u.reduce((s, x, i) => s + (x - mu) * (v[i] - mv), 0) / Math.sqrt(u.reduce((s, x) => s + (x - mu) ** 2, 0) * v.reduce((s, x) => s + (x - mv) ** 2, 0)) }
const all = []
let same = 0, n = 0
for (const g of rows.filter((r) => r.arm === 'firmall')) {
  const s = at.get(['stayall', g.c, g.seed, g.half].join('|'))
  if (!s) continue
  for (const [id, , take, , saving] of g.trial) {
    const t = s.trial.find((x) => x[0] === id)
    n++; if (t && t[4] === saving) same++
    all.push({ c: g.c, h: g.c + g.seed, take, saving, rj: s.rejoin[id] - g.rejoin[id], fin: s.out[id].time - g.out[id].time, place: g.out[id].place - s.out[id].place, falls: g.through[id] - s.through[id], cut: g.out[id].cut, held: s.out[id].cut })
  }
}
console.log('approaches', n, 'with the identical price in both arms', same)
const by = (v, f) => { const m = [...Map.groupBy(v, (x) => x.h).values()].map((q) => mean(q.map(f))); return m.length > 3 ? fmt(ci(m)) : '-' }
for (const c of [...new Set(all.map((x) => x.c)), 'all']) {
  const v = all.filter((x) => c === 'all' || x.c === c)
  const show = (name, q) => q.length && console.log(`   ${name} n=${q.length} entered ${(100 * mean(q.map((x) => x.cut))).toFixed(0)}/${(100 * mean(q.map((x) => x.held))).toFixed(0)}% | saved by going: rejoin ${by(q, (x) => x.rj)} finish ${by(q, (x) => x.fin)} place ${by(q, (x) => x.place)} falls by the merge ${by(q, (x) => x.falls)}; better off at rejoin ${(100 * mean(q.map((x) => +(x.rj > 0)))).toFixed(0)}%`)
  console.log(`== ${c} go ${(100 * mean(v.map((x) => +x.take))).toFixed(0)}% predicted ${mean(v.map((x) => x.saving)).toFixed(2)} sd ${sd(v.map((x) => x.saving)).toFixed(2)} r with rejoin ${corr(v.map((x) => x.saving), v.map((x) => x.rj)).toFixed(2)} finish ${corr(v.map((x) => x.saving), v.map((x) => x.fin)).toFixed(2)}; perfect hindsight adds rejoin ${(mean(v.map((x) => Math.max(0, x.rj))) - mean(v.map((x) => x.rj))).toFixed(2)} s`)
  show('told to go', v.filter((x) => x.take)); show('told to stay', v.filter((x) => !x.take))
}
