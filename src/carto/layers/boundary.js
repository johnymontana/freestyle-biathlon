// The park boundary: a dark veil outside the park and a dashed outline.
import { isWide } from '../bands.js'
import { outline as rings, stroke } from '../draw.js'
import { legacy } from '../style.js'

export const mask = {
  name: 'boundary mask',
  draw(c, { xy, w, h }, { boundary }) {
    c.beginPath()
    c.rect(0, 0, w, h)
    rings(c, xy, boundary)
    c.fillStyle = legacy.mask
    c.fill('evenodd')
  },
}

export const outline = {
  name: 'boundary',
  // On the park-wide course map and every flight map.
  when: (view, state) => isWide(view) || !!state.air,
  draw(c, { xy }, { boundary }) {
    c.beginPath()
    rings(c, xy, boundary)
    stroke(c, legacy.boundary, 1.3, [6, 3])
  },
}
