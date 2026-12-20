// The Continental Divide (#283): a fine line of long dashes and dots in a
// warm dark grey on a soft halo, lettered "CONTINENTAL DIVIDE" along it at the
// park and district bands; the Hudson Bay Divide lighter and finer; Triple
// Divide Peak ringed, with its three seas on small arrows at the valley band;
// and the readout line that names the sea a point drains to.
import { watershed } from '../data.js'
import { pathSlots, screenRuns } from '../line-names.js'
import { divides as style, weights } from '../style.js'
import { project } from '../../terrain.js'
import { font } from '../text.js'
import { bounds, tolerance, trace, vectorsAt } from '../vectors.js'
import { mark } from '../keys.js'
import { symbol } from '../symbols.js'

// The derived Hudson Bay Divide strays up to 3.3 km from the USGS line on the flat
// prairie north of 48.86° N (docs/assets.md). It is drawn only south of that, from
// Triple Divide Peak along the mountain front, where it stays within about 100 m.
export const HUDSON_LIMIT = 48.86
const limitZ = project(-113.35, HUDSON_LIMIT)[1]

export function trustedParts(f) {
  if (f.class !== 'hudson') return f.parts
  const out = []
  for (const part of f.parts) {
    let run = []
    for (const p of part) {
      if (p[1] >= limitZ) run.push(p)
      else {
        if (run.length > 1) out.push(run)
        run = []
      }
    }
    if (run.length > 1) out.push(run)
  }
  return out
}

const dividesFor = (park, view) => vectorsAt(park, 'divides', tolerance(view), trustedParts)
export const lineWidth = (cls, band) => weights[band].boundary * style[cls].scale

export const divide = {
  name: 'divide',
  when: (view, state) => !!state.park,
  keys: ['divide-continental', 'divide-hudson', 'triple-divide'],
  draw(c, view, state) {
    const { park } = state
    const { xy, band } = view
    const box = bounds(view)
    c.save()
    c.lineJoin = c.lineCap = 'round'
    for (const cls of ['hudson', 'continental']) {
      c.beginPath()
      let any = false
      for (const f of dividesFor(park, view))
        if (f.class === cls) for (const p of f.chunks) any = trace(c, xy, p, box) || any
      if (!any) continue
      mark(state, 'divide-' + cls)
      const width = lineWidth(cls, band)
      c.setLineDash([])
      c.strokeStyle = style.halo
      c.lineWidth = width + 2
      c.stroke()
      c.lineCap = 'butt'
      c.strokeStyle = style[cls].colour
      c.lineWidth = width
      c.setLineDash(style[cls].dash)
      c.stroke()
      c.lineCap = 'round'
    }
    c.setLineDash([])
    if (style.triple.bands.includes(band)) {
      const peak = triplePeak(park)
      if (peak) {
        const [a, b] = xy(peak.x, peak.z)
        if (view.inside(a, b)) {
          symbol(c, 'triple-divide', a, b, (style.triple.radius * 16) / 7.4)
          mark(state, 'triple-divide')
        }
      }
    }
    c.restore()
  },
}

const peaks = new WeakMap()
export function triplePeak(park) {
  if (!peaks.has(park)) peaks.set(park, park.gazetteer.find((g) => g.name === 'Triple Divide Peak') ?? null)
  return peaks.get(park)
}

// From Triple Divide Peak, the mean bearing (radians from east toward south) of the
// mask cells 0.8 to 2.4 km away that drain to each sea.
const seaCache = new WeakMap()
export function seaDirections(park) {
  if (seaCache.has(park)) return seaCache.get(park)
  const peak = triplePeak(park)
  const sums = { pacific: [0, 0], hudson: [0, 0], gulf: [0, 0] }
  if (peak)
    for (let dz = -2400; dz <= 2400; dz += 200)
      for (let dx = -2400; dx <= 2400; dx += 200) {
        const r = Math.hypot(dx, dz)
        const sea = r >= 800 && r <= 2400 && watershed(park, peak.x + dx, peak.z + dz)
        if (sea) {
          sums[sea][0] += dx / r
          sums[sea][1] += dz / r
        }
      }
  const out = Object.fromEntries(
    Object.entries(sums)
      .filter(([, [x, z]]) => Math.hypot(x, z) > 0)
      .map(([sea, [x, z]]) => [sea, Math.atan2(z, x)]),
  )
  seaCache.set(park, out)
  return out
}

