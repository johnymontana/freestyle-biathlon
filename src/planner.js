// Cheapest lines over a course lattice (src/lattice.js). Edges only go forward one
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
  for (const e of edges) start[e[0] + 1]++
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
    edges,
    id: new Int32Array(m), // lattice index of each edge
    to: new Int32Array(m),
    fast: new Float64Array(m),
    safe: new Float64Array(m),
    show: new Float64Array(m),
    dist: new Float64Array(n),
    pred: new Int32Array(n),
  }
  edges.forEach((e, i) => {
    const k = fill[e[0]]++
    g.id[k] = i
    g.to[k] = e[1]
    g.fast[k] = e[2]
    g.safe[k] = e[3]
    g.show[k] = e[4]
  })
  return g
}

// weights is { fast, safe, show } multipliers (absent ones count 0) or (edge) => cost,
// where edge is the lattice's [from, to, fast, safe, show, risk].
const cost = (g, k, w) =>
  typeof w === 'function'
    ? w(g.edges[g.id[k]])
    : (w.fast ?? 0) * g.fast[k] + (w.safe ?? 0) * g.safe[k] + (w.show ?? 0) * g.show[k]

// Cheapest path from any cell to a later one: { cost, cells: [id, ...] }, or null when
// it cannot be reached. Allocates only the result.
export function plan(g, from, to, weights) {
  const { order, first, start, dist, pred } = g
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
      const d = dist[u] + cost(g, k, weights)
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
  const ctg = new Float64Array(g.n).fill(Infinity)
  ctg[to] = 0
  for (let p = first[g.station[to]] - 1; p >= 0; p--) {
    const u = order[p]
    for (let k = start[u]; k < start[u + 1]; k++) {
      const d = cost(g, k, weights) + ctg[g.to[k]]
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
