// Slope classes for scouting a line (#288): a toggled overlay of 30 to 35, 35
// to 40, 40 to 45 and over 45 degrees in the ski-touring map colours, drawn
// from the height grid; fall-line arrows on open slopes at the detail band;
// and hazards near the race line: cliff bands within 60 m and water within 40 m.
// The overlay samples the slope exactly as the map's readout does (slopeAt).
import { cover, elevation, tileAt } from '../../terrain.js'
import { mark } from '../keys.js'
import { paletteKey, slopeLook } from '../palette.js'
import { hazards as hazard, rgb, slope as style } from '../style.js'

const ASPECTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

// Slope in degrees and the aspect it faces at x, z, from central differences
// one grid step either side. The map's readout uses the same numbers.
export function slopeAt(grid, x, z) {
  const s = tileAt(grid, x, z).step
  const dx = elevation(grid, x + s, z) - elevation(grid, x - s, z)
  const dz = elevation(grid, x, z + s) - elevation(grid, x, z - s)
  const angle = (Math.atan(Math.hypot(dx, dz) / (2 * s)) * 180) / Math.PI
  const aspect = ASPECTS[Math.round((Math.atan2(-dx, dz) * 4) / Math.PI + 8) % 8]
  // The downhill direction as a unit vector in metres, east and south.
  const n = Math.hypot(dx, dz) || 1
  return { angle, aspect, down: [-dx / n, -dz / n] }
}

// The class index for an angle, or -1 under the first class.
export function slopeClass(angle) {
  let i = -1
  style.classes.forEach((c, j) => {
    if (angle >= c.from) i = j
  })
  return i
}
export const SLOPE_KEYS = style.classes.map((c) => 'slope-' + c.from)

// The overlay is cut into square world chunks of CHUNK samples, kept per grid
// and sample spacing, so panning and zooming within a band reuse them. The
// spacing is the height grid's 10 m where the map shows it, doubling as the
// map zooms out so a sample stays at least style.step pixels wide.
export const CHUNK = 64
const chunks = new WeakMap()
export function chunkSpacing(k) {
  return 10 * 2 ** Math.max(0, Math.ceil(Math.log2(style.step / k / 10)))
}

// One chunk: heights on its samples and a two-sample apron, the slope from
// neighbouring heights (the readout's central difference when the spacing is
// the grid's), then a 3 by 3 mean of the angles to soften the cell steps.
export function slopeChunk(grid, s, cx, cz, makeCanvas) {
  let kept = chunks.get(grid)
  if (!kept) chunks.set(grid, (kept = new Map()))
  const key = paletteKey() + s + ':' + cx + ':' + cz
  const hit = kept.get(key)
  if (hit) return hit
  const n = CHUNK,
    m = n + 4,
    x0 = cx * n * s,
    z0 = cz * n * s
  const heights = new Float32Array(m * m)
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) heights[j * m + i] = elevation(grid, x0 + (i - 2) * s, z0 + (j - 2) * s)
  const raw = new Float32Array(m * m)
  for (let j = 1; j < m - 1; j++)
    for (let i = 1; i < m - 1; i++) {
      const o = j * m + i
      const dx = heights[o + 1] - heights[o - 1],
        dz = heights[o + m] - heights[o - m]
      raw[o] = (Math.atan(Math.hypot(dx, dz) / (2 * s)) * 180) / Math.PI
    }
  const canvas = makeCanvas(n, n)
  const g = canvas.getContext('2d')
  const image = g.createImageData(n, n)
  const look = slopeLook()
  const colours = look.classes.map((c) => rgb(c.colour))
  const alpha = Math.round(look.opacity * 255)
  const first = style.classes[0].from
  const { period, share, alpha: dense } = look.stripes ?? { period: 1, share: [] }
  const seen = new Set()
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let sum = 0
      for (let v = j + 1; v <= j + 3; v++) for (let u = i + 1; u <= i + 3; u++) sum += raw[v * m + u]
      const angle = sum / 9
      const k = slopeClass(angle)
      // The first class fades in over the degree below it.
      const a = k < 0 ? Math.max(0, Math.min(1, angle - first + 1)) : 1
      if (!a) continue
      const c = Math.max(0, k)
      seen.add(c)
      const o = (j * n + i) * 4
      const [r, gg, b] = colours[c]
      image.data[o] = r
      image.data[o + 1] = gg
      image.data[o + 2] = b
      // Stripes in samples, whole periods to a chunk so they join.
      image.data[o + 3] = (i + j) % period < share[c] ? Math.round(255 * dense) : Math.round(alpha * a)
    }
  g.putImageData(image, 0, 0)
  const out = { canvas, x0, z0, s, n, seen }
  if (kept.size > 256) kept.clear()
  kept.set(key, out)
  return out
}

