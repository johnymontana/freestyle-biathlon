import { makeCourse } from '../../../src/geo.js'
import { courseLattice, LANES } from '../../../src/relate/lattice.js'
import { grid } from '../heat-runner.mjs'
import { readFileSync } from 'node:fs'
for (const id of ['rising-wolf', 'garden-wall']) {
  const c = makeCourse(grid, id), L = courseLattice(c)
  const b = JSON.parse(readFileSync(new URL(`../../../src/assets/lines/${id}.json`, import.meta.url)))
  console.log(id, Object.keys(c).join(','), 'baked', Object.keys(b))
  if (id === 'rising-wolf') console.log(JSON.stringify(c.features?.[0]), JSON.stringify(c.trees?.[0])?.slice(0, 300))
  for (const f of c.features ?? []) console.log(' feature', f.kind ?? f.type, Math.round(f.d), (f.lateral ?? f.x)?.toFixed?.(1), 'w', f.width)
}
