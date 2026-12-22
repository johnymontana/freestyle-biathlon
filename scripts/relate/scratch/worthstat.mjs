// SCRATCH Q5 and Q6: node worthstat.mjs [files=worth] [arm=early]
import { readFileSync, existsSync } from 'node:fs'
import { OUT, ci, fmt, mean, sd, courseOf } from './lib.mjs'
import { courseLattice } from '../../../src/relate/lattice.js'
import { corridor } from '../../../src/relate/map.js'
const read = (f) => readFileSync(OUT + f, 'utf8').trim().split('\n').map(JSON.parse)
const [files = 'worth', arm = 'early'] = process.argv.slice(2)
const heats = files.split(',').flatMap((f) => read(f + '.jsonl'))
// The arm under test goes by the name early below.
const pairs = heats.flatMap((h) => h.riders.filter((r) => r[arm]).map((r) => ({ c: h.c, i: h.i, seed: h.seed, ...r, early: r[arm] })))
// One mean a seed, so riders of one heat do not count as independent.
const bySeed = (ps, f) => { const v = [...Map.groupBy(ps, (p) => p.c + p.i + '|' + p.seed).values()].map((g) => g.map(f).filter((x) => x != null && !Number.isNaN(x))).filter((g) => g.length).map(mean); return v.length > 1 ? ci(v) : { m: NaN, h: NaN } }
const d = (k) => (p) => p.early[k] - p.piste[k]
const pct = (ps, f) => (100 * mean(ps.map(f))).toFixed(0) + '%'
export const corr = (u, v) => { const mu = mean(u), mv = mean(v); return u.reduce((s, x, i) => s + (x - mu) * (v[i] - mv), 0) / Math.sqrt(u.reduce((s, x) => s + (x - mu) ** 2, 0) * v.reduce((s, x) => s + (x - mv) ** 2, 0)) }
const line = (name, ps) => console.log(`${name.padEnd(19)} n=${String(ps.length).padEnd(4)} enter natural ${pct(ps, (p) => p.natural.in)} early ${pct(ps, (p) => p.early.in)} held ${pct(ps, (p) => p.piste.in)} | early-held: rejoin ${fmt(bySeed(ps, d('rejoin')))} s finish ${fmt(bySeed(ps, d('time')))} s place ${fmt(bySeed(ps, d('place')))} | falls near+through early ${mean(ps.map((p) => p.early.through)).toFixed(2)} held ${mean(ps.map((p) => p.piste.through)).toFixed(2)} (in fork ${mean(ps.map((p) => p.early.fork)).toFixed(2)}) | falls race ${fmt(bySeed(ps, d('falls')))} | gates before fork ${fmt(bySeed(ps, d('gate')))} race ${fmt(bySeed(ps, d('gates')))}`)
console.log('## Q5 ' + arm + ' against held, by shortcut, seeds ' + Math.min(...pairs.map((p) => p.seed)) + '-' + Math.max(...pairs.map((p) => p.seed)))
for (const [k, ps] of [...Map.groupBy(pairs, (p) => p.c + ' ' + p.i)].sort((a, b) => mean(a[1].map(d('rejoin'))) - mean(b[1].map(d('rejoin'))))) {
  line(k, ps)
  const [c, i] = k.split(' ')
  const course = courseOf(c), g = course.glades[i], lat = courseLattice(course), lanes = corridor(g)
  const cells = lat.cells.filter((x) => lanes.includes(x.lane))
  const both = ps.filter((p) => p.early.in && !p.piste.in)
  const clean = both.filter((p) => !p.early.through && !p.piste.through)
  console.log(`   snow in fork: ice ${mean(cells.map((x) => x.ice)).toFixed(2)} well ${mean(cells.map((x) => x.well)).toFixed(2)} powder ${mean(cells.map((x) => x.powder)).toFixed(2)} length ${(g.exit - g.enter).toFixed(0)} m | entered early, not held: n=${both.length} rejoin ${both.length ? fmt(bySeed(both, d('rejoin'))) : ''} finish ${both.length ? fmt(bySeed(both, d('time'))) : ''}; neither fell there n=${clean.length} rejoin ${clean.length ? fmt(bySeed(clean, d('rejoin'))) : ''}; missed early n=${ps.filter((p) => !p.early.in).length} rejoin ${fmt(bySeed(ps.filter((p) => !p.early.in), d('rejoin')))}`)
}
line('all', pairs)
console.log('## by skill and risk (all shortcuts)')
for (const [n, f] of [['skill <=0.6', (p) => p.skill <= 0.6], ['skill 0.65-0.75', (p) => p.skill > 0.6 && p.skill <= 0.75], ['skill >=0.8', (p) => p.skill >= 0.8], ['risk <=0.4', (p) => p.risk <= 0.4], ['risk 0.45-0.6', (p) => p.risk > 0.4 && p.risk <= 0.6], ['risk >=0.7', (p) => p.risk >= 0.7]]) line(n, pairs.filter(f))
if (existsSync(OUT + 'knows.jsonl')) {
  const real = new Map(pairs.map((p) => [[p.c, p.i, p.seed, p.id].join('|'), p]))
  const ks = read('knows.jsonl').flatMap((h) => h.trial.map((t) => ({ c: h.c, seed: h.seed, at: h.at, ...t })))
  for (const at of [200, 78]) {
    console.log(`## Q6 the trial at ${at} m`)
    const rows = ks.filter((k) => k.at === at)
    const table = (name, rs) => {
      const m = rs.map((k) => ({ ...k, p: [...real].length && (real.get([k.c, courseOf(k.c).glades.find((g) => g.type === 'shortcut' && Math.abs(g.enter - (k.d + k.gap)) < 1)?.i, k.seed, k.rider].join('|'))) })).filter((k) => k.p)
      if (m.length < 12) return
      const sv = m.map((k) => k.saving), rl = m.map((k) => -d('rejoin')(k.p)), fin = m.map((k) => -d('time')(k.p))
      const inn = m.filter((k) => k.p.early.in && !k.p.piste.in)
      const s = [...m].sort((a, b) => a.saving - b.saving), T = s.length / 3
      const heatsAll = Map.groupBy(m, (k) => k.c + k.seed)
      const mixed = [...heatsAll.values()].filter((g) => new Set(g.map((k) => k.take)).size > 1).length
      console.log(`${name.padEnd(15)} n=${m.length} take ${(100 * mean(m.map((k) => +k.take))).toFixed(0)}% heats where riders disagree ${mixed}/${heatsAll.size} predicted saving mean ${mean(sv).toFixed(2)} sd ${sd(sv).toFixed(2)} | r with realised rejoin saving ${corr(sv, rl).toFixed(2)} finish ${corr(sv, fin).toFixed(2)}; entered only n=${inn.length} r ${inn.length > 9 ? corr(inn.map((k) => k.saving), inn.map((k) => -d('rejoin')(k.p))).toFixed(2) : '-'}`)
      console.log('   terciles: ' + [0, 1, 2].map((q) => { const g = s.slice(Math.round(q * T), Math.round((q + 1) * T)); return `predicted ${mean(g.map((k) => k.saving)).toFixed(2)} -> realised rejoin ${mean(g.map((k) => -d('rejoin')(k.p))).toFixed(2)} finish ${mean(g.map((k) => -d('time')(k.p))).toFixed(2)} fork falls ${mean(g.map((k) => k.p.early.fork)).toFixed(2)}` }).join(' ; '))
      const t = m.filter((k) => k.take), v = m.filter((k) => !k.take)
      console.log(`   verdict take n=${t.length} realised rejoin ${t.length > 3 ? fmt(ciOf(t)) : '-'}; stay n=${v.length} realised ${v.length > 3 ? fmt(ciOf(v)) : '-'}`)
      console.log('   saving moves with: ' + ['skill', 'risk', 'ice', 'penalty', 'traffic', 'piste', 'cut'].map((k) => `${k} ${sd(m.map((x) => x[k])) ? corr(m.map((x) => x[k]), sv).toFixed(2) : 'const'}`).join(' ') + ` | belief ice sum mean ${mean(m.map((k) => k.ice)).toFixed(2)} sd ${sd(m.map((k) => k.ice)).toFixed(2)}`)
      const between = [...Map.groupBy(m, (k) => k.rider).values()].map((g) => mean(g.map((k) => k.saving)))
      const within = Math.sqrt(mean([...Map.groupBy(m, (k) => k.rider).values()].filter((g) => g.length > 1).map((g) => sd(g.map((k) => k.saving)) ** 2)))
      console.log(`   spread of saving: between riders sd ${sd(between).toFixed(2)}, same rider across seeds sd ${within.toFixed(2)}`)
    }
    const ciOf = (g) => bySeed(g.map((k) => k.p), (p) => -d('rejoin')(p))
    for (const c of new Set(rows.map((k) => k.c))) table(c, rows.filter((k) => k.c === c))
    table('all', rows)
  }
}
