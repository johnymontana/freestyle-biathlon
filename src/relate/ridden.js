// The ice and tree wells that the player skied over in a heat (#456), read once it is over from its tape,
// which has the snow under the skis 60 times a second of race time at any frame rate, and from its events.
// Nothing here runs during a race. The spots are those of the lattice, which the rivals' claims are about.
import { skierIndex, snowIndex } from '../replay/frames.js'
import { UNDERFOOT } from '../ski-contact.js'
import { stationAt } from './lattice.js'
import { forkLane, forkStation, laneAt } from './senses.js'
import { places } from './tips.js'

const KINDS = Object.keys(UNDERFOOT)
// How many metres before a fall or a tree strike the tape's last look at the snow may be.
const CLOSE = 5

// The spot under the skis at a frame of the tape and the kinds of trouble there, or null off the snow and
// for a rider who is down.
function footing({ phase, line, air, ramp, down, skier, snow }) {
  if (phase !== 'ski' || air || ramp || down || !snow) return null
  const d = skier[skierIndex.d]
  const x = skier[skierIndex.x]
  return {
    d,
    station: line ? forkStation(line, d) : stationAt(d),
    lane: line ? forkLane(line.i, x) : laneAt(x),
    kinds: KINDS.filter((kind) => snow.values[snowIndex[kind]] > UNDERFOOT[kind]),
  }
}

// Which kind of trouble an event of the player's puts down to the snow: a tree that they hit stands in its
// well, and a rider can lose their balance on either. A rival who knocked them down is named as `actor`.
function blames(event, { kinds }) {
  if (event.kind === 'tree' || event.cause === 'tree') return kinds.includes('well') ? 'well' : null
  return event.cause === 'balance' && !event.actor ? (kinds[0] ?? null) : null
}

// tape: the heat's ReplayTape. events: the heat's. -> the places in the order they were met, each the spots
// that one patch has, { kind, spot, station, lane, fork }. A place where the player hit a tree or fell has
// `trouble`, 'tree' or 'fall', and `at`, the spot of it.
export function ridden({ course, frames }, events, player) {
  const seen = new Map()
  const looks = []
  for (const frame of frames) {
    const look = footing(frame)
    if (!look) continue
    looks.push(look)
    const { station, lane } = look
    const spot = `r${course.run}:s${station}:l${lane}`
    for (const kind of look.kinds)
      if (!seen.has(kind + spot)) seen.set(kind + spot, { kind, spot, station, lane })
  }
  const found = places([...seen.values()]).map((spots) => ({ kind: spots[0].kind, spots }))
  for (const event of events) {
    if (event.rider !== player || !['tree', 'fall'].includes(event.kind)) continue
    const look = looks.findLast((l) => l.d <= event.d)
    if (!look || event.d - look.d > CLOSE) continue
    const kind = blames(event, look)
    const here = (s) => s.station === look.station && s.lane === look.lane
    const place = kind && found.find((p) => p.kind === kind && p.spots.some(here))
    // The first fall in a place counts, or else the first tree.
    if (!place || place.trouble === 'fall' || place.trouble === event.kind) continue
    place.trouble = event.kind
    place.at = place.spots.find(here)
  }
  return found
}
