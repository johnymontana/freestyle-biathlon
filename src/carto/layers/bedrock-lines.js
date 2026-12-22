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

// Each feature's name once: along its line where it runs gently enough, else beside it.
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
