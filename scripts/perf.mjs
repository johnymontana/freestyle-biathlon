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
import { unpack } from '../src/terrain.js'

const LIMIT = 3
const RUNS = 7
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

// Fixed pure-JS work used to normalise for machine speed.
function calibrate() {
  let seed = 1
  const values = Array.from({ length: 200_000 }, () => (seed = (seed * 16807) % 2147483647))
  values.sort((a, b) => a - b)
  let hash = 0
  for (let i = 0; i < 2_000_000; i++) hash = (hash * 31 + values[i % values.length]) | 0
  return hash
}

// Each workload repeats enough to take roughly 50–150 ms, which keeps timer noise low.
const repeat = (n, fn) => () => {
  for (let i = 0; i < n; i++) fn()
}
const workloads = {
  'decode terrain grid ×2': repeat(2, decode),
  'build all courses ×8': repeat(8, () => lines.forEach(({ id }) => course(id))),
  'ski Logan Pass ×6': repeat(6, () => race('logan-pass')),
  'ski Rising Wolf ×3': repeat(3, () => race('rising-wolf')),
}

function median(fn) {
  fn()
  const times = []
  for (let i = 0; i < RUNS; i++) {
    const start = performance.now()
    fn()
    times.push(performance.now() - start)
  }
  return times.sort((a, b) => a - b)[Math.floor(RUNS / 2)]
}

const unit = median(calibrate)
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
]
console.log(table.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### CPU performance\n\n' + table.join('\n'))
if (failed) {
  console.error(
    `A workload is over ${LIMIT}× its baseline. If the slowdown is intended, run node scripts/perf.mjs --update.`,
  )
  process.exit(1)
}
