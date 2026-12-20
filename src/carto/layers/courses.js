// Race courses: every course as a thin line, the chosen course with its
// forks, ranges and end labels, and the ski minimap's course and progress.
import { isWide } from '../bands.js'
import { along, dot, label, route, runNumber, stroke } from '../draw.js'
import { legacy } from '../style.js'

const { acid, ink } = legacy
const overview = (view, state) => isWide(view) || !!state.air
export const close = (view) => !isWide(view)

// Every course, thin, with the active one in acid.
export const all = {
  name: 'courses',
  when: overview,
  draw(c, { xy }, { courses, active }) {
    for (const line of courses)
      route(c, xy, line, 2, line.length, line.id === active ? acid : legacy.course, false)
  },
}

// Off-piste forks beside the chosen course, drawn `width` px wide when `when` holds.
export function forks(width, when) {
  return {
    name: 'forks',
    when,
    draw(c, { xy }, { line: l }) {
      for (const fork of l.glades) {
        c.beginPath()
        for (let d = fork.enter; d <= fork.exit; d += 2) {
          const p = along(l, d, fork.offset(d))
          c.lineTo(...xy(p.x, p.z))
        }
        stroke(c, legacy.forkCasing, width + 2)
        stroke(c, legacy.fork, width)
      }
    },
  }
}

// The chosen course: acid, or cyan when a pilot previews a course that is not the target.
const lineColour = ({ air, line }) => (air && air.target !== line.id ? legacy.track : acid)

export const line = {
  name: 'course',
  when: close,
  draw(c, { xy }, state) {
    const l = state.line
    route(c, xy, l, 4, l.length, lineColour(state), !state.air)
  },
}

export const ranges = {
  name: 'ranges',
  when: close,
  draw(c, { xy }, { line: l }) {
    for (const m of l.ranges) {
      const p = l.at(m),
        [a, b] = xy(p.x, p.z)
      dot(c, a, b, 7, ink, legacy.range, 3)
      dot(c, a, b, 3, legacy.range, ink, 1)
    }
  },
}

export const ends = {
  name: 'start and finish',
  when: close,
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
  draw(c, { xy }, { line: l }) {
    route(c, xy, l, 6)
  },
}

// Ski minimap: the whole course, the part skied so far and the ranges.
export const ski = {
  name: 'ski course',
  draw(c, { xy }, { line: l, distance }) {
    route(c, xy, l, 5, l.length, legacy.skiCourse)
    route(c, xy, l, 6, distance, acid, false)
  },
}

export const skiRanges = {
  name: 'ski ranges',
  draw(c, { xy }, { line: l }) {
    for (const d of l.ranges) {
      const q = l.at(d)
      dot(c, ...xy(q.x, q.z), 6, legacy.skiRange)
    }
  },
}
