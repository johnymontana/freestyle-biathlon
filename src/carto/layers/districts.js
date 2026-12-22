// The park view's districts (#287): a faint corner bracket around each
// district's courses, the district names in the regional class and, at the
// park band, one badge per district with its course count in place of the
// numbered pins. The label engine (layout.js) places badges and names.
import { districtFrames, districtOf, difficultyClass } from '../districts.js'
import { mark } from '../keys.js'
import { layout } from '../layout.js'
import { difficulty, districts as style, inset } from '../style.js'
import { symbol } from '../symbols.js'
import { box, font, paint } from '../text.js'

// Districts show on the course map's park and district bands.
const DISTRICT_BANDS = ['park', 'district']
export const showDistricts = (view, state) =>
  state.pinMode === 'course' && !state.air && DISTRICT_BANDS.includes(view.band)
// At the park band a badge per district stands in for the numbered pins.
export const grouped = (view, state) => showDistricts(view, state) && view.band === 'park'

// A district's courses on screen, as a box with the bracket's padding.
function screenBox(view, frame) {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const c of frame.courses)
    for (let i = 0; i < c.pts.length; i += 8) {
      const [x, y] = view.xy(c.pts[i].x, c.pts[i].z)
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, y)
      b = Math.max(b, y)
    }
  const p = style.bracket.pad
  return { l: l - p, t: t - p, r: r + p, b: b + p }
}

// Letter-spaced capitals as one run per letter, centred on x, y.
function spaced(c, text, t, size, x, y) {
  const f = font(t, size)
  c.font = f
  const track = t.tracking * size
  const widths = [...text].map((ch) => (c.measureText?.(ch)?.width ?? 0) + track)
  const total = widths.reduce((a, b) => a + b, 0) - track
  let s = x - total / 2
  const runs = [...text].map((ch, i) => {
    const run = { t: ch, x: s + (widths[i] - track) / 2, y, f, k: t.colour }
    s += widths[i]
    return run
  })
  return { runs, width: total }
}

const badgeWidth = (count) => style.badge.height + (count > 9 ? 8 : 0)

// A district's name as a gazetteer entry, the same object every draw.
const entries = new Map()
const gazetteerEntry = (d) => {
  if (!entries.has(d.id)) entries.set(d.id, Object.freeze({ name: d.name, class: 'district', rank: 1 }))
  return entries.get(d.id)
}

// Label candidates: badges at the park band, names at both bands.
export function districtCandidates(c, view, state) {
  if (!showDistricts(view, state)) return []
  const out = []
  const park = view.band === 'park'
  const size = view.w < style.narrow ? style.narrowSize : style.type.size
  for (const frame of districtFrames(state.courses ?? [])) {
    const s = screenBox(view, frame)
    if (s.r < 0 || s.l > view.w || s.b < 0 || s.t > view.h) continue
    const a = (s.l + s.r) / 2,
      b = (s.t + s.b) / 2
    const bw = badgeWidth(frame.courses.length) / 2,
      bh = style.badge.height / 2
    if (park)
      out.push({
        class: 'badge',
        priority: 6,
        anchor: [a, b],
        size: Math.max(bw, bh),
        inset: bh + 2,
        keep: 0,
        slots: [
          [a, b],
          [a, b - 2 * bh],
          [a, b + 2 * bh],
          [a - 2 * bw, b],
          [a + 2 * bw, b],
        ],
        frame,
      })
    if (!c?.measureText('')) continue
    const text = frame.name.toUpperCase()
    const probe = spaced(c, text, style.type, size, 0, 0)
    const half = probe.width / 2 + 1,
      tall = size * 0.62
    // Beside the badge, or the bracket at the district band: right, left, above, below.
    const [ex, ey] = park ? [bw + 5, bh + 3] : [(s.r - s.l) / 2 + 4, (s.b - s.t) / 2 + 3]
    const spots = [
      [a + ex + half, b],
      [a - ex - half, b],
      [a, b - ey - tall],
      [a, b + ey + tall],
      [a + ex + half, b - ey],
      [a - ex - half, b + ey],
      [a + ex + half, b + ey],
      [a - ex - half, b - ey],
    ]
    out.push({
      class: 'place',
      named: true,
      priority: 5,
      anchor: [a, b],
      inset: 2,
      area: true,
      district: frame.id,
      g: gazetteerEntry(frame),
      slots: spots.map(([x, y]) => {
        const { runs } = spaced(c, text, style.type, size, x, y)
        return { x, y, runs, boxes: [box(x, y, half, tall)] }
      }),
    })
  }
  return out
}

