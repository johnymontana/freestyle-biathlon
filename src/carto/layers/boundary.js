// The park boundary in the NPS manner (#282): a light veil over the land
// outside the park, a soft green band just inside the line and a fine green line.
import { isWide } from '../bands.js'
import { outline as rings, stroke } from '../draw.js'
import { boundaryBand, human, sheet, weights } from '../style.js'

export const mask = {
  name: 'boundary mask',
  draw(c, { xy, w, h }, { boundary }) {
    c.beginPath()
    c.rect(0, 0, w, h)
    rings(c, xy, boundary)
    c.fillStyle = sheet.outside
    c.fill('evenodd')
  },
}

export const outline = {
  name: 'boundary',
  // On the park-wide course map and every flight map.
  when: (view, state) => isWide(view) || !!state.air,
  draw(c, { xy, band }, { boundary }) {
    c.beginPath()
    rings(c, xy, boundary)
    c.save()
    c.clip('evenodd')
    stroke(c, boundaryBand.colour, boundaryBand.width * 2)
    c.restore()
    stroke(c, human.boundary, weights[band].boundary * boundaryBand.line)
  },
}
