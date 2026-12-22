// Bakes a fast, a safe and a show line for every course (#40), with par times, pass zones,
// pinch points and crash cells (#41) and the trick sequences that fit each jump (#42), and
// writes them to src/assets/lines/<id>.json, which the game loads without Relate:
//   pnpm relate:bake [-- --par 3,1b]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { acceptTricks, comboScore, flight, layoutFeatures, moves, rampRise } from '../../src/freestyle.js'
import { lines, makeCourse } from '../../src/geo.js'
import {
  CENTRE_LANE,
  LANES,
  PISTE,
  PROFILES,
  cellId,
  courseLattice,
  latticeHash,
  round,
  stationAt,
} from '../../src/relate/lattice.js'
import { STEP } from '../../src/terrain.js'
import { randomFrom } from '../../src/botany.js'
import { riderSeed } from '../../src/heat.js'
import { rulesetOf } from '../../src/race.js'
import { marksman } from '../../src/rivals/policy.js'
import { LINES_FORMAT } from '../../src/relate/lines.js'
import { costToGo, prepare } from '../../src/relate/planner.js'
import { lineSteps } from '../../src/relate/course-graph.js'
import * as course from '../../src/relate/statements/course.js'
import { buildCourseGraph } from './course-graph.mjs'
import { loadEngine, rows, run, withDb } from './engine.mjs'
import { baselineField, entriesFromPersonas, grid, runHeat } from './heat-runner.mjs'
import { quantile, sampleStats } from './measure.mjs'
import { shooter, shooterOf } from './shooter.mjs'

export const SEEDS = 50
// The approach speeds baked for each jump, by name: the quantile of its take-off speeds in
// the bake heats that each name stands for.
export const APPROACH_QUANTILES = { slow: 0.2, typical: 0.5, fast: 0.8 }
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

// Pass zones, pinch points and tow zones from the fast cost-to-go to the finish, over each
// station's piste lanes: three or more adjacent lanes within 2% of the station's best
// for three stations in a row is a pass zone; exactly one lane within 5% for two is a pinch.
// A tow zone (#146) is where a following rider gains most from the slipstream: three or more
// stations in a row where the fastest way on to the next station is one lane, or two side by side,
// within 2% of the best, so riders line up in each other's wake, and where riders are slow enough
// that the tow's fixed acceleration saves the most time: the course's slowest towShare of stations.
// It reads each station's own straight edges on the main piste, not the cost to the finish, whose 2%
// spans the whole piste near the start: it finds where the racing line or a bend makes one or two
// lanes clearly fastest, not where trees or the forks narrow the snow. Fork lines are not covered,
// and stations within towClear of a range are left out, as riders slow there and have no tow.
export const towShareOfCourse = 1 / 3
export const towClear = 3
export function zones(lattice) {
  const { stations } = lattice.meta
  const ctg = costToGo(prepare(lattice), cellId(stations - 1, CENTRE_LANE), { fast: 1, safe: 0, show: 0 })
  // The fast cost of riding straight on from each piste cell to the next station.
  const straight = new Map()
  for (const e of lattice.edges)
    if (e.to - e.from === LANES.length && e.from < stations * LANES.length) straight.set(e.from, e.fast)
  const wide = []
  const narrow = []
  const lined = []
  const quickest = []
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
    const own = ids.filter((id) => straight.has(id))
    const fastest = Math.min(...own.map((id) => straight.get(id)))
    const quick = own.filter((id) => straight.get(id) <= fastest * 1.02)
    const line = own.length && quick.length <= 2 && (quick.length < 2 || quick[1] - quick[0] === 1)
    lined.push(line ? quick : [])
    quickest.push(fastest)
  }
  // The slowest stations take longest to cross, so a fixed tow saves the most time there.
  const times = quickest.filter(Number.isFinite).toSorted((a, b) => b - a)
  const slow = times[Math.max(0, Math.ceil(times.length * towShareOfCourse) - 1)] ?? Infinity
  const nearRange = (s) => (lattice.meta.ranges ?? []).some((d) => Math.abs(d / STEP - s) <= towClear)
  const single = lined.map((ids, s) => (quickest[s] >= slow && !nearRange(s) ? ids : []))
  const pass = spans(wide, 3)
  const pinch = spans(narrow, 2)
  return {
    passZones: pass.found,
    pinches: pinch.found,
    towZones: spans(single, 3).found,
    cells: { passZone: pass.cells, pinch: pinch.cells },
  }
}

