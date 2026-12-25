// Minds against the rule policy (#63): the same eight riders from the cast, on the same seeds, raced
// once on policy v2 or v3 and once with a relate each (policy mind), with the measures #63 asks for.
//   node scripts/relate/compare.mjs [--courses logan-pass,rising-wolf,lake-mcdonald] [--seeds 100]
//     [--workers 1] [--riders 8] [--rules 2|3] [--difficulty normal|none] [--senses on|off] [--map on|off] [--json]
//     [--mind built|present | --candidate on] [--knows none|own|saw|down|marks] [--teach falls|strikes]
//     [--seed-start 1] [--fps unpaced|60|30] [--ablate trunks,knows-marks,teach-falls,present,placebo]
//     [--split trunks,knows-marks,teach-falls,placebo] [--learning off] [--save-baseline FILE | --baseline FILE]
// --fps draws at that rate with the game's budgets. As in the game, the race worker's time costs no
// frame, so a paced heat repeats exactly too.
// The mind column is the mind the game opens by default (built): a rider goes round a tree its own graph
// says was struck, and nothing else on its map steers it. --knows says how a rider comes to know a struck
// tree (saw) and --teach whether a strike must end in a fall to teach (strikes). They hold for the mind
// column and for every arm that does not set them itself.
// --ablate races each named arm beside it, the mind column with one thing changed: trunks learns of no
// tree, knows-own, knows-saw, knows-down, knows-marks, teach-falls and teach-strikes set how it learns,
// and present is the mind before this one, which steered by its map, its snow, its trials of shortcuts and
// what its tactics earned. An arm equal to the mind column as flagged is refused, and so are trunks and
// knows-own together: a rider is past every tree it struck itself, so they race the same heats.
// placebo switches nothing off and gives the minds other random draws: what it changes is chance. The built
// mind draws only what a rider believes of the snow before the start, so there it changes few finish times and
// is no measure of the noise. repeat reruns the mind and must change nothing.
// --mind present puts that earlier mind in the mind column. Only then does --ablate or --split take
// map, knowledge (which keeps public prices), payoffs and what-if: each switches off a part that the
// built mind leaves off already.
// --seed-list 5,2,8 replaces --seed-start and --seeds and preserves that order.
// --ablate map keeps the private graph for shortcut trials. Use --save-baseline to
// reuse the v2 and mind heats later with --baseline and a new --ablate. A baseline is only taken for the
// same mind, learning in the same way.
// --candidate on makes the mind column the candidate of ./comparison-plan.mjs, with its trunks and fork
// entrances from ./stand-in.mjs, and allows --ablate trunks,entry,hazards,present: the candidate with
// one change each, present being the mind of --mind present. Its trunk rows are the ones the first
// experiments raced, which also left the trial of a shortcut on. A stand-in that rounds and merges as a
// graph does races the built mind's heats event for event (tests/minds-equal.test.js). The candidate's rows
// can differ from the graph's in a last digit, and it lines up for forks.
// The candidate takes five flags, for the mind column and every arm that does not set them itself:
//   --knows own|saw|down|marks|heard   how a rider comes to know a struck trunk (saw)
//   --teach falls|strikes              whether a strike must end in a fall to teach (falls)
//   --payoffs on|off                   whether it acts on learned payoffs (on)
//   --late on|off                      whether what a turn perceives waits for the rider's next turn (on)
//   --entry all|clear|chase|off        who lines up early for a fork: everyone, a rider that finds the
//                                      way clear, one that also has a rival to catch, or nobody (all)
// and the arms knows-<level>, teach-falls, teach-strikes, late-on, late-off, entry-all, entry-clear,
// entry-chase and entry-off, each the candidate with that one thing set. The arm entry is entry-off. An
// arm equal to the candidate as flagged is refused, and so are trunks and knows-own together. present
// always acts on payoffs and tries shortcuts, so under --payoffs off it changes that too.
// trunksKnown counts trunks learned, from the riders' graphs or the stand-in's store, n/a for a mind that
// learns of none, linedUp the riders given an entrance and startFalls the falls in the
// first 100 m. They are diagnostics, and no evidence of an effect. So are two fields of each heat in a
// saved baseline, null without entrances: linedUpAt, who was first given which entrance and where, and
// asked, how many pairs of rider and entrance had a turn inside its row. finishes there is every rider's
// finish time. decided, null for a mind that does not learn from its graph, has one entry for each hold a
// rider took for a tree: who, how far down the course, how it knew, and the heat clock when an intent first
// carried it. It is a decision and no turn of the skis, and a diagnostic too. knownTreeFalls counts
// knowledge that came too late to use: read it with knownInTimeTreeFalls and knownNoticeMean.
// --learning on requires cross-heat recall. No mind in this build has it, so it is refused before any heat
// is raced. With it each arm has its own serial session
// across courses and seeds in the order requested. Add learning to --ablate to
// compare it with fresh minds in every heat.
// --split races two more heats a seed for each named arm. Half the minds have the mind column's setting
// and half the arm's, then the halves swap (split-field.mjs). Read both kinds of arm with effects.mjs.
// --json also gives switches: what the mind column and each arm had on or off, as they were raced. Under
// splitChanges is only what a split arm changes for half the field.
// A heat that fails ends the job with an error that names it, and then there is no report and no baseline.
// --json also gives code, a digest of the code that raced, and with a baseline its key. The saved baseline
// holds both too, with the control, the settings and the switches, so that effects.mjs can tell whether a
// report and a baseline are of one run.
// --senses off races the minds without the course's world relate, so they see no snow.
// --map off keeps sightings and learned tactics but omits the private routes.
// --rules 3 races the graded range, where both sides shoot as policy v3 and the first races v3 (#328).
// scripts/relate/gossip.mjs compares the same listener with and without a friendly scout.
import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { setImmediate } from 'node:timers/promises'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import {
  BUILT_FLAGS,
  CANDIDATE_FLAGS,
  baselineKey,
  codeDigest,
  columnMind,
  comparisonArms,
  racedSwitches,
  seedList,
  splitArms,
} from './comparison-plan.mjs'
import { SOURCES } from './stand-in.mjs'
import {
  decisions,
  finishTimes,
  learnedFrom,
  lineObserver,
  pairedMoves,
  startFalls,
  treeFalls,
  trunksIn,
  watchMoves,
  moveSummary,
} from './mind-measures.mjs'
import { parseArgs } from 'node:util'
import { makeCourse } from '../../src/geo.js'
import { rulesetOf } from '../../src/race.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { grid, heatRecord, heatSetup, runHeat } from './heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from './minds-runner.mjs'
import { qualityObserver } from './race-quality.mjs'
import {
  INTERVAL,
  SPLIT_MEASURES,
  estimate,
  passObserver,
  splitDifference,
  splitHeat,
  splitSwitches,
} from './split-field.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'logan-pass,rising-wolf,lake-mcdonald' },
    workers: { type: 'string', default: String(Math.min(12, availableParallelism())) },
    seeds: { type: 'string' },
    'seed-start': { type: 'string' },
    'seed-list': { type: 'string' },
    ablate: { type: 'string' },
    split: { type: 'string' },
    fps: { type: 'string', default: 'unpaced' },
    learning: { type: 'string', default: 'off' },
    candidate: { type: 'string', default: 'off' },
    mind: { type: 'string' },
    knows: { type: 'string' },
    teach: { type: 'string' },
    payoffs: { type: 'string' },
    late: { type: 'string' },
    entry: { type: 'string' },
    'save-baseline': { type: 'string' },
    baseline: { type: 'string' },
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

