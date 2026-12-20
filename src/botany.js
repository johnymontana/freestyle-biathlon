// Plant communities for the fictional ski corridors. WorldCover supplies
// land class, not species. The NPS life zones guide the population weights.
import { clamp, cover, elevation, mix } from './terrain.js'
import { cellIndex } from './scenery-data.js'
import { cos, hypot, pow, sin, square } from './portable-math.js'

export const species = {
  cedar: 'Western redcedar',
  lodgepole: 'Lodgepole pine',
  larch: 'Western larch',
  spruce: 'Engelmann spruce',
  fir: 'Subalpine fir',
  whitebark: 'Whitebark pine',
  krummholz: 'Whitebark pine (krummholz)',
  maple: 'Mountain maple',
  juniper: 'Common juniper',
  sedge: 'Alpine sedge',
}
export const forestTypes = Object.keys(species).slice(0, 7)

export function randomFrom(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

const smooth = (lo, hi, x) => {
  const u = clamp((x - lo) / (hi - lo), 0, 1)
  return u * u * (3 - 2 * u)
}

export function habitat(course, x, z) {
  const { grid, west } = course
  const land = cover(grid, x, z)
  const altitude = elevation(grid, x, z)
  const south = (elevation(grid, x, z - 16) - elevation(grid, x, z + 16)) / 32
  const across = (elevation(grid, x - 16, z) - elevation(grid, x + 16, z)) / 32
  const slope = hypot(south, across)
  const patch =
    0.44 * sin(x * 0.053 + z * 0.024) + 0.36 * sin(z * 0.083 - x * 0.009) + 0.2 * cos(x * 0.157 + z * 0.126)
  const shelter = clamp(0.51 + 0.44 * patch - 0.46 * south + 0.31 * across, 0, 1)
  const limit = (west ? 2090 : 1830) + 106 * (shelter - 0.5) + (land === 1 ? 63 : 0)
  const alpine = smooth(limit - 184, limit + 80, altitude)
  const montane = 1 - smooth(1170, 1650, altitude + south * 65)
  const wind = clamp(0.36 + 0.72 * alpine + 0.38 * (1 - shelter) - (land === 1 ? 0.17 : 0), 0.26, 1.2)
  return { altitude, land, west, slope, patch, shelter, alpine, montane, wind, limit }
}

export const maxTreeSlope = 1.15
export function canopy(site, random, corridor = false) {
  const { altitude, land, west, slope, shelter, patch, alpine, montane, limit } = site
  if (land >= 2 || slope > maxTreeSlope || altitude > limit + 165) return null
  // Small sheltered islands along open benches, with space between them.
  const chance =
    land === 1
      ? 0.8 + 0.19 * patch
      : (corridor ? 0.68 : 0.12) *
        (0.23 + 1.6 * (shelter * shelter)) *
        (1 - smooth(limit + 66, limit + 166, altitude))
  if (random() > chance) return null
  if (alpine > 0.69 && random() < alpine) return 'krummholz'
  if (random() < alpine * 0.9) return 'whitebark'
  if (random() < montane) {
    if (west && random() < 0.2 + 0.49 * shelter) return 'cedar'
    if (west && random() < 0.23) return 'larch'
    return 'lodgepole'
  }
  if (altitude < 1800 && random() < 0.21 - 0.16 * patch) return 'lodgepole'
  return random() < 0.33 + 0.32 * shelter + 0.23 * alpine ? 'fir' : 'spruce'
}

export function treeHeight(type, site, r) {
  if (type === 'krummholz') return 0.8 + r * 2.32
  const mature = { cedar: 29, lodgepole: 20, larch: 26, spruce: 24, fir: 19, whitebark: 11 }[type]
  const h = mature * (0.2 + 0.8 * pow(r, 0.72)) * (1 - site.alpine * 0.6) * (0.84 + 0.28 * site.shelter)
  return site.land === 1 ? h : Math.min(h, 3.9 + site.shelter * 3)
}

export function understory(site, r) {
  if (site.land >= 2 || site.slope > 0.99) return null
  if (site.alpine > 0.5) return r < 0.72 ? 'sedge' : null
  if (site.altitude < 1820 && r < 0.42 * site.montane + 0.16 * site.shelter) return 'maple'
  if (r < 0.77 && site.altitude < 1820) return 'juniper'
  return site.land === 0 && site.altitude > 1700 ? 'sedge' : null
}

export function forestGap(course, x, d) {
  const g = course.glades.find((g) => d > g.enter - 22 && d < g.exit + 16)
  if (!g) return Infinity
  return Math.abs(x - g.offset(clamp(d, g.enter, g.exit)))
}

// The checks in world space also protect the inside of switchbacks and
// the points where a glade curves back into the main line.
const cell = (x, z, size) => Math.floor(x / size) + Math.floor(z / size) * 65536
function lanes(course) {
  const byCell = new Map()
  function mark(p, x, r) {
    const px = p.x - p.dz * x,
      pz = p.z + p.dx * x
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const k = cell(px + i * 40, pz + j * 40, 40)
        if (!byCell.has(k)) byCell.set(k, [])
        byCell.get(k).push([px, pz, r])
      }
  }
  for (let d = -120; d < course.length + 270; d += 4) {
    const p = course.at(d)
    mark(p, 0, 10.8)
    for (const g of course.glades) if (d >= g.enter && d <= g.exit) mark(p, g.offset(d), 7)
  }
  return (x, z, w) =>
    byCell.get(cell(x, z, 40))?.some(([px, pz, r]) => square(x - px) + square(z - pz) < square(r + w))
}

