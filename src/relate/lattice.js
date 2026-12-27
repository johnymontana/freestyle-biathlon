import { square } from '../portable-math.js'
import { layoutFeatures } from '../freestyle.js'
import { clamp, STEP } from '../terrain.js'
import { LANES, cellId } from './lanes.js'
import { steadySpeed, lineSpeed, lineLength, branchSpeed, branchLength, branchOf } from '../speed.js'

export { LANES, cellId }

// A course as a graph: cells every STEP metres along the line at fixed lateral
// offsets, joined by forward edges with fast, safe and show costs.
// The piste lane on the course line, where the lines start and finish.
export const CENTRE_LANE = LANES.indexOf(0)
export const GLADE_LANES = [-4, -2, 0, 2, 4]
export const PROFILES = ['fast', 'safe', 'show']
// The station nearest distance d, within [0, stations - 1]. linkFeatures in
// src/relate/statements/course.js applies the same rounding in Cypher.
export const stationAt = (d, stations = Infinity) => clamp(Math.round(d / STEP), 0, stations - 1)

// From how much ice or tree well on a rider scouts a cell, and a patch of the snow counts as one.
export const HAZARD = { ice: 0.3, well: 0.2 }

// Race.x is relative to the current line. Each fork has its own five lattice lanes.
const nearest = (lanes, x) =>
  lanes.reduce((best, offset, i) => (Math.abs(offset - x) < Math.abs(lanes[best] - x) ? i : best), 0)
export const firstLane = (i) => LANES.length + i * GLADE_LANES.length
export const laneAt = (lateral) => nearest(LANES, lateral)
export const forkLane = (i, x) => firstLane(i) + nearest(GLADE_LANES, x)
export const forkStation = (line, d) =>
  clamp(stationAt(d), Math.ceil(line.enter / STEP), Math.floor(line.exit / STEP))

// v rounded to `digits` decimal places; every lattice and baked value uses it.
export const round = (v, digits) => {
  const k = 10 ** digits
  return Math.round(v * k) / k
}
// The line index of the piste in cells, features and trees; a fork's is its glade index.
export const PISTE = -1
const lineIndex = (line) => (line ? line.i : PISTE)
const bare = { ice: 0, powder: 0, moguls: 0, well: 0 }

// A rider follows a line from its own lane, up to this many metres either side of it: LANE_SPREAD
// in src/rivals/policy.js.
export const laneSpread = 1.6
// Seconds a second that riding a line `off` metres (0 or more) from the middle of a fork of this type
// costs. Past the narrow half width of a shortcut balance drains, and each full balance lost is priced
// at the branch's full recovery time. That is an upper bound for rivals, who reset and stand up sooner:
// it is taken from the branch table, not fitted, and any value from 3 to 9 s bakes the same lines. The
// price is the mean over the lanes a rider may take, spread evenly to laneSpread either side, so a line
// near the edge pays for the riders it carries over it (#430).
export function edgePrice(type, off) {
  const { narrow, drain, recovery } = branchOf(type)
  if (narrow === Infinity) return 0
  // The mean of max(0, x - narrow) for x spread evenly from lo to hi. Only the line's own side counts:
  // with laneSpread under narrow no lane reaches the far edge.
  const [lo, hi] = [off - laneSpread, off + laneSpread]
  const past = (square(Math.max(0, hi - narrow)) - square(Math.max(0, lo - narrow))) / (2 * (hi - lo))
  return drain * recovery * past
}

