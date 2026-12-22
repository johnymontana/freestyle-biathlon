// The chosen course on the course map, drawn to scout a line (#288): the race
// line with an ink casing, an acid core and downhill chevrons every 200 m,
// distance marks every 500 m or quarter mile (the profile marks the same), the forks by type
// (ADR 0038) in three line styles with a symbol each, the jumps and the
// numbered ranges. The flight chart keeps the plain course layers.
import { isWide } from '../bands.js'
import { freestyleLayout } from '../course-features.js'
import { along } from '../draw.js'
import { distanceStops, tickReach } from '../course-names.js'
import { mark } from '../keys.js'
import { layout } from '../layout.js'
import { scoutLine as style, weights } from '../style.js'
import { symbol } from '../symbols.js'
import { paint } from '../text.js'

const close = (view, state) => !isWide(view) && !state.air

const near = (view, x, y, pad = 8) => x > -pad && y > -pad && x < view.w + pad && y < view.h + pad

// The course's labels the label engine placed (course-names.js), by the start of their id.
const labelled = (c, view, state, id) => layout(view, state, c).marks.filter((p) => p.id.startsWith(id))

// The race line with its chevrons.
export const raceLine = {
  name: 'scout line',
  when: close,
  keys: ['race-line', 'start', 'finish'],
  draw(c, view, state) {
    const l = state.line
    const width = weights[view.band].race.line
    c.save()
    c.lineJoin = c.lineCap = 'round'
    c.beginPath()
    for (let i = 0; i < l.pts.length; i += 2) c.lineTo(...view.xy(l.pts[i].x, l.pts[i].z))
    c.lineTo(...view.xy(l.at(l.length).x, l.at(l.length).z))
    c.strokeStyle = style.casing
    c.lineWidth = width + 2 * weights[view.band].race.casing
    c.stroke()
    c.strokeStyle = style.core
    c.lineWidth = width
    c.stroke()
    // Chevrons pointing downhill, the way the course runs.
    c.beginPath()
    const s = Math.max(2.2, width * 0.7)
    for (let d = style.chevron / 2; d < l.length; d += style.chevron) {
      const p = l.at(d)
      const [u, v] = view.xy(p.x, p.z)
      if (!near(view, u, v)) continue
      const [a, b] = view.xy(p.x + p.dx, p.z + p.dz)
      const n = Math.hypot(a - u, b - v) || 1
      const ex = (a - u) / n,
        ey = (b - v) / n
      c.moveTo(u - ex * s * 0.6 - ey * s, v - ey * s * 0.6 + ex * s)
      c.lineTo(u + ex * s * 0.6, v + ey * s * 0.6)
      c.lineTo(u - ex * s * 0.6 + ey * s, v - ey * s * 0.6 - ex * s)
    }
    c.strokeStyle = style.casing
    c.lineWidth = Math.max(1.4, width * 0.38)
    c.stroke()
    c.restore()
    mark(state, 'race-line')
    // Start and finish.
    for (const [id, d] of [
      ['start', 0],
      ['finish', l.length],
    ]) {
      const [x, y] = view.xy(l.at(d).x, l.at(d).z)
      symbol(c, id, x, y, (width * 1.48 * 16) / 6)
      if (near(view, x, y)) mark(state, id)
    }
  },
}

// Forks in three line styles, with their type's symbol at the middle.
export const typedForks = {
  name: 'typed forks',
  when: close,
  keys: ['fork-shortcut', 'fork-air', 'fork-safe'],
  draw(c, view, state) {
    const l = state.line
    const width = Math.max(2.2, weights[view.band].race.line * 0.65)
    c.save()
    c.lineJoin = 'round'
    for (const fork of l.glades ?? []) {
      const look = style.forks[fork.type] ?? style.forks.safe
      c.beginPath()
      let seen = false
      for (let d = fork.enter; d <= fork.exit; d += 2) {
        const p = along(l, d, fork.offset(d))
        const [x, y] = view.xy(p.x, p.z)
        c.lineTo(x, y)
        seen ||= near(view, x, y)
      }
      if (!seen) continue
      c.lineCap = 'butt'
      c.setLineDash([])
      c.strokeStyle = style.casing
      c.lineWidth = width + 2.5
      c.stroke()
      c.lineCap = look.dash.length && look.dash[0] < 2 ? 'round' : 'butt'
      c.setLineDash(look.dash)
      c.strokeStyle = look.colour
      c.lineWidth = width
      c.stroke()
      c.setLineDash([])
      const mid = (fork.enter + fork.exit) / 2
      const q = along(l, mid, fork.offset(mid) * 1.25)
      symbol(c, 'fork-' + fork.type, ...view.xy(q.x, q.z), 14)
      mark(state, 'fork-' + fork.type)
    }
    c.restore()
  },
}

// Jumps, then the ranges numbered R1, R2 as the 3D scout numbers them.
export const courseMarks = {
  name: 'jumps and ranges',
  when: close,
  keys: ['jump', 'range'],
  draw(c, view, state) {
    const l = state.line
    if (view.band === 'course' || view.band === 'detail')
      for (const j of freestyleLayout(l).filter((it) => it.kind === 'jump')) {
        const p = j.line ? along(l, j.d, j.line.offset(j.d)) : l.at(j.d)
        const [x, y] = view.xy(p.x, p.z)
        if (!near(view, x, y)) continue
        symbol(c, 'jump', x, y, j.large ? 12 : 10)
        mark(state, 'jump')
      }
    for (const m of l.ranges) {
      const [x, y] = view.xy(l.at(m).x, l.at(m).z)
      symbol(c, 'range', x, y)
      if (near(view, x, y)) mark(state, 'range')
    }
    c.save()
    paint(
      c,
      labelled(c, view, state, 'range-').flatMap((p) => p.runs),
    )
    c.restore()
  },
}

// Distance marks every 500 m, or quarter mile: a tick across the line and its distance.
export const distanceMarks = {
  name: 'distance marks',
  when: (view, state) => close(view, state) && !state.trail,
  keys: ['distance-mark'],
  draw(c, view, state) {
    const marks = new Set(labelled(c, view, state, 'mark-').map((p) => p.id))
    if (!marks.size) return
    const t = tickReach(view)
    c.save()
    c.beginPath()
    for (const { d, u, v, nx, ny } of distanceStops(view, state.line)) {
      if (!marks.has('mark-' + d)) continue
      c.moveTo(u - nx * t, v - ny * t)
      c.lineTo(u + nx * t, v + ny * t)
    }
    c.lineCap = 'round'
    c.strokeStyle = style.halo
    c.lineWidth = 4
    c.stroke()
    c.strokeStyle = style.casing
    c.lineWidth = 2
    c.stroke()
    paint(
      c,
      labelled(c, view, state, 'mark-').flatMap((p) => p.runs),
    )
    c.restore()
    mark(state, 'distance-mark')
  },
}
