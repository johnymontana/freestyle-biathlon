// Bakes a fast, a safe and a show line for every course (#40), with par times, pass zones,
// pinch points and crash cells (#41) and the trick sequences that fit each jump (#42), and
// writes them to src/assets/lines/<id>.json, which the game loads without Relate:
//   pnpm relate:bake
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { acceptTricks, comboScore, flight, layoutFeatures, moves, rampRise } from '../../src/freestyle.js'
import { lines, makeCourse } from '../../src/geo.js'
import {
  LANES,
  PROFILES,
  cellId,
  courseLattice,
  latticeHash,
  round,
  stationAt,
} from '../../src/relate/lattice.js'
import { STEP } from '../../src/terrain.js'
import { LINES_FORMAT } from '../../src/relate/lines.js'
import { costToGo, prepare } from '../../src/relate/planner.js'
import { lineSteps } from '../../src/relate/course-graph.js'
import * as course from '../../src/relate/statements/course.js'
import { buildCourseGraph } from './course-graph.mjs'
import { loadEngine, rows, run } from './engine.mjs'
import { personas } from './golden.mjs'
import { entriesFromPersonas, grid, runHeat } from './heat-runner.mjs'
import { quantile, sampleStats } from './measure.mjs'

export const SEEDS = 50
// Approach speeds at a jump: the percentile of its take-off speeds in the bake heats.
export const SPEEDS = { slow: 0.2, typical: 0.5, fast: 0.8 }
const SPLIT = 50 // metres between par marks, as src/heat.js splits

// Bakes the three lines into a course graph from buildCourseGraph and reads them back.
export function bakeLines(db, lattice) {
  for (const [statement, params] of lineSteps(lattice)) run(db, statement, params)
  return Object.fromEntries(
    PROFILES.map((profile) => {
      const via = rows(db, course.readLine, { profile })
      const line = {
        cost: round(via[0].cost, 3),
        lane: via.map((c) => c.lane),
        x: via.map((c) => c.x),
        glade: via.map((c) => c.line),
        jumps: rows(db, course.readLineJumps, { profile }).map((j) => j.id),
      }
      return [profile, line]
    }),
  )
}

// Station spans [first, last] of at least `min` stations in a row whose entry in `at` is
// non-empty, and the cell ids in them.
function spans(at, min) {
  const found = []
  const cells = []
  for (let s = 0; s < at.length; s++) {
    if (!at[s].length || (s > 0 && at[s - 1].length)) continue
    let last = s
    while (last + 1 < at.length && at[last + 1].length) last++
    if (last - s + 1 < min) continue
    found.push([s, last])
    cells.push(...at.slice(s, last + 1).flat())
  }
  return { found, cells }
}

// Pass zones and pinch points from the fast cost-to-go to the finish, over each
// station's piste lanes: three or more adjacent lanes within 2% of the station's best
// for three stations in a row is a pass zone; exactly one lane within 5% for two is a pinch.
export function zones(lattice) {
  const { stations } = lattice.meta
  const ctg = costToGo(prepare(lattice), cellId(stations - 1, 4), { fast: 1, safe: 0, show: 0 })
  const wide = []
  const narrow = []
  for (let s = 0; s < stations; s++) {
    const ids = LANES.map((_, lane) => cellId(s, lane))
    const best = Math.min(...ids.map((id) => ctg[id]))
    const near = ids.filter((id) => ctg[id] <= best * 1.05)
    narrow.push(near.length === 1 ? near : [])
    const runs = [[]]
    for (const id of ids) {
      if (ctg[id] <= best * 1.02) runs[runs.length - 1].push(id)
      else runs.push([])
    }
    wide.push(runs.filter((r) => r.length >= 3).flat())
  }
  const pass = spans(wide, 3)
  const pinch = spans(narrow, 2)
  return { passZones: pass.found, pinches: pinch.found, cells: { passZone: pass.cells, pinch: pinch.cells } }
}

// Runs `seeds` heats (seeds 1 to `seeds`) of the golden heats' eight baseline riders.
export function simulate(course, seeds = SEEDS) {
  return Array.from(
    { length: seeds },
    (_, i) => runHeat(course, entriesFromPersonas(personas), { seed: i + 1 }).heat,
  )
}

// Median time at each 50 m mark, from 0 m, for finishers with skill 0.8 or more and for all finishers.
function par(lattice, heats) {
  const marks = Math.floor(lattice.meta.length / SPLIT)
  const finished = heats.flatMap((h) => h.riders.filter((r) => r.finishedAt !== null))
  const at = (riders) => [
    0,
    ...Array.from({ length: marks }, (_, i) =>
      round(sampleStats(riders.map((r) => r.splits[i].t)).median, 2),
    ),
  ]
  return { expert: at(finished.filter((r) => r.persona.skill >= 0.8)), field: at(finished) }
}

// The lattice cell nearest an event: its station, its line (the piste where the fork has
// no cell there) and the closest lane.
function cellOf(lattice, e) {
  const station = stationAt(e.d, lattice.meta.stations)
  const at = (line) => lattice.cells.filter((c) => c.station === station && c.line === line)
  const cells = at(e.line).length ? at(e.line) : at(-1)
  return cells.reduce((a, b) => (Math.abs(b.x - e.ax) < Math.abs(a.x - e.ax) ? b : a))
}

// Tree strikes and overtakes per cell, indexed by cell id.
function cellCounts(lattice, heats) {
  const crashes = new Array(lattice.cells.length).fill(0)
  const passes = new Array(lattice.cells.length).fill(0)
  for (const h of heats)
    for (const e of h.events) {
      if (e.kind === 'tree') crashes[cellOf(lattice, e).id]++
      if (e.kind === 'overtake') passes[cellOf(lattice, e).id]++
    }
  return { crashes, passes }
}

