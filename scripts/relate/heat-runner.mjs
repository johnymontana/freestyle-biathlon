// The one way scripts run a headless heat: load the grid, build the field, step it to the finish.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../src/terrain.js'
import { Heat, parTimes, pursuitDelays } from '../../src/heat.js'
import { baseline, rival, v2, v3 } from '../../src/rivals/policy.js'
import { minded } from '../../src/rivals/minded.js'
import { castEntries, heatRules } from '../../src/rivals/field.js'
import { TRAITS, cast as castList } from '../../src/rivals/personas.js'
import { difficultyCast, directed, director } from '../../src/rivals/director.js'
import { LINES_FORMAT, parFor as linesParFor } from '../../src/relate/lines.js'
import { randomFrom } from '../../src/botany.js'
import { rulesetOf } from '../../src/race.js'
import { guardSeed } from './held-out.mjs'
import { causeObserver } from './range-measures.mjs'
import { formatOf } from '../../src/formats.js'
import { qualityObserver } from './race-quality.mjs'
import { player } from './players.mjs'

const data = gunzipSync(readFileSync(new URL('../../src/assets/geo/glacier.bin', import.meta.url)))
export const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))

// The Race counters every report and golden summary carries.
export const riderStats = [
  'gates',
  'hits',
  'bulls',
  'tricks',
  'stomps',
  'woods',
  'gems',
  'passes',
  'treeHits',
  'score',
]

// The heats file format. Format 2 gives tree strikes their own event kind, 'tree';
// format 3 writes each heat's km as a number; format 4 adds each heat's rules, start and
// race-quality measures, and each rider's player level, within30 and branches.
export const HEATS_FORMAT = 4

const dt = 1 / 60
// Race seconds after which a heat counts as unfinished.
export const LIMIT = 900

// A rider's Race counters and finish time, as heats files and golden summaries record them.
export const riderRecord = (rider) => ({
  ...Object.fromEntries(riderStats.map((f) => [f, rider.race[f]])),
  time: rider.finishedAt,
})

// The fixed eight-rider field of skill, risk, aggression, accuracy and flair that the golden
// heats and the line bake race.
export const baselineField = [
  [0.95, 0.2, 0.3, 0.9, 0.3],
  [0.85, 0.7, 0.6, 0.8, 0.8],
  [0.75, 0.5, 0.5, 0.7, 0.5],
  [0.65, 0.9, 0.8, 0.6, 0.9],
  [0.55, 0.3, 0.2, 0.5, 0.2],
  [0.9, 0.6, 0.9, 0.45, 0.6],
  [0.7, 0.1, 0.4, 0.95, 0.1],
  [0.5, 0.8, 0.7, 0.4, 0.7],
].map(([skill, risk, aggression, accuracy, flair]) => ({ skill, risk, aggression, accuracy, flair }))

export const entriesFromPersonas = (personas) =>
  personas.map((persona, i) => ({
    id: 'r' + (i + 1),
    name: 'Rider ' + (i + 1),
    persona,
    drive: baseline(persona),
  }))

// Steps a heat until everyone finishes, calling each(heat) after every update; returns the heat
// and its update count. A heat still running after `limit` race seconds throws, so no caller
// records an unfinished heat.
// penalties: hold misses under rules 1 too, as a Quick Run heat under ?rules=1 does (heatRules). format: the
// Heat's win rule, 'race' or 'showoff' (#193).
export function runHeat(
  course,
  entries,
  { seed, rules = '1', start, penalties = null, format = 'race', each = () => {}, limit = LIMIT },
) {
  guardSeed(seed, 'runHeat')
  const heat = new Heat(course, entries, { seed, rules, start, penalties, format })
  let updates = 0
  for (; heat.clock < limit && !heat.done; updates++) {
    heat.update(dt, new Set(), 0)
    each(heat)
  }
  if (!heat.done) throw new Error(`${course.id} seed ${seed}: heat unfinished after ${limit} s`)
  return { heat, updates }
}

