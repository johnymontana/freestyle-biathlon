// SKEPTIC: do the personal cells of one recording hold in another? The interaction residual (context-tactic and context-who removed) by who and tactic, correlated across files. node sk-carry.mjs <A,A2> <B>
import { readFileSync } from 'node:fs'
import { mean } from './lib.mjs'
const load = (fs) => fs.split(',').flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse))
const corr = (u, v) => { const mu = mean(u), mv = mean(v); return u.reduce((s, x, i) => s + (x - mu) * (v[i] - mv), 0) / Math.sqrt(u.reduce((s, x) => s + (x - mu) ** 2, 0) * v.reduce((s, x) => s + (x - mv) ** 2, 0)) }
const cells = (hs, set, who) => {
  const d = hs.flatMap((h) => h.scored.filter((s) => s[2] && set.includes(s[4])).map((s) => ({ g: s[5], x: s[3], o: s[2], t: s[4], r: s[1] })))
  let y = d.map((e) => e.g)
  const dm = (y, f) => { const s = new Map(); d.forEach((e, i) => { const k = f(e), q = s.get(k) ?? [0, 0]; q[0] += y[i]; q[1]++; s.set(k, q) }); return y.map((v, i) => { const q = s.get(f(d[i])); return v - q[0] / q[1] }) }
  for (let k = 0; k < 15; k++) y = dm(dm(y, (e) => e.x + who(e)), (e) => e.x + e.t)
  const m = new Map(); d.forEach((e, i) => { const k = who(e) + '|' + e.t; (m.get(k) ?? m.set(k, []).get(k)).push(y[i]) })
  return m
}
const [a, b] = process.argv.slice(2).map(load)
for (const [name, set] of [['passing', ['draft', 'slingshot', 'undercut']], ['contact', ['shove', 'settle']]]) for (const [what, who] of [['opponent', (e) => e.o], ['own rider', (e) => e.r], ['pair', (e) => e.r + '>' + e.o]]) {
  const p = cells(a, set, who), q = cells(b, set, who), ks = [...p.keys()].filter((k) => p.get(k).length >= 20 && q.get(k)?.length >= 20)
  console.log(name, what, 'cells', ks.length, 'r', corr(ks.map((k) => mean(p.get(k))), ks.map((k) => mean(q.get(k)))).toFixed(2), name === 'contact' && what !== 'pair' ? ks.filter((k) => k.endsWith('shove')).map((k) => `${k} ${mean(p.get(k)).toFixed(3)}/${mean(q.get(k)).toFixed(3)}`).join(' ') : '')
}
