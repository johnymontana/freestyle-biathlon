// Range maps for the wildlife and forest guides (#296): how strongly the game places a species
// at a point, from the rules the race and the forest use, so the map agrees with what the
// player meets. Display only; DOM-free.
//
// - The eight crossing species: speciesWeights() in src/wildlife.js, a copy of the table
//   courseFeatures() in src/freestyle.js draws each crossing from, over forest, alpine (open ground above 1950 m) and height. The
//   intensity is the weight over the species' largest weight.
// - Mountain goat: the land and height terms of a crag's score in src/crags.js (rock 2, open
//   ground 0, forest -1, plus 0.0012 a metre), scaled from GOAT.low to GOAT.high. The slope terms
//   and the random share are left out, so this is the ground goats favour, not their sites.
// - Eagles: none. flybys() in src/wildlife.js picks the bird by the course's start height, not by
//   ground; the guide draws the course's two flyby stretches instead (flybyChances).
// - Trees: the share of the form among the trees canopy() in src/botany.js would plant there, as
//   zoneShares() in zones.js reckons it, with the same patch noise left out as the life zones.
import { speciesWeights } from '../wildlife.js'
import { habitat } from '../botany.js'
import { clamp, cover, elevation } from '../terrain.js'
import { steadySite, zoneShares } from './zones.js'

export const GOAT = Object.freeze({ low: 1.6, high: 4.4 })

// Every combination of the weights' terms: forest or not, alpine or not, below 1700 m or not.
const CASES = [
  [true, false, 1500],
  [false, false, 1500],
  [true, false, 1800],
  [false, false, 1800],
  [false, true, 2000],
]
const largest = (name) => Math.max(...CASES.map((c) => speciesWeights(...c)[name]))

// The weight of a crossing species at a point, as courseFeatures() reckons it there.
export function weightAt(name, grid, x, z) {
  const forest = cover(grid, x, z) === 1
  const alt = elevation(grid, x, z)
  return speciesWeights(forest, alt > 1950 && !forest, alt)[name]
}

// The trees' shares of a steady site, by form: zoneShares() with its subalpine and belt groups
// split as canopy() splits them.
export function treeShares(site) {
  const p = zoneShares(site)
  const fir = clamp(0.33 + 0.32 * site.shelter + 0.23 * site.alpine, 0, 1)
  const krummholz = site.alpine > 0.69 ? site.alpine : 0
  return {
    cedar: p.cedar,
    lodgepole: p.lodgepole,
    larch: p.larch,
    fir: p.subalpine * fir,
    spruce: p.subalpine * (1 - fir),
    whitebark: p.belt - krummholz,
    krummholz,
  }
}

// A function (x, z, west) => intensity 0..1, or -1 off the range's ground (water and ice), for
// a guide stop's name; null for the eagles and for names the guides do not map.
export function rangeFor(name, grid, treeType = null) {
  if (treeType) {
    return (x, z, west) => {
      const site = habitat({ grid, west }, x, z)
      if (site.land === 3 || site.land === 4) return -1
      // canopy() plants nothing on rock or above limit + 165 m.
      if (site.land === 2 || site.altitude > site.limit + 165) return 0
      return clamp(treeShares(steadySite(site))[treeType] ?? 0, 0, 1)
    }
  }
  if (name === 'Mountain goat') {
    return (x, z) => {
      const land = cover(grid, x, z)
      if (land === 3 || land === 4) return -1
      const score = (land === 2 ? 2 : land === 1 ? -1 : 0) + 0.0012 * elevation(grid, x, z)
      return clamp((score - GOAT.low) / (GOAT.high - GOAT.low), 0, 1)
    }
  }
  if (!(name in speciesWeights(false, false, 0))) return null
  const top = largest(name)
  return (x, z) => {
    const land = cover(grid, x, z)
    if (land === 3 || land === 4) return -1
    return weightAt(name, grid, x, z) / top
  }
}

// The range's three shading steps: the step of an intensity, 0 for none.
export const STEPS = Object.freeze([0.12, 0.45, 0.8])
export const stepOf = (v) => (v >= STEPS[2] ? 3 : v >= STEPS[1] ? 2 : v >= STEPS[0] ? 1 : 0)

// The eagles' two flybys on a course, as flybys() in src/wildlife.js sets them: the first from
// the start, the second from the second range. `chance` is the share of runs on which `name`
// flies that leg: 0.74 for the golden eagle on a course starting above 1900 m, else 0.24.
export function flybyChances(name, course) {
  const high = course.at(0).alt > 1900
  const golden = high ? 0.74 : 0.24
  const first = name === 'Golden eagle' ? golden : 1 - golden
  // soar(): a bird is level with the skier from 10 m past its start for up to 6.8 s at 11 to 13.5 m/s.
  return [
    { start: 0, chance: first },
    { start: course.ranges?.[1] ?? 0, chance: 1 - first },
  ].map(({ start, chance }) => ({ from: start + 10, to: start + 10 + 6.8 * 13.5, chance }))
}
