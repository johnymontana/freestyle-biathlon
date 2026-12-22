// The chosen course's own labels, placed by the label engine with the place
// names so neither covers the other: the distance marks' numbers and the
// ranges' R1, R2. scout.js draws the symbols and the labels placed here.
import { freestyleLayout } from './course-features.js'
import { along } from './draw.js'
import { scalePlate } from './layers/furniture.js'
import { scoutLine as style, weights } from './style.js'
import { box, font } from './text.js'
import { distance, markSpacing } from './units.js'

// Space between a label and its symbol, half a letter's height with its halo, and a tick's
// length past the line, in CSS pixels.
const GAP = 4,
  HALF = 6.5
export const tickReach = (view) => weights[view.band].race.line + 4

// The distance marks a view shows: { d, u, v, nx, ny }, the normal pointing to the line's side.
export function distanceStops(view, l) {
  const out = [],
    every = markSpacing(),
    ends = [l.pts[0], l.pts.at(-1)].map((p) => view.xy(p.x, p.z))
  for (let d = every; d < l.length - 60; d += every) {
    const p = l.at(d)
    const [u, v] = view.xy(p.x, p.z)
    if (u < -8 || v < -8 || u > view.w + 8 || v > view.h + 8) continue
    // None under the start's and the finish's own words.
    if (ends.some(([a, b]) => Math.abs(u - a) < 28 && v < b + 10 && v > b - 27)) continue
    const [a, b] = view.xy(p.x - p.dz, p.z + p.dx)
    const n = Math.hypot(a - u, b - v) || 1
    out.push({ d, u, v, nx: (a - u) / n, ny: (b - v) / n })
  }
  return out
}

// Boxes names and labels keep off: the ranges, the marks' ticks, the forks' and the jumps' symbols.
export function courseObstacles(view, state) {
  const l = state.line,
    reach = tickReach(view)
  const out = distanceStops(view, l).map(({ u, v, nx, ny }) =>
    box(u, v, Math.abs(nx) * reach + 1.5, Math.abs(ny) * reach + 1.5),
  )
  for (const m of l.ranges) out.push(box(...view.xy(l.at(m).x, l.at(m).z), 9))
  for (const fork of l.glades ?? []) {
    const mid = (fork.enter + fork.exit) / 2
    const q = along(l, mid, fork.offset(mid) * 1.25)
    out.push(box(...view.xy(q.x, q.z), 8))
  }
  if (view.band === 'course' || view.band === 'detail')
    for (const j of freestyleLayout(l).filter((it) => it.kind === 'jump')) {
      const p = j.line ? along(l, j.d, j.line.offset(j.d)) : l.at(j.d)
      out.push(box(...view.xy(p.x, p.z), 6))
    }
  return out
}

// Label candidates, the ranges first. `symbols` are the boxes of the place symbols the view
// may draw: a label takes a slot clear of them all before one that hides a place.
export function courseLabels(c, view, state, symbols = []) {
  const l = state.line,
    out = []
  const clear = (s) =>
    !s.boxes.some((q) => symbols.some((p) => q.l < p.r && q.r > p.l && q.t < p.b && q.b > p.t))
  const add = (id, text, t, anchor, centres) => {
    const slots = centres.map(([x, y, w]) => ({
      x,
      y,
      runs: [{ t: text, x, y, f: font(t), k: t.colour }],
      boxes: [box(x, y, w, HALF)],
    }))
    out.push({
      class: 'mark',
      named: true,
      free: true,
      priority: 3.5,
      id,
      anchor,
      inset: 2,
      slots: [...slots.filter(clear), ...slots.filter((s) => !clear(s))],
    })
  }
  const width = (text, t) => {
    c.font = font(t)
    return c.measureText(text).width / 2 + 2
  }
  l.ranges.forEach((m, i) => {
    const p = l.at(m)
    const [x, y] = view.xy(p.x, p.z)
    if (!view.inside(x, y)) return
    const text = 'R' + (i + 1),
      w = width(text, style.rangeType)
    // On the side away from the line's next stretch first, then round the symbol.
    const side = -Math.sign(p.dx || 1),
      r = 9 + w
    add(
      'range-' + i,
      text,
      style.rangeType,
      [x, y],
      [
        [side * r, 0],
        [-side * r, 0],
        [side * r, -9],
        [-side * r, -9],
        [side * r, 9],
        [-side * r, 9],
        [0, -17],
        [0, 17],
        [side * (r + 9), 0],
        [-side * (r + 9), 0],
      ].map(([a, b]) => [x + a, y + b, w]),
    )
  })
  // The scale bar's plate keeps clear of the ticks and their numbers.
  const plate = scalePlate(view, l)
  for (const { d, u, v, nx, ny } of distanceStops(view, l)) {
    if (u + 8 > plate.l && u - 8 < plate.r && v + 8 > plate.t && v - 8 < plate.b) continue
    const text = distance(d),
      w = width(text, style.markType)
    const off = tickReach(view) + GAP + Math.abs(nx) * w + Math.abs(ny) * HALF
    const centres = []
    // Beside its tick on either side, then further out, then a little up or down the line.
    for (const far of [0, 7, 14])
      for (const slide of [0, 12, -12])
        for (const side of [1, -1])
          centres.push([
            u + side * nx * (off + far) - ny * slide,
            v + side * ny * (off + far) + nx * slide,
            w,
          ])
    add('mark-' + d, text, style.markType, [u, v], centres)
  }
  return out
}