// Take-off speeds in m/s at each jump from simulate()'s heats, ascending, keyed by the
// jump's index in lattice.features (its :Feature id). A ramp launches in the frame the
// rider passes its d, so the take-off lies within a metre past it on the same line.
export function jumpSpeeds(lattice, heats) {
  const jumps = lattice.features.flatMap((f, id) => (f.kind === 'jump' ? [{ id, ...f }] : []))
  const speeds = Object.fromEntries(jumps.map((j) => [j.id, []]))
  for (const h of heats)
    for (const e of h.events) {
      if (e.kind !== 'jump') continue
      const j = jumps.find((j) => j.line === e.line && e.d - j.d > -0.01 && e.d - j.d < 1)
      if (j) speeds[j.id].push(e.speed)
    }
  for (const s of Object.values(speeds)) s.sort((a, b) => a - b)
  return speeds
}

// Every sequence of one to three moves, each set of moves once, in the order of `moves`.
const names = Object.keys(moves)
const sequences = names.flatMap((a, i) => [
  [a],
  ...names.slice(i).flatMap((b, j) => [[a, b], ...names.slice(i + j).map((c) => [a, b, c])]),
])

// The best three sequences per jump and approach speed, as rows for loadFits. A jump's air is
// what Race.jump gets from flight() for a rider who holds Space on the approach, as the
// baseline policy does; a sequence fits when acceptTricks takes every move pressed at take-off.
// Score is unstomped; margin is the air left after the last move ends.
export function trickFits(c, lattice, heats) {
  // lattice.features is the course layout in the same order, so feature ids index it.
  const items = layoutFeatures(c)
  if (items.length !== lattice.features.length) throw new Error(`${c.id}: lattice features out of step`)
  const speeds = jumpSpeeds(lattice, heats)
  const jumps = []
  const fits = []
  for (const [id, taken] of Object.entries(speeds)) {
    if (!taken.length) continue
    const item = items[id]
    const at = Object.fromEntries(
      Object.entries(SPEEDS).map(([name, p]) => [name, round(quantile(taken, p), 2)]),
    )
    jumps.push({ id: Number(id), d: lattice.features[id].d, line: lattice.features[id].line, speeds: at })
    for (const [speed, v] of Object.entries(at)) {
      const launch = () => flight(v, item, true, rampRise(item, item.d), item.limit - item.d)
      const { duration } = launch()
      const best = sequences
        .filter((seq) => acceptTricks(launch(), seq).length === seq.length)
        .map((seq) => {
          const margin = round(duration - seq.reduce((t, type) => t + moves[type].duration, 0), 3)
          return { moves: seq, score: comboScore(seq, false), margin }
        })
        .sort((a, b) => b.score - a.score || b.margin - a.margin)
        .slice(0, 3)
      best.forEach((f, i) => fits.push({ id: Number(id), speed, i, ...f }))
    }
  }
  return { jumps, fits }
}

// Stores trickFits() rows as (:Feature)-[:FITS]->(:Combo) and reads them back for the lines file.
export function bakeFits(db, { jumps, fits }) {
  run(db, course.loadCombos, {
    combos: [...new Set(fits.map((f) => f.moves.join(' ')))].map((m) => m.split(' ')),
  })
  run(db, course.loadFits, { fits })
  const stored = rows(db, course.readFits)
  return jumps.map((j) => ({
    ...j,
    fits: Object.fromEntries(
      Object.keys(SPEEDS).map((speed) => [
        speed,
        stored
          .filter((f) => f.id === j.id && f.speed === speed)
          .map(({ moves, score, margin }) => ({ moves, score, margin })),
      ]),
    ),
  }))
}

// The JSON for one course, as src/relate/lines.js reads it. `heats` come from simulate().
export async function bakeCourse(engine, c, heats) {
  const lattice = courseLattice(c)
  const db = await buildCourseGraph(engine, lattice)
  try {
    const { passZones, pinches, cells } = zones(lattice)
    run(db, course.markPassZones, { ids: cells.passZone })
    run(db, course.markPinches, { ids: cells.pinch })
    run(db, course.setCellCounts, cellCounts(lattice, heats))
    const times = par(lattice, heats)
    run(db, course.loadPar, {
      splits: times.expert.map((t, mark) => ({ mark, d: mark * SPLIT, expert: t, field: times.field[mark] })),
    })
    const readPar = (profile) => rows(db, course.readPar, { profile }).map((p) => p.t)
    return {
      format: LINES_FORMAT,
      id: lattice.meta.id,
      run: lattice.meta.run,
      latticeHash: await latticeHash(lattice),
      step: STEP,
      seeds: heats.length,
      lines: bakeLines(db, lattice),
      par: { expert: readPar('expert'), field: readPar('field') },
      passZones,
      pinches,
      hot: rows(db, course.readHot),
      jumps: bakeFits(db, trickFits(c, lattice, heats)),
    }
  } finally {
    db.free()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const engine = await loadEngine()
  const dir = new URL('../../src/assets/lines/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  for (const { id } of lines.toSorted((a, b) => a.run - b.run)) {
    const c = makeCourse(grid, id)
    const baked = await bakeCourse(engine, c, simulate(c))
    writeFileSync(new URL(id + '.json', dir), JSON.stringify(baked) + '\n')
    console.log(`${baked.run} ${id}: ${PROFILES.map((p) => p + ' ' + baked.lines[p].cost).join(', ')}`)
  }
}
