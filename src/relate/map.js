// A rider's own piste (#50). Only the grid dimensions live here after seeding.
// Each rider's prices and routes belong to the graph on its mind handle.
import { hypot, square } from '../portable-math.js'
import { clamp, STEP } from '../terrain.js'
import { cellId, LANES, CENTRE_LANE, GLADE_LANES, PISTE, round } from './lattice.js'
import { branch, branchLength, branchSpeed, lineSpeed, steadySpeed } from '../speed.js'
import { THINK } from './think.js'
import { conditions } from './statements/shortcut.js'
import { loadFork } from './statements/holds.js'
import { batches } from './execute.js'
import { isOpen } from './seed.js'
import { nearest, prices } from './pricing.js'
import * as catalog from './statements/map.js'

export { nearest, reprice, repriceMany } from './pricing.js'

// The headless comparison keeps the graph and its calls, but withholds all
// scouting and subsequent belief prices from the piste route.
export const BLIND_MAP = 'blind'

export function mapGrid(lattice, { skill }, mode) {
  return {
    ...(mode === BLIND_MAP && { blind: true }),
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
    // Neutral coefficients for a diagnostic read outside a trial.
    unit: 0,
    loss: 0,
    traffic: 0,
    recovery: 0,
    weave: 0,
    base: 0,
  }
}

export const shortcutLane = (i) => LANES.length + i * GLADE_LANES.length + GLADE_LANES.indexOf(0)

// Only the grade and the signed branch type are public. Even the lattice's
// fast cost assumes the rider knows how much powder lies on each glide.
export function shortcuts(lattice) {
  const out = new Map()
  for (const g of lattice.glades) {
    if (g.type !== 'shortcut') continue
    const lane = shortcutLane(g.i)
    let time = 0
    let count = 0
    const last = Math.floor(g.exit / STEP)
    for (const c of lattice.cells) {
      if (c.lane !== lane || c.station >= last) continue
      time += (STEP * branchLength(g.type)) / branchSpeed(c.grade, g.type)
      count++
    }
    if (count) out.set(g.i, { ...g, lane, lanes: corridor(g), step: time / count })
  }
  return out
}

// The last mapped station before the fork and the first after the merge.
export function forkSpan(fork, stride) {
  return {
    gate: (Math.ceil(fork.enter / STEP / stride) - 1) * stride,
    end: Math.ceil(fork.exit / STEP / stride) * stride,
    side: CENTRE_LANE + fork.side * 2,
  }
}

// Both crossings and each interior station pay a share of the dry time.
export function crossing(fork, stride) {
  const span = forkSpan(fork, stride)
  const window = forkWindow(fork, span.side)
  const base = (span.end - span.gate) * fork.step
  const stations = window.last - window.first + 1
  return { ...span, ...window, base, unit: base / (stations + 2) }
}

// Quote the public piste from station geometry. Use the same groomed line
// as makeCourse and the same weights as policy.chooseLeg. Before scouting,
// the safe and fast prices coincide and only marked gates earn a discount.
function pistePrices({ meta, cells, features }, { risk, flair }) {
  const course = { run: meta.run, seed: meta.run - 1 }
  const show = flair * flair
  const gateDiscount = (0.45 * show) / (square(risk) + 0.2 + square(1 - risk) + show)
  const gates = new Set()
  for (const f of features) {
    if (f.kind !== 'gate' || f.line !== PISTE) continue
    const station = Math.round(f.d / STEP)
    for (const [lane, x] of LANES.entries())
      if (Math.abs(f.x - x) <= f.width) gates.add(cellId(station, lane))
  }
  // All approaches start at the same grade and reach the same line speed.
  // A metre across costs the same as in the lattice.
  const speeds = new Float64Array(meta.stations * LANES.length)
  return (from, to) => {
    const a = cells[from]
    const b = cells[to]
    const v = (speeds[to] ||= clamp(steadySpeed(a.grade) + lineSpeed(course, b.d, b.x), 8, 40))
    const distance = hypot(b.wx - a.wx, b.wz - a.wz)
    const time = distance / v + (0.12 * Math.abs(b.x - a.x)) / 2.5
    return round(gates.has(to) ? time * (1 - gateDiscount) : time, 3)
  }
}

