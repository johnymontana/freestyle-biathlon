// Facilities (#282): a small, quiet symbol per gazetteer `kind` at the valley
// band and closer: visitor centres, lodges, chalets, ranger stations, the
// headquarters, the entrance and the store. Their names come from the places
// layer, which draws only a dot for them further out.
import { BAND_RANK } from '../names.js'
import { facilityMark } from '../style.js'
import { box } from '../text.js'

export const FACILITY_BANDS = ['valley', 'course', 'detail']
export const KINDS = [
  'visitor-centre',
  'lodge',
  'chalet',
  'ranger-station',
  'headquarters',
  'entrance',
  'store',
]

// Draw one symbol, `s` px in half size, at x, y.
export function facilitySymbol(c, kind, x, y, s = facilityMark.size) {
  c.beginPath()
  let hollow = false
  switch (kind) {
    case 'visitor-centre': // a square
      c.rect(x - s, y - s, 2 * s, 2 * s)
      break
    case 'lodge': // a house
    case 'chalet': // an outlined house
      c.moveTo(x - s, y + s)
      c.lineTo(x - s, y - s * 0.1)
      c.lineTo(x, y - s * 1.2)
      c.lineTo(x + s, y - s * 0.1)
      c.lineTo(x + s, y + s)
      c.closePath()
      hollow = kind === 'chalet'
      break
    case 'ranger-station': // a diamond
      c.moveTo(x, y - s * 1.25)
      c.lineTo(x + s * 1.25, y)
      c.lineTo(x, y + s * 1.25)
      c.lineTo(x - s * 1.25, y)
      c.closePath()
      break
    case 'headquarters': // an outlined square
      c.rect(x - s, y - s, 2 * s, 2 * s)
      hollow = true
      break
    case 'entrance': // a gate bar
      c.rect(x - s * 1.3, y - s * 0.45, 2.6 * s, 0.9 * s)
      break
    default: // a dot
      c.arc(x, y, s * (kind === 'store' ? 0.9 : 0.7), 0, 2 * Math.PI)
  }
  c.lineJoin = 'miter'
  c.lineWidth = hollow ? 2.6 : 1.6
  c.strokeStyle = facilityMark.edge
  c.stroke()
  if (hollow) {
    c.lineWidth = 1.2
    c.strokeStyle = facilityMark.fill
    c.stroke()
  } else {
    c.fillStyle = facilityMark.fill
    c.fill()
  }
}

// The facilities a view shows: in the band's rank and on the map.
export function shownFacilities(view, names = []) {
  if (!FACILITY_BANDS.includes(view.band)) return []
  const rank = BAND_RANK[view.band] ?? 4
  const out = []
  for (const g of names) {
    if (g.class !== 'facility' || g.rank > rank) continue
    const [a, b] = view.xy(g.x, g.z)
    if (a > -8 && b > -8 && a < view.w + 8 && b < view.h + 8) out.push({ g, a, b })
  }
  return out
}

// Boxes other names keep clear of.
export const facilityObstacles = (view, state) =>
  state.air && !state.air.names
    ? []
    : shownFacilities(view, state.names).map(({ a, b }) => box(a, b, facilityMark.size + 1.5))

export const facilities = {
  name: 'facilities',
  bands: FACILITY_BANDS,
  when: (view, state) => !!state.names && !(state.air && !state.air.names),
  draw(c, view, state) {
    c.save()
    for (const { g, a, b } of shownFacilities(view, state.names)) facilitySymbol(c, g.kind, a, b)
    c.restore()
  },
}
