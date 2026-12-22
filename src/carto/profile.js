// The elevation profile as a cross-section (#289): height ticks at round
// values, distance ticks every 500 m or quarter mile (the map's distance marks), a stated
// vertical exaggeration, the line coloured by slope class (#288), the life
// zones under it with the modelled treeline, forest as a tree texture along
// the top of the fill, the course's ranges, jumps, forks and finish in the
// map's symbols, and up to three landmarks abeam. DOM-free: Atlas.profile()
// gives it a context sized in CSS pixels.
import { cover } from '../terrain.js'
import { surfaceLabel } from './layers/snow.js'
import { freestyleLayout } from './course-features.js'
import { slopeAt, slopeClass } from './layers/slope.js'
import { slopeLook } from './palette.js'
import { ground, profile as style, scoutLine } from './style.js'
import { symbol } from './symbols.js'
import { font } from './text.js'
import { along, distance, height, heightNumber, heightUnit, markSpacing, usUnits } from './units.js'

// Room around the plot for the axes and the landmark names, CSS pixels.
export const MARGIN = Object.freeze({ left: 30, right: 6, top: 13, bottom: 13 })
const HEIGHT_STEPS = [10, 20, 25, 50, 100, 200, 250, 500, 1000]

// The modelled treeline, where the map's forest fill ends: the limit for the
// line's side of the Continental Divide plus the forest's bonus (cover.js).
export const treelineFor = (west) => {
  const t = ground.forest.treeline
  return (west ? t.west : t.east) + t.forest
}

// Life zones by height: [name, from, to].
export function zonesFor(west) {
  const top = treelineFor(west)
  return [
    ['montane', -Infinity, style.montaneTop],
    ['subalpine', style.montaneTop, top - style.belt],
    ['belt', top - style.belt, top],
    ['alpine', top, Infinity],
  ]
}

// The plot's geometry for a line in a w by h box: scales, the exaggeration
// and the ticks. Heights are from line.pts[i].alt, one point every 2 m.
export function profileModel(line, w, h) {
  const pw = w - MARGIN.left - MARGIN.right,
    ph = h - MARGIN.top - MARGIN.bottom
  const alts = line.pts.map((p) => p.alt)
  const min = Math.min(...alts),
    max = Math.max(...alts)
  const hx = pw / line.length
  // The largest listed exaggeration that fits the climb in the plot.
  const fits = style.exaggerations.filter((e) => (max - min) * e * hx <= ph * 0.9)
  const exaggeration = fits.at(-1) ?? style.exaggerations[0]
  const vy = exaggeration * hx
  const mid = (min + max) / 2
  const low = mid - ph / 2 / vy,
    high = mid + ph / 2 / vy
  const x = (d) => MARGIN.left + d * hx
  const y = (alt) => MARGIN.top + (high - alt) * vy
  // Ticks at round values in the player's units (#300).
  const unit = heightUnit()
  const step = (HEIGHT_STEPS.find((s) => s * unit * vy >= 14) ?? 1000) * unit
  const heights = []
  for (let n = Math.ceil(low / step); n * step <= high; n++) heights.push(n * step)
  const every = line.length < 700 ? (usUnits() ? 500 * unit : 100) : markSpacing()
  const distances = []
  for (let d = every; d < line.length - every * 0.2; d += every) distances.push(d)
  return { pw, ph, min, max, low, high, exaggeration, hx, vy, x, y, heights, distances, step }
}

// The terms of an exaggeration: ×½ reads as 0.5.
export const exaggerationLabel = (e) => 'Heights ×' + (Number.isInteger(e) ? e : e.toString())

// Climb and descent totals along a line, metres, ignoring wobbles under `noise`.
export function climbs(line, noise = 2) {
  let up = 0,
    down = 0,
    ref = line.pts[0].alt
  for (const p of line.pts) {
    const dh = p.alt - ref
    if (dh > noise) ((up += dh), (ref = p.alt))
    else if (dh < -noise) ((down -= dh), (ref = p.alt))
  }
  return { up: Math.round(up), down: Math.round(down) }
}

