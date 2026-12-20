// Base-map names by type class (#285): range, region and valley names first,
// large and pale behind the rest, then point names with their symbols. The
// label engine (layout.js) has already kept every name clear of the others.
import { layout } from '../layout.js'
import { FACILITY_BANDS } from './facilities.js'
import { labels } from '../style.js'
import { paint } from '../text.js'

// Drawn symbols: a summit triangle, a pass (two arcs back to back) and a dot.
// Waterfalls are drawn by the water layer.
function symbol(c, kind, [x, y]) {
  if (kind === 'fall') return
  c.beginPath()
  if (kind === 'peak') {
    c.moveTo(x, y - 4.5)
    c.lineTo(x + 4.5, y + 3.5)
    c.lineTo(x - 4.5, y + 3.5)
    c.closePath()
  } else if (kind === 'pass') {
    c.arc(x - 6, y, 4.5, -0.8, 0.8)
    c.moveTo(x + 6 + 4.5 * Math.cos(Math.PI - 0.8), y + 4.5 * Math.sin(Math.PI - 0.8))
    c.arc(x + 6, y, 4.5, Math.PI - 0.8, Math.PI + 0.8)
  } else c.arc(x, y, 2, 0, 2 * Math.PI)
  c.fillStyle = c.strokeStyle = labels.symbol
  c.lineWidth = 1.6
  if (kind === 'pass') c.stroke()
  else c.fill()
}

export const places = {
  name: 'places',
  draw(c, view, state) {
    const placed = layout(view, state, c).places
    c.save()
    paint(
      c,
      placed.filter((p) => p.area).flatMap((p) => p.runs),
    )
    const points = placed.filter((p) => !p.area)
    paint(
      c,
      points.flatMap((p) => p.runs),
      () => {
        for (const p of points)
          if (p.mark) p.mark(c, p)
          // The facilities layer draws its own symbols at the valley band and closer.
          else if (p.symbol && !(p.symbol === 'facility' && FACILITY_BANDS.includes(view.band)))
            symbol(c, p.symbol, p.anchor)
      },
    )
    c.restore()
  },
}