// The distant terrain and both tree populations use the same fractional
// mask. A missing sample keeps the old WorldCover/procedural fallback.
// SCN1 valid: 0 missing, 1 low-confidence stand, 2 lidar, 3 mapped lake.
// Each 8 m cell holds four 4 m opening bits in NW, NE, SW, SE order.
export function canopyMask(tile, x, z, fallback = 0) {
  const i = cellIndex(tile, x, z)
  if (i < 0) return fallback
  const east = (x - tile.x) % tile.step >= tile.step / 2
  const south = (z - tile.z) % tile.step >= tile.step / 2
  const bit = 1 << (Number(east) + 2 * Number(south))
  return tile.bands.openings[i] & bit ? 0 : tile.bands.occupancy[i] / 100
}

// Apply only after consuming all the original candidate's seed stream.
// Changing one opening leaves the other trees, ground cover and hazards alone.
function decorate(tree, tile, x, z, site) {
  const occupancy = canopyMask(tile, x, z, null)
  if (occupancy === null) return true
  const i = cellIndex(tile, x, z)
  if (tree.low) return tile.valid[i] !== 3
  const roll = randomFrom(Math.imul(Math.round(x * 100), 65537) + Math.round(z * 100))
  if (roll() >= occupancy * 1.45) return false
  const height = tile.bands.heightQ[i] / 4
  const form = forestTypes[tile.bands.community[i] - 1]
  if (tree.type === 'krummholz') return true
  // The older community map biases compatible forms only. Retain the
  // elevation, exposure and side-of-divide filters from the life zones.
  if (
    form &&
    roll() < 0.65 &&
    (!['cedar', 'larch'].includes(form) || (site.west && site.montane > 0)) &&
    (form !== 'krummholz' || (height <= 4 && site.alpine > 0.5))
  )
    tree.type = form
  // Vary individual tops below the local P95, or blend the coarser
  // stand estimate into the original shelter-dependent growth model.
  const top = height * (0.68 + 0.32 * roll())
  tree.h = tile.valid[i] === 2 ? top : mix(tree.h, top, 0.6)
  if (tree.type === 'krummholz') tree.h = Math.min(tree.h, 3.12)
  return true
}

