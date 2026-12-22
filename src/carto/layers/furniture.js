// Map furniture: the scale bar and the north mark.
import { label, stroke } from '../draw.js'
import { furniture as style, sheet } from '../style.js'
import { font } from '../text.js'
import { distance, roundLengths, usUnits } from '../units.js'

// Where the course map's scale bar lies: at least 50 px of a round length in the player's
// units, over the readout, which has up to five lines, or three on a narrow map. Where the
// course `line` runs through that corner the bar goes under the place menu instead.
export function scalePlate(view, line = null) {
  const { k, h, w } = view
  const metres = roundLengths().find((n) => n * k >= 50) ?? roundLengths().at(-1)
  const length = metres * k
  const r = 20 + Math.max(length, 58) + 8
  const at = (y) => ({ metres, length, x: 20, y, l: 12, t: y - 24, r, b: y + 20 })
  const low = at(h - (w < style.narrow || h < style.short ? 100 : 150)),
    high = at(100)
  const crossed = (p) =>
    line?.pts.some((q, i) => i % 6 === 0 && hitsPlate(p, ...view.xy(q.x, q.z), 14)) ?? false
  return crossed(low) && !crossed(high) ? high : low
}
// The flight chart's scale bar, over its readout, with two lines of type: `l` to `r` by `t` to `b`.
export function flightPlate({ k, h }) {
  const lengths = roundLengths().filter((n) => n > 400)
  const metres = lengths.find((n) => n * k >= 60) ?? lengths.at(-1)
  const x = 20,
    y = h - 112
  return { metres, length: metres * k, x, y, l: 12, t: y - 24, r: Math.max(x + metres * k, 172), b: y + 20 }
}
// Whether a mark `pad` px about (u, v) reaches the plate.
export function hitsPlate(p, u, v, pad = 0) {
  return u + pad > p.l && u - pad < p.r && v + pad > p.t && v - pad < p.b
}

// The bar with its length, and under it the same length in the other unit in small type.
export const scaleBar = {
  name: 'scale bar',
  keys: [],
  draw(c, view, state) {
    const { metres, length, x, y, l, t, r, b } = scalePlate(view, state.line)
    c.beginPath()
    c.roundRect(l, t, r - l, b - t, 5)
    c.fillStyle = style.plate
    c.fill()
    c.beginPath()
    c.moveTo(x, y - 6)
    c.lineTo(x, y)
    c.lineTo(x + length, y)
    c.lineTo(x + length, y - 6)
    stroke(c, sheet.halo, 4)
    stroke(c, sheet.ink, 2)
    const middle = (l + r) / 2
    label(c, distance(metres), middle, y - 10, sheet.ink, 12, sheet.halo)
    c.font = font(style.second)
    c.fillStyle = style.second.colour
    c.fillText(distance(metres, !usUnits()), middle, y + 11)
  },
}

export const north = {
  name: 'north',
  keys: [],
  draw(c) {
    label(c, 'N', 10, 15, sheet.ink, 13, sheet.halo)
  },
}
