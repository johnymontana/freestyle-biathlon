import { lateralOf } from '../race.js'

// What the HUD reads about the rest of the field (#184): which rivals carry a name tag, how big
// it is, each rider's place, the arrows for riders close behind and the readout at a range exit.
// No DOM, three or audio, so the rules are tested in Node.

// Metres from the camera within which a rival carries a name tag.
export const TAG_WITHIN = 150
// A tag's size on screen is fixed up close and shrinks to TAG_FAR at TAG_WITHIN.
export const TAG_NEAR = 20
export const TAG_FAR = 0.6
// Metres behind the player within which a rival gets a screen-edge arrow, and how many arrows
// show at once. A rider less than BEHIND_FROM back is alongside and in view, so gets none.
export const BEHIND_FROM = 1.5
export const BEHIND_WITHIN = 15
export const BEHIND_MOST = 3
// Closing speed in m/s at which an arrow reaches its largest size.
export const CLOSING_FULL = 6

// The colour a rider's tag, arrow and dots show. The cast (#163) gives each rider a livery
// colour and its crew only an id and a trim, so the rider's own colour is used; a crew colour,
// if the cast adds one, takes its place.
export const crewColour = (persona) => persona?.crew?.colour ?? persona?.colour ?? '#ffffff'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const smooth = (v, a, b) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// The tag's screen scale for a rider `distance` metres from the camera, or 0 for no tag.
export function tagScale(distance, ranging = false) {
  if (ranging || !(distance <= TAG_WITHIN)) return 0
  return 1 - (1 - TAG_FAR) * smooth(distance, TAG_NEAR, TAG_WITHIN)
}

// Each rider's place from a standings order (heat.standings()), as a Map from rider to place.
export function placesFrom(order) {
  return new Map(order.map((r, i) => [r, i + 1]))
}

// Places for a moment in replay, where no standings are recorded: riders still racing by
// distance down the course, behind every rider who has finished. The tape keeps no finishing
// order, so a finished rider gets no place rather than a guessed one. states[i] may be null.
// Returns an array of places in the order of states, null for a missing or finished state,
// and the viewer's.
export function placesByDistance(viewer, states) {
  const all = [viewer, ...states].filter(Boolean)
  const done = all.filter((s) => s.phase === 'done').length
  const racing = all.filter((s) => s.phase !== 'done').toSorted((a, b) => b.d - a.d)
  const place = (s) => (s && s.phase !== 'done' ? done + racing.indexOf(s) + 1 : null)
  return { viewer: place(viewer), riders: states.map(place) }
}

// Each view's place in rider order for the name tags: from live standings (a Map from rider to
// place) when given, else by distance from the replayed states. None during the count, when the
// field is level and the order only breaks ties.
export function riderPlaces(views, viewer, states, live) {
  if (viewer?.phase === 'count') return views.map(() => null)
  if (live) return views.map((v) => live.get(v.rider) ?? null)
  return placesByDistance(viewer, states).riders
}

// The live place of every rider in a heat, refreshed at most every `every` seconds of `clock`
// so the sort does not run each frame. Returns a function of the clock giving a Map.
export function livePlaces(heat, every = 0.25) {
  let at = -Infinity
  let places = new Map()
  return (clock) => {
    if (clock - at >= every || clock < at) {
      at = clock
      places = placesFrom(heat.standings())
    }
    return places
  }
}

// Arrows for riders close behind the viewer, nearest first. others: race states, live or
// replayed (null or far states are skipped). Each arrow says which rider (index into others),
// the gap in metres, where along the bottom edge it sits (side, -1 left to 1 right, from the
// lateral offset) and how large it is (size, 0.85 to 1.3, from the closing speed). closing is
// in m/s, positive when the rider is gaining.
export function behindArrows(viewer, others) {
  const arrows = []
  const x = lateralOf(viewer)
  others.forEach((o, i) => {
    if (!o || o.far || o.phase === 'done' || o.phase === 'count') return
    const gap = viewer.d - o.d
    if (!(gap >= BEHIND_FROM && gap <= BEHIND_WITHIN)) return
    const closing = (o.speed ?? 0) - (viewer.speed ?? 0)
    arrows.push({
      i,
      gap,
      closing,
      side: clamp((lateralOf(o) - x) / 6, -1, 1),
      size: 0.85 + 0.45 * clamp(closing / CLOSING_FULL, 0, 1),
    })
  })
  return arrows.sort((a, b) => a.gap - b.gap).slice(0, BEHIND_MOST)
}

// The readout at a range exit: the player's place and seconds to the leader at the latest
// common split, and the seconds held for misses at this range. behind is null when the player
// leads, or when the last common split is from before the range and does not yet show the
// leader ahead. null outside a heat, and where a range exit has no place in seconds: alone
// (Time Challenge), in Show Off, which is scored on points with nothing held, and on an interval
// start (Sprint), where the heat clock's gaps still hold the start stagger.
export function rangeSplit(heat, gap) {
  if (!heat || heat.riders.length < 2) return null
  if ((heat.format ?? 'race') !== 'race' || heat.start?.type === 'interval') return null
  const order = heat.standings()
  const player = heat.player
  const place = order.indexOf(player) + 1
  const leader = order[0]
  const behind = leader === player ? null : gap(player, leader)
  return {
    place,
    of: order.length,
    behind: behind != null && behind > 0 ? behind : null,
    held: player.race.penalty,
  }
}
