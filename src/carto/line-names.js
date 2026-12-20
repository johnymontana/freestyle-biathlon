// Names set along lines and over neighbouring lands (#282, #283): the
// Continental Divide, road names, route shields, the border's two countries
// and the neighbours' area names. Each becomes one candidate for the label
// engine in layout.js with a handful of slots, and the places layer paints the
// ones it places, so these names never cross the gazetteer's or the pins.
import { along, box, font, pathLength } from './text.js'
import { meets } from './vectors.js'

// The axis-aligned box around a letter of width w and height h turned by a.
const turned = (x, y, w, h, a) => {
  const c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a))
  return box(x, y, (c * w + s * h) / 2, (s * w + c * h) / 2)
}

// The part of segment p-q inside the box, as [t0, t1] along it, or null (Liang–Barsky).
function clip(p, q, l, t, r, b) {
  const dx = q[0] - p[0],
    dy = q[1] - p[1]
  let t0 = 0,
    t1 = 1
  for (const [d, e] of [
    [-dx, p[0] - l],
    [dx, r - p[0]],
    [-dy, p[1] - t],
    [dy, b - p[1]],
  ]) {
    if (!d) {
      if (e < 0) return null
    } else {
      const s = e / d
      if (d < 0) t0 = Math.max(t0, s)
      else t1 = Math.min(t1, s)
    }
  }
  return t0 <= t1 ? [t0, t1] : null
}

// Screen polylines of the parts of `chunks` (from vectors.js) inside the view,
// each cut where the line leaves the map by `inset` pixels.
export function screenRuns(view, chunked, world, inset = 6) {
  const { xy, w, h } = view
  const runs = []
  const at = (p, q, s) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]
  for (const part of chunked) {
    let run = [],
      prev = null
    const end = () => {
      if (run.length > 1) runs.push(run)
      run = []
    }
    for (const ch of part) {
      if (!meets(ch, world)) {
        end()
        prev = null
        continue
      }
      for (const [x, z] of ch.pts) {
        const p = xy(x, z)
        if (prev && (prev[0] !== p[0] || prev[1] !== p[1])) {
          const span = clip(prev, p, inset, inset, w - inset, h - inset)
          if (!span) end()
          else {
            if (span[0] > 0 || !run.length) {
              end()
              run.push(at(prev, p, span[0]))
            }
            run.push(at(prev, p, span[1]))
            if (span[1] < 1) end()
          }
        }
        prev = p
      }
    }
    end()
  }
  return runs
}

// Resample a polyline every `step` px and average over `radius` samples each
// side, twice, so letters follow the line's trend rather than every kink.
export function gentle(path, step = 4, radius = 8) {
  const out = [path[0]]
  let carry = 0
  for (let i = 1; i < path.length; i++) {
    const [a, b] = path[i - 1],
      [c, d] = path[i]
    const len = Math.hypot(c - a, d - b)
    let s = step - carry
    while (s <= len) {
      out.push([a + ((c - a) * s) / len, b + ((d - b) * s) / len])
      s += step
    }
    carry = len - (s - step)
  }
  if (out.length < 3) return out
  let pts = out
  for (let round = 0; round < 2; round++) {
    // A moving average from running sums.
    const n = pts.length,
      sx = new Float64Array(n + 1),
      sy = new Float64Array(n + 1)
    for (let i = 0; i < n; i++) {
      sx[i + 1] = sx[i] + pts[i][0]
      sy[i + 1] = sy[i] + pts[i][1]
    }
    const next = pts.map((_, i) => {
      const lo = Math.max(0, i - radius),
        hi = Math.min(n - 1, i + radius),
        m = hi - lo + 1
      return [(sx[hi + 1] - sx[lo]) / m, (sy[hi + 1] - sy[lo]) / m]
    })
    next[0] = pts[0]
    next[next.length - 1] = pts.at(-1)
    pts = next
  }
  return pts
}

// Shift a path `d` px to its left as drawn left to right (negative: right).
function offsetPath(path, d) {
  if (!d) return path
  const flip = path.at(-1)[0] < path[0][0] ? -1 : 1
  return path.map((p, i) => {
    const a = path[Math.max(0, i - 1)],
      b = path[Math.min(path.length - 1, i + 1)]
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy) || 1
    return [p[0] + (dy / len) * d * flip, p[1] - (dx / len) * d * flip]
  })
}

// Slots for `text` in type class `t` along the screen runs: the run centred at
// each fraction of each long enough run, skipping placements that bend too
// sharply. `offset` lifts the letters off the line (positive: above).
export function pathSlots(
  c,
  runs,
  text,
  t,
  { offset = 0, fractions = [0.5, 0.3, 0.7], max = 6, radius = 8 } = {},
) {
  const size = t.size,
    f = font(t),
    k = t.colour,
    track = t.tracking * size
  c.font = f
  const letters = [...(t.transform === 'uppercase' ? text.toUpperCase() : text)].map((ch) => ({
    t: ch,
    w: c.measureText(ch).width + track,
  }))
  const widths = letters.map((l) => l.w),
    total = widths.reduce((s, v) => s + v, 0)
  const slots = []
  const long = runs
    .map((run) => ({ run, len: pathLength(run) }))
    .filter((r) => r.len > total + 16)
    .sort((a, b) => b.len - a.len)
  for (const { run } of long.slice(0, 3)) {
    const path = offsetPath(gentle(run, 4, radius), offset)
    const len = pathLength(path)
    for (const fr of fractions) {
      if (slots.length >= max) return slots
      const at = Math.min(Math.max(fr * len, total / 2 + 4), len - total / 2 - 4)
      const pos = along(path, widths, at)
      if (!pos) continue
      let bend = 0,
        turn = 0
      for (let j = 1; j < pos.length; j++) {
        let da = pos[j].a - pos[j - 1].a
        da = Math.atan2(Math.sin(da), Math.cos(da))
        bend = Math.max(bend, Math.abs(da))
        turn += da
      }
      if (bend > 0.3 || Math.abs(turn) > 1) continue
      const runsOut = pos.map((p, j) => ({ t: letters[j].t, x: p.x, y: p.y, a: p.a, f, k }))
      const boxes = runsOut.map((r, j) => turned(r.x, r.y, widths[j], size * 1.1, r.a))
      slots.push({ x: runsOut[0].x, y: runsOut[0].y, runs: runsOut, boxes })
    }
  }
  return slots
}

// A horizontal block of one or more lines of letter-spaced text centred at a point.
export function blockSlot(c, lines, t, x, y) {
  const size = t.size,
    f = font(t),
    track = t.tracking * size
  c.font = f
  const runs = [],
    boxes = []
  const lead = size * 1.25
  let top = y - ((lines.length - 1) * lead) / 2
  for (const line of lines) {
    const text = t.transform === 'uppercase' ? line.toUpperCase() : line
    const widths = [...text].map((ch) => c.measureText(ch).width + track)
    const total = widths.reduce((s, v) => s + v, 0)
    let u = x - total / 2
    ;[...text].forEach((ch, j) => {
      runs.push({ t: ch, x: u + widths[j] / 2, y: top, f, k: t.colour })
      u += widths[j]
    })
    boxes.push(box(x, top, total / 2 + 1, size * 0.6))
    top += lead
  }
  return { x, y, runs, boxes }
}
