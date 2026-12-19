// The one way scripts run a headless heat: load the grid, build the field, step it to the finish.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../../src/terrain.js'
import { Heat, parTimes, pursuitDelays } from '../../src/heat.js'
import { baseline } from '../../src/rivals/policy.js'
import { randomFrom } from '../../src/botany.js'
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
export function runHeat(course, entries, { seed, rules = '1', start, each = () => {}, limit = LIMIT }) {
  const heat = new Heat(course, entries, { seed, rules, start })
  let updates = 0
  for (; heat.clock < limit && !heat.done; updates++) {
    heat.update(dt, new Set(), 0)
    each(heat)
  }
  if (!heat.done) throw new Error(`${course.id} seed ${seed}: heat unfinished after ${limit} s`)
  return { heat, updates }
}

// The baked par times for a course (#41), read from disk; null when the course has none.
export function parFor(course) {
  try {
    return JSON.parse(readFileSync(new URL(`../../src/assets/lines/${course.id}.json`, import.meta.url))).par
  } catch {
    return null
  }
}

// A heat's start from a type name. A pursuit takes its delays from the baked par times
// (pursuit: 'par') or from the previous mass-start heat of the same field (pursuit: 'heat').
// make() returns fresh entries, so the previous heat shares no driver state with this one.
export function startFor(type, course, make, { seed, rules, pursuit = 'heat' }) {
  if (type !== 'pursuit') return { type }
  const par = pursuit === 'par' && parFor(course)
  if (par) return { type, delays: pursuitDelays(parTimes(par, make())) }
  // The previous heat is the same field on another seed, so its gaps carry that heat's luck.
  const { heat } = runHeat(course, make(), { seed: seed + 100000, rules })
  // A rider who did not finish is expected as slow as the slowest finisher.
  const finished = heat.riders.map((r) => r.finishedAt).filter((t) => t !== null)
  const slowest = finished.length ? Math.max(...finished) : LIMIT
  const expected = Object.fromEntries(heat.riders.map((r) => [r.id, r.finishedAt ?? slowest]))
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

// Runs one heat of the seeded field and returns it as a heats-file record with its race-quality
// measures. level puts a scripted player (scripts/relate/players.mjs) in place of rider r1.
export function simulate(
  course,
  { seed, riders, level = null, rules = '1', start = 'mass', pursuit = 'heat' },
) {
  const make = () => {
    const entries = fieldFor(course.run, seed, riders)
    if (level)
      Object.assign(entries[0], {
        id: 'you',
        name: 'Player (' + level + ')',
        persona: null,
        drive: player(level),
      })
    return entries
  }
  const entries = make()
  const watch = qualityObserver()
  const begin = startFor(start, course, make, { seed, rules, pursuit })
  const { heat, updates } = runHeat(course, entries, { seed, rules, start: begin, each: watch.each })
  const quality = watch.result(heat)
  const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
  const record = {
    course: course.id,
    run: course.run,
    km: Number(course.km),
    seed,
    rules,
    start,
    quality: Object.fromEntries(Object.entries(quality).filter(([k]) => k !== 'riders')),
    riders: heat.riders.map(({ id, name, persona, race: r, finishedAt }) => ({
      id,
      name,
      ...persona,
      player: id === 'you' ? level : null,
      place: place.get(id),
      time: finishedAt,
      within30: quality.riders[id].within30,
      // The fork branches the rider took, in order (#151, rules 2).
      branches: heat.events.filter((e) => e.rider === id && e.branch).map((e) => e.branch),
      ...Object.fromEntries(riderStats.map((f) => [f, r[f]])),
    })),
    events: heat.events,
    splits: heat.splits,
  }
  return { heat, updates, record }
}
