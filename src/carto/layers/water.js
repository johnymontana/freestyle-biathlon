// Water (#280): streams, lakes and waterfalls from the park vector pack.
//
// Streams are blue lines whose width tapers by Strahler order and band; the
// park band shows only the main rivers and each closer band adds smaller
// streams. Lakes are frozen winter lakes: a snow-white rim outside the shore,
// a pale centre inside a band of open-water blue, and a fine shore line, with
// islands left out by the even-odd rule. Waterfalls get a drawn symbol from
// the valley band in. Names come from the label engine (names.js).
//
// Features are prepared once per pack and band (vectors.js), culled to the
// view by their boxes and drawn in metres under a world transform.
import { BAND_RANK } from '../names.js'
import { falls as fallStyle, lakes as lakeStyle, streams as streamStyle } from '../style.js'
import { smooth } from '../text.js'
import { addRings, inBox, inRings, overlaps, prepared, toWorld, viewBox } from '../vectors.js'

const CURVED = ['course', 'detail']

// Streams of one band grouped by width, widest last so rivers draw on top.
function streamGroups(park, band) {
  const all = prepared(park, 'streams', band, (f, b) => {
    const order = Math.min(f.order, streamStyle.byOrder.length)
    const shown = order >= streamStyle.minOrder[band] || (f.name && order >= streamStyle.named[band])
    if (!shown) return null
    // Close in, corner cutting rounds the 12 m lines into curves.
    const parts = CURVED.includes(band) ? f.parts[b].map((p) => smooth(p, 1)) : f.parts[b]
    return { name: f.name, order, parts }
  })
  return [...new Set(all.map((f) => f.order))]
    .sort((a, b) => a - b)
    .map((order) => ({ order, features: all.filter((f) => f.order === order) }))
}
const groups = new WeakMap()
const streamsFor = (park, band) => {
  let m = groups.get(park)
  if (!m) groups.set(park, (m = new Map()))
  if (!m.has(band)) m.set(band, streamGroups(park, band))
  return m.get(band)
}

const lakesFor = (park, band) =>
  prepared(park, 'lakes', band, (f, b) => ({ name: f.name, rings: f.rings[b] }))

// The waterfall symbol: a short lip with three falling strokes below it.
export function fallSymbol(c, x, y, size = fallStyle.size) {
  c.beginPath()
  c.moveTo(x - size, y - size * 0.6)
  c.lineTo(x + size, y - size * 0.6)
  for (const dx of [-0.6, 0, 0.6]) {
    c.moveTo(x + dx * size, y - size * 0.6)
    c.lineTo(x + dx * size, y + size * (dx ? 0.6 : 0.9))
  }
  c.strokeStyle = fallStyle.colour
  c.lineWidth = fallStyle.width
  c.stroke()
}

export const water = {
  name: 'water',
  when: (view, state) => !!state.park,
  draw(c, view, { park }) {
    const { band, k } = view
    const box = viewBox(view, 8)
    c.save()
    toWorld(c, view)
    c.lineJoin = c.lineCap = 'round'
    // Streams, thinnest first.
    const scale = streamStyle.scale[band] / k
    c.strokeStyle = streamStyle.colour
    for (const { order, features } of streamsFor(park, band)) {
      let any = false
      c.beginPath()
      for (const f of features)
        if (overlaps(f.box, box)) {
          addRings(c, f.parts, false)
          any = true
        }
      if (!any) continue
      c.lineWidth = streamStyle.byOrder[order - 1] * scale
      c.stroke()
    }
    // Lakes over the streams that run into them.
    const shown = lakesFor(park, band).filter((l) => overlaps(l.box, box))
    if (shown.length) {
      const w = lakeStyle.widths[band]
      c.beginPath()
      for (const l of shown) addRings(c, l.rings)
      if (w.rim) {
        c.strokeStyle = lakeStyle.rim
        c.lineWidth = (w.shore + 2 * w.rim) / k
        c.stroke()
      }
      c.fillStyle = lakeStyle.centre
      c.fill('evenodd')
      if (w.edge) {
        c.save()
        c.clip('evenodd')
        c.strokeStyle = lakeStyle.edge
        c.lineWidth = (2 * w.edge) / k
        c.stroke()
        c.restore()
      }
      c.strokeStyle = lakeStyle.shore
      c.lineWidth = w.shore / k
      c.stroke()
    }
    c.restore()
    // Waterfalls from the valley band in, as far down the ranks as the names go.
    const rank = BAND_RANK[band]
    if (rank < 3) return
    for (const g of fallsIn(park))
      if (g.rank <= rank) {
        const [u, v] = view.xy(g.x, g.z)
        if (u > -10 && v > -10 && u < view.w + 10 && v < view.h + 10) fallSymbol(c, u, v)
      }
  },
}

// The pack's waterfalls, once per pack.
const fallsOf = new WeakMap()
function fallsIn(park) {
  if (!fallsOf.has(park))
    fallsOf.set(
      park,
      park.gazetteer.filter((g) => g.class === 'fall'),
    )
  return fallsOf.get(park)
}

// The named lake under a point, from the finest lines, or null.
export function lakeAt(park, x, z) {
  if (!park) return null
  return lakesFor(park, 'detail').find((l) => l.name && inBox(l.box, x, z) && inRings(l.rings, x, z)) ?? null
}
