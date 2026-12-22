// SCRATCH: what is there to know. No heat is raced and no engine opened.
import { makeCourse } from '../../../src/geo.js'
import { courseLattice, LANES, cellId, stationAt } from '../../../src/relate/lattice.js'
import { scoutBeliefs, scoutingFor, profileOf } from '../../../src/relate/mind.js'
import { lineSteps } from '../../../src/relate/lines.js'
import { mindSeed } from '../../../src/relate/seed.js'
import { grid, heatSetup, linesFor } from '../heat-runner.mjs'
import { planner } from './lib.mjs'
import { mapGrid, prices } from '../../../src/relate/map.js'
import { treeCells } from '../../../src/relate/mind.js'
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : 'n/a')
for (const id of ['rising-wolf', 'numa-woods', 'garden-wall', 'logan-pass', 'lake-mcdonald']) {
  const course = makeCourse(grid, id)
  const L = courseLattice(course)
  const piste = L.cells.filter((c) => c.line === -1)
  const ice = piste.filter((c) => c.ice > 0.3).length, well = piste.filter((c) => c.well > 0.2).length, pow = piste.filter((c) => c.powder > 0.6).length
  const trees = L.trees.filter((t) => t.line === -1)
  const tr = trees.length
  console.log(`\n== ${id}: piste cells ${piste.length}, ice ${ice} (${pct(ice, piste.length)}), mean ice on them ${(piste.filter((c) => c.ice > 0.3).reduce((s, c) => s + c.ice, 0) / (ice || 1)).toFixed(2)}, well ${well}, powder>0.6 ${pow}, max powder ${Math.max(...piste.map((c) => c.powder)).toFixed(2)}; trees on piste ${tr} of ${L.trees.length}, trunk radius ${tr ? Math.min(...trees.map((t) => t.trunk)).toFixed(2) + '-' + Math.max(...trees.map((t) => t.trunk)).toFixed(2) : ''}`)
  const wellCovered = trees.filter((t) => { const c = L.cells[cellId(Math.round(t.d / 10), Math.max(0, Math.min(8, Math.round((t.x + 10) / 2.5))))]; return c?.well > 0.2 }).length
  console.log(`   trees whose nearest cell is a well cell: ${wellCovered} of ${tr}`)
  const lines = linesFor(course)
  for (const p of ['fast', 'safe', 'show']) {
    const near = trees.map((t) => { const i = t.d / 10, a = Math.floor(i), b = Math.min(a + 1, lines.lines[p].lane.length - 1); const X = (k) => { const l = lines.lines[p].lane[k]; return l < 9 ? LANES[l] : null }; const xa = X(a), xb = X(b); return xa === null || xb === null ? 99 : Math.abs(xa + (xb - xa) * (i - a) - t.x) })
    const cells = lines.lines[p].lane.map((l, s) => (l < 9 ? L.cells[cellId(s, l)] : null)).filter(Boolean)
    console.log(`   baked ${p}: on ice ${pct(cells.filter((c) => c.ice > 0.3).length, cells.length)}, on well ${cells.filter((c) => c.well > 0.2).length}; trees within 0.7 m ${near.filter((x) => x < 0.7).length}, within 2.5 m ${near.filter((x) => x < 2.5).length}`)
  }
  if (!L.trees.length) continue
  // Beliefs at the start over 40 seeds of the field that races.
  const T = { minds: 0, ice: 0, well: 0, powder: 0, goodLine: 0, truePiste: 0, knownPiste: 0, conf: 0, bigtrue: 0, strong: 0, treeKnown: 0, treeAll: 0 }
  const G = { full: {}, oracle: {}, trees: {} }
  for (const k of Object.keys(G)) G[k] = { n: 0, path: 0, near: 0, step: 0, saved: 0, pubHaz: 0, ownHaz: 0, pubAny4: 0, pubNear4: 0, pubTree: 0, ownTree: 0 }
  const hz = (s, l) => { const c = L.cells[cellId(s, l)]; return c && (c.ice > 0.3 || c.well > 0.2) }
  const tset = new Set(treeCells(L).map((c) => c.station + ':' + c.lane))
  const orac = piste.flatMap((c) => [c.ice > 0.3 && { kind: 'ice' }, c.well > 0.2 && { kind: 'well' }, c.powder > 0.6 && { kind: 'powder' }].filter(Boolean).map((k) => ({ ...k, station: c.station, lane: c.lane, conf: 1 })))
  for (let seed = 1; seed <= 40; seed++) {
    const es = heatSetup(course, { seed, riders: 8, rules: '3', difficulty: 'normal', policy: 'mind' }).make()
    for (const e of es) {
      const persona = { ...e.persona, id: e.id }
      const b = scoutBeliefs(L, lineSteps(L, lines, profileOf(persona)), { persona, scouting: scoutingFor(persona), seed: mindSeed(seed, e.id) })
      T.minds++
      for (const x of b) if (x.kind in T) T[x.kind]++
      const hb = b.filter((x) => x.lane < 9 && (x.kind === 'ice' || x.kind === 'well'))
      T.knownPiste += hb.length; T.truePiste += ice + well
      T.strong += hb.filter((x) => x.conf * (1 - persona.risk) >= 0.3).length
      if (seed > 5) continue
      const plan = planner(L, persona)
      const gr = mapGrid(L, persona)
      const sets = { full: b, oracle: orac, trees: treeCells(L) }
      for (const [k, list] of Object.entries(sets)) {
        const f = prices(gr, list), g = G[k]
        for (let st = 0; st < L.meta.stations - 21; st += 4) for (const lane of [2, 4, 6]) {
          const pub = plan(st, lane, null), own = plan(st, lane, f)
          if (!pub || !own) continue
          const steps = 4 / pub.stride
          g.n++
          g.path += own.lanes.some((l, i) => l !== pub.lanes[i]); g.near += own.lanes.slice(0, steps + 1).some((l, i) => l !== pub.lanes[i]); g.step += own.lanes[1] !== pub.lanes[1]
          const h = (p) => p.lanes.reduce((n, l, i) => n + (i && hz(p.first + i * p.stride, l) ? p.stride : 0), 0)
          const tt = (p) => p.lanes.reduce((n, l, i) => n + (i && (tset.has(p.first + i * p.stride + ':' + l)) ? 1 : 0), 0)
          g.pubHaz += h(pub); g.ownHaz += h(own); g.pubTree += tt(pub); g.ownTree += tt(own)
          g.pubAny4 += pub.lanes.slice(1, steps + 1).some((l, i) => hz(pub.first + (i + 1) * pub.stride, l))
          g.pubNear4 += pub.lanes.slice(1, steps + 1).some((l, i) => [-1, 0, 1].some((d) => l + d >= 0 && l + d < 9 && hz(pub.first + (i + 1) * pub.stride, l + d)))
        }
      }
    }
  }
  console.log(`   a mind starts with, mean: ice ${(T.ice / T.minds).toFixed(0)}, well ${(T.well / T.minds).toFixed(1)}, powder ${(T.powder / T.minds).toFixed(1)}, goodLine ${(T.goodLine / T.minds).toFixed(0)} beliefs; piste ice/well known ${pct(T.knownPiste, T.truePiste)}, of those strong enough to veto a lane ${pct(T.strong, T.knownPiste)}`)
  for (const [k, g] of Object.entries(G)) console.log(`   plans over 200 m, ${k} against public (${g.n}): any step differs ${pct(g.path, g.n)}, within 4 stations ${pct(g.near, g.n)}, first step ${pct(g.step, g.n)}; hazard stations on the path ${(g.pubHaz / g.n).toFixed(2)} -> ${(g.ownHaz / g.n).toFixed(2)}, tree cells ${(g.pubTree / g.n).toFixed(2)} -> ${(g.ownTree / g.n).toFixed(2)}; public path has a hazard within 4 stations ${pct(g.pubAny4, g.n)}, within one lane of it ${pct(g.pubNear4, g.n)}`)
}
