import { PROFILES } from './lattice.js'

// Cheapest lines over a course lattice (src/relate/lattice.js). Edges only go forward one
// station, so one pass in station order gives exact shortest paths, no priority queue.

// Typed adjacency, built once per course. Cells are visited in station order; each
// cell's out-edges sit in one run of the arrays below. dist and pred are the buffers
// plan() reuses.
export function prepare(lattice) {
  const { cells, edges } = lattice
  const n = cells.length
  const stations = lattice.meta.stations
  const station = Int32Array.from(cells, (c) => c.station)
  const order = Int32Array.from(cells, (c) => c.id).sort((a, b) => station[a] - station[b] || a - b)
  const first = new Int32Array(stations + 1) // first[s]: where station s starts in order
  for (const s of station) first[s + 1]++
  for (let s = 0; s < stations; s++) first[s + 1] += first[s]

  const start = new Int32Array(n + 1) // start[u]: where cell u's out-edges start in the arrays
  for (const e of edges) start[e.from + 1]++
  for (let u = 0; u < n; u++) start[u + 1] += start[u]
  const fill = start.slice(0, n)
  const m = edges.length
  const g = {
    n,
    stations,
    station,
    order,
    first,
    start,
    to: new Int32Array(m),
    costs: PROFILES.map(() => new Float64Array(m)), // per profile, in PROFILES order
    dist: new Float64Array(n),
    pred: new Int32Array(n),
  }
  for (const e of edges) {
    const k = fill[e.from]++
    g.to[k] = e.to
    PROFILES.forEach((name, j) => (g.costs[j][k] = e[name]))
  }
  return g
}

// weights is one finite multiplier for each of PROFILES and no other key; returns them in
// PROFILES order.
function profileWeights(weights) {
  for (const name of Object.keys(weights))
    if (!PROFILES.includes(name)) throw new TypeError(`unknown weight ${name}`)
  return PROFILES.map((name) => {
    if (!Number.isFinite(weights[name])) throw new TypeError(`weight ${name} must be a finite number`)
    return weights[name]
  })
}

const cost = (g, k, w) => w.reduce((sum, wj, j) => sum + wj * g.costs[j][k], 0)

// Cheapest path from any cell to a later one: { cost, cells: [id, ...] }, or null when
// it cannot be reached. Allocates only the result.
export function plan(g, from, to, weights) {
  const { order, first, start, dist, pred } = g
  const w = profileWeights(weights)
  const last = g.station[to]
  const begin = g.station[from]
  if (last < begin) return null
  for (let p = first[begin]; p < first[last + 1]; p++) dist[order[p]] = Infinity
  dist[from] = 0
  for (let p = first[begin]; p < first[last]; p++) {
    const u = order[p]
    if (dist[u] === Infinity) continue
    for (let k = start[u]; k < start[u + 1]; k++) {
      const v = g.to[k]
      const d = dist[u] + cost(g, k, w)
      if (d < dist[v]) {
        dist[v] = d
        pred[v] = u
      }
    }
  }
  if (dist[to] === Infinity) return null
  const cells = [to]
  while (cells[cells.length - 1] !== from) cells.push(pred[cells[cells.length - 1]])
  return { cost: dist[to], cells: cells.reverse() }
}

// Cost from every cell to `to`; Infinity where it cannot be reached.
export function costToGo(g, to, weights) {
  const { order, first, start } = g
  const w = profileWeights(weights)
  const ctg = new Float64Array(g.n).fill(Infinity)
  ctg[to] = 0
  for (let p = first[g.station[to]] - 1; p >= 0; p--) {
    const u = order[p]
    for (let k = start[u]; k < start[u + 1]; k++) {
      const d = cost(g, k, w) + ctg[g.to[k]]
      if (d < ctg[u]) ctg[u] = d
    }
  }
  return ctg
}

// A path as one entry per station: lane index, absolute offset x and fork index or -1.
export function line(lattice, cells) {
  const path = cells.map((id) => lattice.cells[id])
  return { lanes: path.map((c) => c.lane), x: path.map((c) => c.x), glade: path.map((c) => c.line) }
}
