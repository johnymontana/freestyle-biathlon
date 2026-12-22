// Shared helpers for the vector base-map layers: water and ice (#280, #281),
// roads, borders and the divides (#282, #283). The pack band a map band draws
// from, features prepared once per pack and band with their bounding boxes,
// culling to the view, a world transform so paths are built from metres
// without a projection call per point, and long lines cut into short chunks
// so a frame strokes only what the view can show. No DOM or three.
import { bandIndex, bordersAt, dividesAt, roadsAt } from './data.js'

// Douglas-Peucker tolerance in metres each map band asks the pack for. The
// park band takes the 100 m lines, the district band the 25 m lines, and the
// valley band and closer the finest (5 m, streams 12 m).
export const TOLERANCE = { park: 100, district: 25, valley: 0, course: 0, detail: 0 }

// The pack tolerance for a view: its band's, or one pixel's worth without a band.
export const tolerance = (view) => TOLERANCE[view.band] ?? view.metresPerPixel

// One cache per pack for every layer and band.
const cache = new WeakMap()
function cached(park, key, make) {
  let byPark = cache.get(park)
  if (!byPark) cache.set(park, (byPark = new Map()))
  if (!byPark.has(key)) byPark.set(key, make())
  return byPark.get(key)
}

// [x0, z0, x1, z1] around every point of the parts.
const extent = (parts) => {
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
// that band to the prepared feature (or null to leave it out). Water and ice
// use this; they fill whole rings, so they cull by feature.
export function prepared(park, layer, band, make = (f) => f) {
  return cached(park, layer + '/' + band, () => {
    const b = bandIndex(park, TOLERANCE[band] ?? 0)
    const out = []
    for (const f of park[layer] ?? []) {
      const g = make(f, b)
      if (!g) continue
      const main = g.parts ?? g.rings
      if (!main?.length) continue
      out.push({ ...g, box: extent(main) })
    }
    return out
  })
}

// Long lines (roads, borders, divides) cull by chunk instead: points per chunk,
// consecutive chunks sharing an end point.
export const CHUNK = 48
const QUERIES = { roads: roadsAt, borders: bordersAt, divides: dividesAt }

export function chunks(part) {
  const out = []
  for (let i = 0; i < part.length - 1; i += CHUNK) {
    const pts = part.slice(i, Math.min(part.length, i + CHUNK + 1))
    const [l, t, r, b] = extent([pts])
    out.push({ pts, l, t, r, b })
  }
  return out
}

// The features of a line layer at the band for `tolerance` metres, each part as chunks.
// `prepare(feature)` may return replacement parts (a trimmed divide, say).
export function vectorsAt(park, name, tolerance, prepare) {
  return cached(park, 'chunks/' + name + '/' + bandIndex(park, tolerance), () =>
    QUERIES[name](park, tolerance).map((f) => {
      const parts = prepare?.(f) ?? f.parts
      return { ...f, parts, chunks: parts.map(chunks) }
    }),
  )
}

// The view's bounds in metres, widened by `margin` CSS pixels; works when rotated.
export function bounds(view, margin = 8) {
  const { w, h, inverse } = view
  const corners = [
    inverse(-margin, -margin),
    inverse(w + margin, -margin),
    inverse(-margin, h + margin),
    inverse(w + margin, h + margin),
  ]
  const xs = corners.map((p) => p[0]),
    zs = corners.map((p) => p[1])
  return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...zs), b: Math.max(...zs) }
}

// The same rectangle as [x0, z0, x1, z1], `pad` CSS pixels larger on every side.
export function viewBox(view, pad = 0) {
  const { l, t, r, b } = bounds(view, pad)
  return [l, t, r, b]
}

export const inBox = (b, x, z) => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]
export const overlaps = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
// overlaps() for { l, t, r, b } boxes, as chunks and bounds() carry.
export const meets = (a, b) => a.l <= b.r && a.r >= b.l && a.t <= b.b && a.b >= b.t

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

// Trace the visible chunks of one part into the current path in screen pixels.
// Neighbouring visible chunks join, so a dash pattern runs on across them.
export function trace(c, xy, part, box) {
  let joined = false,
    any = false
  for (const ch of part) {
    if (!meets(ch, box)) {
      joined = false
      continue
    }
    const { pts } = ch
    for (let i = joined ? 1 : 0; i < pts.length; i++) {
      const [u, v] = xy(pts[i][0], pts[i][1])
      if (i || joined) c.lineTo(u, v)
      else c.moveTo(u, v)
    }
    joined = any = true
  }
  return any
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