// Up to three named features abeam: lakes and peaks within reach of the line
// and creeks it crosses, spread along it. Each { name, d, kind }.
const landmarkCache = new WeakMap()
export function landmarks(line, names = []) {
  if (landmarkCache.has(line)) return landmarkCache.get(line)
  const reach = { lake: 900, peak: 1300, stream: 25 }
  const found = []
  for (const g of names) {
    if (!(g.class in reach)) continue
    const pts = g.extent ?? [[g.x, g.z]]
    let best = Infinity,
      at = 0
    for (let i = 0; i < line.pts.length; i += 4) {
      const p = line.pts[i]
      for (let j = 0; j < pts.length; j += g.extent ? 1 : 1) {
        const dist = Math.hypot(pts[j][0] - p.x, pts[j][1] - p.z)
        if (dist < best) [best, at] = [dist, i * 2]
      }
    }
    if (best <= reach[g.class]) found.push({ name: g.name, d: at, kind: g.class, rank: g.rank ?? 4, best })
  }
  found.sort((a, b) => a.rank - b.rank || a.best - b.best)
  const out = []
  for (const f of found) {
    if (out.length >= 3) break
    if (out.some((o) => o.name === f.name || Math.abs(o.d - f.d) < line.length * 0.28)) continue
    out.push(f)
  }
  out.sort((a, b) => a.d - b.d)
  landmarkCache.set(line, out)
  return out
}