// The corner brackets, under the courses and pins.
export const brackets = {
  name: 'district brackets',
  when: showDistricts,
  keys: ['district'],
  draw(c, view, state) {
    const { arm, colour, alpha, width } = style.bracket
    c.save()
    c.globalAlpha = alpha
    c.strokeStyle = colour
    c.lineWidth = width
    c.lineCap = 'round'
    c.beginPath()
    let any = false
    for (const frame of districtFrames(state.courses ?? [])) {
      const { l, t, r, b } = screenBox(view, frame)
      if (r < 0 || l > view.w || b < 0 || t > view.h) continue
      any = true
      for (const [x, y, sx, sy] of [
        [l, t, 1, 1],
        [r, t, -1, 1],
        [r, b, -1, -1],
        [l, b, 1, -1],
      ]) {
        c.moveTo(x + sx * arm, y)
        c.lineTo(x, y)
        c.lineTo(x, y + sy * arm)
      }
    }
    c.stroke()
    c.restore()
    if (any) mark(state, 'district')
  },
}

// The badges with their counts, and hit targets for the caller.
export const badges = {
  name: 'district badges',
  when: grouped,
  keys: ['district-badge'],
  draw(c, view, state) {
    const placed = layout(view, state, c).badges ?? []
    const { fill, edge, text, height, font: size } = style.badge
    for (const p of placed) {
      const n = p.frame.courses.length,
        w = badgeWidth(n)
      c.beginPath()
      c.roundRect(p.x - w / 2, p.y - height / 2, w, height, height / 2)
      // The district of the chosen course in acid, as its pin would be.
      const active = p.frame.courses.some((l) => l.id === state.active)
      c.fillStyle = active ? difficulty.selected : fill
      c.fill()
      c.strokeStyle = active ? difficulty.selectedNumber : edge
      c.lineWidth = 2
      c.stroke()
      c.fillStyle = active ? difficulty.selectedNumber : text
      c.font = '700 ' + size + 'px Barlow'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(String(n), p.x, p.y + 1)
      const done = state.done && p.frame.courses.every((l) => state.done.has(l.id))
      if (done) symbol(c, 'check', p.x + w / 2 - 1, p.y - height / 2, 11)
      if (state.keyFocus === 'district:' + p.frame.id)
        focusRing(c, p.x, p.y, w / 2 + 4, height / 2 + 4, state)
      mark(state, 'district-badge')
    }
    state.out.badges = placed.map((p) => ({
      x: p.x,
      y: p.y,
      radius: badgeWidth(p.frame.courses.length) / 2 + 3,
      district: p.frame,
    }))
  },
}

// The keyboard focus: an acid ring with an ink casing.
export function focusRing(c, x, y, rx, ry, state) {
  c.beginPath()
  c.roundRect(x - rx, y - ry, 2 * rx, 2 * ry, Math.min(rx, ry))
  c.strokeStyle = difficulty.selectedNumber
  c.lineWidth = 5
  c.stroke()
  c.strokeStyle = style.focus
  c.lineWidth = 2.5
  c.stroke()
}