const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)
const sd = (xs) => {
  const m = mean(xs)
  return xs.length > 1 ? Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)) : 0
}
const round = (v, n = 1000) => (v === null ? null : Math.round(v * n) / n)

// The measures of one raced heat.
function measure(course, heat, lines, quality, lattice, { memory, entry, known } = {}) {
  const learned = known ? learnedFrom(known, heat, lines.places) : memory?.learned()
  const times = heat.riders.map((r) => r.finishedAt).filter((t) => t !== null)
  const scores = heat.riders.map((r) => r.race.score)
  const mistakes = heat.events.filter((e) => e.kind === 'fall' || e.kind === 'miss')
  const recovering = (id, t) => mistakes.some((e) => e.rider === id && e.t <= t && t - e.t <= RECOVERY)
  const overtakes = heat.events.filter((e) => e.kind === 'overtake')
  const falls = heat.events.filter((e) => e.kind === 'fall')
  const stations = [...lines.lanes.values()].map((s) => s.size)
  return {
    // The mean over the riders who finished, and how many did not. A heat still running after the
    // runner's limit throws, so today every heat that gets here has 0 of them.
    finishTime: mean(times),
    unfinished: heat.riders.length - times.length,
    winnerTime: heat.standings()[0].finishedAt,
    timeSpread: sd(times),
    timeRange: Math.max(...times) - Math.min(...times),
    scoreSpread: sd(scores),
    scoreRange: Math.max(...scores) - Math.min(...scores),
    overtakesPerKm: overtakes.length / Number(course.km),
    recoveryOvertakes: overtakes.filter((e) => recovering(e.rider, e.t) || recovering(e.passed, e.t)).length,
    lanesPerStation: mean(stations),
    ridden: lines.ridden,
    shortcuts: heat.events
      .filter((e) => e.kind === 'fork' && e.branch === 'shortcut')
      .map((e) => e.rider + '@' + e.line),
    shoves: heat.events.filter((e) => e.kind === 'shove').length,
    towSeconds: heat.riders.reduce((s, r) => s + r.towSeconds, 0),
    winner: heat.standings()[0].id,
    falls: falls.length,
    fallsByCause: Object.groupBy(falls, (e) => e.cause ?? 'unknown'),
    ...treeFalls(heat.events, lattice.trees, learned, lines.places),
    startFalls: startFalls(heat.events),
    linedUp: entry?.linedUp().length ?? 0,
    meanFinish: mean(times),
    quality,
    linedUpAt: entry?.linedUpAt() ?? null,
    asked: entry?.asked() ?? null,
    finishes: finishTimes(heat.riders),
    decided: known
      ? decisions(heat.intents).map(({ rider, d, how, t }) => ({ rider, d, how, t: round(t) }))
      : null,
  }
}

