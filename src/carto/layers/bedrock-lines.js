// The Lewis Overthrust and the Purcell Sill (#298), drawn with the Bedrock layer
// in the source map's own symbols: the thrust as a heavy line with sawteeth on the
// upper plate, dashed where it is covered or only approximately located, and the
// sill as a plain line, filled where the map shows it as an area.
import { LINE_KEYS, LINE_NAMES, pointAt } from '../bedrock-lines.js'
import { mark } from '../keys.js'
import { blockSlot, pathSlots, screenRuns } from '../line-names.js'
import { bedrockLines as style } from '../style.js'
import { bounds, trace } from '../vectors.js'

const [EXPOSED, COVERED, SILL] = LINE_KEYS

// Sides a leader leaves its line on, east first, off the mountains.
const SIDES = [
  [1, 0],
  [1, -0.6],
  [1, 0.6],
  [-1, 0],
  [-1, -0.6],
  [-1, 0.6],
  [0, -1],
  [0, 1],
]

function strokePath(c, view, lines, box, { colour, dash }, width) {
  // A chunk's box can meet the view where its line does not, and the key names only what shows.
  const chunked = lines.map((l) => l.chunks)
  if (!screenRuns(view, chunked, box, 0).length) return false
  c.beginPath()
  for (const part of chunked) trace(c, view.xy, part, box)
  c.setLineDash([])
  c.strokeStyle = style.halo
  c.lineWidth = width + 2
  c.stroke()
  c.strokeStyle = colour
  c.lineWidth = width
  c.setLineDash(dash)
  c.stroke()
  c.setLineDash([])
  return true
}

// One sawtooth on the left of the way from (a, b) to (u, v), as the thrust runs.
export function tooth(c, a, b, u, v, height) {
  const n = Math.hypot(u - a, v - b) || 1
  c.moveTo(a, b)
  c.lineTo((a + u) / 2 + ((v - b) / n) * height, (b + v) / 2 - ((u - a) / n) * height)
  c.lineTo(u, v)
  c.closePath()
}

// Teeth keep their distance along the line, so they hold still as the map pans.
function teeth(c, view, lines, box) {
  const { gap, base, height } = view.band === 'park' ? style.park : style.tooth
  c.beginPath()
  for (const l of lines) {
    const px = l.length * view.k
    if (px < base * 1.5) continue
    const n = Math.max(1, Math.round(px / gap))
    for (let i = 0; i < n; i++) {
      const d = ((i + 0.5) * l.length) / n,
        half = base / 2 / view.k
      const [x, z] = pointAt(l, d - half)
      if (x < box.l || x > box.r || z < box.t || z > box.b) continue
      tooth(c, ...view.xy(x, z), ...view.xy(...pointAt(l, d + half)), height)
    }
  }
  c.fillStyle = style.lewis.colour
  c.fill()
}

export const bedrockLines = {
  name: 'bedrock lines',
  keys: LINE_KEYS,
  when: (view, state) => !!state.layers?.bedrock && !!state.bedrockLines && !state.air,
  draw(c, view, state) {
    const { exposed, covered, sill, bands } = state.bedrockLines
    const box = bounds(view, 12)
    c.save()
    c.lineJoin = 'round'
    c.lineCap = 'butt'
    if (style.sill.bands.includes(view.band)) {
      const width = style.sill.width[view.band]
      const line = strokePath(c, view, sill, box, style.sill, width)
      const band = strokePath(c, view, bands, box, style.sill, width)
      if (band) {
        c.fillStyle = style.sill.fill
        c.fill('evenodd')
      }
      if (line || band) mark(state, SILL)
    }
    const width = style.lewis.width[view.band]
    const solid = { colour: style.lewis.colour, dash: [] },
      dashed = { colour: style.lewis.colour, dash: style.lewis.covered }
    const parts =
      view.band === 'park'
        ? [[EXPOSED, [...exposed, ...covered], solid]]
        : [
            [COVERED, covered, dashed],
            [EXPOSED, exposed, solid],
          ]
    for (const [key, lines, look] of parts)
      if (strokePath(c, view, lines, box, look, width)) {
        teeth(c, view, lines, box)
        mark(state, key)
      }
    c.restore()
  },
}

