// Map furniture: the scale bar and the north mark.
import { label, stroke } from '../draw.js'
import { sheet } from '../style.js'

export const LENGTHS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]

// A bar at least 50 px long, above the readout or the flight panel.
export const scaleBar = {
  name: 'scale bar',
  keys: [],
  draw(c, { k, h }, { air }) {
    const m = LENGTHS.find((n) => n * k >= 50) ?? 50000
    c.beginPath()
    const y = h - (air ? 50 : 90)
    c.moveTo(20, y - 6)
    c.lineTo(20, y)
    c.lineTo(20 + m * k, y)
    c.lineTo(20 + m * k, y - 6)
    stroke(c, sheet.halo, 4)
    stroke(c, sheet.ink, 2)
    label(c, m >= 1000 ? m / 1000 + ' km' : m + ' m', 20 + (m * k) / 2, y - 10, sheet.ink, 11, sheet.halo)
  },
}

export const north = {
  name: 'north',
  keys: [],
  draw(c) {
    label(c, 'N', 10, 15, sheet.ink, 13, sheet.halo)
  },
}
