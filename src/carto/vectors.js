// Banded vector lines from the park pack, cut into short chunks with bounding
// boxes so a frame strokes only what the view can show (#282, #283). Roads,
// borders and divides draw through here every frame on the minimaps, so the
// per-frame work is a box test per chunk and a lineTo per visible point.
import { bandIndex, bordersAt, dividesAt, roadsAt } from './data.js'

const QUERIES = { roads: roadsAt, borders: bordersAt, divides: dividesAt }
// Points per chunk. Consecutive chunks share an end point.
export const CHUNK = 48
const cache = new WeakMap()

function chunks(part) {
  const out = []
  for (let i = 0; i < part.length - 1; i += CHUNK) {
    const pts = part.slice(i, Math.min(part.length, i + CHUNK + 1))
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity
    for (const [x, z] of pts) {
      if (x < l) l = x
      if (x > r) r = x
      if (z < t) t = z
      if (z > b) b = z
    }
    out.push({ pts, l, t, r, b })
  }
  return out
}

// The features of a layer at the band for `tolerance` metres, each part as chunks.
// `prepare(feature)` may return replacement parts (a trimmed divide, say).
export function vectorsAt(park, name, tolerance, prepare) {
  let byPark = cache.get(park)
  if (!byPark) cache.set(park, (byPark = new Map()))
  const key = name + bandIndex(park, tolerance)
  let features = byPark.get(key)
  if (!features) {
    features = QUERIES[name](park, tolerance).map((f) => {
      const parts = prepare?.(f) ?? f.parts
      return { ...f, parts, chunks: parts.map(chunks) }
    })
    byPark.set(key, features)
  }
  return features
}

// The view's bounds in metres, widened by `margin` CSS pixels; works when rotated.
export function bounds(view, margin = 8) {
  const { w, h, inverse } = view
  const corners = [inverse(-margin, -margin), inverse(w + margin, -margin), inverse(-margin, h + margin)]
  corners.push(inverse(w + margin, h + margin))
  const xs = corners.map((p) => p[0]),
    zs = corners.map((p) => p[1])
  return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...zs), b: Math.max(...zs) }
}

export const meets = (a, b) => a.l <= b.r && a.r >= b.l && a.t <= b.b && a.b >= b.t

// Trace the visible chunks of one part into the current path. Neighbouring
// visible chunks join, so a dash pattern runs on across them.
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

// Metres per pixel to a pack tolerance: one pixel's worth of simplification.
export const tolerance = (view) => view.metresPerPixel
