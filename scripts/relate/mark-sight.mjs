// Which marks of struck trees a rider can read (#430, work 7), for the legible option of openMinds. A
// mark is read up to `reach` metres before the tree. With `ground`, the straight line from the rider's
// eye to a point `height` metres above the snow at the struck place must also clear the snow. Trees
// beside or on the piste are not asked about. The rule reads the strike's own place, never the course's
// trees, and uses no approximated native function (ADR 0045), so that it repeats on every machine.
//   node scripts/relate/mark-sight.mjs    counts the looks the ground hides, on five courses
import { fileURLToPath } from 'node:url'
import { surfaceAt } from '../../src/range-bank.js'

export const EYE = 1.7 // metres above the snow
const STEP = 2

export function legible(reach, { ground = false, height = 3 } = {}) {
  return (rider, strike) => {
    const { d, lateral, lift = 0, course } = rider.race
    const gap = strike.d - d
    if (gap < 0 || gap > reach) return false
    if (!ground) return true
    const from = surfaceAt(course, d, lateral) + lift + EYE
    const to = surfaceAt(course, strike.d, strike.ax) + height
    for (let s = STEP; s < gap - STEP; s += STEP) {
      const f = s / gap
      const snow = surfaceAt(course, d + s, lateral + (strike.ax - lateral) * f)
      if (from + (to - from) * f < snow) return false
    }
    return true
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { grid } = await import('./heat-runner.mjs')
  const { makeCourse } = await import('../../src/geo.js')
  const { courseLattice } = await import('../../src/relate/lattice.js')
  const reaches = [25, 40, 50, 60, 80]
  // The crown, and a mark lying on the snow two metres before the trunk.
  for (const [height, before] of [
    [3, 0],
    [0.3, 2],
  ]) {
    console.log(`target ${height} m high, ${before} m before the trunk\ncourse looks ${reaches.join(' ')}`)
    for (const id of ['rising-wolf', 'garden-wall', 'numa-woods', 'iceberg-lake', 'mount-brown']) {
      const course = makeCourse(grid, id)
      const trees = courseLattice(course).trees.filter((t) => t.line === -1)
      const hidden = reaches.map((reach) => {
        const sees = legible(reach + 1, { ground: true, height })
        const looks = trees.flatMap((t) =>
          [-4, 0, 4].map((lateral) =>
            sees({ race: { d: t.d - reach, lateral, course } }, { d: t.d - before, ax: t.x }),
          ),
        )
        return looks.filter((seen) => !seen).length
      })
      console.log(id, trees.length * 3, hidden.join(' '))
    }
  }
}