// The mapped cell a rider takes off from to enter `fork` through a door (doorsOf in ./entrance.js).
const doorCell = ({ takeoff }, side, stride) => cellId(Math.floor(takeoff / STEP / stride) * stride, side)

// The facts of a trial (./trial.js) of `fork`, one of shortcuts(), through its door. at: { d, lateral },
// where the rider is when it asks for the first fork of the course. For a later one it starts at the
// range before it, on the centre lane.
export function doorTrial(lattice, persona, fork, door, at) {
  const { stride, lanes } = mapGrid(lattice, persona)
  const { gate, end, side, first, unit } = crossing(fork, stride)
  const mapped = (d) => Math.floor(d / STEP / stride) * stride
  const off = (lane) => Math.abs(LANES[lane] - at.lateral)
  const from = fork.i
    ? cellId(mapped(lattice.meta.ranges[fork.i - 1]), CENTRE_LANE)
    : cellId(
        mapped(at.d),
        lanes.reduce((a, b) => (off(b) < off(a) ? b : a)),
      )
  // From the take-off to the gate the rider is in the air. It touches no snow of the side lane, so the
  // flight costs the dry time straight down the centre. This choice decides the answer on Logan Pass,
  // where the side lane's price would send nobody. The crossing's own share, unit, still counts from
  // the gate: from the take-off it would pay for the flight twice.
  const glide = pistePrices(lattice, persona)
  const entry = doorCell(door, side, stride)
  let flight = 0
  for (let station = mapped(door.takeoff); station < gate; station++)
    flight += glide(cellId(station, CENTRE_LANE), cellId(station + 1, CENTRE_LANE))
  return {
    fork: fork.i,
    from,
    to: cellId(end, CENTRE_LANE),
    key: entry + ':' + (first - 1),
    price: unit + flight,
  }
}

// A coarse glide is two real glides in the same direction, so changing
// lanes never crosses an unreachable gap. doors: the forks to enter from the jump before them
// (doorsOf in ./entrance.js). Every other fork is entered from the last station before it.
export function mapSteps(lattice, persona, beliefs = [], doors = []) {
  const grid = mapGrid(lattice, persona)
  const { lanes, stride, last } = grid
  const glide = pistePrices(lattice, persona)
  const quoted = prices(grid, beliefs)
  const cells = []
  const edges = []
  for (let station = 0; ; station = Math.min(station + stride, last)) {
    for (const lane of lanes) {
      const id = cellId(station, lane)
      const factors = quoted.get(id)?.factors
      const to = cells.length
      // The piste cell id already encodes both coordinates. Keep changing
      // snow prices alongside it without duplicating them in every mind.
      cells.push({ id, ...factors })
      if (!station) continue
      const span = station % stride || stride
      for (const delta of [-1, 0, 1]) {
        const previous = lane - delta * span
        if (!lanes.includes(previous)) continue
        // Cells are ordered by station then lane. Walk back a row and
        // undo the lateral move in the coarse grid.
        const from = to - lanes.length - delta
        const mid = cellId(station - 1, lane - delta)
        const cost = glide(mid, id) + (span === 2 ? glide(cells[from].id, mid) : 0)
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
  // With doors no race sends the two reads warmed below.
  let warmed = doors.length > 0
  for (const fork of shortcuts(lattice).values()) {
    const { gate, end, side, ...window } = crossing(fork, stride)
    const door = doors.find((d) => d.i === fork.i)
    const entry = door ? doorCell(door, side, stride) : cellId(gate, side)
    const to = cellId(end, CENTRE_LANE)
    const { first, last, unit } = window
    steps.push([catalog.loadCut, { entry, to, first, last, unit }])
    if (door) {
      const { i, run, enter, from, across } = door
      steps.push([loadFork, { entry, i, run, side: door.side, enter, from, across }])
    }
    // Prepare both reads before the race timeout applies. No price is
    // staged here, so the route read cannot choose a shortcut at load time.
    if (!warmed) {
      warmed = true
      steps.push([conditions, { runs: [lattice.meta.run], ...window }])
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