// The chunks a view needs.
export function slopeChunks(view, state) {
  const s = chunkSpacing(view.k),
    size = CHUNK * s
  const corners = [
    [0, 0],
    [view.w, 0],
    [0, view.h],
    [view.w, view.h],
  ].map(([u, v]) => view.inverse(u, v))
  const xs = corners.map((p) => p[0]),
    zs = corners.map((p) => p[1])
  const out = []
  for (
    let cz = Math.floor((Math.min(...zs) + s / 2) / size);
    cz <= Math.floor((Math.max(...zs) + s / 2) / size);
    cz++
  )
    for (
      let cx = Math.floor((Math.min(...xs) + s / 2) / size);
      cx <= Math.floor((Math.max(...xs) + s / 2) / size);
      cx++
    )
      out.push(slopeChunk(state.line.grid, s, cx, cz, state.makeCanvas))
  return out
}

export const slopeOverlay = {
  name: 'slope',
  bands: style.bands,
  keys: SLOPE_KEYS,
  when: (view, state) => !!state.layers?.slope && !!state.line?.grid && !!state.makeCanvas && !state.air,
  draw(c, view, state) {
    // The view is affine, so three points give the world-to-screen transform.
    const [ox, oy] = view.xy(0, 0),
      [ax, ay] = view.xy(1, 0),
      [bx, by] = view.xy(0, 1)
    c.save()
    c.transform(ax - ox, ay - oy, bx - ox, by - oy, ox, oy)
    // Scaling up the coarse samples smooths the class edges.
    c.imageSmoothingEnabled = true
    // The 3D scout's drape shows the tints fainter (#294).
    if (state.slopeShare) c.globalAlpha = state.slopeShare[paletteKey()]
    for (const r of slopeChunks(view, state)) {
      c.drawImage(r.canvas, r.x0 - r.s / 2, r.z0 - r.s / 2, r.n * r.s, r.n * r.s)
      for (const n of r.seen) mark(state, SLOPE_KEYS[n])
    }
    c.restore()
  },
}

// Fall-line arrows on open ground at the detail band, on a lattice of
// screen points, pointing downhill.
export const fallLines = {
  name: 'fall lines',
  bands: ['detail'],
  keys: ['fall-line'],
  when: (view, state) => !!state.layers?.slope && !!state.line?.grid && !state.air,
  draw(c, view, state) {
    const grid = state.line.grid
    const { spacing, min, max, size, colour, alpha } = style.arrows
    c.save()
    c.globalAlpha = alpha
    c.strokeStyle = colour
    c.fillStyle = colour
    c.lineWidth = 1.2
    c.lineCap = 'round'
    let any = false
    for (let v = spacing / 2; v < view.h; v += spacing)
      for (let u = spacing / 2 + ((v / spacing) % 2) * (spacing / 2); u < view.w; u += spacing) {
        const [x, z] = view.inverse(u, v)
        const land = cover(grid, x, z)
        if (land !== 0 && land !== 4) continue
        const s = slopeAt(grid, x, z)
        if (s.angle < min || s.angle > max) continue
        // Screen direction of the fall line.
        const [a, b] = view.xy(x + s.down[0], z + s.down[1])
        const len = Math.hypot(a - u, b - v) || 1
        const ex = (a - u) / len,
          ey = (b - v) / len
        c.beginPath()
        c.moveTo(u - ex * size, v - ey * size)
        c.lineTo(u + ex * size, v + ey * size)
        c.stroke()
        c.beginPath()
        c.moveTo(u + ex * (size + 2), v + ey * (size + 2))
        c.lineTo(u + ex * (size - 3) - ey * 2.6, v + ey * (size - 3) + ex * 2.6)
        c.lineTo(u + ex * (size - 3) + ey * 2.6, v + ey * (size - 3) - ex * 2.6)
        c.closePath()
        c.fill()
        any = true
      }
    c.restore()
    if (any) mark(state, 'fall-line')
  },
}

