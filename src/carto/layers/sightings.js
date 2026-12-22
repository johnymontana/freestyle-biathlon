// The course map's wildlife (#296), behind the layers menu's Sightings row: a mark where the
// player first saw each species on each course (src/sightings.js keeps them in the profile),
// and at the detail band the cliffs beside the chosen course where a goat may climb
// (goatCliffs in src/crags.js), named "Goat cliff" once a goat has been seen on one.
// state.sightings: [{ species, x, z, time, count, course }].
import { mark } from '../keys.js'
import { labels, wildlife as style } from '../style.js'
import { font } from '../text.js'
import { goatCliffs } from '../../crags.js'

export const SIGHTING_KEYS = ['sighting', 'goat-cliff']
// Metres from a cliff's sites within which a goat sighting names it.
export const NAMED_WITHIN = 10

const cliffs = new WeakMap()
export function cliffsOf(line) {
  if (!cliffs.has(line)) cliffs.set(line, goatCliffs(line))
  return cliffs.get(line)
}

// The cliffs of a line with `seen` set where a goat sighting lies near one.
export function namedCliffs(line, sightings = []) {
  const goats = sightings.filter((s) => s.species.id === 'mountain-goat' && (s.course ?? line.id) === line.id)
  return cliffsOf(line).map((c) => ({
    ...c,
    seen: goats.some((g) => c.sites.some((p) => Math.hypot(p.x - g.x, p.z - g.z) < NAMED_WITHIN)),
  }))
}

// The sighting nearest screen point (u, v) within `reach` pixels, or null.
export function sightingAt(sightings, view, u, v, reach = 12) {
  let best = null
  for (const s of sightings) {
    const [a, b] = view.xy(s.x, s.z)
    const g = Math.hypot(a - u, b - v)
    if (g < reach) [best, reach] = [s, g]
  }
  return best
}

export const goatCliffLayer = {
  name: 'goat cliffs',
  keys: ['goat-cliff'],
  bands: ['detail'],
  when: (view, state) => !!state.layers?.sightings && !!state.line?.glades && !state.air,
  draw(c, view, state) {
    const f = style.cliff
    let drawn = false
    c.save()
    for (const cliff of namedCliffs(state.line, state.sightings)) {
      const pts = cliff.sites.map((p) => view.xy(p.x, p.z))
      if (pts.every(([u, v]) => u < -40 || v < -40 || u > view.w + 40 || v > view.h + 40)) continue
      drawn = true
      // A capsule round the run of sites, f.pad pixels out.
      const [a, b] = [pts[0], pts.at(-1)]
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
      const pad = f.pad + 3 * view.k
      c.beginPath()
      c.arc(a[0], a[1], pad, angle + Math.PI / 2, angle + (3 * Math.PI) / 2)
      c.arc(b[0], b[1], pad, angle - Math.PI / 2, angle + Math.PI / 2)
      c.closePath()
      c.setLineDash(f.dash)
      c.lineWidth = f.width
      c.strokeStyle = cliff.seen ? f.seen : f.line
      c.stroke()
      if (!cliff.seen) continue
      const t = style.cliffType
      c.setLineDash([])
      c.font = font(t)
      c.textAlign = 'center'
      c.textBaseline = 'bottom'
      const x = (a[0] + b[0]) / 2,
        y = Math.min(a[1], b[1]) - pad - 3
      c.lineJoin = 'round'
      c.strokeStyle = labels.halo.colour
      c.globalAlpha = labels.halo.alpha
      c.lineWidth = labels.halo.width
      c.strokeText('Goat cliff', x, y)
      c.globalAlpha = 1
      c.fillStyle = f.seen
      c.fillText('Goat cliff', x, y)
    }
    c.restore()
    if (drawn) mark(state, 'goat-cliff')
  },
}

export const sightingMarks = {
  name: 'sightings',
  keys: ['sighting'],
  bands: ['valley', 'course', 'detail'],
  when: (view, state) => !!state.layers?.sightings && !!state.sightings?.length && !state.air,
  draw(c, view, state) {
    const f = style.sighting
    let drawn = false
    c.save()
    for (const s of state.sightings) {
      const [u, v] = view.xy(s.x, s.z)
      if (u < -10 || v < -10 || u > view.w + 10 || v > view.h + 10) continue
      drawn = true
      sightingSymbol(c, u, v, f.radius)
    }
    c.restore()
    if (drawn) mark(state, 'sighting')
  },
}

// The sighting mark at (u, v), also the key's swatch: a diamond, so it parts from the round
// tree wells and range marks, with an eye in it.
export function sightingSymbol(c, u, v, r = style.sighting.radius) {
  const f = style.sighting
  c.beginPath()
  c.moveTo(u, v - r * 1.25)
  c.lineTo(u + r * 1.25, v)
  c.lineTo(u, v + r * 1.25)
  c.lineTo(u - r * 1.25, v)
  c.closePath()
  c.fillStyle = f.fill
  c.fill()
  c.lineWidth = 1.5
  c.strokeStyle = f.ring
  c.stroke()
  // The eye: an almond with a pupil.
  c.beginPath()
  c.ellipse(u, v, r * 0.62, r * 0.34, 0, 0, 2 * Math.PI)
  c.fillStyle = f.ring
  c.fill()
  c.beginPath()
  c.arc(u, v, r * 0.24, 0, 2 * Math.PI)
  c.fillStyle = f.eye
  c.fill()
}