// The same seeds' measures, averaged.
function summary(heats) {
  const keys = ['timeSpread', 'timeRange', 'scoreSpread', 'scoreRange', 'overtakesPerKm', 'recoveryOvertakes']
  const known = (key) => round(mean(heats.map((h) => h[key]).filter((v) => v !== null)))
  const out = {
    finishTime: known('finishTime'),
    unfinishedPerHeat: known('unfinished'),
    winnerTime: known('winnerTime'),
    ...Object.fromEntries(keys.map((k) => [k, round(mean(heats.map((h) => h[k])))])),
  }
  out.lanesPerStation = round(mean(heats.map((h) => h.lanesPerStation)))
  out.shortcutsPerHeat = round(mean(heats.map((h) => h.shortcuts.length)))
  out.shovesPerHeat = round(mean(heats.map((h) => h.shoves)))
  out.towSecondsPerHeat = round(mean(heats.map((h) => h.towSeconds)))
  out.fallsPerHeat = round(mean(heats.map((h) => h.falls)))
  out.treeFallsPerHeat = round(mean(heats.map((h) => h.treeFalls)))
  out.repeatTreeFallsPerHeat = round(mean(heats.map((h) => h.repeatTreeFalls)))
  // Null for riders without a store of trunks.
  const stored = heats.every((h) => h.trunksKnown)
  out.knownTreeFallsPerHeat = stored ? round(mean(heats.map((h) => h.knownTreeFalls))) : null
  out.knownInTimeTreeFallsPerHeat = stored ? round(mean(heats.map((h) => h.knownInTimeTreeFalls))) : null
  // Metres, over all known falls of all heats: null when there was none.
  out.knownNoticeMean = stored ? round(mean(heats.flatMap((h) => h.knownNotice))) : null
  for (const source of SOURCES)
    out['trunksKnown.' + source] = stored ? round(mean(heats.map((h) => h.trunksKnown[source]))) : null
  out.startFallsPerHeat = round(mean(heats.map((h) => h.startFalls)))
  out.linedUpPerHeat = round(mean(heats.map((h) => h.linedUp)))
  out.meanFinish = round(mean(heats.map((h) => h.meanFinish)))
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

// The mind column in words, read off the options it is opened with, so that it says what is raced.
function described() {
  const { mind } = arms
  const said = (keys) => keys.map((key) => `${key} ${mind[key] === false ? 'off' : 'on'}`)
  const parts = said(['routes', 'hazards', 'veto', 'trials', 'payoffs'])
  if (values.candidate === 'on')
    return `candidate on (knows ${values.knows}, teach ${values.teach}, late ${values.late}, entry ${values.entry}, ${parts.join(', ')})`
  const learns = values.mind === 'built' ? [`knows ${mind.knows}`, `teach ${mind.teach}`] : ['knows none']
  return `mind ${values.mind} (${[...learns, ...parts].join(', ')})`
}

// The policy without minds: v2, or v3 under the graded range, as the game races it (#328).
const RULE_POLICY = rulesetOf(values.rules).range === 2 ? 'v3' : 'v2'
const settings = (seed) => ({
  seed,
  riders: Number(values.riders),
  rules: values.rules,
  difficulty: values.difficulty === 'none' ? null : values.difficulty,
})

function raceControl(course, seed, lattice) {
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
  return { ...measure(course, heat, lines, watch.result(heat), lattice), riders: heat.riders.length }
}

async function raceField(course, seed, engine, world, lattice, arm, also = () => {}) {
  const setup = heatSetup(course, { ...settings(seed), policy: 'mind' })
  const watch = qualityObserver()
  const lines = lineObserver()
  const entries = setup.make()
  const moves = watchMoves(entries.brains)
  const sources = {}
  const { heat, field } = await runMindHeat(course, entries, {
    seed,
    rules: values.rules,
    start: setup.start,
    each: (h) => (watch.each(h), lines.each(h), also(h)),
    engine,
    world,
    lattice,
    ...arm,
    trunks: arm.trunks && ((heat) => (sources.memory = arm.trunks(heat))),
    entry: arm.entry && ((heat) => (sources.entry = arm.entry(heat))),
    // What riders learned from their own graphs is read from those, once the heat is over.
    ...(!arm.trunks &&
      !arm.perRider &&
      arm.knows !== 'none' && {
        async onDone(field) {
          sources.known = {}
          for (const rider of field.minds()) sources.known[rider.id] = await trunksIn(engine, rider)
        },
      }),
    fps: values.fps,
    lines: setup.lines,
    brains: entries.brains,
    ...setup.options,
  })
  // Once the engine stops, riders race on without their minds, and the heat would pass for the arm's.
  if (!field || field.stats.failed) throw new Error('Relate stopped, so the riders raced without their minds')
  const quality = watch.result(heat)
  // heatRecord checks the heat records as relate:quality would store it.
  heatRecord(course, heat, quality, { ...settings(seed), policy: 'mind', start: setup.startType })
  return { heat, lines, quality, sources, moves: () => moves(heat, field.stats) }
}

async function raceMinds(course, seed, engine, world, lattice, arm) {
  const raced = await raceField(course, seed, engine, world, lattice, arm)
  const { heat, lines, quality, sources, moves } = raced
  return {
    ...measure(course, heat, lines, quality, lattice, sources),
    riders: heat.riders.length,
    ...moves(),
  }
}

// The two heats of a split field. `off` holds the switches of a rider without the feature.
async function raceSplit(course, seed, engine, world, lattice, off) {
  const heats = []
  for (const swap of [0, 1]) {
    const passes = passObserver()
    const arm = { ...arms.mind, perRider: splitSwitches(off, swap) }
    const { heat } = await raceField(course, seed, engine, world, lattice, arm, passes.each)
    heats.push(splitHeat(heat, passes.made, swap))
  }
  return heats
}

// The report of one split arm: each seed's heats and difference, and the estimate over seeds.
function splitReport(rows, name) {
  const seeds = rows.map(({ seed, split }) => ({
    seed,
    heats: split[name],
    difference: splitDifference(split[name]),
  }))
  const effects = SPLIT_MEASURES.map((key) => [key, estimate(seeds.map((s) => s.difference[key]))])
  return { interval: INTERVAL, effects: Object.fromEntries(effects), seeds }
}

const workers = Number(values.workers)
delete values.workers
const seeds = seedList(values)
const count = seeds.length
values.seeds = String(count)
if (!Number.isSafeInteger(workers) || workers <= 0) throw new Error('workers must be a positive integer')
for (const key of ['senses', 'map', 'learning', 'candidate'])
  if (!['on', 'off'].includes(values[key])) throw new Error(`--${key} must be on or off`)
if (!['unpaced', '30', '60'].includes(values.fps)) throw new Error('--fps expects unpaced, 60 or 30')
const ids = values.courses.split(',')
if (values.candidate === 'off') values.mind = columnMind(values)
const arms = comparisonArms(values)
const halved = splitArms(values)
const switches = racedSwitches(arms, halved)
const usual = { candidate: CANDIDATE_FLAGS, built: BUILT_FLAGS, present: {} }[values.mind ?? 'candidate']
for (const [flag, value] of Object.entries(usual)) values[flag] ??= value
const features = Object.keys(arms).filter((name) => name !== 'mind')
const splits = Object.keys(halved)
const size = values.learning === 'on' ? 1 : Math.min(count, workers)
if (values.baseline && (!(features.length + splits.length) || values['save-baseline']))
  throw new Error('use --baseline with --ablate or --split and without --save-baseline')

// Races one heat of an arm, or the two of a split. What fails says which heat it was, to race again alone.
async function named(course, seed, arm, race) {
  try {
    return await race()
  } catch (cause) {
    const pacing = values.fps === 'unpaced' ? 'unpaced' : values.fps + ' fps'
    const heat = `${course.id}, seed ${seed}, rules ${values.rules}, ${pacing}, ${arm}`
    throw new Error(`the heat of ${heat} failed: ${cause?.message ?? cause}`, { cause })
  }
}

// Throws unless a course has every heat it was asked for, each with a control, a mind and every arm.
function checkWhole(course, rows) {
  const columns = ['v2', 'mind', ...features]
  for (const [i, seed] of seeds.entries()) {
    const row = rows[i]
    const lacks = columns.filter((name) => !row?.[name]).concat(splits.filter((n) => !row?.split?.[n]))
    if (row?.seed !== seed || lacks.length)
      throw new Error(`${course}, seed ${seed}: no heat of ${lacks.join(', ') || 'this seed'}`)
  }
  if (rows.length !== count) throw new Error(`${course}: ${rows.length} heats a column for ${count} seeds`)
}

// A stripe of seeds per worker, with its own engine and one world at a time.
async function stripe(index) {
  const engine = await mindEngine({ worker: true })
  const results = []
  for (const id of ids) {
    const course = makeCourse(grid, id)
    // Only the source lattice is immutable. Each heat still builds fresh private graphs.
    const lattice = courseLattice(course)
    const world = values.senses === 'on' ? await courseWorld(engine, course) : null
    if (values.senses === 'on' && !world) throw new Error(`the world of ${id} did not open`)
    const rows = []
    try {
      for (let i = index; i < count; i += size) {
        const seed = seeds[i]
        const row = { i, seed }
        if (!values.baseline) {
          row.v2 = await named(course, seed, 'the control', () => raceControl(course, seed, lattice))
          row.mind = await named(course, seed, 'mind', () =>
            raceMinds(course, seed, engine, world, lattice, arms.mind),
          )
        }
        for (const name of features)
          row[name] = await named(course, seed, 'arm ' + name, () =>
            raceMinds(course, seed, engine, world, lattice, arms[name]),
          )
        if (splits.length) row.split = {}
        for (const name of splits)
          row.split[name] = await named(course, seed, 'split ' + name, () =>
            raceSplit(course, seed, engine, world, lattice, halved[name]),
          )
        rows.push(row)
        console.error(id, 'finished seed', seed, '(' + (i + 1) + ' of ' + count + ')')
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
  const key = values.baseline || values['save-baseline'] ? baselineKey(values, seeds) : null
  const run = { control: RULE_POLICY, settings: values, switches, code: codeDigest() }
  const saved = values.baseline && JSON.parse(readFileSync(values.baseline, 'utf8'))
  if (saved && saved.key !== key) throw new Error('baseline code, settings or ordered seeds differ')
  const parts =
    size === 1 ? [await stripe(0)] : await Promise.all(Array.from({ length: size }, (_, i) => worker(i)))
  const baseline = []
  const report = ids.map((course, i) => {
    // Add floats in the requested order regardless of worker completion order.
    const rows = parts.flatMap((part) => part[i]).sort((a, b) => a.i - b.i)
    if (saved)
      for (const row of rows) {
        const entry = saved.baseline[i][row.i]
        if (entry.seed !== row.seed) throw new Error('baseline seed mismatch')
        row.v2 = entry.v2
        row.mind = entry.mind
      }
    checkWhole(course, rows)
    if (values['save-baseline']) baseline.push(rows.map(({ i, ...observations }) => observations))
    const minds = rows.map((r) => r.mind)
    const mind = { ...summary(minds), ...moveSummary(minds) }
    const ablations = {}
    for (const name of features) {
      const off = rows.map((r) => r[name])
      const paired = pairedMoves(rows.map((r) => ({ seed: r.seed, on: r.mind, off: r[name] })))
      ablations[name] = { paired, off: { ...summary(off), ...moveSummary(off) } }
    }
    mind.mapLaneChanges = ablations.map?.paired.differentLanes ?? null
    return {
      course,
      seeds: count,
      v2: { ...summary(rows.map((r) => r.v2)), ...moveSummary(null), mapLaneChanges: null },
      mind,
      ablations,
      ...(splits.length && { split: Object.fromEntries(splits.map((n) => [n, splitReport(rows, n)])) }),
    }
  })
  if (values['save-baseline'])
    writeFileSync(values['save-baseline'], JSON.stringify({ key, ...run, baseline }))
  const table = (head, body) =>
    [head, head.map(() => '---'), ...body].map((cells) => `| ${cells.join(' | ')} |`).join('\n')

  if (values.json) console.log(JSON.stringify({ ...run, ...(key && { key }), seeds, report }))
  else
    for (const r of report) {
      console.log(
        `## ${r.course}: ${r.seeds} seeds, ${values.riders} riders, rules ${values.rules}, fps ${values.fps}, difficulty ${values.difficulty}, senses ${values.senses}, map ${values.map}, learning ${values.learning}, ${described()}, seeds ${values['seed-list'] ?? seeds[0] + '–' + seeds.at(-1)}\n`,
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
      console.log(
        'trunksKnown, linedUpPerHeat and startFallsPerHeat are diagnostics, and no evidence of an effect on their own.\n',
      )
      for (const [name, { paired, off }] of Object.entries(r.ablations)) {
        console.log(`### ${name} on and off\n`)
        console.log(
          `Different ridden lanes at ${paired.differentLanes} of ${paired.matchedStations} matched rider-stations, across ${paired.differentRiders} rider-heats and ${paired.differentHeats} heats. Different shortcut choices at ${paired.differentShortcuts} forks. Winner changed in ${paired.differentWinners} heats.\n`,
        )
        const other = flat(off)
        const measures = [
          'finishTime',
          'winnerTime',
          'lanesPerStation',
          'shortcutsPerHeat',
          'shovesPerHeat',
          'towSecondsPerHeat',
          'fallsPerHeat',
          'treeFallsPerHeat',
          'repeatTreeFallsPerHeat',
          'knownTreeFallsPerHeat',
          'knownInTimeTreeFallsPerHeat',
          'knownNoticeMean',
          'startFallsPerHeat',
          'linedUpPerHeat',
          'meanFinish',
          'overtakesPerKm',
          ...Object.keys(r.mind.quality).map((k) => 'quality.' + k),
        ]
        console.log(
          table(
            ['measure', 'on', 'off', 'on minus off'],
            measures.map((k) => {
              const both = b[k] !== null && other[k] !== null
              return [name + '.' + k, show(b[k]), show(other[k]), both ? round(b[k] - other[k]) : 'n/a']
            }),
          ) + '\n',
        )
      }
      for (const [name, { interval, effects, seeds }] of Object.entries(r.split ?? {})) {
        console.log(`### ${name} on for half the riders and off for the other half\n`)
        console.log(`Mean per rider over ${seeds.length} seeds, two heats each. ${interval}.\n`)
        const body = SPLIT_MEASURES.map((key) => {
          const e = effects[key]
          const spread = e?.interval ? e.interval.map((v) => round(v)).join(' to ') : null
          return [key, show(round(e?.mean ?? null)), show(round(e?.error ?? null)), show(spread)]
        })
        console.log(table(['measure', 'on minus off', 'standard error', '95% interval'], body) + '\n')
        const halves = seeds.map(
          ({ seed, heats: [{ on, off }] }) => `${seed}: ${on.riders.join(' ')} / ${off.riders.join(' ')}`,
        )
        console.log(`On first / off first, by seed:\n\n${halves.join('\n')}\n`)
      }
    }
}
