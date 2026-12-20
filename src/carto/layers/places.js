// Place names: peaks with symbols and heights, lakes, passes and points. The
// label engine drops names that crowd pins, the course ends or each other.
import { clamp, elevation } from '../../terrain.js'
import { LEGACY } from '../bands.js'
import { dot, label } from '../draw.js'
import { layout } from '../layout.js'
import { legacy } from '../style.js'

const symbols = { water: '≈', pass: '◇', point: '●' }

export const places = {
  name: 'places',
  draw(c, view, state) {
    const { k, w } = view
    const { air, line: l } = state
    for (const { x: a, y: b, place } of layout(view, state).places) {
      const peak = place.type === 'peak'
      if (peak) label(c, '▲', a, b, legacy.bright, 14)
      else if (air) label(c, symbols[place.type], a, b, legacy.water, 15)
      else if (
        place.type !== 'water' &&
        [l.pts[0], l.pts.at(-1)].every((p) => Math.hypot(p.x - place.xy[0], p.z - place.xy[1]) * k > 18)
      )
        dot(c, a, b, 3, legacy.white)
      label(
        c,
        place.name,
        clamp(a, 68, w - 68),
        b + 17,
        place.type === 'water' ? legacy.water : legacy.place,
        w < 500 ? 11 : 13,
      )
      if (peak && k > LEGACY.peakHeights)
        label(c, Math.round(elevation(l.grid, ...place.xy)) + ' m', a, b + 31, legacy.elevation, 11)
    }
  },
}
