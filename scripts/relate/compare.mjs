// Minds against policy v2 (#63): the same eight riders from the cast, on the same seeds, raced
// once on policy v2 and once with a relate each (policy mind), with the measures #63 asks for.
//   node scripts/relate/compare.mjs [--courses logan-pass,rising-wolf,lake-mcdonald] [--seeds 100]
//     [--riders 8] [--rules 2] [--difficulty normal|none] [--senses on|off] [--json]
// --senses off races the minds without the course's world relate, so they see no snow.
// Gossip and learning (#60, #61) are not built yet, so there is no switch for them, and the
// measures that need a told belief are reported as null. Deterministic for a seed list: a mind
// heat awaits each turn in the frame it starts, so it repeats from its seed.
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { LANES, stationAt } from '../../src/relate/lattice.js'
import { grid, heatRecord, heatSetup, runHeat } from './heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from './minds-runner.mjs'
import { qualityObserver } from './race-quality.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'logan-pass,rising-wolf,lake-mcdonald' },
    seeds: { type: 'string', default: '100' },
    riders: { type: 'string', default: '8' },
    rules: { type: 'string', default: '2' },
    difficulty: { type: 'string', default: 'normal' },
    senses: { type: 'string', default: 'on' },
    json: { type: 'boolean', default: false },
  },
})

// A rider recovering from a mistake: one that fell or missed a gate this many seconds before
// the overtake it is part of.
const RECOVERY = 5

const laneOf = (lateral) =>
  LANES.reduce((best, x, i) => (Math.abs(x - lateral) < Math.abs(LANES[best] - lateral) ? i : best), 0)

// Lanes and mistakes over a heat, observed tick by tick beside the race-quality observer.
function lineObserver() {
  const lanes = new Map()
  function each(heat) {
    for (const r of heat.riders) {
      // The piste only: a fork's branch is a line of its own.
      if (r.race.phase !== 'ski' || r.race.line) continue
      const st = stationAt(r.race.d)
      if (!lanes.has(st)) lanes.set(st, new Set())
      lanes.get(st).add(laneOf(r.race.lateral))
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
  return out
}

const settings = (seed) => ({
  seed,
  riders: Number(values.riders),
  rules: values.rules,
  difficulty: values.difficulty === 'none' ? null : values.difficulty,
})

function raceV2(course, seed) {
  const setup = heatSetup(course, { ...settings(seed), policy: 'v2' })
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

async function raceMinds(course, seed, engine, world) {
  const setup = heatSetup(course, { ...settings(seed), policy: 'mind' })
  const watch = qualityObserver()
  const lines = lineObserver()
  const entries = setup.make()
  const { heat, field } = await runMindHeat(course, entries, {
    seed,
    rules: values.rules,
    start: setup.start,
    each: (h) => (watch.each(h), lines.each(h)),
    engine,
    world,
    lines: setup.lines,
    brains: entries.brains,
    ...setup.options,
  })
  const quality = watch.result(heat)
  // heatRecord checks the heat records as relate:quality would store it.
  heatRecord(course, heat, quality, { ...settings(seed), policy: 'mind', start: setup.startType })
  const intents = heat.intents?.length ?? 0
  return {
    ...measure(course, heat, lines, quality),
    riders: heat.riders.length,
    intents,
    turns: field.stats.turns,
    errors: field.stats.errors,
  }
}

const engine = await mindEngine()
const seeds = Array.from({ length: Number(values.seeds) }, (_, i) => i + 1)
const report = []
for (const id of values.courses.split(',')) {
  const course = makeCourse(grid, id)
  const world = values.senses === 'on' ? await courseWorld(engine, course) : null
  try {
    const v2 = seeds.map((seed) => raceV2(course, seed))
    const minds = []
    for (const seed of seeds) minds.push(await raceMinds(course, seed, engine, world))
    report.push({
      course: id,
      seeds: seeds.length,
      v2: summary(v2),
      mind: {
        ...summary(minds),
        intentsPerHeat: round(mean(minds.map((h) => h.intents))),
        turnsPerHeat: round(mean(minds.map((h) => h.turns))),
        errors: minds.reduce((s, h) => s + h.errors, 0),
      },
    })
  } finally {
    await world?.free()
  }
}

const table = (head, body) =>
  [head, head.map(() => '---'), ...body].map((cells) => `| ${cells.join(' | ')} |`).join('\n')

if (values.json) console.log(JSON.stringify({ settings: values, report }))
else
  for (const r of report) {
    console.log(
      `## ${r.course}: ${r.seeds} seeds, ${values.riders} riders, rules ${values.rules}, difficulty ${values.difficulty}, senses ${values.senses}\n`,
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
    for (const k of ['intentsPerHeat', 'turnsPerHeat', 'errors']) body.push([k, '—', r.mind[k]])
    console.log(table(['measure', 'policy v2', 'mind'], body) + '\n')
  }