// A course pin in the course map's code: the difficulty shape in its colour,
// white edged, with the course number; acid when selected.
export function difficultyShape(c, x, y, r, cls) {
  const shape = difficulty[cls].shape
  c.beginPath()
  if (shape === 'circle') c.arc(x, y, r, 0, 2 * Math.PI)
  else if (shape === 'square') c.roundRect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, 2)
  else {
    // A diamond, or for experts two side by side as one outline.
    const double = shape === 'double'
    const d = double ? r * 0.98 : r * 1.25,
      o = double ? r * 0.62 : 0
    const pts = [
      [-o - d, 0],
      [-o, -d],
      [0, o - d],
      [o, -d],
      [o + d, 0],
      [o, d],
      [0, d - o],
      [-o, d],
    ]
    c.moveTo(x + pts[0][0], y + pts[0][1])
    for (const [u, v] of pts.slice(1)) c.lineTo(x + u, y + v)
    c.closePath()
  }
}
// Half width and height of a difficulty shape of radius r, for rings and hit tests.
export const shapeExtent = (r, cls) =>
  difficulty[cls].shape === 'double'
    ? [r * 1.6, r * 0.98]
    : difficulty[cls].shape === 'diamond'
      ? [r * 1.25, r * 1.25]
      : [r, r]
export function coursePin(c, x, y, line, mode, selected) {
  const cls = difficultyClass(line)
  const r = mode.dot
  difficultyShape(c, x, y, r, cls)
  c.lineJoin = 'round'
  c.strokeStyle = selected ? difficulty.selectedNumber : difficulty.edge
  c.lineWidth = 2.5
  c.stroke()
  c.fillStyle = selected ? difficulty.selected : difficulty[cls].colour
  c.fill()
  c.fillStyle = selected ? difficulty.selectedNumber : difficulty.number
  c.font = '700 ' + mode.font + 'px Barlow'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(String(line.run).padStart(2, '0'), x, y + 1)
  return cls
}

// The course card: the district's other courses, thin, and its name.
// The course card's corners for the inset and the district name: the two
// with the fewest course points under a box of w by h px, made once a draw.
export function cardCorners(view, state, w, h) {
  const frame = districtFrames(state.courses ?? []).find(
    (f) => state.line && f.id === districtOf(state.line).id,
  )
  const pts = (frame?.courses ?? [state.line].filter(Boolean)).flatMap((l) =>
    l.pts.filter((_, i) => i % 4 === 0).map((p) => view.xy(p.x, p.z)),
  )
  const corners = ['tl', 'tr', 'bl', 'br'].map((id) => {
    const x = id[1] === 'l' ? 0 : view.w - w,
      y = id[0] === 't' ? 0 : view.h - h
    return {
      id,
      x,
      y,
      n: pts.filter(([u, v]) => u >= x - 4 && u <= x + w + 4 && v >= y - 4 && v <= y + h + 4).length,
    }
  })
  return corners.sort((a, b) => a.n - b.n)
}

export const cardDistrict = {
  name: 'card district',
  keys: ['course', 'district'],
  draw(c, view, state) {
    const l = state.line
    const frame = districtFrames(state.courses ?? []).find((f) => f.id === districtOf(l).id)
    if (!frame) return
    for (const other of frame.courses) {
      if (other === l) continue
      c.beginPath()
      for (let i = 0; i < other.pts.length; i += 2) c.lineTo(...view.xy(other.pts[i].x, other.pts[i].z))
      c.lineCap = c.lineJoin = 'round'
      c.strokeStyle = style.card.casing
      c.lineWidth = 4
      c.stroke()
      c.strokeStyle = style.card.line
      c.lineWidth = 2
      c.stroke()
      mark(state, 'course')
    }
    // The name in the freest corner that is not the inset's.
    const size = style.card.size
    const { runs, width } = spaced(c, frame.name.toUpperCase(), style.type, size, 0, 0)
    // On the strip the card keeps clear along its top (Atlas.preview).
    const x = 6 + width / 2,
      y = 4 + size * 0.6
    for (const r of runs) {
      r.x += x
      r.y = y
    }
    paint(c, runs)
    mark(state, 'district')
  },
}