export function population(course, tile) {
  const plants = []
  const blocked = lanes(course)
  const random = randomFrom(8501 + course.seed)
  const occupied = new Map()
  function plant(start, d, x, low, glade = false) {
    const p = course.at(d)
    const wx = p.x - p.dz * x,
      wz = p.z + p.dx * x
    if (Math.abs(x) < (low ? 11 : 13) || forestGap(course, x, d) < (low ? 7.6 : 9.3)) return
    const site = habitat(course, wx, wz)
    const type = low ? understory(site, random()) : canopy(site, random, glade)
    if (!type) return
    const h =
      type === 'maple'
        ? 0.88 + random() * 1.56
        : type === 'sedge'
          ? 0.17 + random() * 0.38
          : type === 'juniper'
            ? 0.42 + random() * 0.65
            : treeHeight(type, site, random())
    const width = (0.84 + 0.31 * random()) * (h > 13 ? 0.87 : 1)
    function reach(form, height) {
      const spread = low ? (form === 'juniper' ? 1.4 : 0.66) : form === 'krummholz' ? 1.05 : 0.226
      return height * width * spread
    }
    const initial = reach(type, h)
    if (blocked(wx, wz, initial)) return
    if (!low) {
      // Give neighbouring crowns room to overlap without coincident trunks.
      const k = cell(wx, wz, 5)
      const radius = clamp(h * 0.108, 0.6, 2.3)
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const others = occupied.get(k + i + 65536 * j)
          if (others?.some(([a, b, r]) => square(a - wx) + square(b - wz) < square(r + radius))) return
        }
      if (!occupied.has(k)) occupied.set(k, [])
      occupied.get(k).push([wx, wz, radius])
    }
    const yaw = type === 'krummholz' ? -0.58 + (random() - 0.5) * 0.78 : random() * Math.PI * 2
    const candidate = {
      start,
      d,
      x,
      wx,
      wz,
      type,
      h,
      width,
      yaw,
      low,
      wind: site.wind,
      tint: 0.87 + 0.22 * random(),
      variant: Math.floor(random() * 2),
    }
    if (!decorate(candidate, tile, wx, wz, site)) return
    const grown = reach(candidate.type, candidate.h)
    if (grown > initial && blocked(wx, wz, grown)) return
    plants.push(candidate)
  }
  for (let start = -80; start <= course.length + 120; start += 100) {
    for (let i = 0; i < 192; i++) {
      const x = (random() < 0.5 ? 1 : -1) * (13 + 52 * pow(random(), 1.38))
      plant(start, start + random() * 100, x, false)
    }
    // Glade margins and sheltered companions on both sides of a cluster.
    for (const g of course.glades) {
      let d = Math.max(start, g.enter) + random() * 3
      for (; d < Math.min(start + 100, g.exit); d += 3.2 + random() * 4.3) {
        for (const sign of [-1, 1]) {
          const edge = g.offset(d) + sign * (10.4 + random() * 2.9)
          plant(start, d, edge, false, true)
          for (let k = 0; k < 3; k++) plant(start, d, edge + random() * 3 - 1.5, true)
        }
      }
    }
    for (let i = 0; i < 45; i++) {
      const side = random() < 0.5 ? -1 : 1
      const x = side * (11.7 + square(random()) * 17),
        d = start + random() * 100
      for (let k = 0; k < 4; k++)
        plant(start, clamp(d + random() * 3 - 1.5, start, start + 99.99), x + random() * 3 - 1.5, true)
    }
  }
  return plants
}

// The far canopy is sampled on the DEM, beyond the edge of the lane mesh.
export function distantStands(course, tile) {
  const stands = new Map(),
    lane = new Map()
  // Keep the atlas roots beyond the ±94 m bank mesh, including the runout.
  const margin = 96
  for (let d = -120; d < course.length + 270; d += 15) {
    const p = course.at(d)
    for (const dx of [-margin, 0, margin])
      for (const dz of [-margin, 0, margin]) {
        const k = cell(p.x + dx, p.z + dz, margin)
        if (!lane.has(k)) lane.set(k, [])
        lane.get(k).push(p)
      }
    if (d % 120) continue
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const x = (Math.floor(p.x / 200) + i) * 200,
          z = (Math.floor(p.z / 200) + j) * 200
        stands.set(cell(x, z, 200), { x, z, trees: [] })
      }
  }
  for (const [seed, stand] of stands) {
    const r = randomFrom(seed)
    for (let j = 0; j < 300; j++) {
      const x = stand.x + r() * 200,
        z = stand.z + r() * 200
      if (
        cover(course.grid, x, z) !== 1 ||
        lane.get(cell(x, z, margin))?.some((p) => square(p.x - x) + square(p.z - z) < margin * margin)
      )
        continue
      const site = habitat(course, x, z)
      const type = canopy(site, r)
      if (!type) continue
      const h = treeHeight(type, site, mix(0.26, 1, r()))
      const tree = { x, z, h, type, wind: site.wind }
      if (!decorate(tree, tile, x, z, site)) continue
      tree.y = site.altitude - Math.min(2.7, tree.h * 0.23)
      stand.trees.push(tree)
    }
  }
  return [...stands.values()].filter((s) => s.trees.length)
}
