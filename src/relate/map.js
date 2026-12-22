// A rider's own piste (#50). Only the grid dimensions live here after seeding.
// Each rider's prices and routes belong to the graph on its mind handle.
import { STEP } from '../terrain.js'
import { cellId, LANES, CENTRE_LANE, GLADE_LANES } from './lattice.js'
import { branch } from '../speed.js'
import { THINK } from './think.js'
import { conditions } from './statements/shortcut.js'
import { batches } from './execute.js'
import { isOpen } from './seed.js'
import * as catalog from './statements/map.js'

export function mapGrid(lattice, { skill }) {
  return {
    last: lattice.meta.stations - 1,
    stride: skill > 0.75 ? 1 : 2,
    lanes: skill > 0.75 ? LANES.map((_, i) => i) : skill < 0.4 ? [0, 2, 4, 6] : [0, 2, 4, 6, 8],
  }
}

// A skier can move across the narrow strip before losing balance (#151).
// Share only actual spots on that strip. Scenic and air lines stay private.
export function corridor(g) {
  const start = LANES.length + g.i * GLADE_LANES.length
  return GLADE_LANES.flatMap((x, i) => (Math.abs(x) <= branch.shortcut.narrow ? [start + i] : []))
}

// Load and trial the same cells, including on the coarser maps.
export function forkWindow(fork, side) {
  return {
    lanes: corridor(fork),
    first: Math.ceil(fork.enter / STEP),
    last: Math.floor(fork.exit / STEP),
    d: fork.enter,
    x: LANES[side],
    threshold: THINK.hazard,
  }
}

export const shortcutLane = (i) => LANES.length + i * GLADE_LANES.length + GLADE_LANES.indexOf(0)

// The last mapped station before the fork and the first after the merge.
export function forkSpan(fork, stride) {
  return {
    gate: (Math.ceil(fork.enter / STEP / stride) - 1) * stride,
    end: Math.ceil(fork.exit / STEP / stride) * stride,
    side: CENTRE_LANE + fork.side * 2,
  }
}

export const nearest = ({ lanes }, lane) =>
  lanes.reduce((a, b) => (Math.abs(a - lane) <= Math.abs(b - lane) ? a : b))
const effect = { ice: 1, well: 2, powder: 0.3, goodLine: -0.3 }

// Project snow onto the destination of the coarse step that crosses it.
// Group kinds per cell so the query only visits each incoming edge once.
function prices(grid, beliefs) {
  const byId = new Map()
  for (const { station, lane, kind, conf } of beliefs) {
    if (lane >= LANES.length || !Object.hasOwn(effect, kind)) continue
    const st = Math.min(grid.last, Math.ceil(station / grid.stride) * grid.stride)
    const id = cellId(st, nearest(grid, lane))
    if (!byId.has(id)) byId.set(id, { id, factors: {} })
    const f = byId.get(id).factors
    const price = 1 + effect[kind] * conf
    f[kind] = (effect[kind] > 0 ? Math.max : Math.min)(f[kind] ?? 1, price)
  }
  return byId
}

