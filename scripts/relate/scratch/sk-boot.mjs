// SKEPTIC: an independent reading of split-field files: rider with minus rider without, averaged over the eight riders of a seed-course, bootstrap over seeds.
import { readFileSync } from 'node:fs'
const rows = process.argv.slice(2).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse))
let z = 12345; const rnd = () => ((z = (Math.imul(z, 1664525) + 1013904223) >>> 0) / 2 ** 32)
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length
for (const arm of new Set(rows.map((r) => r.arm))) for (const c of ['ALL', ...new Set(rows.map((r) => r.c))]) {
  const seeds = new Map()
  for (const r of rows) if (r.arm === arm && (c === 'ALL' || r.c === c) && (r.half === 0 || r.half === 1)) { const g = seeds.get(r.seed) ?? seeds.set(r.seed, []).get(r.seed); g.push(r) }
  const per = []
  let entered = [0, 0, 0, 0]
  for (const [s, rs] of seeds) { const by = {}; for (const r of rs) { const o = (by[r.c] ??= []); o[r.half] = r }
    const d = []
    for (const [a, b] of Object.values(by)) for (const id in a.out) { const on = a.on.includes(id) ? a : b, off = on === a ? b : a; if (!on.on.includes(id) || off.on.includes(id)) throw new Error('halves'); entered[0] += on.out[id].cut; entered[1]++; entered[2] += off.out[id].cut; entered[3]++
      d.push(['place', 'time', 'falls', 'shoves'].map((k) => on.out[id][k] - off.out[id][k])) }
    per.push([0, 1, 2, 3].map((i) => avg(d.map((x) => x[i])))) }
  if (!per.length) continue
  const out = ['place', 'time', 'falls', 'shoves'].map((k, i) => { const v = per.map((p) => p[i]); const b = Array.from({ length: 4000 }, () => { let s = 0; for (let j = 0; j < v.length; j++) s += v[Math.floor(rnd() * v.length)]; return s / v.length }).sort((x, y) => x - y); return `${k} ${avg(v).toFixed(3)} [${b[100].toFixed(3)}, ${b[3899].toFixed(3)}]` })
  console.log(`${arm.padEnd(16)} ${c.padEnd(14)} seeds ${per.length} entry with ${(100 * entered[0] / entered[1]).toFixed(0)}% without ${(100 * entered[2] / entered[3]).toFixed(0)}%  ${out.join('  ')}`)
}
