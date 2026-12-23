// SCRATCH: what the trees do to the prices and the plans in a real mind's graph, oracle against oracle-trees.
import { grid, heatSetup } from '../heat-runner.mjs'
import { mindEngine } from '../minds-runner.mjs'
import { makeCourse } from '../../../src/geo.js'
import { courseLattice } from '../../../src/relate/lattice.js'
import { createMind, freeMind } from '../../../src/relate/mind.js'
import { replan } from '../../../src/relate/map.js'
const engine = await mindEngine()
const { statement } = await import('../../../src/relate/statements/index.js')
const q = statement('scratch.trees', 'MATCH (c:MCell) WHERE c.tree IS NOT NULL MATCH (c)<-[e:MGLIDE]-() RETURN count(DISTINCT c) AS cells, avg(e.cost) AS price', 'read', null)
for (const id of ['rising-wolf', 'numa-woods', 'garden-wall']) {
  const course = makeCourse(grid, id), lattice = courseLattice(course)
  const s = heatSetup(course, { seed: 1, riders: 8, rules: '3', difficulty: 'normal', policy: 'mind' })
  const e = s.make()[0]
  const minds = {}
  for (const know of ['oracle', 'oracle-trees']) minds[know] = await createMind(engine, { ...e.persona, id: e.id }, { lattice, know, map: true, lines: s.lines, seed: 1 })
  let n = 0, d = 0
  for (let st = 0; st < lattice.meta.stations - 21; st += 2) for (const l of [0, 2, 4, 6, 8]) {
    const [a, b] = [await replan(engine, minds.oracle, st, undefined, l), await replan(engine, minds['oracle-trees'], st, undefined, l)]
    n++; d += JSON.stringify(a.slice(0, 5)) !== JSON.stringify(b.slice(0, 5))
  }
  console.log(id, 'oracle', JSON.stringify(await engine.call(minds.oracle.handle, q, {}, [])), 'oracle-trees', JSON.stringify(await engine.call(minds['oracle-trees'].handle, q, {}, [])), `near plan differs ${d} of ${n}`)
  for (const m of Object.values(minds)) await freeMind(engine, m)
}
