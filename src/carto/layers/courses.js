// Race courses: every course as a thin line, the chosen course with its
// forks, ranges and end labels, and the ski minimap's course and progress.
import { isWide } from '../bands.js'
import { along, label, route, runNumber, stroke } from '../draw.js'
import { mark } from '../keys.js'
import { legacy } from '../style.js'
import { symbol } from '../symbols.js'

const { acid } = legacy
const overview = (view, state) => isWide(view) || !!state.air
export const close = (view) => !isWide(view)

// Start and finish symbols (symbols.js) at the ends of a course drawn `size` px
// wide: a ring and a chequered square, as wide as the old end dots.
export const endSize = (size) => (size * 1.48 * 16) / 6
function endMarks(c, view, l, size, state) {
  for (const [id, d] of [
    ['start', 0],
    ['finish', l.length],
  ]) {
    const [x, y] = view.xy(l.at(d).x, l.at(d).z)
    symbol(c, id, x, y, endSize(size))
    if (near(view, x, y)) mark(state, id)
  }
}
// On the map or within a few pixels of it, for the key.
const near = (view, x, y, pad = 6) => x > -pad && y > -pad && x < view.w + pad && y < view.h + pad
// Whether any stretch of a course, from points `step` apart, is on the map.
export const onMap = (view, l, step = 8) =>
  l.pts.some((p, i) => i % step === 0 && near(view, ...view.xy(p.x, p.z)))

// Every course, thin, with the active one in acid.
export const all = {
  name: 'courses',
  when: overview,
  keys: ['course', 'race-line'],
  draw(c, view, state) {
    const { courses, active } = state
    for (const line of courses) {
      route(c, view.xy, line, 2, line.length, line.id === active ? acid : legacy.course, false)
      if (onMap(view, line)) mark(state, line.id === active ? 'race-line' : 'course')
    }
  },
}

// Off-piste forks beside the chosen course, drawn `width` px wide when `when` holds.
export function forks(width, when) {
  return {
    name: 'forks',
    when,
    keys: ['fork'],
    draw(c, view, state) {
      const l = state.line
      for (const fork of l.glades) {
        c.beginPath()
        for (let d = fork.enter; d <= fork.exit; d += 2) {
          const p = along(l, d, fork.offset(d))
          const [x, y] = view.xy(p.x, p.z)
          c.lineTo(x, y)
          if (near(view, x, y)) mark(state, 'fork')
        }
        stroke(c, legacy.forkCasing, width + 2)
        stroke(c, legacy.fork, width)
      }
    },
  }
}

// The chosen course: acid, or cyan when a pilot previews a course that is not the target.
const preview = ({ air, line }) => !!air && air.target !== line.id
const lineColour = (state) => (preview(state) ? legacy.track : acid)

export const line = {
  name: 'course',
  when: close,
  keys: ['race-line', 'preview-line', 'start', 'finish'],
  draw(c, view, state) {
    const { xy } = view
    const l = state.line
    route(c, xy, l, 4, l.length, lineColour(state), false)
    if (onMap(view, l)) mark(state, preview(state) ? 'preview-line' : 'race-line')
    if (!state.air) endMarks(c, view, l, 4, state)
  },
}

export const ranges = {
  name: 'ranges',
  when: close,
  keys: ['range'],
  draw(c, view, state) {
    const l = state.line
    for (const m of l.ranges) {
      const p = l.at(m)
      const [x, y] = view.xy(p.x, p.z)
      symbol(c, 'range', x, y)
      if (near(view, x, y)) mark(state, 'range')
    }
  },
}

// START, FINISH or SKI 01 over the ends: lettering, not a key entry.
export const ends = {
  name: 'start and finish',
  when: close,
  keys: [],
  draw(c, { xy }, state) {
    const l = state.line,
      color = lineColour(state)
    for (const [index, p] of [l.pts[0], l.pts.at(-1)].entries()) {
      const [a, b] = xy(p.x, p.z)
      label(c, index ? 'FINISH' : state.air ? 'SKI ' + runNumber(l) : 'START', a, b - 15, color, 11)
    }
  },
}

// The course card: the whole line with its start and finish.
export const card = {
  name: 'card',
  keys: ['race-line', 'start', 'finish'],
  draw(c, view, state) {
    const { xy } = view
    const l = state.line
    // Drawn in CSS pixels on the title screen's small card (#287).
    route(c, xy, l, 3, l.length, acid, false)
    mark(state, 'race-line')
    endMarks(c, view, l, 2.6, state)
  },
}

// Ski minimap: the whole course, the part skied so far and the ranges.
export const ski = {
  name: 'ski course',
  keys: ['ski-course', 'start', 'finish'],
  draw(c, view, state) {
    const { xy } = view
    const { line: l, distance } = state
    route(c, xy, l, 5, l.length, legacy.skiCourse, false)
    endMarks(c, view, l, 5, state)
    route(c, xy, l, 6, distance, acid, false)
    mark(state, 'ski-course')
  },
}

export const skiRanges = {
  name: 'ski ranges',
  keys: ['range'],
  draw(c, { xy }, state) {
    const l = state.line
    for (const d of l.ranges) {
      const q = l.at(d)
      symbol(c, 'range', ...xy(q.x, q.z), 13)
      mark(state, 'range')
    }
  },
}
