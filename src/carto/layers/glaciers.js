// Ice (#281): the named glaciers from the park vector pack, USGS margins of
// 2015 and 1966 (Fagre and others, 2017).
//
// The 2015 ice is a pale blue-white fill, partly transparent so the relief and
// its contours show through, with a fine blue casing. The 1966 margin is a thin
// dashed blue line from the valley band in, so the ice lost since then reads as
// the ground between the two. The readout names a probed glacier with its
// areas and change from the USGS table, not from the simplified shapes. The
// margins are from 2015: the ice has shrunk since, and the text says so by
// giving the year.
import { mark } from '../keys.js'
import { glaciers as style } from '../style.js'
import { areaName, areaNumber } from '../units.js'
import { addRings, inBox, inRings, overlaps, prepared, toWorld, viewBox } from '../vectors.js'

const glaciersFor = (park, band) =>
  prepared(park, 'glaciers', band, (f, b) => ({
    name: f.name,
    // The box covers both margins; a few 2015 vertices lie outside 1966.
    rings: [...f.rings[b], ...f.rings1966[b]],
    ice: f.rings[b],
    rings1966: f.rings1966[b],
    source: f,
  }))

export const glaciers = {
  name: 'ice',
  when: (view, state) => !!state.park,
  keys: ['glacier', 'glacier-1966'],
  draw(c, view, state) {
    const { band, k } = view
    const box = viewBox(view, 8)
    const shown = glaciersFor(state.park, band).filter((g) => overlaps(g.box, box))
    if (!shown.length) return
    mark(state, 'glacier')
    c.save()
    toWorld(c, view)
    c.lineJoin = c.lineCap = 'round'
    c.beginPath()
    for (const g of shown) addRings(c, g.ice)
    c.globalAlpha = style.alpha
    c.fillStyle = style.fill
    c.fill('evenodd')
    c.globalAlpha = 1
    c.strokeStyle = style.edge
    c.lineWidth = style.edgeWidth[band] / k
    c.stroke()
    if (style.marginBands.includes(band)) {
      mark(state, 'glacier-1966')
      c.beginPath()
      for (const g of shown) addRings(c, g.rings1966)
      c.strokeStyle = style.margin
      c.lineWidth = style.marginWidth / k
      c.setLineDash(style.marginDash.map((d) => d / k))
      c.stroke()
      c.setLineDash([])
    }
    c.restore()
  },
}

const km2 = (m2) => areaNumber(m2 / 1e6).toFixed(2)

// The glacier under a point, from the finest lines: `{ glacier, lost }` where
// `lost` is true on ground the ice covered in 1966 but not in 2015, or null.
export function glacierAt(park, x, z) {
  if (!park) return null
  for (const g of glaciersFor(park, 'detail')) {
    if (!inBox(g.box, x, z)) continue
    if (inRings(g.ice, x, z)) return { glacier: g.source, lost: false }
    if (inRings(g.rings1966, x, z)) return { glacier: g.source, lost: true }
  }
  return null
}

// Readout lines for a probed glacier, figures from the USGS attribute table.
export function glacierReadout(hit) {
  if (!hit) return ''
  const { name, area1966, area2015, change } = hit.glacier
  const sign = change < 0 ? '−' : '+'
  return (
    name +
    (hit.lost ? ' · ice lost since 1966' : ' · 2015 ice') +
    '\nArea change 1966 to 2015: ' +
    km2(area1966) +
    ' → ' +
    km2(area2015) +
    ' ' +
    areaName() +
    ' (' +
    sign +
    Math.abs(change).toFixed(1) +
    '%)\n'
  )
}
