// Raster ink for the relief tiles (#278, #279): antialiased strokes and dots
// stamped into coverage buffers, and a hash seeded by world position so marks
// that cross a tile edge land the same way in both tiles and never shimmer
// when the map pans. No colours here: callers turn coverage into ink.

// A float in [0, 1) from two integers and a salt.
export function hash(i, j, salt = 0) {
  let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b9)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Stamps a segment from (ax, ay) to (bx, by), in pixels of a w by h buffer
// whose pixel u covers [u, u + 1), at `width` pixels and peak `value`. Each
// pixel keeps the larger of its coverage and the stamp's, so overlapping
// stamps of one stroke do not darken their joins.
export function stamp(cov, w, h, ax, ay, bx, by, width, value = 1) {
  const half = Math.max(width, 1) / 2,
    weak = Math.min(width, 1) * value,
    r = half + 0.5
  const u0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)),
    u1 = Math.min(w - 1, Math.floor(Math.max(ax, bx) + r)),
    v0 = Math.max(0, Math.floor(Math.min(ay, by) - r)),
    v1 = Math.min(h - 1, Math.floor(Math.max(ay, by) + r))
  if (u0 > u1 || v0 > v1) return
  const dx = bx - ax,
    dy = by - ay,
    len2 = dx * dx + dy * dy
  for (let v = v0; v <= v1; v++) {
    const py = v + 0.5 - ay
    for (let u = u0; u <= u1; u++) {
      const px = u + 0.5 - ax
      let t = len2 ? (px * dx + py * dy) / len2 : 0
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const ex = px - t * dx,
        ey = py - t * dy
      const c = r - Math.sqrt(ex * ex + ey * ey)
      if (c <= 0) continue
      const k = v * w + u,
        a = (c > 1 ? 1 : c) * weak
      if (a > cov[k]) cov[k] = a
    }
  }
}

// Even-odd scanline fill of polygon rings, in pixel coordinates of a w by h
// buffer, at pixel centres. Sets `value` where inside.
export function fillRings(out, w, h, rings, value = 1) {
  for (let v = 0; v < h; v++) {
    const y = v + 0.5,
      xs = []
    for (const r of rings)
      for (let q = 1; q < r.length; q++) {
        const a = r[q - 1],
          b = r[q]
        if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
      }
    if (!xs.length) continue
    xs.sort((a, b) => a - b)
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const u0 = Math.max(0, Math.ceil(xs[q] - 0.5)),
        u1 = Math.min(w - 1, Math.floor(xs[q + 1] - 0.5))
      for (let u = u0; u <= u1; u++) out[v * w + u] = value
    }
  }
}

export const smoothstep = (a, b, x) => {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a)
  return t * t * (3 - 2 * t)
}