// A course's baked lines (#40), read from disk; null when the course has none. A file of another
// format throws, as the game would refuse it.
export function linesFor(course) {
  let baked
  try {
    baked = JSON.parse(readFileSync(new URL(`../../src/assets/lines/${course.id}.json`, import.meta.url)))
  } catch {
    return null
  }
  if (baked.format !== LINES_FORMAT)
    throw new Error(
      `baked lines for ${course.id} are format ${baked.format}, not ${LINES_FORMAT}: run pnpm relate:bake`,
    )
  return baked
}

// The baked par times for a course (#41) under a rules version (#260); null when the course has
// none.
export const parFor = (course, rules = '1') => linesParFor(linesFor(course), rules)

// The fields a heats file can race: seeded baseline riders, or riders from the cast on the
// tuned rival policy, policy v2 (#152) or policy v3 (#323) and the baked lines, as a Quick Run
// heat races them (#52, #53).
const CAST_POLICIES = { rival, v2, v3 }
export const POLICIES = ['baseline', ...Object.keys(CAST_POLICIES), 'mind']

// A heat's start from a type name. A pursuit takes its delays from the baked par times
// (pursuit: 'par') or from the previous mass-start heat of the same field (pursuit: 'heat').
// make() returns fresh entries, so the previous heat shares no driver state with this one.
export function startFor(type, course, make, { seed, rules, pursuit = 'heat', penalties = null }) {
  if (type !== 'pursuit') return { type }
  const par = pursuit === 'par' && parFor(course, rules)
  if (par) return { type, delays: pursuitDelays(parTimes(par, make())) }
  // runHeat refuses a held-out seed, so one that this sum reaches too.
  // The previous heat is the same field on another seed, so its gaps carry that heat's luck.
  const { heat } = runHeat(course, make(), { seed: seed + 100000, rules, penalties })
  // runHeat refuses an unfinished heat, so every rider has a finish time.
  const expected = Object.fromEntries(heat.riders.map((r) => [r.id, r.finishedAt]))
  return { type, delays: pursuitDelays(expected) }
}

const between = (random, lo, hi) => lo + (hi - lo) * random()

// The seeded field of the heats and quality tools, so a course and seed always give the same riders.
export function fieldFor(run, seed, riders) {
  const random = randomFrom(Math.imul(seed, 7919) + run)
  return entriesFromPersonas(
    Array.from({ length: riders }, () => ({
      skill: between(random, 0.45, 0.95),
      risk: random(),
      aggression: random(),
      accuracy: between(random, 0.4, 0.95),
      flair: random(),
    })),
  )
}

// The fields a minds heat races (#59): riders from the cast on the minded policy, policy v2
// whose tactic a rider's mind may name. Only simulateMinds in ./minds-runner.mjs races it, since
// a mind answers asynchronously; to simulate() it is policy v2. Under the graded range a minded rider
// shoots as policy v3 does, as src/main.js races it (#328).
const mindedUnder = (rules) => {
  const graded = rulesetOf(rules).range === 2
  return (p, baked) => minded(p, baked, undefined, { graded })
}

// The entries, Heat options and start of one heat of the seeded field, as simulate() races it.
// make() returns fresh entries each call.
export function heatSetup(
  course,
  {
    seed,
    riders,
    level = null,
    rules = '1',
    start = 'mass',
    pursuit = 'heat',
    policy = 'baseline',
    difficulty = null,
    format = null,
  },
) {
  if (!POLICIES.includes(policy)) throw new Error(`unknown policy ${policy}; expected one of ${POLICIES}`)
  if (difficulty && policy !== 'v2' && policy !== 'v3' && policy !== 'mind')
    throw new Error('a difficulty needs policy v2, v3 or mind')
  const cast = CAST_POLICIES[policy] ?? (policy === 'mind' ? mindedUnder(rules) : undefined)
  const baked = cast && linesFor(course)
  if (cast && !baked) throw new Error(`${course.id} has no baked lines for the ${policy} policy`)
  // A cast field races as a Quick Run heat does, with its lanes and miss holds.
  const event = format && formatOf(format)
  const options = {
    ...(cast ? heatRules : {}),
    ...(event && { format: event.heat, penalties: event.misses }),
  }
  if (event) {
    start = event.start
    if (event.solo) riders = 1
  }
  // A minded field's brains by rider id, for simulateMinds: the director's wrapper hides drive.brain.
  const make = () => {
    const field = difficulty ? { cast: difficultyCast(difficulty, castList) } : {}
    const brains = new Map()
    const drive = (p) => {
      const d = cast(p, baked)
      if (d.brain) brains.set(p.id, d.brain)
      return d
    }
    const entries = cast
      ? castEntries(course, riders, seed, { ...field, drive })
      : fieldFor(course.run, seed, riders)
    // The scripted player replaces rider r1, mind and all.
    if (level) brains.delete(entries[0].id)
    if (level)
      Object.assign(entries[0], {
        id: 'you',
        name: 'Player (' + level + ')',
        persona: null,
        // The scripted player keeps the centre, as the player does in the game.
        lane: undefined,
        drive: player(level),
      })
    const made = difficulty ? directed(entries, director({ player: 'you' })) : entries
    return Object.assign(made, { brains })
  }
  const begin = startFor(start, course, make, { seed, rules, pursuit, ...options })
  return { make, options, start: begin, startType: start, lines: baked }
}

