// The helicopter: heading arrow and, when moving, a track vector. Also the
// autopilot's planned valley route, a polyline of { x, z } points.
import { arrow, stroke } from '../draw.js'
import { mark } from '../keys.js'
import { legacy } from '../style.js'

const { ink } = legacy

export const aircraft = {
  name: 'aircraft',
  when: (view, state) => !!state.air,
  keys: ['aircraft', 'track'],
  draw(c, view, state) {
    const { flight } = state.air
    const [x, y] = view.xy(flight.x, flight.z)
    const shown = view.inside(x, y)
    if (shown) mark(state, 'aircraft')
    if (flight.speed > 0) {
      if (shown) mark(state, 'track')
      const track = view.angle(flight.track)
      const a = x + 23 * Math.sin(track),
        b = y - 23 * Math.cos(track)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(a, b)
      stroke(c, ink, 4)
      stroke(c, legacy.track, 2)
      arrow(c, a, b, track, legacy.track, 6)
    }
    arrow(c, x, y, view.angle(flight.heading), legacy.heading, 11)
  },
}

export const planned = {
  name: 'planned route',
  when: (view, state) => !!state.air?.path,
  keys: ['planned'],
  draw(c, { xy, inside }, state) {
    const { path } = state.air
    c.beginPath()
    for (const p of path) {
      const [x, y] = xy(p.x, p.z)
      c.lineTo(x, y)
      if (inside(x, y)) mark(state, 'planned')
    }
    stroke(c, ink, 5)
    stroke(c, legacy.acid, 2.5)
  },
}
