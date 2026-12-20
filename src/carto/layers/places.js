// Base-map names by type class (#285): range, region and valley names first,
// large and pale behind the rest, then point names with their symbols. The
// label engine (layout.js) has already kept every name clear of the others.
import { mark } from '../keys.js'
import { layout } from '../layout.js'
import { symbol } from '../symbols.js'
import { FACILITY_BANDS } from './facilities.js'
import { paint } from '../text.js'

// A name's symbol (symbols.js) and its map key entry. Waterfalls are drawn by
// the water layer, facilities at the valley band and closer by theirs.
const SYMBOL = { peak: 'peak', pass: 'pass', locality: 'place', facility: 'place' }
// Marks drawn by a name's own `mark`: route shields and the seas' arrows.
const MARK_KEYS = { road: 'shield', sea: 'drainage' }

export const places = {
  name: 'places',
  keys: ['peak', 'pass', 'place', 'shield', 'drainage'],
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
          if (p.mark) {
            p.mark(c, p)
            if (MARK_KEYS[p.g?.class]) mark(state, MARK_KEYS[p.g.class])
          } else if (SYMBOL[p.symbol] && !(p.symbol === 'facility' && FACILITY_BANDS.includes(view.band))) {
            symbol(c, SYMBOL[p.symbol], ...p.anchor)
            mark(state, SYMBOL[p.symbol])
          }
      },
    )
    c.restore()
  },
}
