// Minds against policy v2 (#63): the same eight riders from the cast, on the same seeds, raced
// once on policy v2 and once with a relate each (policy mind), with the measures #63 asks for.
//   node scripts/relate/compare.mjs [--courses logan-pass,rising-wolf,lake-mcdonald] [--seeds 100]
//     [--workers 1] [--riders 8] [--rules 2|3] [--difficulty normal|none] [--senses on|off] [--map on|off] [--json]
// --senses off races the minds without the course's world relate, so they see no snow.
// --map off keeps sightings and learned tactics but omits the private routes.
// --rules 3 races the graded range, where both sides shoot as policy v3 and the first races v3 (#328).
// scripts/relate/gossip.mjs compares the same listener with and without a friendly scout.
// Episode recall (#61) is still pending. Deterministic for a seed list: a mind
// heat awaits each turn in the frame it starts, so it repeats from its seed.
import { availableParallelism } from 'node:os'
import { setImmediate } from 'node:timers/promises'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { watchMoves, moveSummary } from './mind-measures.mjs'
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { rulesetOf } from '../../src/race.js'
import { courseLattice, stationAt } from '../../src/relate/lattice.js'
import { laneAt } from '../../src/relate/senses.js'
import { grid, heatRecord, heatSetup, runHeat } from './heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from './minds-runner.mjs'
import { qualityObserver } from './race-quality.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'logan-pass,rising-wolf,lake-mcdonald' },
    workers: { type: 'string', default: String(Math.min(12, availableParallelism())) },
    seeds: { type: 'string', default: '100' },
    riders: { type: 'string', default: '8' },
    rules: { type: 'string', default: '2' },
    difficulty: { type: 'string', default: 'normal' },
    senses: { type: 'string', default: 'on' },
    map: { type: 'string', default: 'on' },
    json: { type: 'boolean', default: false },
  },
})

// A rider recovering from a mistake: one that fell or missed a gate this many seconds before
// the overtake it is part of.
const RECOVERY = 5

// Lanes and mistakes over a heat, observed tick by tick beside the race-quality observer.
function lineObserver() {
  const lanes = new Map()
  function each(heat) {
    for (const r of heat.riders) {
      // The piste only: a fork's branch is a line of its own.
      if (r.race.phase !== 'ski' || r.race.line) continue
      const st = stationAt(r.race.d)
      if (!lanes.has(st)) lanes.set(st, new Set())
      lanes.get(st).add(laneAt(r.race.lateral))
    }
  }
  return { each, lanes }
}

const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)
const sd = (xs) => {
  const m = mean(xs)
  return xs.length > 1 ? Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)) : 0
}
const round = (v, n = 1000) => (v === null ? null : Math.round(v * n) / n)

// The measures of one raced heat.
function measure(course, heat, lines, quality) {
  const times = heat.riders.map((r) => r.finishedAt).filter((t) => t !== null)
  const scores = heat.riders.map((r) => r.race.score)
  const mistakes = heat.events.filter((e) => e.kind === 'fall' || e.kind === 'miss')
  const recovering = (id, t) => mistakes.some((e) => e.rider === id && e.t <= t && t - e.t <= RECOVERY)
  const overtakes = heat.events.filter((e) => e.kind === 'overtake')
  const falls = heat.events.filter((e) => e.kind === 'fall')
  const stations = [...lines.lanes.values()].map((s) => s.size)
  return {
    timeSpread: sd(times),
    timeRange: Math.max(...times) - Math.min(...times),
    scoreSpread: sd(scores),
    scoreRange: Math.max(...scores) - Math.min(...scores),
    overtakesPerKm: overtakes.length / Number(course.km),
    recoveryOvertakes: overtakes.filter((e) => recovering(e.rider, e.t) || recovering(e.passed, e.t)).length,
    lanesPerStation: mean(stations),
    falls: falls.length,
    fallsByCause: Object.groupBy(falls, (e) => e.cause ?? 'unknown'),
    quality,
  }
}

// The same seeds' measures, averaged.
function summary(heats) {
  const keys = ['timeSpread', 'timeRange', 'scoreSpread', 'scoreRange', 'overtakesPerKm', 'recoveryOvertakes']
  const out = Object.fromEntries(keys.map((k) => [k, round(mean(heats.map((h) => h[k])))]))
  out.lanesPerStation = round(mean(heats.map((h) => h.lanesPerStation)))
  out.fallsPerHeat = round(mean(heats.map((h) => h.falls)))
  const causes = new Set(heats.flatMap((h) => Object.keys(h.fallsByCause)))
  out.fallsByCause = Object.fromEntries(
    [...causes].sort().map((c) => [c, heats.reduce((s, h) => s + (h.fallsByCause[c]?.length ?? 0), 0)]),
  )
  // #63's hazard and gossip measures need told beliefs (#60, #61).
  out.crashesHeard = null
  out.crashesNotHeard = null
  out.toldChangedLine = null
  const q = ['passesOnSnow', 'closePasses', 'leadChanges', 'firstToSecond', 'firstToLast', 'within30']
  out.quality = Object.fromEntries(q.map((k) => [k, round(mean(heats.map((h) => h.quality[k])))]))
  out.quality.fallsPerRider = round(mean(heats.map((h) => h.quality.falls / h.riders)))
  const total = (key) => heats.reduce((n, h) => n + h.quality[key], 0)
  const passes = total('passesOnSnow') + total('rangePasses')
  for (const key of ['range', 'range1', 'range2'])
    out.quality[key + 'Share'] = passes ? round(total(key + 'Passes') / passes) : 0
  return out
}

