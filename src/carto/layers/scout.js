// The chosen course on the course map, drawn to scout a line (#288): the race
// line with an ink casing, an acid core and downhill chevrons every 200 m,
// distance marks every 500 m or quarter mile (the profile marks the same), the forks by type
// (ADR 0038) in three line styles with a symbol each, the jumps and the
// numbered ranges. The flight chart keeps the plain course layers.
import { isWide } from '../bands.js'
import { freestyleLayout } from '../course-features.js'
import { along } from '../draw.js'
import { mark } from '../keys.js'
import { scoutLine as style, weights } from '../style.js'
import { symbol } from '../symbols.js'
import { font, paint } from '../text.js'
import { distance as distanceLabel, markSpacing } from '../units.js'
import { hitsPlate, scalePlate } from './furniture.js'

const close = (view, state) => !isWide(view) && !state.air

const near = (view, x, y, pad = 8) => x > -pad && y > -pad && x < view.w + pad && y < view.h + pad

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
    const runs = []
    const f = font(style.rangeType)
    l.ranges.forEach((m, i) => {
      const p = l.at(m)
      const [x, y] = view.xy(p.x, p.z)
      symbol(c, 'range', x, y)
      if (!near(view, x, y)) return
      mark(state, 'range')
      // The label on the side away from the line's next stretch.
      let side = -Math.sign(p.dx || 1)
      // Clear of a distance mark's tick beside the range.
      const every = markSpacing(),
        d = Math.round(m / every) * every
      if (d > 0 && d < l.length) {
        const [a, b] = view.xy(l.at(d).x, l.at(d).z)
        if (Math.hypot(a - x - side * 17, b - y) < 16) side = -side
      }
      runs.push({ t: 'R' + (i + 1), x: x + side * 17, y, f, k: style.rangeType.colour })
    })
    c.save()
    paint(c, runs)
    c.restore()
  },
}

// Distance marks every 500 m, or quarter mile: a tick across the line and its distance.
export const distanceMarks = {
  name: 'distance marks',
  when: (view, state) => close(view, state) && !state.trail,
  keys: ['distance-mark'],
  draw(c, view, state) {
    const l = state.line
    const width = weights[view.band].race.line
    const runs = []
    const f = font(style.markType)
    c.save()
    c.beginPath()
    // The scale bar's plate keeps clear of the ticks and their numbers.
    const plate = scalePlate(view, l)
    const ranges = l.ranges.map((m) => view.xy(l.at(m).x, l.at(m).z))
    const every = markSpacing()
    for (let d = every; d < l.length - 60; d += every) {
      const p = l.at(d)
      const [u, v] = view.xy(p.x, p.z)
      if (!near(view, u, v)) continue
      const [a, b] = view.xy(p.x - p.dz, p.z + p.dx)
      const n = Math.hypot(a - u, b - v) || 1
      const nx = (a - u) / n,
        ny = (b - v) / n
      const t = width + 4
      if (hitsPlate(plate, u, v, 26)) continue
      c.moveTo(u - nx * t, v - ny * t)
      c.lineTo(u + nx * t, v + ny * t)
      const text = distanceLabel(d)
      const off = t + 4 + text.length * 3
      // On the other side of the line where a range and its number stand.
      const side = ranges.some(([a, b]) => Math.hypot(a - u - nx * off, b - v - ny * off) < 34) ? -1 : 1
      runs.push({ t: text, x: u + side * nx * off, y: v + side * ny * off, f, k: style.markType.colour })
    }
    c.lineCap = 'round'
    c.strokeStyle = style.halo
    c.lineWidth = 4
    c.stroke()
    c.strokeStyle = style.casing
    c.lineWidth = 2
    c.stroke()
    paint(c, runs)
    c.restore()
    if (runs.length) mark(state, 'distance-mark')
  },
}
