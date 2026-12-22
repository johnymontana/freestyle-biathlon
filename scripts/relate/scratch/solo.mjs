// SCRATCH: one rider alone, policy v3, with one property of the snow taken out of the physics.
// Alone there is no contact, so what changes is the snow's doing. node solo.mjs [seeds]
import { heatSetup, runHeat, grid } from '../heat-runner.mjs'
import { makeCourse } from '../../../src/geo.js'
import { PHYSICS } from './lib.mjs'
const N = Number(process.argv[2] ?? 60)
const ci = (x) => { const n = x.length, m = x.reduce((a, b) => a + b, 0) / n, s = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); return `${m.toFixed(2)} [${(m - (2 * s) / Math.sqrt(n)).toFixed(2)}, ${(m + (2 * s) / Math.sqrt(n)).toFixed(2)}]` }
for (const id of ['rising-wolf', 'numa-woods', 'garden-wall']) {
  const res = {}
  for (const arm of Object.keys(PHYSICS)) {
    const course = makeCourse(grid, id)
    if (PHYSICS[arm]) course.snow = PHYSICS[arm](course.snow)
    res[arm] = []
    for (let seed = 1; seed <= N; seed++) {
      const s = heatSetup(course, { seed, riders: 1, rules: '3', difficulty: 'normal', policy: 'v3' })
      const { heat } = runHeat(course, s.make(), { seed, rules: '3', start: s.start, ...s.options })
      const f = heat.events.filter((e) => e.kind === 'fall')
      const r = heat.riders[0]
      const held = r.race.penalties ?? 0
      res[arm].push({ t: r.finishedAt - held, tree: f.filter((e) => e.cause === 'tree').length, bal: f.filter((e) => e.cause === 'balance').length, land: f.filter((e) => e.cause === 'landing').length })
    }
  }
  console.log('\n' + id, N, 'solo runs, time net of range penalties')
  for (const arm of Object.keys(res)) {
    const sum = (k) => res[arm].reduce((a, x) => a + x[k], 0)
    console.log(arm.padEnd(13), 'mean', (sum('t') / N).toFixed(2), 'falls tree/balance/landing', sum('tree'), sum('bal'), sum('land'), arm === 'control' ? '' : 'time minus control ' + ci(res[arm].map((x, i) => x.t - res.control[i].t)))
  }
}
