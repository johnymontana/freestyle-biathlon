// Valley-following autopilot routes over the flight ground sampler, never the
// rendered mesh. Local metres east and south, headings clockwise from grid north.

const CELL = 250, // cost grid spacing
  MARGIN = 5000, // room around the leg for detours
  FLOOR_RADIUS = 6, // cells either side searched for the local valley floor
  RELIEF = 150, // metres above the valley floor that double the cost of a metre flown
  CLIMB = 4, // cost of a metre climbed, in metres flown
  BOUND = 4, // a valley route may cost this many times the straight distance
  SPACING = 50, // metres between route points
  REACH = 6, // route points either side whose obstacles set the altitude
  CLEARANCE = 120,
  GRADE = 0.2, // steepest climb or descent between route points
  FINAL = 2000, // final descent toward the hover
  HOVER_OUT = 150,
  HOVER_UP = 30,
  ENTRY = 600 // straight run along the approach line before the hover

const STEPS = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j])).filter(([i, j]) => i || j)

// Hand back control on the site's approach line, facing the pad. Rules 2 moves it in over a
// confined clearing, with the approach fix (#346).
function hoverFor(ground, site) {
  const { x, z, heading } = site
  const { out = HOVER_OUT, up = HOVER_UP } = ground.hover?.(site) ?? {}
  return {
    x: x - out * Math.sin(heading),
    y: ground.height(x, z) + up,
    z: z + out * Math.cos(heading),
    heading,
  }
}

// Minimum over a window of FLOOR_RADIUS cells either side along one axis.
// `step` strides along the axis; `lines` runs of `span` cells start `lineStep` apart.
function minAlong(src, w, h, step, span, lines, lineStep) {
  const out = new Float64Array(w * h)
  for (let line = 0; line < lines; line++) {
    for (let i = 0; i < span; i++) {
      let low = Infinity
      for (let k = Math.max(0, i - FLOOR_RADIUS); k <= Math.min(span - 1, i + FLOOR_RADIUS); k++)
        low = Math.min(low, src[line * lineStep + k * step])
      out[line * lineStep + i * step] = low
    }
  }
  return out
}

// Minimum over a (2r + 1)² window, one axis at a time.
function valleyFloor(heights, w, h) {
  return minAlong(minAlong(heights, w, h, 1, w, h, w), w, h, w, h, w, 1)
}

// Ground heights at the centres of a CELL grid covering [x0, x0 + w*CELL) by [z0, z0 + h*CELL).
function sampleGrid(ground, x0, z0, w, h) {
  const heights = new Float64Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      heights[j * w + i] = ground.height(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)
  return heights
}

// Binary min-heap of cells keyed on f.
function minHeap() {
  const heap = []
  return {
    get size() {
      return heap.length
    },
    push(f, n) {
      let k = heap.push([f, n]) - 1
      while (k > 0) {
        const up = (k - 1) >> 1
        if (heap[up][0] <= f) break
        ;[heap[k], heap[up]] = [heap[up], heap[k]]
        k = up
      }
    },
    pop() {
      const top = heap[0],
        last = heap.pop()
      if (heap.length) {
        heap[0] = last
        for (let k = 0; ;) {
          const l = 2 * k + 1,
            r = l + 1
          let m = k
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r
          if (m === k) break
          ;[heap[k], heap[m]] = [heap[m], heap[k]]
          k = m
        }
      }
      return top[1]
    },
  }
}

