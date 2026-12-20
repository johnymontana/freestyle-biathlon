// Names for the 3D views (#294): the scout, the race skyline and the flight
// tags read the park gazetteer by class, as the 2D maps do, instead of a
// hand-kept list. No DOM or three here.
import { gazetteerNames } from './names.js'

// Gazetteer class to the place type the 3D views draw, and the lowest rank
// each class goes down to. Peaks need a surveyed height.
export const SCENE_CLASSES = Object.freeze({
  peak: Object.freeze({ type: 'peak', rank: 4 }),
  lake: Object.freeze({ type: 'water', rank: 3 }),
  pass: Object.freeze({ type: 'pass', rank: 4 }),
  glacier: Object.freeze({ type: 'glacier', rank: 4 }),
  stream: Object.freeze({ type: 'creek', rank: 3 }),
})

// The skyline and the flight tags weigh a name's distance by its type, so
// peaks come first and a lake, pass or glacier wins only when it is this many
// times nearer than a peak. Creeks are named in the scout alone.
export const SKYLINE_WEIGHT = Object.freeze({ peak: 1, water: 1.6, pass: 1.6, point: 1.6, glacier: 1.8 })
export const onSkyline = (place) => place.type in SKYLINE_WEIGHT

const ORDER = ['peak', 'water', 'pass', 'glacier', 'point', 'creek']

/**
 * The places the 3D views name, as `{ name, type, class, rank, xy, feet?, elev?, extent? }`
 * in priority order: peaks highest first, then lakes, passes, glaciers, the
 * named viewpoints in `points` (`{ name, x, z }`, for places the gazetteer lacks)
 * and creeks, each class best rank first. A creek is placed at the middle of its line.
 */
export function sceneNames(gazetteer = [], points = []) {
  const out = []
  for (const g of gazetteerNames(gazetteer)) {
    const c = SCENE_CLASSES[g.class]
    if (!c || g.rank > c.rank) continue
    if (g.class === 'peak' && g.elev == null) continue
    const mid = g.extent?.[Math.floor(g.extent.length / 2)]
    const place = { name: g.name, type: c.type, class: g.class, rank: g.rank, xy: mid ?? [g.x, g.z] }
    if (g.elev != null) {
      place.elev = g.elev
      place.feet = Math.round(g.elev / 0.3048)
    }
    if (g.extent) place.extent = g.extent
    out.push(place)
  }
  for (const p of points)
    if (!out.some((q) => q.name === p.name))
      out.push({ name: p.name, type: 'point', class: 'locality', rank: 1, xy: [p.x, p.z] })
  const key = (p) => ORDER.indexOf(p.type)
  return out
    .map((p, i) => [p, i])
    .sort(([a, i], [b, j]) => key(a) - key(b) || a.rank - b.rank || (b.elev ?? 0) - (a.elev ?? 0) || i - j)
    .map(([p]) => p)
}

/** A height as the 3D views letter it under a peak's name: "2,493 m". */
export const heightLabel = (metres) => Math.round(metres).toLocaleString('en-US') + ' m'