export const SEA_NAMES = { pacific: 'Pacific', hudson: 'Hudson Bay', gulf: 'Gulf of Mexico' }

// The readout line for a point: the sea it drains to and its side of the Divide.
export function drainage(park, x, z) {
  const sea = park && watershed(park, x, z)
  if (!sea) return ''
  return (
    'Drains to ' +
    (sea === 'pacific' ? 'the Pacific' : sea === 'gulf' ? 'the Gulf of Mexico' : 'Hudson Bay') +
    ' · ' +
    (sea === 'pacific' ? 'west' : 'east') +
    ' of the Divide'
  )
}

// A small arrow from the peak toward a sea, `r0` to `r1` px out.
export function seaArrow(c, a, b, angle, r0, r1) {
  const u = Math.cos(angle),
    v = Math.sin(angle)
  c.beginPath()
  c.moveTo(a + u * r0, b + v * r0)
  c.lineTo(a + u * r1, b + v * r1)
  const hx = a + u * r1,
    hy = b + v * r1
  c.moveTo(hx - u * 4 - v * 2.8, hy - v * 4 + u * 2.8)
  c.lineTo(hx, hy)
  c.lineTo(hx - u * 4 + v * 2.8, hy - v * 4 - u * 2.8)
  c.strokeStyle = style.halo
  c.lineWidth = 3
  c.stroke()
  c.strokeStyle = style.arrow
  c.lineWidth = 1.2
  c.stroke()
}

// Label candidates: "CONTINENTAL DIVIDE" along the line, and at the valley band the
// three sea names on arrows from Triple Divide Peak.
export function divideNames(c, view, { park }) {
  const { band, xy } = view
  const out = []
  if (style.labelBands.includes(band)) {
    const cd = dividesFor(park, view).filter((f) => f.class === 'continental')
    const runs = cd.flatMap((f) => screenRuns(view, f.chunks, bounds(view, -6), 12))
    const slots = pathSlots(c, runs, 'Continental Divide', style.label, {
      offset: 7,
      fractions: [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9],
      max: 12,
      radius: 16,
    })
    if (slots.length)
      out.push({
        class: 'place',
        named: true,
        area: true,
        priority: 0.95,
        anchor: [slots[0].x, slots[0].y],
        inset: 2,
        slots,
        g: { name: 'Continental Divide', class: 'divide' },
      })
  }
  const peak = band === 'valley' && triplePeak(park)
  if (peak) {
    const [a, b] = xy(peak.x, peak.z)
    if (!view.inside(a, b)) return out
    const t = style.sea
    for (const [sea, angle] of Object.entries(seaDirections(park))) {
      const text = SEA_NAMES[sea]
      c.font = font(t)
      const half = c.measureText(text).width / 2 + 1
      const r1 = 30
      const u = Math.cos(angle),
        v = Math.sin(angle)
      // The name beyond the arrow head, pushed out along the arrow by its own half size.
      const reach = r1 + 5 + Math.abs(u) * half + Math.abs(v) * t.size * 0.6
      const x = a + u * reach,
        y = b + v * reach
      out.push({
        class: 'place',
        named: true,
        // Ahead of the peak's own name, which then takes another slot.
        priority: 3.2,
        anchor: [a, b],
        inset: 2,
        slots: [
          {
            x,
            y,
            runs: [{ t: text, x, y, f: c.font, k: t.colour }],
            boxes: [{ l: x - half, t: y - t.size * 0.6, r: x + half, b: y + t.size * 0.6 }],
          },
        ],
        g: { name: text, class: 'sea' },
        mark: (ctx) => seaArrow(ctx, a, b, angle, style.triple.radius + 2, r1),
      })
    }
  }
  return out
}
