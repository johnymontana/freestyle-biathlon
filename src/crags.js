// The open verges a mountain goat may climb: the course's crag sites with their score before
// goatRoutes() in outcrops.js adds its random share. The race and the map (#296) share them,
// so the map's goat cliffs are the ones the game chooses from. No three, no DOM.
import { clamp, elevation, cover } from './terrain.js'

const { abs } = Math
// The random share goatRoutes() adds to a site's score lies in [0, SPREAD).
export const SPREAD = 1.3

// In the order goatRoutes() draws its random numbers for them.
export function cragSites(course) {
  const sites = []
  for (const g of course.glades) {
    for (const side of [-1, 1]) {
      for (let d = g.at(0.17); d <= g.at(0.68); d += 6) {
        if (d > g.at(0.265) && (d < g.at(0.58) || side === g.side)) continue
        if (course.snow?.trees.some((t) => t.x * side > 3 && abs(t.d - d) < 12)) continue
        const p = course.at(d)
        const x = p.x - p.dz * side * 15,
          z = p.z + p.dx * side * 15
        const land = cover(course.grid, x, z)
        if (land === 3 || land === 4) continue
        const cross = (elevation(course.grid, x - p.dz * side * 9, z + p.dx * side * 9) - p.alt) / 24
        const base = (land === 2 ? 2 : land === 1 ? -1 : 0) + cross + Math.max(p.grade, 0) + 0.0012 * p.alt
        sites.push({
          d,
          side,
          leg: g.i,
          x,
          z,
          land,
          base,
          grade: clamp(0.59 + 0.17 * p.grade + 0.06 * cross, 0.56, 0.79),
        })
      }
    }
  }
  return sites
}

// The sites goatRoutes() can choose, joined into cliffs: runs of neighbouring sites on one
// verge, { leg, side, from, to, sites }. goatRoutes() takes the best score on each glade, then
// the best one glade (two from difficulty 3). A site can win when its score can pass its
// glade's best and the best of enough other glades: within SPREAD of their best plain scores.
export function goatCliffs(course) {
  const sites = cragSites(course),
    best = new Map()
  for (const s of sites) best.set(s.leg, Math.max(best.get(s.leg) ?? -Infinity, s.base))
  const goats = course.difficulty >= 3 ? 2 : 1
  const floor = new Map(
    [...best.keys()].map((leg) => {
      const others = [...best].filter(([l]) => l !== leg).map(([, b]) => b)
      others.sort((a, b) => b - a)
      return [leg, (others[goats - 1] ?? -Infinity) - SPREAD]
    }),
  )
  const cliffs = []
  for (const s of sites) {
    if (s.base <= best.get(s.leg) - SPREAD || s.base <= floor.get(s.leg)) continue
    const last = cliffs.find((c) => c.leg === s.leg && c.side === s.side && s.d - c.to <= 6.01)
    if (last) {
      last.to = s.d
      last.sites.push(s)
    } else cliffs.push({ leg: s.leg, side: s.side, from: s.d, to: s.d, sites: [s] })
  }
  return cliffs
}
