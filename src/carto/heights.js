// Low-resolution heights for the flight maps (#291, #292, #293): a max-pooled
// pyramid of the DEM's 40 m base, the terrain awareness classes a flight
// display tints, the chart's stepped height tints and its maximum elevation
// figures. No DOM and no three here, so node tests read the same numbers.
import { west, north } from '../terrain.js'

const POOL = 4
const pyramids = new WeakMap()

// Levels of the base tile, finest first: the 40 m base itself, then cells
// POOL and POOL² times wider holding the highest base cell under them.
export function heightPyramid(grid) {
  if (pyramids.has(grid)) return pyramids.get(grid)
  const base = grid.at(-1)
  const levels = [{ cell: base.step, w: base.w, h: base.h, x: base.x, z: base.z, max: base.heights }]
  for (let n = 0; n < 2; n++) {
    const from = levels.at(-1)
    const w = Math.ceil(from.w / POOL),
      h = Math.ceil(from.h / POOL)
    const max = new Int16Array(w * h).fill(-32768)
    for (let j = 0; j < from.h; j++) {
      const row = Math.floor(j / POOL) * w
      for (let i = 0; i < from.w; i++) {
        const v = from.max[j * from.w + i],
          k = row + Math.floor(i / POOL)
        if (v > max[k]) max[k] = v
      }
    }
    levels.push({ cell: from.cell * POOL, w, h, x: from.x, z: from.z, max })
  }
  pyramids.set(grid, levels)
  return levels
}

// The world box a view covers, rotation included: [left, top, right, bottom].
export function viewBounds(view) {
  const corners = [
    [0, 0],
    [view.w, 0],
    [0, view.h],
    [view.w, view.h],
  ].map(([u, v]) => view.inverse(u, v))
  const xs = corners.map((p) => p[0]),
    zs = corners.map((p) => p[1])
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
}

// The coarsest level that still gives a view about `cells` cells across, and
// the block of it, snapped to `snap` cells so a moving view rebuilds seldom.
export function heightBlock(levels, view, cells = 160, snap = 8) {
  const [l, t, r, b] = viewBounds(view)
  const span = Math.max(r - l, b - t)
  const level = levels.find((lv) => span / lv.cell <= cells) ?? levels.at(-1)
  const { cell, w, h } = level
  const i0 = Math.max(0, Math.floor((l - level.x) / cell / snap) * snap),
    j0 = Math.max(0, Math.floor((t - level.z) / cell / snap) * snap)
  const i1 = Math.min(w, Math.ceil((r - level.x) / cell / snap) * snap),
    j1 = Math.min(h, Math.ceil((b - level.z) / cell / snap) * snap)
  return { level, i0, j0, n: Math.max(0, i1 - i0), m: Math.max(0, j1 - j0) }
}

// Terrain awareness classes, as on aircraft terrain displays: 0 for ground
// more than `caution` metres below the aircraft, 1 within it, 2 at or above.
export const TAWS = Object.freeze({ caution: 150 })
export function tawsClass(height, altitude) {
  return height >= altitude ? 2 : height >= altitude - TAWS.caution ? 1 : 0
}

// Classes for a block's cells, row by row, from the highest ground in each.
export function tawsCells({ level, i0, j0, n, m }, altitude) {
  const out = new Uint8Array(n * m)
  const { max, w } = level
  const red = altitude,
    amber = altitude - TAWS.caution
  for (let j = 0; j < m; j++) {
    const row = (j0 + j) * w + i0
    for (let i = 0; i < n; i++) {
      const v = max[row + i]
      out[j * n + i] = v >= red ? 2 : v >= amber ? 1 : 0
    }
  }
  return out
}

// The highest cell of a block inside a circle of `radius` metres about x, z:
// { x, z, height } at the cell centre, or null.
export function highest({ level, i0, j0, n, m }, x, z, radius) {
  const { max, w, cell } = level
  let best = null
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const v = max[(j0 + j) * w + i0 + i]
      if (best && v <= best.height) continue
      const cx = level.x + (i0 + i + 0.5) * cell,
        cz = level.z + (j0 + j + 0.5) * cell
      if ((cx - x) ** 2 + (cz - z) ** 2 > radius * radius) continue
      best = { x: cx, z: cz, height: v }
    }
  return best
}

// Stepped height tints for the flight chart: the step index of each cell of
// a block, sampled at the cell's corner from the 40 m base (not the maxima,
// which would lift every valley). `limits` are the step floors above the first.
export function stepCells(grid, { level, i0, j0, n, m }, limits) {
  const base = grid.at(-1)
  const stride = level.cell / base.step
  const out = new Uint8Array(n * m)
  for (let j = 0; j < m; j++) {
    const bj = Math.min(base.h - 1, (j0 + j) * stride + (stride >> 1))
    for (let i = 0; i < n; i++) {
      const bi = Math.min(base.w - 1, (i0 + i) * stride + (stride >> 1))
      const v = base.heights[bj * base.w + bi]
      let s = 0
      while (s < limits.length && v >= limits[s]) s++
      out[j * n + i] = s
    }
  }
  return out
}

// Maximum elevation figures (#292): squares of the UTM grid `size` metres on a
// side, and in each the highest DEM cell centre, base and insets, rounded up
// to 100 m. The grid lines are the same as the chart's UTM grid layer.
export const MEF_SIZE = 10000
export const mefOrigin = (size = MEF_SIZE) => [(size - (west % size)) % size, north % size]
const squares = new WeakMap()
export function mefSquare(grid, i, j, size = MEF_SIZE) {
  let memo = squares.get(grid)
  if (!memo) squares.set(grid, (memo = new Map()))
  const key = i + ',' + j + ',' + size
  if (memo.has(key)) return memo.get(key)
  const [ox, oz] = mefOrigin(size)
  const x0 = ox + i * size,
    z0 = oz + j * size
  let top = -Infinity
  for (const t of grid) {
    // Cell centres inside [x0, x0 + size) by [z0, z0 + size).
    const a = Math.max(0, Math.ceil((x0 - t.x) / t.step - 0.5)),
      b = Math.min(t.w, Math.ceil((x0 + size - t.x) / t.step - 0.5))
    const c = Math.max(0, Math.ceil((z0 - t.z) / t.step - 0.5)),
      d = Math.min(t.h, Math.ceil((z0 + size - t.z) / t.step - 0.5))
    for (let jj = c; jj < d; jj++)
      for (let ii = a; ii < b; ii++) {
        const v = t.heights[jj * t.w + ii]
        if (v > top) top = v
      }
  }
  const out = top === -Infinity ? null : { x: x0, z: z0, size, top, mef: Math.ceil(top / 100) * 100 }
  memo.set(key, out)
  return out
}
