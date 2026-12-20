// Views and route geometry for the flight maps (#291, #292, #293). No DOM.
import { makeView } from './view.js'

const smoothstep = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Metres across the minimap (#291): about 6 km in the hover, 20 km in fast
// cruise, tightening to 1.5 km on the approach to the destination.
export const SPAN = Object.freeze({ hover: 6000, cruise: 20000, approach: 1500, slow: 70, fast: 400 })
export function flightSpan(speed, distance) {
  const cruise = SPAN.hover + (SPAN.cruise - SPAN.hover) * smoothstep(speed, SPAN.slow, SPAN.fast)
  return Math.min(cruise, Math.max(SPAN.approach, distance * 2.6))
}

// North-up or heading-up: 'north', 'heading' or 'auto', which is heading-up
// while flying and north-up when parked.
export const ORIENTATIONS = ['auto', 'heading', 'north']
export const headingUp = (orientation, parked) =>
  orientation === 'heading' || (orientation !== 'north' && !parked)

// A view of `span` metres across the shorter side, centred `ahead` of the
// aircraft by that share of the height along the nose when heading-up.
export function flightView(flight, { w, h, pixelWidth, pixelHeight, span, up = false, ahead = 0 }) {
  const k = Math.min(w, h) / span
  const rotation = up ? flight.heading : 0
  const shift = (ahead * h) / k
  return makeView({
    x: flight.x + shift * Math.sin(rotation),
    z: flight.z - shift * Math.cos(rotation),
    k,
    w,
    h,
    rotation,
    pixelWidth,
    pixelHeight,
  })
}

// Grid bearing in radians, clockwise from grid north (-z), in [0, 2π).
export function bearing(a, b) {
  const t = Math.atan2(b.x - a.x, -(b.z - a.z))
  return t < 0 ? t + 2 * Math.PI : t
}

// Douglas-Peucker on { x, z } points: indices of the turn points.
function simplify(path, tolerance) {
  const keep = new Uint8Array(path.length)
  keep[0] = keep[path.length - 1] = 1
  const stack = [[0, path.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const p = path[a],
      q = path[b]
    const dx = q.x - p.x,
      dz = q.z - p.z,
      len = Math.hypot(dx, dz) || 1
    let far = -1,
      worst = tolerance
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((path[i].x - p.x) * dz - (path[i].z - p.z) * dx) / len
      if (d > worst) {
        worst = d
        far = i
      }
    }
    if (far < 0) continue
    keep[far] = 1
    stack.push([a, far], [far, b])
  }
  return [...keep.keys()].filter((i) => keep[i])
}

// The route's legs between turn points: { from, to, distance, bearing, mid }.
// A leg's distance is measured along the route, so the legs sum to its length;
// its bearing is the grid bearing from one turn point to the next. Legs
// shorter than `shortest` merge into the next.
const legCache = new WeakMap()
export function routeLegs(path, { tolerance = 250, shortest = 1200 } = {}) {
  if (!path || path.length < 2) return []
  if (legCache.has(path)) return legCache.get(path)
  const along = [0]
  for (let i = 1; i < path.length; i++)
    along.push(along[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z))
  let turns = simplify(path, tolerance)
  turns = turns.filter(
    (t, k) => k === 0 || k === turns.length - 1 || along[t] - along[turns[k - 1]] >= shortest,
  )
  if (turns.length > 2 && along.at(-1) - along[turns.at(-2)] < shortest) turns.splice(-2, 1)
  const legs = []
  for (let k = 1; k < turns.length; k++) {
    const a = turns[k - 1],
      b = turns[k]
    const half = (along[a] + along[b]) / 2
    let m = a
    while (m < b && along[m + 1] < half) m++
    legs.push({
      from: path[a],
      to: path[b],
      distance: along[b] - along[a],
      bearing: bearing(path[a], path[b]),
      mid: path[m],
      next: path[Math.min(b, m + 1)],
    })
  }
  legCache.set(path, legs)
  return legs
}

export const routeLength = (path) => routeLegs(path).reduce((s, l) => s + l.distance, 0)

// Shortest distance from a point to the route's points, in metres.
export function offRoute(path, x, z) {
  let best = Infinity
  for (const p of path) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2)
  return Math.sqrt(best)
}

// "4.2 km", "850 m".
export const km = (m) =>
  m >= 9950 ? Math.round(m / 1000) + ' km' : m >= 1000 ? +(m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m'
// "044°".
export const degrees = (radians) =>
  String(Math.round(((((radians * 180) / Math.PI) % 360) + 360) % 360) % 360).padStart(3, '0') + '°'
// "1:05", "0:17".
export const clock = (seconds) => {
  const t = Math.round(seconds)
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
}