// Runs `seeds` heats (seeds 1 to `seeds`) of the golden heats' eight baseline riders, under
// `rules` (#260: the later rules for their par only). Under the graded range (#328) the same riders
// ski the same way but shoot as gradedShot says, loops included: the baseline policy would fire five
// shots in two seconds at any grade.
export function simulate(course, seeds = SEEDS, rules = '1') {
  const field = (seed) =>
    rulesetOf(rules).range === 2
      ? entriesFromPersonas(baselineField).map((e) => ({ ...e, drive: gradedDrive(e, rules, seed) }))
      : entriesFromPersonas(baselineField)
  return Array.from({ length: seeds }, (_, i) => runHeat(course, field(i + 1), { seed: i + 1, rules }).heat)
}

// The shooter a rules 1b par is raced by: a strong club player, with a club's habits and quicker
// hands than the club preset, but none of an elite's (scripts/relate/shooter.mjs). The skill is tuned to
// the average scripted player's medals, so that a Time Challenge on the early courses gives about as
// many as under rules 1 (docs/balance.md).
export const PAR_SHOOTER = shooterOf(0.75)

// Who shoots for a par: rules 3's plans a field of rivals, so its riders shoot as policy v3 does.
// Rules 1b's sets a lone player's medals, so its riders shoot as one player does, PAR_SHOOTER, and
// differ on snow alone. Rivals take some 4 s longer on the mat than a player, enough for a novice to
// win gold against their par.
function gradedShot({ id, persona }, rules, seed) {
  if (rules === '3') return marksman(persona)
  const shoot = {}
  return (rider) => {
    const { race, input } = rider
    if (!race.shooting) return
    shoot[race.next] ??= shooter(PAR_SHOOTER, randomFrom(riderSeed(seed, `${id}/par/${race.next}`)))
    input.aim = shoot[race.next](race)
    if (input.aim.breath) input.keys.add('ShiftLeft')
  }
}

function gradedDrive(entry, rules, seed) {
  const shoot = gradedShot(entry, rules, seed)
  return (rider, heat, dt) => {
    rider.input.aim = null
    if (rider.race.phase !== 'range') return entry.drive(rider, heat, dt)
    rider.input.keys.clear()
    rider.input.steer = 0
    shoot(rider, heat, dt)
  }
}

// The rules versions with a par of their own in rulesPar (#260, #328).
export const PAR_RULES = ['2', '3', '1b']

// Expert par is taken from riders of at least this skill.
const EXPERT = 0.8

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
  return { expert: at(finished.filter((r) => r.persona.skill >= EXPERT)), field: at(finished) }
}

// A function from an event to the lattice cell nearest it: its station, its line (the piste
// where the fork has no cell there) and the closest lane. Indexes the cells once.
function cellFinder(lattice) {
  const byStation = Array.from({ length: lattice.meta.stations }, () => new Map())
  for (const c of lattice.cells) {
    const lines = byStation[c.station]
    if (!lines.has(c.line)) lines.set(c.line, [])
    lines.get(c.line).push(c)
  }
  return (e) => {
    const lines = byStation[stationAt(e.d, lattice.meta.stations)]
    const cells = lines.get(e.line) ?? lines.get(PISTE)
    return cells.reduce((a, b) => (Math.abs(b.x - e.ax) < Math.abs(a.x - e.ax) ? b : a))
  }
}

// Tree strikes and overtakes per cell, indexed by cell id.
function cellCounts(lattice, heats) {
  const cellOf = cellFinder(lattice)
  const crashes = new Array(lattice.cells.length).fill(0)
  const passes = new Array(lattice.cells.length).fill(0)
  for (const h of heats)
    for (const e of h.events) {
      if (e.kind === 'tree') crashes[cellOf(e).id]++
      if (e.kind === 'overtake') passes[cellOf(e).id]++
    }
  return { crashes, passes }
}

// Take-off speeds in m/s at each jump from simulate()'s heats, ascending, in a Map keyed by
// the jump's index in lattice.features (its :Feature id), in feature order. A ramp launches in
// the frame the rider passes its d, so the take-off lies within a metre past it on the same line.
export function jumpSpeeds(lattice, heats) {
  const jumps = lattice.features.flatMap((f, id) => (f.kind === 'jump' ? [{ id, ...f }] : []))
  const speeds = new Map(jumps.map((j) => [j.id, []]))
  for (const h of heats)
    for (const e of h.events) {
      if (e.kind !== 'jump') continue
      const j = jumps.find((j) => j.line === e.line && e.d - j.d > -0.01 && e.d - j.d < 1)
      if (j) speeds.get(j.id).push(e.speed)
    }
  for (const s of speeds.values()) s.sort((a, b) => a - b)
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
  for (const [id, taken] of speeds) {
    if (!taken.length) continue
    const item = items[id]
    const at = Object.fromEntries(
      Object.entries(APPROACH_QUANTILES).map(([name, p]) => [name, round(quantile(taken, p), 2)]),
    )
    jumps.push({ id, d: lattice.features[id].d, line: lattice.features[id].line, speeds: at })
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
      best.forEach((f, i) => fits.push({ id, speed, i, ...f }))
    }
  }
  return { jumps, fits }
}

