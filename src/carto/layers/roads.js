// Roads (#282): a thin dark casing round a light fill, heavier for highways,
// and the stretch of Going-to-the-Sun Road shut by snow in a broken, paler
// casing, since the game is set in winter. Gravel roads show from the valley
// band in. Route shields and road names go through the label engine; see
// `roadNames` below and layout.js.
import { blockSlot, pathSlots, screenRuns } from '../line-names.js'
import { roads as style, weights } from '../style.js'
import { bounds, tolerance, trace, vectorsAt } from '../vectors.js'

const ORDER = ['minor', 'main', 'highway']
const closed = (f) => f.winter === 'closed'

// Fill width of a road class at a band, 0 when the class is hidden there.
export function roadWidth(cls, band) {
  if (cls === 'minor' && !style.minor.includes(band)) return 0
  return weights[band].road * (style.scale[cls] ?? 1)
}

// The legend lines the map key (#286) shows, in drawing order.
const LEGEND = {
  highway: 'Highway',
  main: 'Park road',
  minor: 'Gravel road',
  closed: 'Closed by snow in winter',
}
export const legend = [
  ...ORDER.slice()
    .reverse()
    .map((cls) => ({ class: cls, label: LEGEND[cls] })),
  { class: 'main', winter: 'closed', label: LEGEND.closed },
]

export const roads = {
  name: 'roads',
  when: (view, state) => !!state.park,
  draw(c, view, { park }) {
    const { xy, band } = view
    const box = bounds(view)
    const features = vectorsAt(park, 'roads', tolerance(view))
    c.save()
    c.lineJoin = c.lineCap = 'round'
    // Casings of every class first, then fills, so junctions merge.
    for (const pass of ['casing', 'fill'])
      for (const cls of ORDER) {
        const width = roadWidth(cls, band)
        if (!width) continue
        for (const shut of [false, true]) {
          c.beginPath()
          let any = false
          for (const f of features)
            if (f.class === cls && closed(f) === shut)
              for (const p of f.chunks) any = trace(c, xy, p, box) || any
          if (!any) continue
          if (pass === 'casing') {
            c.strokeStyle = shut ? style.closed.casing : style.casing
            c.lineWidth = width + 2 * style.casingWidth
            c.setLineDash(shut ? style.closed.dash : [])
          } else {
            c.strokeStyle = shut ? style.closed.fill : style.fill[cls]
            c.lineWidth = width
            c.setLineDash([])
          }
          c.stroke()
        }
      }
    c.setLineDash([])
    c.restore()
  },
}

// Shields at the park, district and valley bands; names along park roads at the valley and course bands.
const SHIELDS = ['park', 'district', 'valley']
const NAMED = ['valley', 'course']

// Label candidates for route numbers and road names in this view.
export function roadNames(c, view, { park }) {
  const { band } = view
  const shields = SHIELDS.includes(band),
    named = NAMED.includes(band)
  if (!shields && !named) return []
  const world = bounds(view, -6)
  const features = vectorsAt(park, 'roads', tolerance(view))
  const out = []
  const seen = new Set()
  for (const f of features) {
    if (!roadWidth(f.class, band)) continue
    if (shields && f.ref && !seen.has(f.ref)) {
      seen.add(f.ref)
      const runs = features
        .filter((g) => g.ref === f.ref)
        .flatMap((g) => screenRuns(view, g.chunks, world, 14))
      const t = style.shield.type
      const slots = []
      for (const run of runs.sort((a, b) => b.length - a.length).slice(0, 2))
        for (const fr of [0.5, 0.25, 0.75]) {
          const [x, y] = run[Math.floor(fr * (run.length - 1))]
          const slot = blockSlot(c, [f.ref], t, x, y)
          slot.boxes = slot.boxes.map((b) => ({ l: b.l - 3, t: b.t - 2, r: b.r + 3, b: b.b + 2 }))
          slots.push(slot)
        }
      if (slots.length)
        out.push({
          class: 'place',
          named: true,
          priority: 0.7,
          anchor: [slots[0].x, slots[0].y],
          inset: 2,
          slots,
          g: { name: f.ref, class: 'road' },
          mark: shield,
        })
    }
    if (named && f.class !== 'highway' && f.name && f.name !== f.ref && !seen.has(f.name)) {
      seen.add(f.name)
      const runs = features.filter((g) => g.name === f.name).flatMap((g) => screenRuns(view, g.chunks, world))
      const slots = pathSlots(c, runs, f.name, style.name, { offset: roadWidth(f.class, band) / 2 + 7 })
      if (slots.length)
        out.push({
          class: 'place',
          named: true,
          area: true,
          priority: 0.6,
          anchor: [slots[0].x, slots[0].y],
          inset: 2,
          slots,
          g: { name: f.name, class: 'road' },
        })
    }
  }
  return out
}

// A route shield: a white rounded box with a dark edge under the number.
function shield(c, p) {
  const [b] = p.boxes
  const r = 2.5
  c.beginPath()
  c.moveTo(b.l + r, b.t)
  c.arcTo(b.r, b.t, b.r, b.b, r)
  c.arcTo(b.r, b.b, b.l, b.b, r)
  c.arcTo(b.l, b.b, b.l, b.t, r)
  c.arcTo(b.l, b.t, b.r, b.t, r)
  c.closePath()
  c.fillStyle = style.shield.fill
  c.fill()
  c.strokeStyle = style.shield.edge
  c.lineWidth = 1
  c.stroke()
}
