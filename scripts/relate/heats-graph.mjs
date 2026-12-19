// Loads a heats file (scripts/relate/heats.mjs) into a new RelateDb and returns the handle.
import * as heats from '../../src/relate/statements/heats.js'
import { run, script } from './engine.mjs'
import { HEATS_FORMAT } from './heat-runner.mjs'

// km is a string in the heats file. `engine` is what loadEngine() resolves to; `data` is the parsed heats file.
export function buildHeatGraph(engine, data) {
  if (data.format !== HEATS_FORMAT)
    throw new Error(`heats file format ${data.format}, expected ${HEATS_FORMAT}: rerun pnpm relate:heats`)
  const db = new engine.RelateDb()
  script(db, [heats.eventKindIndex, heats.heatCourseIndex, heats.runKeyIndex])
  const keyed = data.heats.map((h) => ({ ...h, km: Number(h.km), key: `${h.course}/${h.seed}` }))
  run(db, heats.loadHeats, { heats: keyed })
  const events = keyed.flatMap((h) => h.events.map((e) => ({ ...e, run: `${h.key}/${e.rider}` })))
  for (let i = 0; i < events.length; i += 2000)
    run(db, heats.loadEvents, { events: events.slice(i, i + 2000) })
  return db
}
