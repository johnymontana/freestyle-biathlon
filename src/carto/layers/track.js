// The run map's track (#299): the player's line from the replay frames over a thin race line,
// coloured in five speed steps, with the stretches gained or lost on the best ghost shaded
// under it, rivals' lines in crew colours when asked, jumps as arcs, range stops with their
// hits, falls as crosses and the replay playhead. The map draws its own speed key in the page,
// so this layer adds no entry to the map key. state.run is
// { track, limits, stretches, rivals: [{ colour, points }], playhead: { x, z } | null }.
import { runTrack as style } from '../style.js'
import { font } from '../text.js'
import { makeView } from '../view.js'
import { speedStep } from '../../replay/track.js'

// A north-up view that fits the course in w by h with room for the arcs and symbols.
export function trackView(course, w, h, pixelWidth = w, pixelHeight = h, margin = 24) {
  const xs = course.pts.map((p) => p.x),
    zs = course.pts.map((p) => p.z)
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...zs),
    b = Math.max(...zs)
  const k = Math.min((w - 2 * margin) / Math.max(r - l, 300), (h - 2 * margin) / Math.max(b - t, 300))
  return makeView({ x: (l + r) / 2, z: (t + b) / 2, k, w, h, pixelWidth, pixelHeight })
}

// The track point nearest screen point (u, v) within style.reach pixels, or null.
export function nearestPoint(track, view, u, v, reach = style.reach) {
  let best = null,
    gap = reach
  for (const p of track.points) {
    const [a, b] = view.xy(p.x, p.z)
    const g = Math.hypot(a - u, b - v)
    if (g < gap) {
      gap = g
      best = p
    }
  }
  return best
}

function polyline(c, view, points) {
  c.beginPath()
  points.forEach((p, i) => {
    const [u, v] = view.xy(p.x, p.z)
    if (i) c.lineTo(u, v)
    else c.moveTo(u, v)
  })
}

export const runTrackLayer = {
  name: 'run track',
  keys: [],
  when: (view, state) => !!state.run?.track,
  draw(c, view, state) {
    const { track, limits, stretches = [], rivals = [], playhead = null } = state.run
    const pts = track.points
    const byD = (d0, d1) => pts.filter((p) => p.d >= d0 && p.d <= d1)
    c.save()
    c.lineCap = 'round'
    c.lineJoin = 'round'
    // The race line, thin, so the run reads against it.
    polyline(c, view, state.line.pts)
    c.strokeStyle = style.casing
    c.lineWidth = style.raceWidth + 2
    c.stroke()
    c.strokeStyle = style.raceLine
    c.lineWidth = style.raceWidth
    c.stroke()
    // Gains and losses on the ghost, under everything of the run's own.
    for (const s of stretches) {
      polyline(c, view, byD(s.d0, s.d1))
      c.strokeStyle = s.delta < 0 ? style.gain : style.loss
      c.lineWidth = style.shadeWidth
      c.stroke()
    }
    for (const r of rivals) {
      polyline(c, view, r.points)
      c.strokeStyle = r.colour
      c.lineWidth = style.rivalWidth
      c.stroke()
    }
    // The track: a casing, then each speed step as one path.
    polyline(c, view, pts)
    c.strokeStyle = style.casing
    c.lineWidth = style.width + style.casingWidth * 2
    c.stroke()
    let segments = 0
    for (let step = 0; step < style.speed.length; step++) {
      c.beginPath()
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1],
          b = pts[i]
        if (b.d - a.d > 3 * 5 || speedStep(limits, (a.speed + b.speed) / 2, state.run.per) !== step) continue
        c.moveTo(...view.xy(a.x, a.z))
        c.lineTo(...view.xy(b.x, b.z))
        segments++
      }
      c.strokeStyle = style.speed[step]
      c.lineWidth = style.width
      c.stroke()
    }
    // Jumps: an arc from takeoff to touchdown, to the left of the line of travel.
    c.setLineDash(style.jumpDash)
    c.strokeStyle = style.jump
    c.lineWidth = 1.3
    for (const j of track.jumps) {
      const a = pts.find((p) => p.d >= j.d0),
        b = pts.findLast((p) => p.d <= j.d1)
      if (!a || !b || b.d - a.d < 2) continue
      const [u0, v0] = view.xy(a.x, a.z),
        [u1, v1] = view.xy(b.x, b.z)
      const len = Math.hypot(u1 - u0, v1 - v0)
      const bulge = Math.max(5, 0.4 * len)
      const nu = (v1 - v0) / (len || 1),
        nv = -(u1 - u0) / (len || 1)
      c.beginPath()
      c.moveTo(u0, v0)
      c.quadraticCurveTo((u0 + u1) / 2 + nu * bulge, (v0 + v1) / 2 + nv * bulge, u1, v1)
      c.stroke()
    }
    c.setLineDash([])
    // Falls: a cross.
    c.strokeStyle = style.fall
    c.lineWidth = 2.2
    for (const f of track.falls) {
      const p = pts.find((q) => q.d >= f.d) ?? pts.at(-1)
      if (!p) continue
      const [u, v] = view.xy(p.x, p.z)
      const s = style.fallSize
      c.beginPath()
      c.moveTo(u - s, v - s)
      c.lineTo(u + s, v + s)
      c.moveTo(u + s, v - s)
      c.lineTo(u - s, v + s)
      c.stroke()
    }
    // Range stops: a pill with hits out of shots, beside the line.
    const f = font(style.rangeType)
    c.font = f
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (const r of track.ranges) {
      const p = state.line.at(r.d)
      const [u, v] = view.xy(p.x, p.z)
      const text = r.hits + '/' + Math.max(5, r.shots)
      const w = Math.max(2 * style.range.radius, c.measureText(text).width + 8)
      const side = (p.dx ?? 1) >= 0 ? 1 : -1
      const x = u + side * (w / 2 + 6),
        y = v - side * 4
      c.fillStyle = style.range.fill
      c.strokeStyle = style.range.edge
      c.lineWidth = 1
      c.beginPath()
      c.roundRect(x - w / 2, y - style.range.radius, w, 2 * style.range.radius, style.range.radius)
      c.fill()
      c.stroke()
      c.fillStyle = style.rangeType.colour
      c.fillText(text, x, y + 0.5)
    }
    if (playhead) {
      const [u, v] = view.xy(playhead.x, playhead.z)
      c.beginPath()
      c.arc(u, v, style.playhead.radius, 0, 2 * Math.PI)
      c.fillStyle = style.playhead.fill
      c.fill()
      c.strokeStyle = style.playhead.edge
      c.lineWidth = 2
      c.stroke()
    }
    c.restore()
    if (state.out) state.out.run = { segments, ranges: track.ranges.length }
  },
}