// The policy without minds: v2, or v3 under the graded range, as the game races it (#328).
const RULE_POLICY = rulesetOf(values.rules).range === 2 ? 'v3' : 'v2'
const settings = (seed) => ({
  seed,
  riders: Number(values.riders),
  rules: values.rules,
  difficulty: values.difficulty === 'none' ? null : values.difficulty,
})

function raceV2(course, seed) {
  // Under the graded range the game's rivals race policy v3 (#323), so the minds are held to that.
  const setup = heatSetup(course, { ...settings(seed), policy: RULE_POLICY })
  const watch = qualityObserver()
  const lines = lineObserver()
  const { heat } = runHeat(course, setup.make(), {
    seed,
    rules: values.rules,
    start: setup.start,
    each: (h) => (watch.each(h), lines.each(h)),
    ...setup.options,
  })
  return { ...measure(course, heat, lines, watch.result(heat)), riders: heat.riders.length }
}

async function raceMinds(course, seed, engine, world, lattice) {
  const setup = heatSetup(course, { ...settings(seed), policy: 'mind' })
  const watch = qualityObserver()
  const lines = lineObserver()
  const entries = setup.make()
  const moves = watchMoves(entries.brains)
  const { heat, field } = await runMindHeat(course, entries, {
    seed,
    rules: values.rules,
    start: setup.start,
    each: (h) => (watch.each(h), lines.each(h)),
    engine,
    world,
    lattice,
    map: values.map === 'on',
    lines: setup.lines,
    brains: entries.brains,
    ...setup.options,
  })
  const quality = watch.result(heat)
  // heatRecord checks the heat records as relate:quality would store it.
  heatRecord(course, heat, quality, { ...settings(seed), policy: 'mind', start: setup.startType })
  return {
    ...measure(course, heat, lines, quality),
    riders: heat.riders.length,
    ...moves(heat, field.stats),
  }
}

const workers = Number(values.workers)
delete values.workers
const count = Number(values.seeds)
if (![workers, count].every((n) => Number.isSafeInteger(n) && n > 0))
  throw new Error('workers and seeds must be positive integers')
for (const key of ['senses', 'map'])
  if (!['on', 'off'].includes(values[key])) throw new Error(`--${key} must be on or off`)
const ids = values.courses.split(',')
const size = Math.min(count, workers)

// A stripe of seeds per worker, with its own engine and one world at a time.
async function stripe(index) {
  const engine = await mindEngine()
  const results = []
  for (const id of ids) {
    const course = makeCourse(grid, id)
    // Only the source lattice is immutable. Each heat still builds fresh private graphs.
    const lattice = courseLattice(course)
    const world = values.senses === 'on' ? await courseWorld(engine, course) : null
    const rows = []
    try {
      for (let seed = index + 1; seed <= count; seed += size) {
        rows.push({
          seed,
          v2: raceV2(course, seed),
          mind: await raceMinds(course, seed, engine, world, lattice),
        })
        console.error(id, 'finished seed', seed, 'of', count)
        await setImmediate() // let worker stderr drain between heats
      }
    } finally {
      await world?.free()
    }
    results.push(rows)
  }
  return results
}

function worker(index) {
  return new Promise((resolve, reject) => {
    const thread = new Worker(new URL(import.meta.url), { workerData: index, argv: process.argv.slice(2) })
    thread.once('message', resolve)
    thread.once('error', reject)
    thread.once('exit', (code) => reject(new Error('comparison worker exited without results: ' + code)))
  })
}

if (!isMainThread) parentPort.postMessage(await stripe(workerData))
else {
  const parts =
    size === 1 ? [await stripe(0)] : await Promise.all(Array.from({ length: size }, (_, i) => worker(i)))
  const report = ids.map((course, i) => {
    // Add floats in seed order regardless of completion order.
    const rows = parts.flatMap((part) => part[i]).sort((a, b) => a.seed - b.seed)
    const minds = rows.map((r) => r.mind)
    return {
      course,
      seeds: count,
      v2: { ...summary(rows.map((r) => r.v2)), ...moveSummary(null) },
      mind: { ...summary(minds), ...moveSummary(minds) },
    }
  })
  const table = (head, body) =>
    [head, head.map(() => '---'), ...body].map((cells) => `| ${cells.join(' | ')} |`).join('\n')

  if (values.json) console.log(JSON.stringify({ settings: values, report }))
  else
    for (const r of report) {
      console.log(
        `## ${r.course}: ${r.seeds} seeds, ${values.riders} riders, rules ${values.rules}, difficulty ${values.difficulty}, senses ${values.senses}, map ${values.map}\n`,
      )
      const flat = (s) => ({
        ...s,
        ...Object.fromEntries(Object.entries(s.quality).map(([k, v]) => [`quality.${k}`, v])),
      })
      const a = flat(r.v2)
      const b = flat(r.mind)
      const keys = Object.keys(a).filter((k) => k !== 'quality' && k !== 'fallsByCause')
      const show = (v) => (v === null || v === undefined ? 'n/a' : v)
      const body = keys.map((k) => [k, show(a[k]), show(b[k])])
      body.push(['fallsByCause', JSON.stringify(r.v2.fallsByCause), JSON.stringify(r.mind.fallsByCause)])
      console.log(table(['measure', `policy ${RULE_POLICY}`, 'mind'], body) + '\n')
    }
}
