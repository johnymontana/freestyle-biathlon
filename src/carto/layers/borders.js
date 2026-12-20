// Borders and neighbouring lands (#282): the US–Canada line in long dash and
// dot, Waterton Lakes National Park in the park's green, the Blackfeet Indian
// Reservation and Flathead National Forest in quieter lines, each on a faint
// halo so it reads over the relief. Their names are letter-spaced capitals in
// a quiet tone, set through the label engine (see `borderNames`).
import { blockSlot, pathSlots, screenRuns } from '../line-names.js'
import { borders as style } from '../style.js'
import { bandIndex } from '../data.js'
import { bounds, tolerance, trace, vectorsAt } from '../vectors.js'
import { mark } from '../keys.js'

const ORDER = ['forest', 'reservation', 'park', 'international']

// The forest's small closed rings are private and state inholdings; they would
// speckle the valleys, so rings narrower than this many metres are left out
// at the 25 m and 100 m bands, and the smallest at the 5 m band.
export const INHOLDING = { coarse: 5000, fine: 1200 }
const extent = (p) => {
  const xs = p.map((q) => q[0]),
    zs = p.map((q) => q[1])
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
}
const ring = (p) => p.length > 2 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]
const bordersFor = (park, view) => {
  const tol = tolerance(view)
  const least = park.bands[bandIndex(park, tol)] >= 25 ? INHOLDING.coarse : INHOLDING.fine
  return vectorsAt(park, 'borders', tol, (f) =>
    f.class === 'forest' ? f.parts.filter((p) => !ring(p) || extent(p) >= least) : f.parts,
  )
}

export const borders = {
  name: 'borders',
  bands: style.bands,
  when: (view, state) => !!state.park,
  keys: ORDER.map((cls) => 'border-' + cls),
  draw(c, view, state) {
    const { xy } = view
    const box = bounds(view)
    const features = bordersFor(state.park, view)
    c.save()
    c.lineJoin = 'round'
    for (const cls of ORDER) {
      const s = style[cls]
      if (s.bands && !s.bands.includes(view.band)) continue
      c.beginPath()
      let any = false
      for (const f of features)
        if (f.class === cls) for (const p of f.chunks) any = trace(c, xy, p, box) || any
      if (!any) continue
      mark(state, 'border-' + cls)
      c.setLineDash([])
      if (s.band) {
        c.strokeStyle = s.band
        c.lineWidth = 5
        c.stroke()
      }
      c.strokeStyle = style.halo
      c.lineWidth = s.width + 2
      c.stroke()
      c.strokeStyle = s.colour
      c.lineWidth = s.width
      c.setLineDash(s.dash)
      c.stroke()
    }
    c.setLineDash([])
    c.restore()
  },
}

// Names of the neighbours on their lands, and the two countries either side of the border.
const LINES = {
  'Blackfeet Indian Reservation': ['Blackfeet Indian', 'Reservation'],
  'Waterton Lakes National Park': ['Waterton Lakes', 'National Park'],
  'Flathead National Forest': ['Flathead', 'National Forest'],
}

export function borderNames(c, view, { park }) {
  if (!style.bands.includes(view.band)) return []
  const { xy, w, h } = view
  const t = style.label
  const out = []
  for (const f of bordersFor(park, view)) {
    if (f.class === 'international') {
      const runs = screenRuns(view, f.chunks, bounds(view, -6), 20)
      for (const [text, offset] of [
        ['Canada', 9],
        ['United States', -9],
      ]) {
        const slots = pathSlots(c, runs, text, t, { offset, fractions: [0.5, 0.3, 0.7, 0.15, 0.85] })
        if (slots.length)
          out.push({
            class: 'place',
            named: true,
            area: true,
            priority: 0.55,
            anchor: [slots[0].x, slots[0].y],
            inset: 2,
            slots,
            g: { name: text, class: 'border' },
          })
      }
    } else if (f.label) {
      const [a, b] = xy(...f.label)
      if (a < -150 || b < -60 || a > w + 150 || b > h + 60) continue
      const lines = LINES[f.name] ?? [f.name]
      const slots = [blockSlot(c, [lines.join(' ')], t, a, b), blockSlot(c, lines, t, a, b)]
      out.push({
        class: 'place',
        named: true,
        area: true,
        priority: 0.5,
        anchor: [a, b],
        inset: 4,
        slots,
        g: { name: f.name, class: 'border' },
      })
    }
  }
  return out
}
