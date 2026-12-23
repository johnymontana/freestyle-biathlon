// SKEPTIC: the analyst's randomised heats (seeds 41-100) as one table per rider: rider > context|tactic|opponent, and context|tactic with every opponent pooled (opponent *).
import { readFileSync, writeFileSync } from 'node:fs'
const [src, dst] = process.argv.slice(2)
const out = {}
for (const l of readFileSync(src, 'utf8').trim().split('\n')) for (const s of JSON.parse(l).scored) {
  if (!s[2]) continue
  for (const o of [s[2], '*']) { const m = (out[s[1]] ??= {}), k = [s[3], s[4], o].join('|'), p = (m[k] ??= { n: 0, mean: 0, past: true }); p.mean = (p.mean * p.n + s[5]) / ++p.n }
}
writeFileSync(dst, JSON.stringify(out))
for (const [r, m] of Object.entries(out)) { const all = Object.entries(m).filter(([k]) => k.endsWith('*')); const w = (t) => { const v = all.filter(([k]) => k.split('|')[1] === t); const n = v.reduce((a, [, x]) => a + x.n, 0); return (v.reduce((a, [, x]) => a + x.n * x.mean, 0) / n).toFixed(2) + ' n' + n }; console.log(r, ['shove', 'settle', 'draft', 'slingshot', 'undercut'].map((t) => t + ' ' + w(t)).join('  ')) }
