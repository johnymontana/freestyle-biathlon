// Map furniture: the scale bar and the north mark.
import { label, stroke } from '../draw.js'
import { legacy } from '../style.js'

export const LENGTHS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]

// A bar at least 50 px long, above the readout or the flight panel.
export const scaleBar = {
  name: 'scale bar',
  draw(c, { k, h }, { air }) {
    const m = LENGTHS.find((n) => n * k >= 50) ?? 50000
    c.beginPath()
    const y = h - (air ? 50 : 90)
    c.moveTo(20, y - 6)
    c.lineTo(20, y)
    c.lineTo(20 + m * k, y)
    c.lineTo(20 + m * k, y - 6)
    stroke(c, legacy.white, 2)
    label(c, m >= 1000 ? m / 1000 + ' km' : m + ' m', 20 + (m * k) / 2, y - 10, legacy.white, 11)
  },
}

export const north = {
  name: 'north',
  draw(c) {
    label(c, 'N', 10, 15)
  },
}
