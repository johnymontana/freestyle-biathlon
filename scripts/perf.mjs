// CPU performance gate. Times the game's hot paths in Node and compares each to a
// checked-in baseline. Times are divided by a fixed calibration workload measured on
// the same machine, so a slower CI runner does not move the ratios much. The gate is
// deliberately generous: it fails only when a workload is over LIMIT times its baseline.
//
//   node scripts/perf.mjs           compare against scripts/perf-baseline.json
//   node scripts/perf.mjs --update  rewrite the baseline from this machine
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { lines, makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { Heat } from '../src/heat.js'
import { baselineField, entriesFromPersonas } from './relate/heat-runner.mjs'
import { calibrationUnit, median } from './calibration.mjs'
import { unpack } from '../src/terrain.js'
import { createAir } from '../src/flight-air.js'
import { flightGround } from '../src/flight-ground.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { siteById } from '../src/flight-sites.js'
import { Touchdown } from '../src/touchdown.js'
import { landing } from './flight/pilot.mjs'

const LIMIT = 3
const baselineUrl = new URL('perf-baseline.json', import.meta.url)
const packed = readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url))
const decode = () => {
  const data = gunzipSync(packed)
  return unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
}
const grid = decode()
const course = (id) => makeCourse(grid, id)
const courses = Object.fromEntries(['logan-pass', 'rising-wolf'].map((id) => [id, course(id)]))

// Skis a whole course with tuck, jumps and every range shot, with fixed randomness.
function race(id) {
  const r = new Race(
    courses[id],
    () => {},
    () => 0.5,
  )
  const keys = new Set(['ArrowUp', 'ShiftLeft', 'Space'])
  for (let i = 0; i < 40000 && r.phase !== 'done'; i++) {
    if (r.phase === 'range' && !r.cooldown) r.shoot(r.targets.indexOf(false))
    r.update(1 / 120, keys)
  }
  if (r.phase !== 'done') throw new Error(`${id} did not finish`)
}

// Each workload repeats enough to take roughly 50–150 ms, which keeps timer noise low.
// Steps a heat of the eight golden riders under rules 2, with rider contact (#145), to the finish.
// Returns the mean milliseconds per Heat.update.
function heat(id) {
  const h = new Heat(courses[id], entriesFromPersonas(baselineField), { seed: 6, rules: '2' })
  let steps = 0
  const start = performance.now()
  for (; steps < 60000 && !h.done; steps++) h.update(1 / 60, new Set(), 0)
  if (!h.done) throw new Error(`${id} heat did not finish`)
  return (performance.now() - start) / steps
}
let perUpdate = 0

// 60 simulated seconds of Touchdown.update at 60 Hz on the Hidden Lake Overlook approach
// from the recovery fix (#340). The test pilot's controls are recorded once, so the workload
// times the flight and contact steps rather than the pilot's obstacle scan.
// The rules 2 workload flies the same approach on Standard with its model and air (ADR 0049), so
// each step also samples the wind, power and settling.
const ground = flightGround(grid)
const approach = siteById('hidden-lake-overlook')
const start = (rules) => {
  const options = rules === 2 ? { model: rules2, air: createAir(ground, { handling: 'standard' }) } : {}
  const flight = new Flight(ground, { ...ground.approach(approach), rotor: 1 }, options)
  // The group for this drop is aboard, as the game sets it from the tour objective.
  if (rules === 2) flight.objective = approach.courses[0]
  return new Touchdown(flight)
}
const record = (rules) => {
  const air = createAir(ground)
  const contact = start(rules)
  const state = {}
  return Array.from({ length: 60 * 60 }, (_, i) => {
    const wind = air.surface(approach, (i + 1) / 60)
    const controls = contact.progress || contact.first ? {} : landing(contact.flight, approach, wind, state)
    contact.update(1 / 60, controls)
    return controls
  })
}
const recorded = { 1: record(1), 2: record(2) }
const flight = (rules) => () => {
  const contact = start(rules)
  for (const controls of recorded[rules])
    if (contact.update(1 / 60, controls)?.type === 'impact') throw new Error('flight workload struck')
}

const repeat = (n, fn) => () => {
  for (let i = 0; i < n; i++) fn()
}
const workloads = {
  'decode terrain grid ×2': repeat(2, decode),
  'build all courses ×8': repeat(8, () => lines.forEach(({ id }) => course(id))),
  'ski Logan Pass ×6': repeat(6, () => race('logan-pass')),
  'ski Rising Wolf ×3': repeat(3, () => race('rising-wolf')),
  'heat of eight on Rising Wolf, rules 2': () => (perUpdate = heat('rising-wolf')),
  'flight, 60 s Hidden Lake approach': flight(1),
  'flight rules 2, 60 s Hidden Lake approach': flight(2),
}

const unit = calibrationUnit()
const results = Object.entries(workloads).map(([name, fn]) => {
  const ms = median(fn)
  return { name, ms, ratio: ms / unit }
})

if (process.argv.includes('--update')) {
  const baseline = Object.fromEntries(results.map(({ name, ratio }) => [name, Number(ratio.toFixed(3))]))
  writeFileSync(baselineUrl, JSON.stringify(baseline, null, 2) + '\n')
  console.log('Wrote', baselineUrl.pathname)
  process.exit(0)
}

const baseline = JSON.parse(readFileSync(baselineUrl, 'utf8'))
let failed = false
const rows = results.map(({ name, ms, ratio }) => {
  const base = baseline[name]
  if (base === undefined) throw new Error(`No baseline for "${name}": run node scripts/perf.mjs --update`)
  const factor = ratio / base
  const ok = factor <= LIMIT
  if (!ok) failed = true
  return { name, ms, factor, ok }
})

const table = [
  `Calibration unit ${unit.toFixed(1)} ms. Fails above ${LIMIT}× baseline.`,
  '',
  '| Workload | Median ms | vs baseline | |',
  '|---|---|---|---|',
  ...rows.map(
    (r) => `| ${r.name} | ${r.ms.toFixed(1)} | ${r.factor.toFixed(2)}× | ${r.ok ? 'ok' : 'FAIL'} |`,
  ),
  '',
  // #145: Heat.update with eight riders and contact stays under 0.1 ms a frame.
  `Heat.update, eight riders under rules 2: ${perUpdate.toFixed(4)} ms per update (limit 0.1).`,
  '',
]
console.log(table.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### CPU performance\n\n' + table.join('\n'))
if (perUpdate >= 0.1) {
  console.error('Heat.update with eight riders takes 0.1 ms or more (#145).')
  process.exit(1)
}
if (failed) {
  console.error(
    `A workload is over ${LIMIT}× its baseline. If the slowdown is intended, run node scripts/perf.mjs --update.`,
  )
  process.exit(1)
}