// A name in one or two lines beside the line at (x, y), joined to it by a thin leader from
// `gap` px away, on the side `sx`, `sy`.
function leaderSlot(c, lines, t, [x, y], sx, sy, gap) {
  const slot = blockSlot(c, lines, t, 0, 0)
  const l = Math.min(...slot.boxes.map((b) => b.l)),
    r = Math.max(...slot.boxes.map((b) => b.r)),
    top = Math.min(...slot.boxes.map((b) => b.t)),
    foot = Math.max(...slot.boxes.map((b) => b.b))
  const n = Math.hypot(sx, sy),
    ex = x + (sx / n) * gap,
    ey = y + (sy / n) * gap
  // The end of the leader meets the middle of the block's near side.
  const dx = sx ? ex - (sx > 0 ? l - 3 : r + 3) : ex,
    dy = sx ? ey : ey - (sy > 0 ? top - 3 : foot + 3)
  const steps = Math.floor((gap - 8) / 5)
  const leader = Array.from({ length: steps }, (_, i) => {
    const d = 8 + i * 5
    return {
      l: x + (sx / n) * d - 1,
      t: y + (sy / n) * d - 1,
      r: x + (sx / n) * d + 1,
      b: y + (sy / n) * d + 1,
    }
  })
  return {
    x: dx,
    y: dy,
    // Drawn with the point names, which paint their own marks under the letters.
    area: false,
    runs: slot.runs.map((q) => ({ ...q, x: q.x + dx, y: q.y + dy })),
    boxes: [
      ...slot.boxes.map((b) => ({ l: b.l + dx - 4, t: b.t + dy, r: b.r + dx + 4, b: b.b + dy })),
      ...leader,
    ],
    mark(c) {
      c.save()
      c.setLineDash([])
      for (const [colour, width] of [
        [style.halo, style.leader + 2],
        [t.colour, style.leader],
      ]) {
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(ex, ey)
        c.strokeStyle = colour
        c.lineWidth = width
        c.stroke()
      }
      c.beginPath()
      c.arc(x, y, 1.8, 0, 2 * Math.PI)
      c.fillStyle = t.colour
      c.fill()
      c.restore()
    },
  }
}

// Each feature's name once: along its line where it runs gently enough, else beside it, else
// in two lines, and where nothing is free by the line at the end of a leader (a phone's park).
export function bedrockLineNames(c, view, state) {
  if (!bedrockLines.when(view, state)) return []
  const { exposed, covered, sill } = state.bedrockLines
  const box = bounds(view, -6)
  const out = []
  for (const [id, lines, t, priority] of [
    ['lewis', [...exposed, ...covered], style.lewis.label, 2.6],
    ['sill', style.sill.labelBands.includes(view.band) ? sill : [], style.sill.label, 0.9],
  ]) {
    const name = LINE_NAMES[id]
    const runs = screenRuns(
      view,
      lines.map((l) => l.chunks),
      box,
      12,
    )
    if (!runs.length) continue
    const slots = pathSlots(c, runs, name, t, {
      offset: id === 'lewis' ? -10 : -8,
      fractions: [0.5, 0.35, 0.65, 0.2, 0.8],
      max: 8,
      radius: 14,
    })
    const long = runs.reduce((a, b) => (b.length > a.length ? b : a))
    for (const f of [0.5, 0.3, 0.7]) {
      const [x, y] = long[Math.floor((long.length - 1) * f)]
      const half = (name.length * t.size * (0.62 + t.tracking)) / 2
      for (const side of [1, -1]) slots.push(blockSlot(c, [name], t, x + side * (half + 12), y))
    }
    const words = name.split(' ')
    const points = [0.5, 0.35, 0.65, 0.2, 0.8, 0.08, 0.92].flatMap((f) =>
      runs.map((run) => run[Math.floor((run.length - 1) * f)]),
    )
    if (id === 'lewis' || view.band !== 'district')
      for (const gap of [12, 26, 44, 66])
        for (const at of points)
          for (const [sx, sy] of SIDES) slots.push(leaderSlot(c, words, t, at, sx, sy, gap))
    out.push({
      class: 'place',
      named: true,
      area: true,
      priority,
      anchor: [slots[0].x, slots[0].y],
      inset: 2,
      slots,
      g: { name, class: 'geology' },
    })
  }
  return out
}
