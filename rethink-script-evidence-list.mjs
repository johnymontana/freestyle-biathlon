// Scratch script of one of the five rethink reports (issue #430). Unreviewed. Set the path to a checkout of #432 with its node_modules.
// Plain-list version of #432's known trees, against the graph, heat for heat. Scratch only.
const root = 'file:///path/to/checkout/'
const { grid, heatSetup } = await import(root + 'scripts/relate/heat-runner.mjs')
const { courseWorld, mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { makeCourse } = await import(root + 'src/geo.js')
const { courseLattice } = await import(root + 'src/relate/lattice.js')
const { perceive } = await import(root + 'src/rivals/perceive.js')
// --- the list, start
const HOW = ['crashed', 'saw']
function treeList(heat) {
  const lists = new Map()
  return {
    observe(rider, { from, to, places }) {
      const list = lists.get(rider.id) ?? lists.set(rider.id, []).get(rider.id)
      const then = { riders: heat.riders, events: heat.events.slice(0, to) }
      for (const s of perceive(rider, then, { since: from, places, teach: 'strikes' }).strikes) {
        const off = (t) => (t.d - s.d) ** 2 + (t.x - s.x) ** 2
        let tree =
          list.find((t) => t.known.some((k) => k.seq === s.seq)) ??
          list.filter((t) => Math.abs(t.d - s.d) < 3 && Math.abs(t.x - s.x) < 2).sort((a, b) => off(a) - off(b))[0]
        if (!tree) list.push((tree = { d: s.d, x: s.x, known: [] }))
        if (!tree.known.some((k) => k.seq === s.seq))
          tree.known.push({ how: s.how, rider: s.rider, t: s.t, seq: s.seq })
      }
    },
    rows: (rider, at) =>
      at.line
        ? []
        : (lists.get(rider.id) ?? [])
            .filter((t) => t.d > at.d && t.d <= at.d + 200)
            .sort((a, b) => a.d - b.d || a.x - b.x)
            .map(({ d, x, known }) => ({ d, x, why: known.toSorted((a, b) => HOW.indexOf(a.how) - HOW.indexOf(b.how) || a.seq - b.seq)[0] })),
  }
}
// --- the list, end
const engine = await mindEngine({ worker: true })
const jobs = []
for (const id of ['rising-wolf']) for (const rules of ['2', '3']) for (const seed of [11, 12, 13]) jobs.push({ id, rules, seed, fps: seed === 12 ? '30' : 'unpaced' })
const strip = (its) => its.map((e) => e.holds ? { ...e, holds: e.holds.map((h) => { const { heat, trunk, ...c } = h.cause; return { ...h, cause: c } }) } : e)
const cache = {}
for (const job of jobs) {
  const course = (cache[job.id] ??= makeCourse(grid, job.id))
  const lattice = (cache[job.id + 'l'] ??= courseLattice(course))
  const world = (cache[job.id + 'w'] ??= await courseWorld(engine, course))
  const out = []
  for (const arm of ['graph', 'list', 'none']) {
    const s = heatSetup(course, { seed: job.seed, riders: 8, rules: job.rules, difficulty: 'normal', policy: 'mind' })
    const e = s.make()
    const { heat, field } = await runMindHeat(course, e, { seed: job.seed, rules: job.rules, fps: job.fps, start: s.start, engine, world, lattice, lines: s.lines, brains: e.brains, ...s.options, ...(arm === 'list' && { trunks: treeList }), ...(arm === 'none' && { knows: 'none' }) })
    const st = field.stats
    out.push({ arm, ev: JSON.stringify(heat.events), fin: JSON.stringify(heat.standings().map((r) => [r.id, r.finishedAt, r.race.score])), it: JSON.stringify(strip(heat.intents)), holds: heat.intents.reduce((n, i) => n + (i.holds?.length ?? 0), 0), falls: heat.events.filter((x) => x.kind === 'fall').length, turns: st.turns, records: st.records, rec: st.recorded })
  }
  const [g, l, n] = out
  console.log(JSON.stringify({ ...job, events: g.ev === l.ev, finish: g.fin === l.fin, intents: g.it === l.it, holds: [g.holds, l.holds, n.holds], falls: [g.falls, l.falls, n.falls], noneDiffers: g.ev !== n.ev, turns: g.turns, records: g.records, calls: g.rec }))
}
process.exit(0)
