// Builds label candidates for one map and runs the engine once per draw:
// numbered course pins first, then base-map names from the gazetteer, clear
// of the race line, the pins, the pads and the aircraft. The pins, pads and
// places layers all read the same result from state.layout.
import { dropFor, RING_RADIUS, sites as allSites } from '../flight-sites.js'
import { isWide } from './bands.js'
import { bedrockLineNames } from './layers/bedrock-lines.js'
import { borderNames } from './layers/borders.js'
import { divideNames } from './layers/divide.js'
import { facilityObstacles } from './layers/facilities.js'
import { roadNames } from './layers/roads.js'
import { placeLabels } from './labels.js'
import { nameCandidates } from './names.js'
import { courseLabels, courseObstacles } from './course-names.js'
import { labels } from './style.js'
import { box } from './text.js'
import { DISTRICTS } from './districts.js'
import { districtCandidates, grouped } from './layers/districts.js'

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

const inside = (r, x, y) =>
  x > (r.left ?? -Infinity) &&
  x < (r.right ?? Infinity) &&
  y > (r.top ?? -Infinity) &&
  y < (r.bottom ?? Infinity)

// Concentric rings around the anchor, tried after each pan or zoom.
function* ring(mode, seed, a, b) {
  const { steps } = mode
  for (let j = 0; j < steps * mode.rings; j++) {
    const angle = seed * 2.4 + (j * 2 * Math.PI) / steps,
      r = mode.first + Math.floor(j / steps) * mode.gap
    yield [a + Math.cos(angle) * r, b + Math.sin(angle) * r]
  }
}

// Every spot on a 4 px grid over the map, nearest the anchor first: a crowded phone chart can
// fill all of a pin's ring slots.
function spots({ radius }, w, h, a, b) {
  const all = []
  for (let x = radius; x <= w - radius; x += 4) for (let y = radius; y <= h - radius; y += 4) all.push([x, y])
  const far = ([x, y]) => Math.hypot(x - a, y - b)
  return all.sort((p, q) => far(p) - far(q))
}

// Numbered pins show on the park-wide course map and on every flight map.
export const showPins = (view, state) => isWide(view) || !!state.air

// state: courses, active (course id), line, air, pinMode, names, places,
// focus (a place name), distance and exclude (rectangles per class to keep clear).
// c measures the names; a context that cannot measure text gets no names.
export function layout(view, state, c) {
  if (state.layout) return state.layout
  const { xy, w, h, k } = view
  const { air, courses = [], line: l } = state
  const candidates = [],
    sites = new Set(),
    stops = [],
    obstacles = [],
    taken = []
  const pinned = showPins(view, state)
  // Names keep off the race line, every course drawn with it, and without
  // pins the start and finish labels.
  const stride = Math.max(1, Math.ceil(3 / k))
  for (const course of new Set([l, ...(pinned ? courses : [])]))
    for (let i = 0; i < (course?.pts.length ?? 0); i += stride)
      obstacles.push(box(...xy(course.pts[i].x, course.pts[i].z), 4))
  if (l) {
    if (!pinned)
      for (const p of [l.pts[0], l.pts.at(-1)]) {
        const [a, b] = xy(p.x, p.z)
        obstacles.push(box(a, b, 9), box(a, b - 15, 24, 8))
      }
    if (state.distance != null) obstacles.push(box(...xy(l.at(state.distance).x, l.at(state.distance).z), 10))
  }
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
      const plane = xy(air.flight.x, air.flight.z)
      taken.push(plane)
      obstacles.push(box(...plane, 28))
      for (const { a, b, p } of pins) {
        taken.push([a, b])
        sites.add(p)
        obstacles.push(box(a, b, Math.max(RING_RADIUS * k, 6) + 6))
      }
      // The flight chart also shows the bases, and below the park band the
      // pickups (#286), where they stand clear of the drop pads.
      const pad = Math.max(RING_RADIUS * k, 6)
      if (state.pinMode === 'chart')
        for (const p of allSites) {
          if (p.role === 'drop' || (p.role === 'pickup' && view.band === 'park')) continue
          const [a, b] = xy(p.x, p.z)
          if (!view.inside(a, b) || pins.some((q) => Math.hypot(q.a - a, q.b - b) < pad * 2.6)) continue
          stops.push(p)
          obstacles.push(box(a, b, pad + 4))
        }
    }
    // The course map groups pins by district at the park band (#287), and
    // leaves out pins whose course lies under a panel such as the open key.
    const hidden = (a, b) => (state.exclude?.under ?? []).some((r) => inside(r, a, b))
    if (grouped(view, state)) pins = []
    else if (state.pinMode === 'course') pins = pins.filter(({ a, b }) => !hidden(a, b))
    for (const { line, a, b } of pins)
      candidates.push({
        class: 'pin',
        priority: 2,
        anchor: [a, b],
        size: mode.radius + mode.space / 2,
        inset: mode.radius,
        keep: clearance,
        slots: [...ring(mode, line.seed, a, b)],
        spare: state.pinMode === 'chart' ? () => spots(mode, w, h, a, b) : null,
        line,
        mode,
      })
  }
  if (c?.measureText('')) candidates.push(...nameCandidates(c, view, state))
  // The scouted course's distance marks and range numbers go before every name but the
  // focused one, off the symbols of the places in view.
  if (state.pinMode === 'course' && l && !pinned) {
    obstacles.push(...courseObstacles(view, state))
    if (c?.measureText('')) {
      const symbols = candidates.filter((n) => n.symbol).map((n) => box(...n.anchor, 7))
      candidates.push(
        ...courseLabels(c, view, state, symbols).filter((m) => !state.trail || !m.id.startsWith('mark')),
      )
    }
  }
  // District badges and names (#287); a district name stands in for the
  // gazetteer's region, locality or pass of the same name.
  const district = districtCandidates(c, view, state)
  if (district.length) {
    const named = new Set(DISTRICTS.map((d) => d.name))
    for (let i = candidates.length - 1; i >= 0; i--) {
      const g = candidates[i].g
      if (g && ['region', 'locality', 'pass'].includes(g.class) && named.has(g.name)) candidates.splice(i, 1)
    }
    candidates.push(...district)
  }
  // Roads, borders and the divides (#282, #283), where the surface letters the base map.
  if (c?.measureText('') && state.names && state.park && !(air && !air.names)) {
    obstacles.push(...facilityObstacles(view, state))
    for (const names of [divideNames, roadNames, borderNames, bedrockLineNames])
      candidates.push(...names(c, view, state))
  }
  const cap = Math.max(6, Math.floor((w * h) / labels.density))
  const placed = placeLabels(candidates, {
    width: w,
    height: h,
    exclude: state.exclude,
    taken,
    obstacles,
    avoid: state.exclude?.avoid,
    cap,
  })
  return (state.layout = {
    pins: placed.filter((p) => p.class === 'pin'),
    badges: placed.filter((p) => p.class === 'badge'),
    places: placed.filter((p) => p.class === 'place'),
    marks: placed.filter((p) => p.class === 'mark'),
    sites,
    stops,
  })
}
