// Builds label candidates for one map and runs the engine once per draw:
// numbered course pins first, then place names. The pins, pads and places
// layers all read the same result from state.layout.
import { dropFor, RING_RADIUS } from '../flight-sites.js'
import { isWide } from './bands.js'
import { placeLabels } from './labels.js'

// Pin placement and styling per map: the course picker, the flight chart and the minimap.
export const PIN_MODES = {
  course: { radius: 15, steps: 12, rings: 5, first: 22, gap: 21, space: 2, dot: 13, font: 14, check: 14 },
  chart: { radius: 22, steps: 24, rings: 20, first: 28, gap: 16, space: 0, dot: 13, font: 14, check: 14 },
  mini: {
    radius: 10,
    steps: 12,
    rings: 5,
    first: 17,
    gap: 16,
    space: 2,
    dot: 9,
    font: 11,
    check: 10,
    clearance: 18,
  },
}

// Concentric rings around the anchor, tried after each pan or zoom.
function* ring(mode, seed, a, b) {
  const { steps } = mode
  for (let j = 0; j < steps * mode.rings; j++) {
    const angle = seed * 2.4 + (j * 2 * Math.PI) / steps,
      r = mode.first + Math.floor(j / steps) * mode.gap
    yield [a + Math.cos(angle) * r, b + Math.sin(angle) * r]
  }
}

// Numbered pins show on the park-wide course map and on every flight map.
export const showPins = (view, state) => isWide(view) || !!state.air

// state: courses, active (course id), line, air, pinMode, places,
// focus (a place name) and exclude (rectangles per class to keep clear).
export function layout(view, state) {
  if (state.layout) return state.layout
  const { xy, w, h, k } = view
  const { air, courses = [], line: l } = state
  const candidates = [],
    sites = new Set()
  const pinned = showPins(view, state)
  // Without pins, place names keep clear of the course start and finish.
  const taken = pinned || !l ? [] : [xy(l.pts[0].x, l.pts[0].z), xy(l.pts.at(-1).x, l.pts.at(-1).z)]
  if (pinned) {
    const mode = PIN_MODES[state.pinMode]
    const clearance = mode.clearance ?? Math.max(24, RING_RADIUS * k + 18)
    const anchors = courses.map((line) => {
      const p = air ? dropFor(line.id) : line.at(0.5 * line.length)
      const [a, b] = xy(p.x, p.z)
      return { line, p, a, b }
    })
    let pins = anchors
    if (air) {
      // Only the numbered labels move. Both 01 and 02 have leaders to a single
      // physical ring. Reserve the nearest slot for the destination, then the
      // sites with the least room beside them. Centre pins can fan out in any direction.
      const room = ({ a, b, line }) => (line.id === state.active ? -1 : Math.min(a, b, w - a, h - b))
      anchors.sort((a, b) => room(a) - room(b))
      pins = anchors.filter(({ a, b }) => view.inside(a, b))
      taken.push(xy(air.flight.x, air.flight.z))
      for (const { a, b, p } of pins) {
        taken.push([a, b])
        sites.add(p)
      }
    }
    for (const { line, a, b } of pins)
      candidates.push({
        class: 'pin',
        priority: 2,
        anchor: [a, b],
        size: mode.radius + mode.space / 2,
        inset: mode.radius,
        keep: clearance,
        slots: ring(mode, line.seed, a, b),
        line,
        mode,
      })
  }
  for (const place of state.places ?? []) {
    const focused = air && place.name === state.focus
    if (air && !air.names && place.name !== state.focus) continue
    candidates.push({
      class: 'place',
      priority: 1,
      anchor: xy(...place.xy),
      keep: [120, 42],
      force: focused,
      place,
    })
  }
  const placed = placeLabels(candidates, { width: w, height: h, exclude: state.exclude, taken })
  return (state.layout = {
    pins: placed.filter((p) => p.class === 'pin'),
    places: placed.filter((p) => p.class === 'place'),
    sites,
  })
}