// Stores trickFits() rows as (:Feature)-[:FITS]->(:Combo) and reads them back for the lines file.
export function bakeFits(db, { jumps, fits }) {
  const combos = new Map(fits.map((f) => [JSON.stringify(f.moves), f.moves]))
  run(db, course.loadCombos, { combos: [...combos.values()] })
  run(db, course.loadFits, { fits })
  const stored = rows(db, course.readFits)
  return jumps.map((j) => ({
    ...j,
    fits: Object.fromEntries(
      Object.keys(APPROACH_QUANTILES).map((speed) => [
        speed,
        stored
          .filter((f) => f.id === j.id && f.speed === speed)
          .map(({ moves, score, margin }) => ({ moves, score, margin })),
      ]),
    ),
  }))
}

// The JSON for one course, as src/relate/lines.js reads it. `heats` come from simulate() under
// rules 1 and give everything but `rulesPar`, which `byRules` gives: the same seeds' heats under
// each later rules version (#260), so the lines and latticeHash do not depend on them.
export async function bakeCourse(engine, c, heats, byRules = {}) {
  const lattice = courseLattice(c)
  const hash = await latticeHash(lattice)
  return withDb(await buildCourseGraph(engine, lattice, hash), (db) => {
    const { passZones, pinches, towZones, cells } = zones(lattice)
    run(db, course.markPassZones, { ids: cells.passZone })
    run(db, course.markPinches, { ids: cells.pinch })
    run(db, course.setCellCounts, cellCounts(lattice, heats))
    return {
      format: LINES_FORMAT,
      id: lattice.meta.id,
      run: lattice.meta.run,
      latticeHash: hash,
      step: STEP,
      seeds: heats.length,
      lines: bakeLines(db, lattice),
      par: par(lattice, heats),
      rulesPar: Object.fromEntries(Object.entries(byRules).map(([rules, h]) => [rules, par(lattice, h)])),
      passZones,
      pinches,
      towZones,
      hot: rows(db, course.readHot),
      jumps: bakeFits(db, trickFits(c, lattice, heats)),
    }
  })
}

// --par 3,1b: bakes only those rules' pars into the files that exist and leaves everything else in
// them as it is, for a change to the graded range or its shooters (#328).
function bakePars(rules, dir) {
  const unknown = rules.filter((r) => !PAR_RULES.includes(r))
  if (unknown.length) throw new Error(`--par ${unknown.join(',')}: use ${PAR_RULES.join(', ')}`)
  for (const { id, run } of lines.toSorted((a, b) => a.run - b.run)) {
    const c = makeCourse(grid, id)
    const lattice = courseLattice(c)
    const file = new URL(id + '.json', dir)
    const baked = JSON.parse(readFileSync(file))
    for (const r of rules) baked.rulesPar[r] = par(lattice, simulate(c, SEEDS, r))
    writeFileSync(file, JSON.stringify(baked) + '\n')
    const ends = rules.map(
      (r) => `${r} ${baked.rulesPar[r].expert.at(-1)} / ${baked.rulesPar[r].field.at(-1)}`,
    )
    console.log(`${run} ${id}: expert / field par ${ends.join(', ')}`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    options: { par: { type: 'string' } },
  })
  const dir = new URL('../../src/assets/lines/', import.meta.url)
  if (values.par) bakePars(values.par.split(','), dir)
  else await bakeAll(dir)
}

async function bakeAll(dir) {
  const engine = await loadEngine()
  mkdirSync(dir, { recursive: true })
  for (const { id } of lines.toSorted((a, b) => a.run - b.run)) {
    const c = makeCourse(grid, id)
    const baked = await bakeCourse(
      engine,
      c,
      simulate(c),
      Object.fromEntries(PAR_RULES.map((rules) => [rules, simulate(c, SEEDS, rules)])),
    )
    writeFileSync(new URL(id + '.json', dir), JSON.stringify(baked) + '\n')
    console.log(`${baked.run} ${id}: ${PROFILES.map((p) => p + ' ' + baked.lines[p].cost).join(', ')}`)
  }
}
