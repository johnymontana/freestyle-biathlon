// Rounds the cell steps of a class map as it is painted (#295, #298). The classes stay as they
// were sampled: each class's share is averaged over its near cells and read between them, so an
// edge follows the same cells with its corners taken off, about half a cell either way.

// The mean of each `radius` cells about a cell, `passes` times over, in a w by h grid.
export function soften(a, w, h, radius, passes = 1) {
  const n = 2 * radius + 1
  let from = a,
    to = new Float32Array(a.length)
  const line = (o, step, count) => {
    let sum = 0
    const at = (i) => from[o + Math.max(0, Math.min(count - 1, i)) * step]
    for (let i = -radius; i <= radius; i++) sum += at(i)
    for (let i = 0; i < count; i++) {
      to[o + i * step] = sum / n
      sum += at(i + radius + 1) - at(i - radius)
    }
  }
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < h; j++) line(j * w, 1, w)
    ;[from, to] = [to, p ? from : new Float32Array(a.length)]
    for (let i = 0; i < w; i++) line(i, w, h)
    ;[from, to] = [to, from]
  }
  return from
}

// A class map read on cells `finer` times smaller, between the old cells' centres: w by h old
// cells inside `pad` cells of apron come back as w * finer by h * finer.
export function refine(a, w, h, pad, finer) {
  const W = w * finer,
    m = w + 2 * pad
  const out = new Float32Array(W * h * finer),
    row = new Float32Array(m)
  for (let j = 0, o = 0; j < h * finer; j++) {
    const v = (j + 0.5) / finer - 0.5 + pad,
      j0 = Math.floor(v),
      g = v - j0,
      top = j0 * m
    for (let i = 0; i < m; i++) row[i] = a[top + i] * (1 - g) + a[top + m + i] * g
    for (let i = 0; i < W; i++, o++) {
      const u = (i + 0.5) / finer - 0.5 + pad,
        i0 = Math.floor(u),
        f = u - i0
      out[o] = row[i0] * (1 - f) + row[i0 + 1] * f
    }
  }
  return out
}
