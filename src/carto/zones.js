// Life zones (#295): which plant community the forest model would grow at a
// point, read from habitat() in src/botany.js, the same site the 3D forest
// plants from. Display only: nothing here reaches the race step. DOM-free.
//
// canopy() picks one tree per try from the site with fixed odds; zoneShares()
// turns those odds into the expected share of each tree group, and the zone
// is the group with the largest share. habitat()'s small-scale patch noise,
// which scatters single stands, is left out so the zones follow the ground.
import { habitat } from '../botany.js'
import { clamp } from '../terrain.js'

// In order up the mountain. 'ice' is water and permanent snow or ice.
export const ZONES = Object.freeze(['cedar', 'montane', 'subalpine', 'belt', 'alpine', 'ice'])

export const ZONE_NAMES = Object.freeze({
  cedar: 'Cedar forest',
  montane: 'Montane forest',
  subalpine: 'Subalpine forest',
  belt: 'Treeline belt',
  alpine: 'Alpine',
  ice: 'Ice and water',
})

// canopy() plants no trees above limit + 165 m and halves their odds by
// limit + 116 m: above that the ground is alpine.
export const ALPINE_ABOVE = 116

const smooth = (lo, hi, x) => {
  const u = clamp((x - lo) / (hi - lo), 0, 1)
  return u * u * (3 - 2 * u)
}

// The site with habitat()'s patch noise taken out of its shelter, treeline
// and alpine weight. The terms come from habitat() and canopy().
export function steadySite(site) {
  const shelter = clamp(site.shelter - 0.44 * site.patch, 0, 1)
  const limit = site.limit - 106 * (site.shelter - shelter)
  return { ...site, patch: 0, shelter, limit, alpine: smooth(limit - 184, limit + 80, site.altitude) }
}

// Expected share of each tree group among the trees canopy() would pick at a
// site: { cedar, lodgepole, larch, subalpine, belt }, summing to 1.
export function zoneShares({ alpine, montane, shelter, patch, altitude, west }) {
  const krummholz = alpine > 0.69 ? alpine : 0
  const whitebark = (1 - krummholz) * alpine * 0.9
  const rest = (1 - krummholz) * (1 - alpine * 0.9)
  const mont = rest * montane
  const cedar = west ? mont * (0.2 + 0.49 * shelter) : 0
  const larch = west ? (mont - cedar) * 0.23 : 0
  const low = rest * (1 - montane)
  const lowPine = altitude < 1800 ? low * clamp(0.21 - 0.16 * patch, 0, 1) : 0
  return {
    cedar,
    lodgepole: mont - cedar - larch + lowPine,
    larch,
    subalpine: low - lowPine,
    belt: krummholz + whitebark,
  }
}

// The zone of a habitat() site.
export function zoneOf(site) {
  if (site.land === 3 || site.land === 4) return 'ice'
  const s = steadySite(site)
  if (s.altitude > s.limit + ALPINE_ABOVE) return 'alpine'
  const p = zoneShares(s)
  const montane = p.cedar + p.lodgepole + p.larch
  if (p.belt >= montane && p.belt >= p.subalpine) return 'belt'
  if (p.subalpine >= montane) return 'subalpine'
  // Montane forest is cedar forest where redcedar is the commonest tree.
  return p.cedar > p.lodgepole ? 'cedar' : 'montane'
}

// The zone at a point of the grid, for the side of the Divide given.
export const zoneAt = (grid, x, z, west) => zoneOf(habitat({ grid, west }, x, z))

// The modelled treeline on open ground at neutral shelter: habitat()'s limit.
export const treelineOf = (grid, west) => {
  const site = habitat({ grid, west }, 0, 0)
  return Math.round(site.limit - 106 * (site.shelter - 0.5) - (site.land === 1 ? 63 : 0))
}

// Where a run starts or ends, in words.
const IN = {
  cedar: 'in redcedar forest',
  montane: 'in montane lodgepole pine',
  subalpine: 'in subalpine spruce and fir',
  belt: 'in the treeline belt of whitebark pine and krummholz',
  alpine: 'in the alpine',
  ice: 'by ice or water',
}
const metres = (m) => Math.round(m).toLocaleString('en-US') + ' m'

// The course panel's note (#295), from the zones at the run's ends and the
// modelled treeline. `westOf(x, z)` gives the side of the Continental Divide;
// the map passes divideSide(), so the note agrees with the overlay and the
// profile, which take the side at the course's middle. Without it the note
// uses course.west, the side the course's 3D forest is planted for. `side`,
// the place card's side from the watershed mask (drainageOf in places.js),
// says 'divide' for a line on it, and then the note gives both
// treelines rather than one side, so it agrees with the card.
export function zoneNote(course, westOf = () => course.west, side = null) {
  const a = course.pts[0],
    b = course.pts.at(-1),
    mid = course.pts[course.pts.length >> 1]
  const from = zoneAt(course.grid, a.x, a.z, westOf(a.x, a.z)),
    to = zoneAt(course.grid, b.x, b.z, westOf(b.x, b.z))
  const westSide = westOf(mid.x, mid.z)
  const west = treelineOf(course.grid, true),
    east = treelineOf(course.grid, false)
  const run =
    from === to
      ? 'This run stays ' + IN[from] + ', from ' + metres(a.alt) + ' to ' + metres(b.alt) + '.'
      : 'This run starts ' + IN[from] + ' at ' + metres(a.alt) + ' and ends ' + IN[to] + '.'
  const line =
    side === 'divide'
      ? 'This line lies on the Continental Divide: treeline is near ' +
        metres(west) +
        ' on the west side and ' +
        metres(east) +
        ' on the drier, windier east side.'
      : westSide
        ? 'Treeline here is near ' +
          metres(west) +
          ', ' +
          metres(west - east) +
          ' higher than on the drier, windier east side of the Divide.'
        : 'Treeline here is near ' +
          metres(east) +
          ', ' +
          metres(west - east) +
          ' lower than west of the Divide, on the drier, windier east side.'
  return run + ' ' + line
}
