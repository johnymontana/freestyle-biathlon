// SKEPTIC: does a tactic's gain depend on the opponent, on the rider who uses it, or on the pair? node sk-inter.mjs file...
import { readFileSync } from 'node:fs'
import { mean, randomFrom } from './lib.mjs'
const hs = process.argv.slice(2).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse))
const seeds = [...new Set(hs.map((h) => h.seed))].sort((a, b) => a - b), mid = seeds[seeds.length >> 1]
const corr = (u, v) => { const mu = mean(u), mv = mean(v); return u.reduce((s, x, i) => s + (x - mu) * (v[i] - mv), 0) / Math.sqrt(u.reduce((s, x) => s + (x - mu) ** 2, 0) * v.reduce((s, x) => s + (x - mv) ** 2, 0)) }
for (const [name, set] of [['passing', ['draft', 'slingshot', 'undercut']], ['contact', ['shove', 'settle']]]) {
  const data = hs.flatMap((h) => h.scored.filter((s) => s[2] && set.includes(s[4])).map((s) => ({ g: s[5], x: s[3], o: s[2], t: s[4], r: s[1], seed: h.seed, h: h.c + h.seed })))
  const N = data.length
  for (const [what, who] of [['opponent', (e) => e.o], ['own rider', (e) => e.r], ['pair', (e) => e.r + '>' + e.o]]) {
    const code = (f) => { const m = new Map(); return data.map((e) => { const k = f(e); if (!m.has(k)) m.set(k, m.size); return m.get(k) }) }
    const A = code((e) => e.x + '|' + who(e)), B = code((e) => e.x + '|' + e.t), C = code((e) => e.x + '|' + who(e) + '|' + e.t)
    const demean = (y, k) => { const s = [], n = []; for (let i = 0; i < N; i++) { s[k[i]] = (s[k[i]] ?? 0) + y[i]; n[k[i]] = (n[k[i]] ?? 0) + 1 } return y.map((v, i) => v - s[k[i]] / n[k[i]]) }
    const additive = (y) => { for (let k = 0; k < 12; k++) y = demean(demean(y, A), B); return y }
    const ss = (y) => y.reduce((q, v) => q + v * v, 0)
    const stat = (y) => { const r = additive(y), q = ss(r); return (q - ss(demean(r, C))) / q }
    const y = data.map((e) => e.g), res = additive(y), fit = y.map((v, i) => v - res[i]), real = stat(y)
    const members = Object.values(Object.groupBy(y.map((_, i) => i), (i) => B[i])), random = randomFrom(11)
    let over = 0, sum = 0
    for (let r = 0; r < 200; r++) {
      const p = [...res]
      for (const m of members) for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [p[m[i]], p[m[j]]] = [p[m[j]], p[m[i]]] }
      const v = stat(p.map((v, i) => v + fit[i])); sum += v; if (v >= real) over++
    }
    // Split halves of the same residual cells (context dropped, so cells are full).
    const cells = (f) => { const m = new Map(); data.forEach((e, i) => { if (f(e)) { const k = who(e) + '|' + e.t; (m.get(k) ?? m.set(k, []).get(k)).push(res[i]) } }); return m }
    const p = cells((e) => e.seed < mid), q = cells((e) => e.seed >= mid), ks = [...p.keys()].filter((k) => p.get(k).length >= 15 && q.get(k)?.length >= 15)
    console.log(`${name} n=${N} tactic x ${what} beyond both: ${(100 * real).toFixed(2)}% (chance ${(sum / 2).toFixed(2)}%) p ${((over + 1) / 201).toFixed(3)}; split halves at ${mid} r ${corr(ks.map((k) => mean(p.get(k))), ks.map((k) => mean(q.get(k)))).toFixed(2)} over ${ks.length} cells`)
  }
}
