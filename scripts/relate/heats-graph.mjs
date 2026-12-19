// Loads a heats file (scripts/relate/heats.mjs) into a new RelateDb and returns the handle.
import * as heats from '../../src/relate/statements/heats.js'
import { run, script } from './engine.mjs'

// km is a string in the heats file. `engine` is what loadEngine() resolves to; `data` is the parsed heats file.
export function buildHeatGraph(engine, data) {
  const db = new engine.RelateDb()
  script(db, [heats.eventKindIndex, heats.heatCourseIndex, heats.runKeyIndex])
  // A heat with a scripted player is keyed by its level too, so it never shares keys with the
  // rival-only heat of the same course and seed.
  const keyed = data.heats.map((h) => {
    const level = h.riders.find((r) => r.player)?.player ?? null
    const key = `${h.course}/${h.seed}` + (level ? `/${level}` : '')
    return { ...h, km: Number(h.km), key, player: level }
  })
  run(db, heats.loadHeats, { heats: keyed })
  const events = keyed.flatMap((h) => h.events.map((e) => ({ ...e, run: `${h.key}/${e.rider}` })))
  for (let i = 0; i < events.length; i += 2000)
    run(db, heats.loadEvents, { events: events.slice(i, i + 2000) })
  return db
}
