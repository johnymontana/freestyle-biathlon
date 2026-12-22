// A map view: centre (x, z in local metres, east +x, south +z), scale k in
// CSS pixels per metre, rotation, CSS size w by h and backing pixel size.
// Rotation is the grid bearing, in radians clockwise from north, that points up
// on screen: 0 is north-up, a skier's heading gives track-up.
import { band } from './style.js'

export function makeView({ x, z, k, w, h, rotation = 0, pixelWidth = w, pixelHeight = h }) {
  const cos = Math.cos(rotation),
    sin = Math.sin(rotation)
  // North-up keeps the exact arithmetic the maps have always used.
  const xy = rotation
    ? (a, b) => {
        const u = (a - x) * k,
          v = (b - z) * k
        return [u * cos + v * sin + w / 2, v * cos - u * sin + h / 2]
      }
    : (a, b) => [(a - x) * k + w / 2, (b - z) * k + h / 2]
  const inverse = rotation
    ? (u, v) => {
        const p = u - w / 2,
          q = v - h / 2
        return [x + (p * cos - q * sin) / k, z + (p * sin + q * cos) / k]
      }
    : (u, v) => [x + (u - w / 2) / k, z + (v - h / 2) / k]
  return {
    x,
    z,
    k,
    w,
    h,
    rotation,
    pixelWidth,
    pixelHeight,
    metresPerPixel: 1 / k,
    band: band(1 / k).name,
    xy,
    inverse,
    // Screen-space angle of a grid bearing, for arrows and headings.
    angle: (bearing) => bearing - rotation,
    inside: (u, v) => u >= 0 && v >= 0 && u <= w && v <= h,
  }
}

// A view turned to `rotation` whose centre lies `up` metres from (x, z)
// towards the top of the screen: the track-up ski minimap and the heading-up
// flight maps keep the skier or the aircraft below the centre this way.
export const viewAhead = ({ x, z, rotation = 0, up = 0, ...rest }) =>
  makeView({ x: x + Math.sin(rotation) * up, z: z - Math.cos(rotation) * up, rotation, ...rest })

// Centre and scale that fit a course's points into w by h with a margin.
export function fit(course, w, h) {
  const xs = course.pts.map((p) => p.x),
    zs = course.pts.map((p) => p.z)
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...zs),
    b = Math.max(...zs)
  return { x: (l + r) / 2, z: (t + b) / 2, k: 0.7 * Math.min(w / (r - l), h / (b - t)) }
}

// fit() for a course on a map with furniture: the largest view, no closer than fit()'s and
// moved least from it, that keeps the start and finish with their labels and the whole line
// clear of `rects`, open rectangles { left, top, right, bottom }. fit()'s own view stays when
// it is already clear, and when nothing is.
export function clearFit(course, w, h, rects) {
  const base = fit(course, w, h)
  const pts = course.pts.filter((_, i) => i % 12 === 0).concat(course.pts.at(-1))
  const ends = [course.pts[0], course.pts.at(-1)]
  const covered = (l, t, r, b) =>
    rects.some(
      (q) =>
        l < (q.right ?? Infinity) &&
        r > (q.left ?? -Infinity) &&
        t < (q.bottom ?? Infinity) &&
        b > (q.top ?? -Infinity),
    )
  // An end's symbol with its label over it, and the line, at (u, v).
  const end = (u, v) => [u - 25, v - 25, u + 25, v + 12]
  const on = (l, t, r, b) => l >= 0 && t >= 0 && r <= w && b <= h
  const clear = (k, dx, dy) => {
    const at = (p) => [(p.x - base.x) * k + w / 2 + dx, (p.z - base.z) * k + h / 2 + dy]
    for (const p of ends) {
      const q = end(...at(p))
      if (!on(...q) || covered(...q)) return false
    }
    return pts.every((p) => {
      const [u, v] = at(p)
      return on(u - 8, v - 8, u + 8, v + 8) && !covered(u - 8, v - 8, u + 8, v + 8)
    })
  }
  if (clear(base.k, 0, 0)) return base
  const shifts = []
  for (let dx = -w / 2; dx <= w / 2; dx += 6)
    for (let dy = -h / 2; dy <= h / 2; dy += 6) shifts.push([dx, dy, Math.hypot(dx, dy)])
  shifts.sort((a, b) => a[2] - b[2])
  for (let f = 1; f > 0.45; f *= 0.94) {
    const k = base.k * f
    const s = shifts.find(([dx, dy]) => clear(k, dx, dy))
    if (s) return { x: base.x - s[0] / k, z: base.z - s[1] / k, k }
  }
  return base
}
