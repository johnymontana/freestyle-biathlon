import { local } from '../src/scenery-data.js'
import { clamp } from '../src/terrain.js'

// Convert each complete EPSG:26912 polygon once, before any raster or shore work.
export function localRings(rings) {
  return rings.map((ring) => ring.map(([e, n]) => local(e, n)))
}

// Local metres east and south. Include centres on north and west edges,
// exclude south and east. Pair all rings together so holes stay open.
// Clip only the filled cell ranges, leaving the original segments intact.
export function polygonSpans({ x, z, w, h, step }, rings, fill) {
  const boundary = (offset, size) => clamp(Math.ceil(offset / step - 0.5), 0, size)
  const rows = new Map()
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      // Intersect shared edges north to south regardless of ring winding.
      const a = ring[i - 1],
        b = ring[i]
      const [x0, z0] = a[1] < b[1] ? a : b,
        [x1, z1] = a[1] < b[1] ? b : a
      const end = boundary(z1 - z, h)
      for (let row = boundary(z0 - z, h); row < end; row++) {
        if (!rows.has(row)) rows.set(row, [])
        const south = z + (row + 0.5) * step
        rows.get(row).push(x0 + ((south - z0) * (x1 - x0)) / (z1 - z0))
      }
    }
  }
  for (const [row, cuts] of rows) {
    cuts.sort((a, b) => a - b)
    for (let i = 0; i < cuts.length; i += 2) {
      const start = boundary(cuts[i] - x, w)
      const end = boundary(cuts[i + 1] - x, w)
      if (start < end) fill(row * w + start, row * w + end)
    }
  }
}
