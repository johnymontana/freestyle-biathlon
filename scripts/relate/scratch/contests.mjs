// SCRATCH Q1 and Q2: node contests.mjs <mode> <rules> [firstBlocks=1,41]
import { readFileSync } from 'node:fs'
import { FIVE, OUT, mean, sd, randomFrom } from './lib.mjs'
import { cast } from '../../../src/rivals/personas.js'
const [mode, rules, blocks = '1,41'] = process.argv.slice(2)
const load = (b) => readFileSync(`${OUT}${mode}-r${rules}-${b}.jsonl`, 'utf8').trim().split('\n').map(JSON.parse)
const PASS = ['draft', 'slingshot', 'undercut']
const first = load(blocks.split(",")[0])
const per = (n, d) => (n / d).toFixed(2)
console.log(`# ${mode} rules ${rules}, seeds 1-40`)
for (const c of [...FIVE, 'all']) {
  const hs = first.filter((h) => c === 'all' || h.c === c)
  const N = hs.length * 8
  let turns = 0, eps = 0, rep = 0, repOpp = 0, rowsHeld = 0, rowsUse = 0, haveRow = 0, floor = 0, would = 0, scored = 0, ridersWould = 0
  const rule = {}, ctx = {}, sc = {}
  const lens = []
  for (const h of hs) {
    const last = new Map()
    const met = new Set(), opp = new Set(), w = new Set()
    for (const [t, r, o, x, k, ch, n, near, wd] of h.contests) {
      turns++
      if (n) haveRow++
      if (near >= (k === 'shove' ? 1.5 : 1)) floor++
      if (wd) (would++, w.add(r))
      const p = last.get(r)
      if (p && p.o === o && p.x === x && t - p.t <= 1) { p.t = t; p.n++; continue }
      if (p) lens.push(p.n)
      eps++
      rule[k] = (rule[k] ?? 0) + 1
      ctx[x] = (ctx[x] ?? 0) + 1
      const key = [r, o, x].join('|'), ok = r + '|' + o
      if (met.has(key)) rep++
      if (opp.has(ok)) repOpp++
      met.add(key); opp.add(ok)
      last.set(r, { t, o, x, n: 1 })
    }
    ridersWould += w.size
    for (const m of h.held) { rowsHeld += m.rows.length; rowsUse += m.rows.filter(([k]) => !k.endsWith('|')).length }
    for (const s of h.scored) if (s[2]) { scored++; (sc[s[4]] ??= []).push(s) }
  }
  console.log(`${c.padEnd(14)} per rider-heat: contest turns ${per(turns, N)} episodes ${per(eps, N)} same opponent again ${per(repOpp, N)} same opponent+context ${per(rep, N)} | rows held ${per(rowsHeld, N)} with an opponent ${per(rowsUse, N)} | turns with a row ${(100 * haveRow / turns).toFixed(0)}% over floor ${(100 * floor / turns).toFixed(0)}% other tactic wins ${(100 * would / turns).toFixed(1)}% (${per(would, N)}/rider, riders with any ${(100 * ridersWould / N).toFixed(0)}%) scored ${per(scored, N)}`)
  const total = Object.values(rule).reduce((a, b) => a + b, 0)
  console.log('   rule: ' + Object.entries(rule).map(([k, v]) => `${k} ${(100 * v / total).toFixed(0)}%`).join(' ') + '   contexts: ' + Object.entries(ctx).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / total).toFixed(0)}%`).join(' '))
  console.log('   scored: ' + Object.entries(sc).map(([k, v]) => `${k} n=${v.length} gain ${mean(v.map((s) => s[5])).toFixed(3)} sd ${sd(v.map((s) => s[5])).toFixed(2)} place won ${(100 * v.filter((s) => s[6] > 0).length / v.length).toFixed(0)}% lost ${(100 * v.filter((s) => s[6] < 0).length / v.length).toFixed(0)}% fell ${(100 * v.filter((s) => s[9]).length / v.length).toFixed(1)}%`).join('; '))
}
// Q2
const all = blocks.split(',').flatMap(load)
const obs = (hs) => hs.flatMap((h) => h.scored.filter((s) => s[2]).map((s) => ({ g: s[5], win: s[6] > 0 ? 1 : 0, x: s[3], o: s[2], t: s[4], r: s[1], h: h.c + h.seed, seed: h.seed })))
const test = (data, strat, label, stat = 'g', reps = 200) => {
  const strata = Map.groupBy(data, strat)
  const groups = [...strata.values()].filter((a) => new Set(a.map(label)).size > 1)
  const n = groups.reduce((s, a) => s + a.length, 0)
  const T = (get) => {
    let ss = 0
    for (const a of groups) {
      const m = mean(a.map((e) => e[stat]))
      const sums = new Map()
      a.forEach((e, i) => { const k = get(a, i); const s = sums.get(k) ?? [0, 0]; s[0] += e[stat]; s[1]++; sums.set(k, s) })
      for (const [v, c] of sums.values()) ss += c * (v / c - m) ** 2
    }
    return ss
  }
  const labels = new Map(groups.map((a) => [a, a.map(label)]))
  const real = T((a, i) => labels.get(a)[i])
  const random = randomFrom(7)
  let over = 0, sum = 0
  for (let k = 0; k < reps; k++) {
    for (const l of labels.values()) for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] }
    const v = T((a, i) => labels.get(a)[i])
    sum += v
    if (v >= real) over++
  }
  const total = groups.reduce((s, a) => { const m = mean(a.map((e) => e[stat])); return s + a.reduce((q, e) => q + (e[stat] - m) ** 2, 0) }, 0)
  return `n ${n}, share of variance ${(100 * real / total).toFixed(2)}% (chance ${(100 * sum / reps / total).toFixed(2)}%), p ${((over + 1) / (reps + 1)).toFixed(3)}`
}
for (const [name, set] of [['passing', PASS], ['contact', ['shove', 'settle']]]) {
  const data = obs(all).filter((e) => set.includes(e.t))
  console.log(`## Q2 ${name}: ${data.length} outcomes, seeds 1-100`)
  for (const x of [...new Set(data.map((e) => e.x))].sort()) {
    const d = data.filter((e) => e.x === x)
    if (d.length < 100) continue
    console.log('  ' + x + ': ' + set.map((t) => { const g = d.filter((e) => e.t === t); return g.length ? `${t} n=${g.length} gain ${mean(g.map((e) => e.g)).toFixed(3)}±${(1.96 * sd(g.map((e) => e.g)) / Math.sqrt(g.length)).toFixed(3)} won ${(100 * mean(g.map((e) => e.win))).toFixed(0)}%` : '' }).join('; '))
  }
  console.log('  tactic within context (gain):            ' + test(data, (e) => e.x, (e) => e.t))
  console.log('  tactic within context (place won):       ' + test(data, (e) => e.x, (e) => e.t, 'win'))
  console.log('  tactic within context+opponent (gain):   ' + test(data, (e) => e.x + '|' + e.o, (e) => e.t))
  console.log('  opponent within context (gain):          ' + test(data, (e) => e.x, (e) => e.o))
  // The interaction (Freedman-Lane): fit what the opponent and the tactic each do in the context, permute
  // the residuals within the context and tactic (their spreads differ), refit, and compare what the opponent-by-tactic cells add.
  {
    const N = data.length
    const code = (f) => { const m = new Map(); return data.map((e) => { const k = f(e); if (!m.has(k)) m.set(k, m.size); return m.get(k) }) }
    const A = code((e) => e.x + '|' + e.o), B = code((e) => e.x + '|' + e.t), C = code((e) => e.x + '|' + e.o + '|' + e.t), X = code((e) => e.x)
    const demean = (y, k) => { const s = [], n = []; for (let i = 0; i < N; i++) { s[k[i]] = (s[k[i]] ?? 0) + y[i]; n[k[i]] = (n[k[i]] ?? 0) + 1 } return y.map((v, i) => v - s[k[i]] / n[k[i]]) }
    const additive = (y) => { for (let k = 0; k < 12; k++) y = demean(demean(y, A), B); return y }
    const ss = (y) => y.reduce((q, v) => q + v * v, 0)
    const stat = (y) => { const r = additive(y); const q = ss(r); return (q - ss(demean(r, C))) / q }
    const y = data.map((e) => e.g), res = additive(y), fit = y.map((v, i) => v - res[i]), real = stat(y)
    const members = Object.values(Object.groupBy(X.map((x, i) => i), (i) => B[i])), random = randomFrom(11)
    let over = 0, sum = 0
    const reps = 100
    for (let r = 0; r < reps; r++) {
      const p = [...res]
      for (const m of members) for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [p[m[i]], p[m[j]]] = [p[m[j]], p[m[i]]] }
      const v = stat(p.map((v, i) => v + fit[i]))
      sum += v
      if (v >= real) over++
    }
    console.log(`  tactic x opponent beyond both (gain):    share of what is left ${(100 * real).toFixed(2)}% (chance ${(100 * sum / reps).toFixed(2)}%), p ${((over + 1) / (reps + 1)).toFixed(3)}`)
  }
  // Does what one block of seeds says about a tactic against an opponent hold in the other?
  const adv = (d) => { const by = Map.groupBy(d, (e) => e.x + '|' + e.o); const out = new Map(); for (const [k, v] of by) { const m = mean(v.map((e) => e.g)); for (const [t, w] of Map.groupBy(v, (e) => e.t)) if (w.length >= 15 && v.length > w.length) out.set(k + '|' + t, [mean(w.map((e) => e.g)) - m, k.split('|')[0] + '|' + t]) } return out }
  const p = adv(data.filter((e) => e.seed <= 50)), q = adv(data.filter((e) => e.seed > 50))
  const both = [...p.keys()].filter((k) => q.has(k))
  const corr = (u, v) => { const mu = mean(u), mv = mean(v); return u.reduce((s, x, i) => s + (x - mu) * (v[i] - mv), 0) / Math.sqrt(u.reduce((s, x) => s + (x - mu) ** 2, 0) * v.reduce((s, x) => s + (x - mv) ** 2, 0)) }
  if (both.length > 3) {
    console.log(`  tactic advantage per context+opponent, seeds 1-50 against 51-100: r ${corr(both.map((k) => p.get(k)[0]), both.map((k) => q.get(k)[0])).toFixed(2)} over ${both.length} cells`)
    const strip = (m) => { const g = Map.groupBy(both, (k) => m.get(k)[1]); const mm = new Map([...g].map(([k, v]) => [k, mean(v.map((x) => m.get(x)[0]))])); return (k) => m.get(k)[0] - mm.get(m.get(k)[1]) }
    const sp = strip(p), sq = strip(q)
    console.log(`  the same with the tactic's own average in the context taken out (what is personal to the opponent): r ${corr(both.map(sp), both.map(sq)).toFixed(2)}`)
  }
  // Traits: the advantage of a tactic over the rest against each rider, by the rider's traits.
  for (const t of set) {
    const rows = cast.map((p) => { const d = data.filter((e) => e.o === p.id); const on = d.filter((e) => e.t === t).map((e) => e.g), off = d.filter((e) => e.t !== t).map((e) => e.g); return { p, v: on.length > 20 && off.length > 20 ? mean(on) - mean(off) : null } }).filter((r) => r.v !== null)
    if (rows.length < 8) continue
    console.log(`  ${t} minus the others, by opponent: range ${Math.min(...rows.map((r) => r.v)).toFixed(2)} to ${Math.max(...rows.map((r) => r.v)).toFixed(2)}; correlation with ` + ['skill', 'risk', 'aggression', 'mistake'].map((k) => `${k} ${corr(rows.map((r) => r.p[k]), rows.map((r) => r.v)).toFixed(2)}`).join(', ') + ` (${rows.length} riders; |r| over 0.67 is p < 0.05)`)
  }
}