// Same weights as policy.chooseLeg. A coarse glide is two real glides in
// the same direction, so changing lanes never crosses an unreachable gap.
export function mapSteps(lattice, persona, beliefs = [], restored = []) {
  const grid = mapGrid(lattice, persona)
  const { lanes, stride, last } = grid
  const { risk, flair } = persona
  const fast = risk * risk + 0.2
  const safe = (1 - risk) * (1 - risk)
  const show = flair * flair
  // Index by source and lateral move (-1, 0, 1). Piste ids precede fork ids.
  const costs = new Float64Array((last + 1) * LANES.length * 3)
  const index = (from, to) => from * 3 + to - from - LANES.length + 1
  for (const e of lattice.edges)
    if (e.from < (last + 1) * LANES.length && e.to < (last + 1) * LANES.length)
      costs[index(e.from, e.to)] = (e.fast * fast + e.safe * safe + e.show * show) / (fast + safe + show)
  const quoted = prices(grid, beliefs)
  // A restore replaces only the known factors of its cells. Use the same
  // multiplication order as map.reprice when quoting their incoming edges.
  for (const [id, update] of prices(grid, restored)) {
    const merged = { ...quoted.get(id)?.factors, ...update.factors }
    const factors = {}
    for (const k in effect) if (Object.hasOwn(merged, k)) factors[k] = merged[k]
    quoted.set(id, { factors })
  }
  const cells = []
  const edges = []
  for (let station = 0; ; station = Math.min(station + stride, last)) {
    for (const lane of lanes) {
      const id = cellId(station, lane)
      const factors = quoted.get(id)?.factors
      const to = cells.length
      cells.push({ id, station, lane, ...factors })
      if (!station) continue
      const span = station % stride || stride
      for (const delta of [-1, 0, 1]) {
        const previous = lane - delta * span
        if (!lanes.includes(previous)) continue
        // Cells are ordered by station then lane. Walk back a row and
        // undo the lateral move in the coarse grid.
        const from = to - lanes.length - delta
        const mid = cellId(station - 1, lane - delta)
        const cost = costs[index(mid, id)] + (span === 2 ? costs[index(cells[from].id, mid)] : 0)
        const price = factors ? Object.values(factors).reduce((v, f) => v * f, cost) : cost
        // Until the first observation the quoted price is the base price.
        // Avoid a second property on every unmodified edge of every mind.
        edges.push([from, to, factors ? cost : null, price])
      }
    }
    if (station === last) break
  }
  const steps = [[catalog.cellId], ...batches(catalog.loadCells, 'cells', cells, 1000)]
  // A coarse map fits the 5 MiB target when commit can reuse the
  // smaller parameter buffers. Experts use larger batches at loading time.
  const batch = stride === 2 ? 400 : 1500
  for (const [statement, params] of batches(catalog.loadEdges, 'edges', edges, batch)) {
    const start = Math.min(...params.edges.map((e) => e[0]))
    params.ids = cells.slice(start, params.edges.at(-1)[1] + 1).map((c) => c.id)
    for (const e of params.edges) {
      e[0] -= start
      e[1] -= start
    }
    steps.push([statement, params])
  }
  let warmed = false
  for (const fork of lattice.glades) {
    if (fork.type !== 'shortcut') continue
    const { gate, end, side } = forkSpan(fork, stride)
    const entry = cellId(gate, side)
    const to = cellId(end, CENTRE_LANE)
    steps.push([catalog.loadCut, { entry, to }])
    // Prepare both reads before the race timeout applies. No price is
    // staged here, so the route read cannot choose a shortcut at load time.
    if (!warmed) {
      warmed = true
      steps.push([conditions, { run: lattice.meta.run, ...forkWindow(fork, side) }])
      steps.push([catalog.trialRoute, { from: entry, to }])
    }
  }
  return steps
}

// Existing handles (tools and tests) can also add the map to a seeded mind.
export async function buildMap(engine, mind, lattice, persona) {
  if (!isOpen(mind)) return null
  const added = await engine.transaction(mind.handle, async (tx) => {
    for (const [statement, params] of mapSteps(lattice, persona))
      if ((await tx.call(statement, params)) === null) return null
    return true
  })
  if (added) mind.map = mapGrid(lattice, persona)
  return added
}

// Restore these costs alongside saved belief heads in one loading transaction.
export function repriceSteps(grid, beliefs) {
  const changes = [...prices(grid, beliefs).values()]
  return changes.length ? [[catalog.changeCost, { changes }]] : []
}

export async function repriceMany(engine, mind, beliefs) {
  if (!isOpen(mind) || !mind.map) return null
  const [step] = repriceSteps(mind.map, beliefs)
  if (!step) return true
  return (await engine.call(mind.handle, ...step)) && true
}

export const reprice = (engine, mind, spot, kind, conf) =>
  repriceMany(engine, mind, [{ ...spot, kind, conf }])

// Both endpoints use the rider's lane, allowing a diversion and a return.
// Round outwards to cover the full 200 m. At an odd station a rider on
// the coarse grid includes 10 m extra at either end, up to the true finish.
export async function replan(
  engine,
  mind,
  fromStation,
  toStation = fromStation + 200 / STEP,
  lane = CENTRE_LANE,
) {
  if (!isOpen(mind) || !mind.map) return null
  const { stride, last } = mind.map
  if (fromStation >= last || toStation <= fromStation) return null
  const first = Math.floor(fromStation / stride) * stride
  const end = Math.min(last, Math.ceil(toStation / stride) * stride)
  const l = nearest(mind.map, lane)
  const rows = await engine.call(mind.handle, catalog.shortest, {
    from: cellId(first, l),
    to: cellId(end, l),
  })
  return rows?.[0]?.lanes.map((lane, i) => ({ st: Math.min(last, first + i * stride), lane })) ?? null
}
