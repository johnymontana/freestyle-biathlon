// A rider's senses (#59): on its turn, what it can see of the snow ahead, from the world relate
// of the course (src/relate/world.js, #44). The rows become beliefs with source 'saw' when the
// mind perceives (src/relate/mind.js). Sight stays on the rider's current line.
import { GLADE_LANES, LANES, firstLane, forkLane, forkStation, laneAt, stationAt } from './lattice.js'
import { clamp } from '../terrain.js'
import { forkView, inView } from './statements/senses.js'

export { forkLane, forkStation, laneAt }

// How far a rider sees: from 4 stations (40 m) for a novice to 10 for an expert, and one lane
// either side, two for a rider of skill above 0.7.
export function sightOf(persona) {
  const skill = clamp(persona?.skill ?? 0.5, 0, 1)
  return { span: 4 + Math.round(6 * skill), width: skill > 0.7 ? 2 : 1 }
}

function direct(engine, world, from, to, lo, hi) {
  return engine.call(world.handle, lo < LANES.length ? inView : forkView, {
    from,
    to,
    lo,
    hi,
    lanes: LANES.length,
  })
}

// -> [{ kind, spot, station, lane, conf }] for the hazards in view, at most two.
export async function sense(engine, world, race, persona) {
  if (!engine || !world) return []
  const { span, width } = sightOf(persona)
  const { line, d } = race
  const from = line ? forkStation(line, d) : stationAt(d)
  const lane = line ? forkLane(line.i, race.x) : laneAt(race.lateral)
  const first = line ? firstLane(line.i) : 0
  const last = first + (line ? GLADE_LANES : LANES).length - 1
  const to = from + span
  const lo = Math.max(first, lane - width)
  const hi = Math.min(last, lane + width)
  const rows = world.hazards
    ? world.hazards.filter((c) => c.st >= from && c.st < to && c.lane >= lo && c.lane <= hi).slice(0, 2)
    : await direct(engine, world, from, to, lo, hi)
  return (rows ?? []).map((c) => {
    const kind = c.ice > 0.3 && c.ice >= c.well ? 'ice' : 'well'
    return {
      kind,
      spot: c.key,
      station: c.st,
      lane: c.lane,
      conf: Math.min(1, kind === 'ice' ? c.ice : c.well),
    }
  })
}

// The two worst cells can omit a real hazard underfoot.
// Check only the exact cell underfoot against the same hazard criteria.
export async function missingSnow(engine, world, { station, lane }, beliefs) {
  if (!world) return []
  const here = beliefs.filter((b) => b.st === station && b.lane === lane && b.conf > 0.1)
  if (!here.length) return []
  const rows = world.hazards ?? (await direct(engine, world, station, station + 1, lane, lane))
  if (!rows) return []
  const cell = rows.find((c) => c.st === station && c.lane === lane)
  return here.filter((b) =>
    b.kind === 'ice' ? !(cell?.ice > 0.3) : b.kind === 'well' && !(cell?.well > 0.2),
  )
}
