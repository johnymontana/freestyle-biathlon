// The locator inset (#287), in the NPS manner: north-west Montana with the
// park in the Crown of the Continent, the Canadian border,
// Waterton Lakes and three towns. The course map shows it in a corner of maps
// at least `inset.hideUnder` px wide; the course card shows a small one with
// a dot on the course.
import { project } from '../../terrain.js'
import { bordersAt } from '../data.js'
import { inset as style } from '../style.js'
import { font } from '../text.js'
import { cardCorners } from './districts.js'

// The inset's frame in longitude and latitude, and what it shows.
const FRAME = { west: -115.45, east: -112.45, south: 47.9, north: 49.42 }
const BORDER = 49
export const TOWNS = Object.freeze([
  { name: 'Kalispell', lon: -114.3129, lat: 48.1958, side: 1 },
  { name: 'Browning', lon: -113.0134, lat: 48.5569, side: -1 },
  { name: 'Waterton', lon: -113.915, lat: 49.0503, side: -1 },
])
const CAPTION = 'Crown of the Continent'

// The frame's corners in local metres, from its four edges' midpoints.
const corners = (() => {
  const [l] = project(FRAME.west, (FRAME.south + FRAME.north) / 2)
  const [r] = project(FRAME.east, (FRAME.south + FRAME.north) / 2)
  const [, t] = project((FRAME.west + FRAME.east) / 2, FRAME.north)
  const [, b] = project((FRAME.west + FRAME.east) / 2, FRAME.south)
  return { l, r, t, b }
})()
export const ASPECT = (corners.b - corners.t) / (corners.r - corners.l)

// Simplified rings, once per boundary.
const rings = new WeakMap()
function simplified(boundary) {
  if (!rings.has(boundary))
    rings.set(
      boundary,
      boundary.map((ring) => ring.filter((_, i) => i % Math.max(1, Math.floor(ring.length / 160)) === 0)),
    )
  return rings.get(boundary)
}
const neighbours = new WeakMap()
function waterton(park) {
  if (!park) return []
  if (!neighbours.has(park))
    neighbours.set(
      park,
      bordersAt(park, 100)
        .filter((f) => f.class === 'park')
        .flatMap((f) => f.parts),
    )
  return neighbours.get(park)
}

// The inset's box on the map, in CSS pixels, or null where it hides.
export function insetBox(view) {
  if (view.w < style.hideUnder) return null
  const w = style.width,
    h = Math.round(w * ASPECT) + 16
  return { x: view.w - w - 16, y: 66, w, h }
}

// Draws the inset in a box at x, y of width w; `dot` marks a point in local metres.
export function drawInset(c, x, y, w, { boundary, park, dot = null, extent = null, labels = true }) {
  const mh = w * ASPECT,
    h = mh + (labels ? 16 : 0)
  const s = w / (corners.r - corners.l)
  const at = (mx, mz) => [x + (mx - corners.l) * s, y + (mz - corners.t) * s]
  const ll = (lon, lat) => at(...project(lon, lat))
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.fillStyle = style.paper
  c.fill()
  c.beginPath()
  c.rect(x, y, w, mh)
  c.clip()
  c.fillStyle = style.land
  c.fillRect(x, y, w, mh)
  // Canada above the border, and the border itself.
  c.beginPath()
  const border = []
  for (let lon = FRAME.west - 0.5; lon <= FRAME.east + 0.5; lon += 0.25) border.push(ll(lon, BORDER))
  c.moveTo(x - 4, y - 4)
  for (const p of border) c.lineTo(...p)
  c.lineTo(x + w + 4, y - 4)
  c.closePath()
  c.fillStyle = style.canada
  c.fill()
  // Waterton Lakes and the park.
  const polygon = (parts, fill, edge) => {
    c.beginPath()
    for (const part of parts) {
      c.moveTo(...at(...part[0]))
      for (const p of part) c.lineTo(...at(...p))
      c.closePath()
    }
    c.fillStyle = fill
    c.fill()
    if (edge) {
      c.strokeStyle = edge
      c.lineWidth = 0.8
      c.stroke()
    }
  }
  polygon(waterton(park), style.neighbour)
  polygon(simplified(boundary), style.park, style.parkEdge)
  // The border in long dash and dot.
  c.beginPath()
  border.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)))
  c.strokeStyle = style.border
  c.lineWidth = 1
  c.setLineDash([6, 2, 1.5, 2])
  c.stroke()
  c.setLineDash([])
  if (labels) {
    c.textBaseline = 'middle'
    c.font = font(style.type)
    for (const t of TOWNS) {
      const [tx, ty] = ll(t.lon, t.lat)
      c.beginPath()
      c.arc(tx, ty, 2, 0, 2 * Math.PI)
      c.fillStyle = style.town
      c.fill()
      c.textAlign = t.side > 0 ? 'left' : 'right'
      c.lineWidth = 3
      c.strokeStyle = style.paper
      c.lineJoin = 'round'
      const lx = tx + t.side * 4,
        ly = ty + (t.name === 'Waterton' ? -4 : 0)
      c.strokeText(t.name, lx, ly)
      c.fillText(t.name, lx, ly)
    }
  }
  // The main map's extent once it is closer than the park view, as a box,
  // or a dot while the box would be too small to see.
  if (extent) {
    const [l, t] = at(extent[0], extent[1]),
      [r, b] = at(extent[2], extent[3])
    if (r - l < 5) dot = [(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2]
    else {
      c.beginPath()
      c.rect(l, t, r - l, b - t)
      c.strokeStyle = style.dotEdge
      c.lineWidth = 3
      c.stroke()
      c.strokeStyle = style.dot
      c.lineWidth = 1.4
      c.stroke()
    }
  }
  if (dot) {
    const [dx, dy] = at(...dot)
    c.beginPath()
    c.arc(dx, dy, labels ? 3.5 : 2.6, 0, 2 * Math.PI)
    c.fillStyle = style.dot
    c.fill()
    c.strokeStyle = style.dotEdge
    c.lineWidth = 1.4
    c.stroke()
  }
  c.restore()
  // The caption and the frame.
  c.save()
  if (labels) {
    c.font = font(style.caption)
    c.fillStyle = style.caption.colour
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(CAPTION, x + w / 2, y + mh + 8.5)
  }
  c.beginPath()
  c.rect(x, y, w, h)
  c.strokeStyle = style.frame
  c.lineWidth = 1
  c.stroke()
  c.restore()
}

export const inset = {
  name: 'inset',
  keys: [],
  when: (view, state) => !!state.boundary && !state.air && (!!state.card || !!insetBox(view)),
  draw(c, view, state) {
    const { boundary, park } = state
    if (state.card) {
      const w = style.card,
        h = w * ASPECT
      const p = state.line?.at(state.line.length / 2)
      // In the freer bottom corner, below the name strip.
      const [spot] = cardCorners(view, state, w + 4, w * 0.8).filter((q) => q.id[0] === 'b')
      const x = spot.id[1] === 'l' ? 3 : view.w - w - 3,
        y = view.h - h - 3
      drawInset(c, x, y, w, {
        boundary,
        park,
        dot: p ? [p.x, p.z] : null,
        labels: false,
      })
    } else {
      const b = insetBox(view)
      const [l, t] = view.inverse(0, 0),
        [r, d] = view.inverse(view.w, view.h)
      drawInset(c, b.x, b.y, b.w, { boundary, park, extent: view.band === 'park' ? null : [l, t, r, d] })
    }
  },
}
