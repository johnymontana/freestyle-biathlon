// Map lettering (#285): fonts from the type classes, letters set along a path,
// boxes for the label engine and halo drawing. No colour literals here.
import { labels } from './style.js'

export const font = (t, size = t.size, weight = t.weight) =>
  (t.style === 'italic' ? 'italic ' : '') + weight + ' ' + size + 'px ' + t.family

// Two rounds of corner cutting turn a polyline into a gentle curve.
export function smooth(path, rounds = 2) {
  for (let r = 0; r < rounds && path.length > 2; r++) {
    const out = [path[0]]
    for (let i = 0; i < path.length - 1; i++) {
      const [a, b] = path[i],
        [c, d] = path[i + 1]
      out.push([0.75 * a + 0.25 * c, 0.75 * b + 0.25 * d], [0.25 * a + 0.75 * c, 0.25 * b + 0.75 * d])
    }
    out.push(path.at(-1))
    path = out
  }
  return path
}

export const pathLength = (path) =>
  path.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0)

// Centres and angles for letters of the given advance widths, the run centred
// at `at` pixels along the path. A path drawn right to left is reversed so the
// letters read left to right. Null when the run does not fit.
export function along(path, widths, at = pathLength(path) / 2) {
  if (path.at(-1)[0] < path[0][0]) {
    at = pathLength(path) - at
    path = path.slice().reverse()
  }
  const total = widths.reduce((a, b) => a + b, 0)
  let s = at - total / 2,
    i = 0,
    start = 0
  if (s < 0 || s + total > pathLength(path) + 1e-9) return null
  return widths.map((w) => {
    const mid = s + w / 2
    s += w
    for (;;) {
      const [a, b] = path[i],
        [c, d] = path[i + 1]
      const len = Math.hypot(c - a, d - b)
      if (mid <= start + len || i === path.length - 2) {
        const t = len ? (mid - start) / len : 0
        return { x: a + (c - a) * t, y: b + (d - b) * t, a: Math.atan2(d - b, c - a) }
      }
      start += len
      i++
    }
  })
}

// A box { l, t, r, b } of half size `rx` by `ry` around a point.
export const box = (x, y, rx, ry = rx) => ({ l: x - rx, t: y - ry, r: x + rx, b: y + ry })

// Draw runs { t, x, y, a, f, k }: text, centre, angle, font and colour. All
// halos first, then all letters, so no halo covers a letter.
export function paint(c, runs, between) {
  const { halo } = labels
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.lineWidth = halo.width
  c.strokeStyle = halo.colour
  for (const fill of [false, true]) {
    c.globalAlpha = fill ? 1 : halo.alpha
    if (fill) between?.()
    for (const r of runs) {
      c.font = r.f
      c.save()
      c.translate(r.x, r.y)
      if (r.a) c.rotate(r.a)
      if (fill) {
        c.fillStyle = r.k
        c.fillText(r.t, 0, 0)
      } else c.strokeText(r.t, 0, 0)
      c.restore()
    }
  }
}