// A* over a coarse grid that prefers low ground. Returns cell centres from
// start to goal, or null when every route costs more than the bound.
function search(ground, start, goal) {
  const x0 = Math.min(start.x, goal.x) - MARGIN,
    z0 = Math.min(start.z, goal.z) - MARGIN
  const w = Math.ceil((Math.max(start.x, goal.x) + MARGIN - x0) / CELL),
    h = Math.ceil((Math.max(start.z, goal.z) + MARGIN - z0) / CELL)
  const heights = sampleGrid(ground, x0, z0, w, h)
  const floor = valleyFloor(heights, w, h)
  const cell = (p) => Math.floor((p.z - z0) / CELL) * w + Math.floor((p.x - x0) / CELL)
  const from = cell(start),
    to = cell(goal)
  const gx = to % w,
    gz = Math.floor(to / w)
  const limit = BOUND * Math.hypot(goal.x - start.x, goal.z - start.z) + 2 * CELL
  const cost = new Float64Array(w * h).fill(Infinity),
    parent = new Int32Array(w * h).fill(-1),
    closed = new Uint8Array(w * h)
  const heap = minHeap()
  cost[from] = 0
  heap.push(0, from)
  while (heap.size) {
    const n = heap.pop()
    if (closed[n]) continue
    if (n === to) {
      const path = []
      for (let k = n; k !== -1; k = parent[k])
        path.push({ x: x0 + ((k % w) + 0.5) * CELL, z: z0 + (Math.floor(k / w) + 0.5) * CELL })
      return path.reverse()
    }
    closed[n] = 1
    const i = n % w,
      j = Math.floor(n / w)
    for (const [di, dj] of STEPS) {
      const a = i + di,
        b = j + dj
      if (a < 0 || b < 0 || a >= w || b >= h) continue
      const m = b * w + a
      if (closed[m]) continue
      const g =
        cost[n] +
        CELL * Math.hypot(di, dj) * (1 + (heights[m] - floor[m]) / RELIEF) +
        CLIMB * Math.max(0, heights[m] - heights[n])
      const f = g + CELL * Math.hypot(a - gx, b - gz)
      if (g >= cost[m] || f > limit) continue
      cost[m] = g
      parent[m] = n
      heap.push(f, m)
    }
  }
  return null
}

// Cut corners while keeping both ends.
function smooth(path) {
  for (let pass = 0; pass < 3; pass++) {
    const next = [path[0]]
    for (let k = 0; k < path.length - 1; k++) {
      const a = path[k],
        b = path[k + 1]
      if (k > 0) next.push({ x: 0.75 * a.x + 0.25 * b.x, z: 0.75 * a.z + 0.25 * b.z })
      if (k < path.length - 2) next.push({ x: 0.25 * a.x + 0.75 * b.x, z: 0.25 * a.z + 0.75 * b.z })
    }
    next.push(path.at(-1))
    path = next
  }
  return path
}

function resample(path) {
  const points = [path[0]]
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1],
      b = path[k]
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / SPACING))
    for (let s = 1; s <= n; s++)
      points.push({ x: a.x + ((b.x - a.x) * s) / n, z: a.z + ((b.z - a.z) * s) / n })
  }
  return points
}

// Clear every obstacle nearby by the floor, climb ahead of rising ground
// within the grade, then descend to the hover over the final stretch.
function profile(ground, path, hover) {
  const points = resample(path)
  const n = points.length
  const top = points.map(({ x, z }) => ground.obstacle(x, z))
  const y = top.map((_, k) => {
    let high = -Infinity
    for (let m = Math.max(0, k - REACH); m <= Math.min(n - 1, k + REACH); m++) high = Math.max(high, top[m])
    return high + CLEARANCE
  })
  const run = (k) => Math.hypot(points[k].x - points[k - 1].x, points[k].z - points[k - 1].z)
  for (let k = n - 2; k >= 0; k--) y[k] = Math.max(y[k], y[k + 1] - GRADE * run(k + 1))
  for (let k = 1; k < n; k++) y[k] = Math.max(y[k], y[k - 1] - GRADE * run(k))
  let left = 0,
    descent = n - 1
  while (descent > 0 && left + run(descent) <= FINAL) left += run(descent--)
  const high = y[descent]
  for (let k = n - 1, s = 0; k > descent; s += run(k--)) {
    y[k] = Math.max(hover.y + ((high - hover.y) * s) / left, top[k] + HOVER_UP)
  }
  y[n - 1] = hover.y
  return points.map(({ x, z }, k) => ({ x, y: y[k], z }))
}

// Plan from any position to the hover short of a drop's ring. The first point
// sits above `from` at cruise height. Falls back to a straight climb profile
// when no valley route stays within the cost bound.
export function planRoute(ground, from, site) {
  const hover = hoverFor(ground, site)
  const entry = {
    x: hover.x - ENTRY * Math.sin(site.heading),
    z: hover.z + ENTRY * Math.cos(site.heading),
  }
  const cells = search(ground, from, entry)
  const path = cells ? smooth([from, ...cells.slice(1, -1), entry]) : [from, entry]
  const points = profile(ground, [...path, hover], hover)
  const along = [0]
  for (let k = 1; k < points.length; k++)
    along.push(along[k - 1] + Math.hypot(points[k].x - points[k - 1].x, points[k].z - points[k - 1].z))
  return { points, hover, along }
}
