// Shared helpers for the vector base-map layers (water, ice): the pack band a
// map band draws from, features prepared once per pack and band with their
// bounding boxes, culling to the view, and a world transform so paths are
// built from metres without a projection call per point. No DOM or three.
import { bandIndex } from './data.js'

// Douglas-Peucker tolerance in metres each map band asks the pack for. The
// park band takes the 100 m lines, the district band the 25 m lines, and the
// valley band and closer the finest (5 m, streams 12 m).
export const TOLERANCE = { park: 100, district: 25, valley: 0, course: 0, detail: 0 }

const cache = new WeakMap()

const bounds = (parts) => {
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity
  for (const part of parts)
    for (const [x, z] of part) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (z < z0) z0 = z
      if (z > z1) z1 = z
    }
  return [x0, z0, x1, z1]
}

// Features of a pack layer at a map band, each with `box` around its first
// geometry key, made once per pack and band. `make` maps a pack feature at
// that band to the prepared feature (or null to leave it out).
export function prepared(park, layer, band, make = (f) => f) {
  let byPark = cache.get(park)
  if (!byPark) cache.set(park, (byPark = new Map()))
  const key = layer + '/' + band
  if (!byPark.has(key)) {
    const b = bandIndex(park, TOLERANCE[band] ?? 0)
    const out = []
    for (const f of park[layer] ?? []) {
      const g = make(f, b)
      if (!g) continue
      const main = g.parts ?? g.rings
      if (!main?.length) continue
      out.push({ ...g, box: bounds(main) })
    }
    byPark.set(key, out)
  }
  return byPark.get(key)
}

// The world rectangle a view shows, `pad` CSS pixels larger on every side.
export function viewBox(view, pad = 0) {
  const corners = [
    [-pad, -pad],
    [view.w + pad, -pad],
    [-pad, view.h + pad],
    [view.w + pad, view.h + pad],
  ].map(([u, v]) => view.inverse(u, v))
  const xs = corners.map((p) => p[0]),
    zs = corners.map((p) => p[1])
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
}

export const inBox = (b, x, z) => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]
export const overlaps = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]

// Sets the context to draw in metres: x east, z south. Line widths and dashes
// are then in metres too, so callers divide pixel sizes by view.k.
export function toWorld(c, view) {
  c.translate(view.w / 2, view.h / 2)
  if (view.rotation) c.rotate(-view.rotation)
  c.scale(view.k, view.k)
  c.translate(-view.x, -view.z)
}

// Adds closed rings or open lines to the current path.
export function addRings(c, rings, close = true) {
  for (const ring of rings) {
    c.moveTo(ring[0][0], ring[0][1])
    for (let i = 1; i < ring.length; i++) c.lineTo(ring[i][0], ring[i][1])
    if (close) c.closePath()
  }
}

// Even-odd point in polygon over all rings.
export function inRings(rings, x, z) {
  let inside = false
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, zi] = ring[i],
        [xj, zj] = ring[j]
      if (zi > z !== zj > z && x < xi + ((z - zi) * (xj - xi)) / (zj - zi)) inside = !inside
    }
  return inside
}