// Draws the profile. options: trail (a trail section, not a course), grid,
// cursor (metres along), names (gazetteer, for landmarks) and west.
// west: whether the line is west of the Divide, as the map's relief decides it.
export function drawProfile(
  c,
  w,
  h,
  line,
  { trail = false, grid = line.grid, cursor = null, names = [], west = true } = {},
) {
  const m = profileModel(line, w, h)
  const { x, y } = m
  const bottom = h - MARGIN.bottom
  c.save()
  c.clearRect(0, 0, w, h)
  // The plot frame's grid: height lines and distance ticks.
  c.lineWidth = 1
  c.strokeStyle = style.grid
  c.beginPath()
  for (const a of m.heights) {
    c.moveTo(MARGIN.left, Math.round(y(a)) + 0.5)
    c.lineTo(w - MARGIN.right, Math.round(y(a)) + 0.5)
  }
  c.stroke()
  // The ground under the line, in life zone bands.
  const pts = line.pts
  const under = () => {
    c.beginPath()
    c.moveTo(x(0), bottom)
    pts.forEach((p, i) => c.lineTo(x(Math.min(i * 2, line.length)), y(p.alt)))
    c.lineTo(x(line.length), bottom)
    c.closePath()
  }
  c.save()
  under()
  c.clip()
  for (const [zone, from, to] of zonesFor(west)) {
    const top = Math.max(MARGIN.top, y(Math.min(to, m.high + 50))),
      base = Math.min(bottom, y(Math.max(from, m.low - 50)))
    if (base <= top) continue
    c.fillStyle = style.zones[zone]
    c.fillRect(MARGIN.left, top, m.pw, base - top)
  }
  // Forest along the top of the fill, from the land cover under each point.
  c.fillStyle = style.tree
  for (let i = 0; i < pts.length; i += Math.max(1, Math.round(5 / (m.hx * 2)))) {
    if (cover(grid, pts[i].x, pts[i].z) !== 1) continue
    const u = x(i * 2),
      v = y(pts[i].alt) + 2.5
    c.beginPath()
    c.moveTo(u, v)
    c.lineTo(u + 2.2, v + 5)
    c.lineTo(u - 2.2, v + 5)
    c.closePath()
    c.fill()
  }
  c.restore()
  // The treeline, dashed across the plot, with its height.
  const tl = treelineFor(west)
  const small = font(style.small)
  c.font = small
  c.textBaseline = 'middle'
  if (tl > m.low && tl < m.high) {
    c.beginPath()
    c.moveTo(MARGIN.left, y(tl))
    c.lineTo(w - MARGIN.right, y(tl))
    c.setLineDash([4, 3])
    c.strokeStyle = style.treeline
    c.lineWidth = 1
    c.stroke()
    c.setLineDash([])
    c.textAlign = 'right'
    c.fillStyle = style.treeline
    c.fillText('Treeline ' + height(tl), w - MARGIN.right - 2, y(tl) - 6)
  }
  // The line by slope class, on a casing.
  c.lineJoin = c.lineCap = 'round'
  c.beginPath()
  pts.forEach((p, i) => c.lineTo(x(Math.min(i * 2, line.length)), y(p.alt)))
  c.strokeStyle = style.casing
  c.lineWidth = 4.5
  c.stroke()
  c.strokeStyle = trail ? style.trail : style.line
  c.lineWidth = 2.6
  c.stroke()
  let run = null
  const { classes } = slopeLook()
  const flush = () => {
    if (!run) return
    c.beginPath()
    run.pts.forEach(([u, v]) => c.lineTo(u, v))
    c.strokeStyle = classes[run.n].colour
    c.stroke()
    run = null
  }
  for (let i = 0; i < pts.length; i += 2) {
    const n = slopeClass(slopeAt(grid, pts[i].x, pts[i].z).angle)
    const at = [x(Math.min(i * 2, line.length)), y(pts[i].alt)]
    if (run && run.n !== n) {
      run.pts.push(at)
      flush()
    }
    if (n >= 0) {
      run ??= { n, pts: [] }
      run.pts.push(at)
    }
  }
  flush()
  // Course marks: forks along the base, jumps and ranges on the line, the finish.
  if (!trail) {
    for (const fork of line.glades ?? []) {
      const look = scoutLine.forks[fork.type] ?? scoutLine.forks.safe
      c.beginPath()
      c.moveTo(x(fork.enter), bottom - 3)
      c.lineTo(x(fork.exit), bottom - 3)
      c.setLineDash(look.dash)
      c.lineCap = look.dash.length && look.dash[0] < 2 ? 'round' : 'butt'
      c.strokeStyle = look.colour
      c.lineWidth = 2
      c.stroke()
      c.setLineDash([])
      symbol(c, 'fork-' + fork.type, x((fork.enter + fork.exit) / 2), bottom - 3, 11)
    }
    for (const j of freestyleLayout(line)) {
      if (j.kind !== 'jump' || j.line) continue
      symbol(c, 'jump', x(j.d), y(line.at(j.d).alt) - 6, 8)
    }
    for (const d of line.ranges) symbol(c, 'range', x(d), y(line.at(d).alt), 11)
    symbol(c, 'finish', x(line.length) - 1, y(pts.at(-1).alt), 10)
  }
  // Landmarks abeam, named along the top with a tick down to the line.
  c.font = small
  c.textAlign = 'center'
  c.fillStyle = style.soft
  c.strokeStyle = style.soft
  c.lineWidth = 1
  for (const l of trail || !names ? [] : landmarks(line, names)) {
    const u = x(l.d)
    const width = c.measureText?.(l.name)?.width ?? 0
    const cx = Math.min(Math.max(u, MARGIN.left + width / 2), w - MARGIN.right - width / 2)
    c.fillText(l.name, cx, MARGIN.top / 2)
    c.beginPath()
    c.moveTo(u, MARGIN.top - 1)
    c.lineTo(u, y(line.at(l.d).alt) - 4)
    c.setLineDash([1, 2])
    c.stroke()
    c.setLineDash([])
  }
  // Axes: heights on the left, distances along the base, the exaggeration.
  c.font = small
  c.fillStyle = style.axis
  c.textAlign = 'right'
  for (const a of m.heights)
    if (y(a) > MARGIN.top + 3 && y(a) < bottom - 3) c.fillText(heightNumber(a), MARGIN.left - 4, y(a))
  c.textAlign = 'center'
  c.strokeStyle = style.axis
  c.beginPath()
  c.moveTo(MARGIN.left, bottom + 0.5)
  c.lineTo(w - MARGIN.right, bottom + 0.5)
  for (const d of m.distances) {
    c.moveTo(Math.round(x(d)) + 0.5, bottom)
    c.lineTo(Math.round(x(d)) + 0.5, bottom + 3)
  }
  c.stroke()
  for (const d of m.distances) c.fillText(distance(d), x(d), bottom + 8)
  c.textAlign = 'left'
  c.fillStyle = style.text
  c.fillText(exaggerationLabel(m.exaggeration), MARGIN.left + 3, bottom + 8)
  // The cursor.
  if (cursor != null) {
    const u = x(cursor),
      a = line.at(Math.min(cursor, line.length)).alt
    c.beginPath()
    c.moveTo(u, MARGIN.top)
    c.lineTo(u, bottom)
    c.strokeStyle = style.cursor
    c.lineWidth = 1.5
    c.stroke()
    c.beginPath()
    c.arc(u, y(a), 3.5, 0, 2 * Math.PI)
    c.fillStyle = style.cursor
    c.fill()
    c.strokeStyle = style.casing
    c.stroke()
  }
  c.restore()
  return m
}

// The cursor's readout: height, distance, slope, aspect and, on a descent,
// the snow under the line as the HUD names it.
export function profileReadout(line, d, grid = line.grid) {
  const p = line.at(Math.min(d, line.length))
  const s = slopeAt(grid, p.x, p.z)
  const parts = [height(p.alt), along(d), Math.round(s.angle) + '°' + (s.angle > 1 ? ' ' + s.aspect : '')]
  if (line.snow) parts.push(surfaceLabel(line.snow.sample(d, 0)))
  return parts.join(' · ')
}
