// Facilities (#282): a small, quiet symbol per gazetteer `kind` at the valley
// band and closer: visitor centres, lodges, chalets, ranger stations, the
// headquarters, the entrance and the store. Their names come from the places
// layer, which draws only a dot for them further out.
import { BAND_RANK } from '../names.js'
import { facilityMark } from '../style.js'
import { mark } from '../keys.js'
import { symbol } from '../symbols.js'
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

// Draw one facility's symbol (symbols.js) at x, y; an unknown kind is a dot.
export const facilityKey = (kind) => (KINDS.includes(kind) ? kind : 'place')
export function facilitySymbol(c, kind, x, y, size) {
  symbol(c, facilityKey(kind), x, y, size)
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
  keys: [...KINDS, 'place'],
  draw(c, view, state) {
    for (const { g, a, b } of shownFacilities(view, state.names)) {
      facilitySymbol(c, g.kind, a, b)
      mark(state, facilityKey(g.kind))
    }
  },
}