// Cells near the line that are a hazard, once per course: cliff cells (slope
// over `cliffAngle` within `cliffReach` m) and water cells within `waterReach`.
const found = new WeakMap()
export function lineHazards(line) {
  if (found.has(line)) return found.get(line)
  const grid = line.grid
  const cliffs = [],
    water = [],
    seen = new Set()
  const step = 12
  for (let d = 0; d <= line.length; d += step) {
    const p = line.at(d)
    for (let x = -hazard.cliffReach; x <= hazard.cliffReach; x += step) {
      const wx = p.x - p.dz * x,
        wz = p.z + p.dx * x
      const key = Math.round(wx / step) + ':' + Math.round(wz / step)
      if (seen.has(key)) continue
      seen.add(key)
      const land = cover(grid, wx, wz)
      if (land === 3 && Math.abs(x) <= hazard.waterReach) water.push({ x: wx, z: wz, d })
      else if (land !== 3) {
        const s = slopeAt(grid, wx, wz)
        if (s.angle >= hazard.cliffAngle) cliffs.push({ x: wx, z: wz, down: s.down })
      }
    }
  }
  const out = { cliffs, water }
  found.set(line, out)
  return out
}

// Cliff bands as short ticks across the fall line with a toothed downhill
// edge, water as a dashed ring, both on a white halo.
export const hazardMarks = {
  name: 'hazards',
  bands: ['course', 'detail'],
  keys: ['hazard-cliff', 'hazard-water'],
  when: (view, state) => !!state.layers?.slope && !!state.line?.grid && !state.air && !state.trail,
  draw(c, view, state) {
    const { cliffs, water } = lineHazards(state.line)
    const k = view.k
    c.save()
    c.lineCap = 'round'
    let cliff = false
    c.beginPath()
    for (const h of cliffs) {
      const [u, v] = view.xy(h.x, h.z)
      if (!view.inside(u, v)) continue
      const [a, b] = view.xy(h.x + h.down[0], h.z + h.down[1])
      const len = Math.hypot(a - u, b - v) || 1
      const ex = (a - u) / len,
        ey = (b - v) / len
      const half = Math.max(3, 4 * k)
      c.moveTo(u + ey * half, v - ex * half)
      c.lineTo(u - ey * half, v + ex * half)
      c.moveTo(u, v)
      c.lineTo(u + ex * 3, v + ey * 3)
      cliff = true
    }
    if (cliff) {
      c.strokeStyle = hazard.halo
      c.lineWidth = 3.4
      c.stroke()
      c.strokeStyle = hazard.cliff
      c.lineWidth = 1.6
      c.stroke()
      mark(state, 'hazard-cliff')
    }
    let wet = false
    c.beginPath()
    for (const h of water) {
      const [u, v] = view.xy(h.x, h.z)
      if (!view.inside(u, v)) continue
      const r = Math.max(2.5, 4 * k)
      c.moveTo(u + r, v)
      c.arc(u, v, r, 0, 2 * Math.PI)
      wet = true
    }
    if (wet) {
      c.setLineDash([2, 2])
      c.strokeStyle = hazard.water
      c.lineWidth = 1.4
      c.stroke()
      c.setLineDash([])
      mark(state, 'hazard-water')
    }
    c.restore()
  },
}
