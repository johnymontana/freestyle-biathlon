// Loads a heats file (scripts/relate/heats.mjs) into a new RelateDb and returns the handle.
import * as heats from '../../src/relate/statements/heats.js'
import { batches, buildDb } from './engine.mjs'
import { HEATS_FORMAT } from './heat-runner.mjs'

// km is a string in the heats file. `engine` is what loadEngine() resolves to; `data` is the parsed heats file.
export function buildHeatGraph(engine, data) {
  if (data.format !== HEATS_FORMAT)
    throw new Error(`heats file format ${data.format}, expected ${HEATS_FORMAT}: rerun pnpm relate:heats`)
  const keyed = data.heats.map((h) => ({ ...h, km: Number(h.km), key: `${h.course}/${h.seed}` }))
  const events = keyed.flatMap((h) => h.events.map((e) => ({ ...e, run: `${h.key}/${e.rider}` })))
  return buildDb(engine, [
    [heats.eventKindIndex],
    [heats.heatCourseIndex],
    [heats.runKeyIndex],
    [heats.loadHeats, { heats: keyed }],
    ...batches(heats.loadEvents, 'events', events, 2000),
  ])
}
