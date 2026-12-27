// The ice and tree wells that the player skied over in a heat (#456), read once it is over from its tape,
// which has the snow under the skis 60 times a second of race time at any frame rate, and from its events.
// Nothing here runs during a race. The spots are those of the lattice, which the rivals' claims are about.
import { skierIndex, snowIndex } from '../replay/frames.js'
import { UNDERFOOT } from '../ski-contact.js'
import { forkLane, forkStation, laneAt, stationAt } from './lattice.js'
import { places } from './tips.js'

const KINDS = Object.keys(UNDERFOOT)
// How many metres before a fall or a tree strike the tape's last look at the snow may be.
const CLOSE = 5

const metres = ({ skier }) => skier[skierIndex.d]
// Whether the skier of a frame is on the snow and up.
const onSnow = ({ phase, air, ramp, down, snow }) => phase === 'ski' && !air && !ramp && !down && !!snow
// The kinds of trouble under the skis at a frame.
const kindsOf = ({ snow }) => KINDS.filter((kind) => snow.values[snowIndex[kind]] > UNDERFOOT[kind])
// The spot under the skis at a frame.
function footing({ line, skier }) {
  const d = skier[skierIndex.d]
  const x = skier[skierIndex.x]
  return line
    ? { station: forkStation(line, d), lane: forkLane(line.i, x) }
    : { station: stationAt(d), lane: laneAt(x) }
}

// Which kind of trouble an event of the player's puts down to the snow: a tree that they hit stands in its
// well, and a rider can lose their balance on either. A rival who knocked them down is named as `actor`.
function blames(event, kinds) {
  if (event.kind === 'tree' || event.cause === 'tree') return kinds.includes('well') ? 'well' : null
  return event.cause === 'balance' && !event.actor ? (kinds[0] ?? null) : null
}

// tape: the heat's ReplayTape. events: the heat's. -> the places in the order they were met, each the spots
// that one patch has, { kind, spot, station, lane, fork }. A place where the player hit a tree or fell has
// `trouble`, 'tree' or 'fall', and `at`, the spot of it.
export function ridden({ course, frames }, events, player) {
  const seen = new Map()
  for (const frame of frames) {
    // A tape has thousands of frames and the page is busy with the finish, so most end here.
    const values = frame.snow?.values
    if (!values || !(values[snowIndex.ice] > UNDERFOOT.ice || values[snowIndex.well] > UNDERFOOT.well))
      continue
    if (!onSnow(frame)) continue
    const { station, lane } = footing(frame)
    const spot = `r${course.run}:s${station}:l${lane}`
    for (const kind of kindsOf(frame))
      if (!seen.has(kind + spot)) seen.set(kind + spot, { kind, spot, station, lane })
  }
  const found = places([...seen.values()]).map((spots) => ({ kind: spots[0].kind, spots }))
  for (const event of events) {
    if (event.rider !== player || !['tree', 'fall'].includes(event.kind)) continue
    const last = frames.findLast((f) => metres(f) <= event.d && onSnow(f))
    if (!last || event.d - metres(last) > CLOSE) continue
    const kind = blames(event, kindsOf(last))
    const look = footing(last)
    const here = (s) => s.station === look.station && s.lane === look.lane
    const place = kind && found.find((p) => p.kind === kind && p.spots.some(here))
    // The first fall in a place counts, or else the first tree.
    if (!place || place.trouble === 'fall' || place.trouble === event.kind) continue
    place.trouble = event.kind
    place.at = place.spots.find(here)
  }
  return found
}
