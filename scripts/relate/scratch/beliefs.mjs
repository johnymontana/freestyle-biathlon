// SCRATCH: what a mind believes before the start, after the start-gate gossip and at the finish, and
// how true it is. node beliefs.mjs [seeds]
import { grid, heatSetup } from '../heat-runner.mjs'
import { mindEngine, runMindHeat, courseWorld } from '../minds-runner.mjs'
import { makeCourse } from '../../../src/geo.js'
import { courseLattice } from '../../../src/relate/lattice.js'
const N = Number(process.argv[2] ?? 3)
const engine = await mindEngine()
const { statement } = await import('../../../src/relate/statements/index.js')
const read = statement('scratch.beliefs', `MATCH (b:Belief)-[:ABOUT]->(s:Spot) RETURN b.kind AS kind, b.source AS source, b.conf AS conf, s.key AS spot`, 'read', null)
for (const id of ['rising-wolf', 'numa-woods', 'garden-wall']) {
  const course = makeCourse(grid, id), L = courseLattice(course), world = await courseWorld(engine, course)
  const by = new Map(L.cells.map((c) => [c.key, c]))
  const real = (b) => { const c = by.get(b.spot); return b.kind === 'ice' ? c.ice > 0.3 : b.kind === 'well' ? c.well > 0.2 : b.kind === 'powder' ? c.powder > 0.6 : null }
  const T = {}, saw = { rows: 0, fresh: 0, moved: 0, calls: 0 }
  let minds = 0, crashes = 0, absent = 0
  const call = engine.call
  engine.call = async (h, st, p, m) => {
    const rows = await call(h, st, p, m)
    if (st.name === 'mind.sawSnow') { saw.calls++; for (const r of rows) { saw.rows++; saw.fresh += r.from == null; saw.moved += r.from != null && Math.abs(r.from - r.conf) > 0.1 } }
    if (st.name === 'mind.crashed') crashes++
    if (st.name === 'mind.absent') absent++
    return rows
  }
  const take = async (when, field) => {
    for (const { mind } of field.minds()) for (const b of await call(mind.handle, read, {}, [])) {
      const k = `${b.kind}/${b.source}`; const t = ((T[k] ??= {})[when] ??= { n: 0, ok: 0, strong: 0 })
      t.n++; t.ok += real(b) === true; t.strong += b.conf >= 0.5
    }
  }
  for (let seed = 1; seed <= N; seed++) {
    const s = heatSetup(course, { seed, riders: 8, rules: '3', difficulty: 'normal', policy: 'mind' }), e = s.make()
    await runMindHeat(course, e, { seed, rules: '3', start: s.start, engine, world, lattice: L, lines: s.lines, brains: e.brains, ...s.options,
      onOpen: async (f) => { minds += 8; await take('open', f) }, onEnd: (f) => take('end', f) })
  }
  engine.call = call
  console.log(`\n${id}, ${N} heats, ${minds} minds. A mind, mean: snow sightings written ${(saw.rows / minds).toFixed(1)}, of them new to it ${(saw.fresh / minds).toFixed(1)}, confidence moved over 0.1 ${(saw.moved / minds).toFixed(1)}; crash beliefs ${(crashes / minds).toFixed(2)}, disproofs ${(absent / minds).toFixed(2)}`)
  for (const [k, v] of Object.entries(T).sort()) console.log('  ' + k.padEnd(18), ['open', 'end'].map((w) => v[w] ? `${w} ${(v[w].n / minds).toFixed(1)} a mind${k.startsWith('goodLine') || k.startsWith('shortcut') ? '' : `, true ${(100 * v[w].ok / v[w].n).toFixed(0)}%`}, conf>=0.5 ${(100 * v[w].strong / v[w].n).toFixed(0)}%` : `${w} none`).join(' | '))
}
