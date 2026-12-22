// SCRATCH: the steady speed ski-contact.js gives on each cell, and what the best line by true time
// would save over the straight one. No race is run: an arithmetic bound that ignores the seconds a
// rider takes to reach a new speed, bumps, gates, trees and other riders.
import { makeCourse } from '../../../src/geo.js'
import { courseLattice, cellId, LANES } from '../../../src/relate/lattice.js'
import { grid } from '../heat-runner.mjs'
import { cellSpeed } from './truth.mjs'
for (const [i, p, w] of [[0, 0, 0], [0.75, 0, 0], [0, 0.4, 0], [0.75, 0.1, 0], [0, 0.6, 0], [0, 0.6, 0.5]])
  console.log(`grade 0.35, ice ${i}, powder ${p}, well ${w}: steady ${cellSpeed({ grade: 0.35, ice: i, powder: p, well: w }).toFixed(1)} m/s`)
for (const id of ['rising-wolf', 'numa-woods', 'garden-wall']) {
  const L = courseLattice(makeCourse(grid, id)), c = L.cells
  const N = L.meta.stations
  const t = (st, l) => 10 / cellSpeed(c[cellId(st, l)])
  const mean = LANES.map((x, l) => { let s = 0; for (let k = 1; k < N; k++) s += t(k, l); return s })
  const piste = c.filter((q) => q.line === -1)
  const avg = (f, k) => { const a = piste.filter(f); return a.reduce((s, q) => s + q[k], 0) / a.length }
  const dp = (cost) => { let row = LANES.map((_, l) => (l === 4 ? { w: 0, p: [4] } : null)); for (let k = 1; k < N; k++) row = LANES.map((_, l) => { let b = null; for (const d of [0, -1, 1]) { const q = row[l - d]; if (!q) continue; const w = q.w + cost(k, l) * Math.hypot(10, 2.5 * d) / 10 + 0.12 * Math.abs(d); if (!b || w < b.w) b = { w, p: [...q.p, l] } } return b }); return row[4] }
  const real = (p) => p.reduce((s, l, k) => s + (k ? t(k, l) * Math.hypot(10, 2.5 * (l - p[k - 1])) / 10 : 0), 0)
  const best = dp(t)
  const shy = dp((k, l) => { const q = c[cellId(k, l)]; return (10 / 30) * (q.ice > 0.3 ? 2 : 1) * (q.well > 0.2 ? 3 : 1) * (q.powder > 0.6 ? 1.3 : 1) })
  console.log(`\n${id}: steady-speed seconds down each lane ${mean.map((s, l) => LANES[l] + ' m ' + s.toFixed(1)).join(', ')}`)
  console.log(`  powder: ice cells ${avg((q) => q.ice > 0.3, 'powder').toFixed(3)}, clean cells ${avg((q) => q.ice <= 0.3 && q.well <= 0.2, 'powder').toFixed(3)}, centre lane ${avg((q) => q.lane === 4, 'powder').toFixed(3)}, outer lanes ${avg((q) => q.lane === 0 || q.lane === 8, 'powder').toFixed(3)}`)
  console.log(`  straight down the centre ${real(Array(N).fill(4)).toFixed(1)} s; the line that avoids ice, wells and deep powder at the map's prices ${real(shy.p).toFixed(1)} s; the best line by true time ${real(best.p).toFixed(1)} s`)
}