export function courseLattice(course) {
  const { run, glades, snow } = course
  const stations = Math.floor(course.length / STEP) + 1
  const cells = []
  const index = new Map()
  const addCell = (station, lane, x, g) => {
    const d = station * STEP
    const p = course.at(d)
    const s = snow ? snow.sample(d, x) : bare
    const cell = {
      id: cells.length,
      key: 'r' + run + ':s' + station + ':l' + lane,
      station,
      lane,
      d,
      x: round(x, 3),
      wx: round(p.x - p.dz * x, 3),
      wz: round(p.z + p.dx * x, 3),
      alt: round(p.alt, 3),
      grade: round(g ? g.grade(d) : p.grade, 3),
      ice: round(s.ice, 3),
      powder: round(s.powder, 3),
      moguls: round(s.moguls, 3),
      well: round(s.well, 3),
      line: lineIndex(g),
    }
    index.set(station + ':' + lane, cell)
    cells.push(cell)
  }
  for (let st = 0; st < stations; st++) LANES.forEach((x, lane) => addCell(st, lane, x, null))
  for (const g of glades)
    for (let st = Math.ceil(g.enter / STEP); st <= Math.floor(g.exit / STEP); st++)
      GLADE_LANES.forEach((dx, j) => addCell(st, 9 + g.i * 5 + j, g.offset(st * STEP) + dx, g))

  const features = layoutFeatures(course).map((it) => ({
    kind: it.kind,
    d: round(it.d, 3),
    x: round(it.x, 3),
    ax: round(it.x + (it.line ? it.line.offset(it.d) : 0), 3),
    line: lineIndex(it.line),
    width: it.width ?? null,
    // Jumps: the ramp size and the d the flight must land by, for the course lint (#35).
    large: it.large ?? null,
    limit: it.limit ?? null,
  }))
  const trees = (snow?.trees ?? []).map((t) => ({
    d: t.d,
    x: round(t.x, 3),
    radius: round(t.radius, 3),
    trunk: round(t.trunk, 3),
    line: lineIndex(t.line),
  }))

  // Reward from gates, crystals and jumps near the cell; hazard from trees.
  const reward = new Float64Array(cells.length)
  const hazard = new Float64Array(cells.length)
  for (const c of cells) {
    const cx = c.line >= 0 ? c.x - glades[c.line].offset(c.d) : c.x
    for (const f of features) {
      if (f.line !== c.line || Math.abs(f.d - c.d) > STEP / 2) continue
      const off = Math.abs(f.x - cx)
      if (f.kind === 'gate' && off <= f.width) reward[c.id] += 1
      if (f.kind === 'gem' && off < 2.45) reward[c.id] += 1.5
      if (f.kind === 'jump' && off <= f.width) reward[c.id] += 0.8
    }
    for (const t of trees)
      if (t.line === c.line && Math.hypot(t.d - c.d, t.x - c.x) < t.radius + 1.5) hazard[c.id] += 1
  }

  // Each edge: { from, to, risk } and a cost under the name of each of PROFILES.
  const edges = []
  const link = (a, b) => {
    if (!a || !b) return
    // On the main piste the racing line counts (#150, ADR 0037): groomed snow and the inside of bends.
    const piste = a.line < 0 && b.line < 0
    // Along a fork the rider's x is measured from the fork's own line, as in Race (ADR 0011), and
    // its branch sets the speed and the distance (#151).
    const g = a.line >= 0 && a.line === b.line ? glades[a.line] : null
    const across = g ? b.x - g.offset(b.d) - (a.x - g.offset(a.d)) : b.x - a.x
    const length = piste ? lineLength(course, a.d, a.x) : g ? branchLength(g.type) : 1
    const dist = Math.hypot(b.d - a.d, across) * length
    const cruise = g
      ? branchSpeed(a.grade, g.type)
      : steadySpeed(a.grade) + (piste ? lineSpeed(course, b.d, b.x) : 0)
    const v = clamp(cruise, 8, 40) * (1 - 0.35 * clamp(b.powder * 2, 0, 1))
    // Off a shortcut's narrow line the rider loses balance (#151): a risk, as a tree is, and near its
    // edge time, which every profile counts.
    const gb = b.line >= 0 ? glades[b.line] : null
    const narrow = gb ? branchOf(gb.type).narrow : Infinity
    const off = gb ? Math.abs(b.x - gb.offset(b.d)) : 0
    const offLine = off > narrow ? 1 : 0
    const edge = gb ? edgePrice(gb.type, off) : 0
    const time = (dist / v) * (1 + edge) + (0.12 * Math.abs(across)) / 2.5
    const risk = clamp(0.5 * b.ice + 0.3 * b.moguls + b.well + hazard[b.id] + offLine, 0, 3)
    const show = time * clamp(1 - 0.45 * reward[b.id], 0.1, 1) * (1 + risk)
    edges.push({
      from: a.id,
      to: b.id,
      fast: round(time, 3),
      safe: round(time * (1 + 3 * risk), 3),
      show: round(show, 3),
      risk: round(risk, 3),
    })
  }
  const at = (station, lane) => index.get(station + ':' + lane)
  for (let st = 0; st < stations - 1; st++)
    for (let lane = 0; lane < LANES.length; lane++)
      for (const dl of [-1, 0, 1])
        if (lane + dl >= 0 && lane + dl < LANES.length)
          link(cells[cellId(st, lane)], cells[cellId(st + 1, lane + dl)])
  for (const g of glades) {
    const first = Math.ceil(g.enter / STEP),
      last = Math.floor(g.exit / STEP),
      base = 9 + g.i * 5
    for (let st = first; st < last; st++)
      for (let j = 0; j < 5; j++)
        for (const dj of [-1, 0, 1])
          if (j + dj >= 0 && j + dj < 5) link(at(st, base + j), at(st + 1, base + j + dj))
    // Fork in from the outer piste lanes on the fork's side; merge back to the centre lanes.
    for (const lane of g.side === 1 ? [6, 7, 8] : [0, 1, 2])
      for (let j = 0; j < 5; j++) link(at(first - 1, lane), at(first, base + j))
    for (let j = 0; j < 5; j++) for (const lane of [3, 4, 5]) link(at(last, base + j), at(last + 1, lane))
  }

  const lattice = {
    format: 1,
    meta: {
      id: course.id,
      run,
      name: course.name,
      level: course.level,
      region: course.region,
      west: course.west,
      difficulty: course.difficulty ?? 0,
      length: round(course.length, 3),
      drop: round(course.drop, 3),
      ranges: course.ranges,
      stations,
    },
    glades: glades.map((g) => ({
      i: g.i,
      name: g.name,
      side: g.side,
      type: g.type,
      enter: round(g.enter, 3),
      exit: round(g.exit, 3),
    })),
    cells,
    edges,
    features,
    trees,
  }
  return lattice
}

// The lattice of the course on screen. Its world and its minds both read it, and it takes a phone long
// enough to build that a start should not do so twice. Nothing may write to it.
let last = {}
export function sharedLattice(course) {
  if (last.course !== course) last = { course, lattice: courseLattice(course) }
  return last.lattice
}

// The lattice as JSON with sorted object keys, so its hash does not depend on construction order.
export const canonical = (value) =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  )

// Lowercase SHA-256 hex of canonical(lattice), the same in Node and the browser.
export async function latticeHash(lattice) {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonical(lattice)),
  )
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
