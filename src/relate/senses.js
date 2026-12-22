// A rider's senses (#59): on its turn, what it can see of the snow ahead, from the world relate
// of the course (src/relate/world.js, #44). The rows become beliefs with source 'saw' when the
// mind perceives (src/relate/mind.js). A rider on a fork line sees nothing here: the world's
// glade cells are not in this view.
import { LANES, stationAt } from './lattice.js'
import { clamp } from '../terrain.js'
import { inView } from './statements/senses.js'

// How far a rider sees: from 4 stations (40 m) for a novice to 10 for an expert, and one lane
// either side, two for a rider of skill above 0.7.
export function sightOf(persona) {
  const skill = clamp(persona?.skill ?? 0.5, 0, 1)
  return { span: 4 + Math.round(6 * skill), width: skill > 0.7 ? 2 : 1 }
}

// The lattice lane nearest an offset across the piste.
export const laneAt = (lateral) =>
  LANES.reduce((best, x, i) => (Math.abs(x - lateral) < Math.abs(LANES[best] - lateral) ? i : best), 0)

// -> [{ kind, spot, station, lane, conf }] for the hazards in view, at most two, or [] when the
// rider is on a fork line, there is no world, or Relate has stopped. conf is the cell's reading.
export async function sense(engine, world, race, persona) {
  if (!engine || !world || race.line) return []
  const { span, width } = sightOf(persona)
  const from = stationAt(race.d)
  const lane = laneAt(race.lateral)
  const params = {
    from,
    to: from + span,
    lo: Math.max(0, lane - width),
    hi: Math.min(LANES.length - 1, lane + width),
    lanes: LANES.length,
  }
  const rows = world.hazards
    ? world.hazards
        .filter((c) => c.st >= from && c.st < params.to && c.lane >= params.lo && c.lane <= params.hi)
        .slice(0, 2)
    : await engine.call(world.handle, inView, params)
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
// Check only the exact piste cell underfoot against the same hazard criteria.
export async function missingSnow(engine, world, { station, lane }, beliefs) {
  if (!world) return []
  const here = beliefs.filter((b) => b.st === station && b.lane === lane && b.conf > 0.1)
  if (!here.length) return []
  const rows =
    world.hazards ??
    (await engine.call(world.handle, inView, {
      from: station,
      to: station + 1,
      lo: lane,
      hi: lane,
      lanes: LANES.length,
    }))
  if (!rows) return []
  const cell = rows.find((c) => c.st === station && c.lane === lane)
  return here.filter((b) =>
    b.kind === 'ice' ? !(cell?.ice > 0.3) : b.kind === 'well' && !(cell?.well > 0.2),
  )
}