// A raced heat as a heats-file record with its race-quality measures. causes: causeObserver()'s result.
export function heatRecord(
  course,
  heat,
  quality,
  {
    seed,
    rules = '1',
    start,
    level = null,
    policy = 'baseline',
    difficulty = null,
    format = null,
    causes = {},
  },
) {
  const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
  return {
    course: course.id,
    run: course.run,
    km: Number(course.km),
    seed,
    rules,
    start,
    ...(format && { format }),
    // Baseline records keep their old shape, so golden heats and existing files are unchanged.
    ...(policy !== 'baseline' && { policy }),
    ...(difficulty && { difficulty }),
    quality: Object.fromEntries(Object.entries(quality).filter(([k]) => k !== 'riders')),
    riders: heat.riders.map(({ id, name, persona, race: r, finishedAt, towSeconds }) => ({
      id,
      name,
      // The traits only, so cast riders' records match baseline riders'.
      ...(persona && Object.fromEntries(TRAITS.filter((k) => k in persona).map((k) => [k, persona[k]]))),
      player: id === 'you' ? level : null,
      place: place.get(id),
      time: finishedAt,
      within30: quality.riders[id].within30,
      // The fork branches the rider took, in order (#151, rules 2).
      branches: heat.events.filter((e) => e.rider === id && e.branch).map((e) => e.branch),
      // The tow summed over time (#146), under rules with a slipstream: seconds at full tow.
      towSeconds,
      ...Object.fromEntries(riderStats.map((f) => [f, r[f]])),
      // Under the graded range (#311, #326): each range's log, with the causes of a policy v3
      // rider's misses (#328) where the heat was watched for them.
      ...(r.rangeLog && {
        ranges: r.rangeLog.map((x, k) => ({ ...x, ...(causes[id] && { causes: causes[id][k] }) })),
      }),
    })),
    events: heat.events,
    splits: heat.splits,
  }
}

// Runs one heat of the seeded field and returns it as a heats-file record with its race-quality
// measures. level puts a scripted player (scripts/relate/players.mjs) in place of rider r1.
// difficulty (policy v2 only, #153) races that difficulty's riders from the cast under the heat
// director. format: an event format of #193 (src/formats.js), which sets the start, the win rule
// and the miss rule in place of start; a Time Challenge races one rider. Without it the heat is a
// Race. Policy 'mind' races here as policy v2: simulateMinds in ./minds-runner.mjs gives it minds.
export function simulate(course, settings) {
  const { seed, rules = '1', format = null } = settings
  const setup = heatSetup(course, settings)
  const watch = qualityObserver()
  const why = causeObserver()
  const { heat, updates } = runHeat(course, setup.make(), {
    seed,
    rules,
    start: setup.start,
    each: (h) => (watch.each(h), why.each(h)),
    ...setup.options,
  })
  const record = heatRecord(course, heat, watch.result(heat), {
    ...settings,
    start: setup.startType,
    format,
    causes: why.result(),
  })
  return { heat, updates, record }
}
