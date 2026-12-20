// Loads a heats file (scripts/relate/heats.mjs) into a new RelateDb and returns the handle.
import { stationAt } from '../../src/relate/lattice.js'
import * as heats from '../../src/relate/statements/heats.js'
import { batches, buildDb } from './engine.mjs'
import { HEATS_FORMAT } from './heat-runner.mjs'

// The scripted player's level in a heat (#154), or null when only rivals race.
const playerLevel = (h) => h.riders.find((r) => r.player)?.player ?? null
// The one place the keys of heats and runs are made. A heat is keyed by its rules and start
// (format 4), so heats of the same course and seed under other rules or starts never share keys,
// and a heat with a scripted player by its level too, so it never shares keys with the rival-only heat.
// A heat's policy, difficulty and event format (#152, #153, #193) go in its key for the same reason.
const heatKey = (h) =>
  `${h.course}/r${h.rules}/${h.start}/${h.seed}` +
  (playerLevel(h) ? `/${playerLevel(h)}` : '') +
  (h.policy ? `/${h.policy}` : '') +
  (h.difficulty ? `/${h.difficulty}` : '') +
  (h.format ? `/${h.format}` : '')
export const runKey = (h, rider) => `${heatKey(h)}/${rider}`

// A heat's $heats row: only the fields heats.loadHeats reads. A heat's events and
// splits go in batches through heats.loadEvents or not at all, never in this one parameter:
// relate's wasm build needs 30 to 60 times a parameter's JSON size to decode it (relatedb/relate#2209),
// and the events of the 1,200-heat quality gate run come to about 200 MB.
const RIDER_FIELDS = [
  ...['id', 'name', 'place', 'player', 'within30', 'time', 'score'],
  ...['skill', 'risk', 'aggression', 'accuracy', 'flair'],
  ...['gates', 'hits', 'bulls', 'tricks', 'stomps', 'woods', 'gems', 'passes', 'treeHits'],
]
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]))
export const heatRow = (h) => ({
  key: heatKey(h),
  course: h.course,
  run: h.run,
  km: h.km,
  seed: h.seed,
  rules: h.rules,
  start: h.start,
  player: playerLevel(h),
  quality: h.quality,
  riders: h.riders.map((r) => ({ key: runKey(h, r.id), ...pick(r, RIDER_FIELDS) })),
})

// `engine` is what loadEngine() resolves to; `data` is the parsed heats file. Each event gets
// its run key and its lattice station (stationAt). An event whose rider is not in its heat
// throws, so no event drops out of the graph unseen.
export function buildHeatGraph(engine, data) {
  if (data.format !== HEATS_FORMAT)
    throw new Error(`heats file format ${data.format}, expected ${HEATS_FORMAT}: rerun pnpm relate:heats`)
  for (const h of data.heats)
    if (h.rules === undefined || h.start === undefined)
      throw new Error(`${h.course}/${h.seed}: a format ${HEATS_FORMAT} heat needs its rules and start`)
  const events = data.heats.flatMap((h) => {
    const runs = new Set(h.riders.map((r) => r.id))
    return h.events.map((e) => {
      if (!runs.has(e.rider))
        throw new Error(`${heatKey(h)}: event ${e.seq} names rider ${e.rider}, who has no run`)
      return { ...e, run: runKey(h, e.rider), station: stationAt(e.d) }
    })
  })
  return buildDb(engine, [
    [heats.eventKindIndex],
    [heats.heatCourseIndex],
    [heats.runKeyIndex],
    // Heats in batches of 200 as well: one parameter of every heat broke Relate's nesting limit
    // past about a thousand heats (#153).
    ...batches(heats.loadHeats, 'heats', data.heats.map(heatRow), 200),
    ...batches(heats.loadEvents, 'events', events, 2000),
  ])
}
