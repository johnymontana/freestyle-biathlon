// Contours (#278): lines traced from the relief tile's heights by marching
// squares, stroked at a constant width into a transparent overlay tile that
// draws above the glaciers, so a contour on ice shows in blue on the ice.
//
// Intervals come per band from `contours` in style.js: 100 m at district,
// 50 m with 250 m index lines at valley, 20 m with 100 m index lines at course
// and detail, plus 10 m dashed helper lines on flat ground at detail. Index
// lines are 1.6 times the weight. Where minor lines come closer than
// `contours.thin` CSS pixels, on cliffs, only the index lines stay, and on
// steep rock the rock drawing carries the form. Index lines carry their
// height in the player's units (#300) at the course and detail bands, upright to the slope with
// the top uphill, set in ladders up the fall line, with the line broken
// under the number. The overlay and the label list bake with the relief tile;
// the layer below only draws them.
import { mark } from '../keys.js'
import { contour, contours as style, rgb, weights } from '../style.js'
import { heightUnit, usUnits } from '../units.js'
import { font } from '../text.js'
import { hash, smoothstep, stamp } from '../ink.js'

const RAD = Math.PI / 180

// A band's intervals in the player's units (#300), with `unit` metres to one of them: round
// metres from style.bands, or round feet from style.feet.
export function contourLines(band) {
  const lines = style.bands[band]
  return lines && { ...lines, ...(usUnits() ? style.feet[band] : null), unit: heightUnit() }
}

// Marching-squares segments for a cell, by corner case: bit 1 the north-west
// corner, 2 north-east, 4 south-east, 8 south-west, set where the corner is at
// or above the level. Edges: 0 north, 1 east, 2 south, 3 west. The saddles 5
// and 10 are split by the cell centre.
const CASES = [
  [],
  [3, 0],
  [0, 1],
  [3, 1],
  [1, 2],
  null,
  [0, 2],
  [2, 3],
  [2, 3],
  [0, 2],
  null,
  [1, 2],
  [1, 3],
  [0, 1],
  [3, 0],
  [],
]
const SADDLE_A = [0, 1, 2, 3],
  SADDLE_B = [3, 0, 1, 2]

// Calls emit(level, ax, ay, bx, by, ka, kb, g) for every segment of every
// multiple of `step` in the cells of a row-major n-wide height grid whose
// north-west corner lies in [a0, a1) by [b0, b1). Points are in grid units;
// ka and kb identify the cell edges they lie on, so segments chain; g is the
// cell's gradient in height per grid unit.
export function trace(heights, n, step, a0, a1, b0, b1, emit) {
  // The point where `level` crosses edge e of cell (a, b), into out; returns
  // the edge's key. Corners of edge e: 0 NW-NE, 1 NE-SE, 2 SW-SE, 3 NW-SW.
  // Horizontal edges have even keys, vertical edges odd.
  const edge = (h, a, b, e, level, out) => {
    if (e === 0) {
      out[0] = a + (level - h[0]) / (h[1] - h[0])
      out[1] = b
      return (b * n + a) * 2
    }
    if (e === 1) {
      out[0] = a + 1
      out[1] = b + (level - h[1]) / (h[2] - h[1])
      return (b * n + a + 1) * 2 + 1
    }
    if (e === 2) {
      out[0] = a + (level - h[3]) / (h[2] - h[3])
      out[1] = b + 1
      return ((b + 1) * n + a) * 2
    }
    out[0] = a
    out[1] = b + (level - h[0]) / (h[3] - h[0])
    return (b * n + a) * 2 + 1
  }
  const h = [0, 0, 0, 0],
    P = [0, 0],
    Q = [0, 0]
  for (let b = b0; b < b1; b++)
    for (let a = a0; a < a1; a++) {
      const q = b * n + a
      h[0] = heights[q]
      h[1] = heights[q + 1]
      h[2] = heights[q + n + 1]
      h[3] = heights[q + n]
      const lo = Math.min(h[0], h[1], h[2], h[3]),
        hi = Math.max(h[0], h[1], h[2], h[3])
      const k0 = Math.floor(lo / step) + 1,
        k1 = Math.floor(hi / step)
      if (k0 > k1) continue
      const gx = (h[1] - h[0] + h[2] - h[3]) / 2,
        gy = (h[3] - h[0] + h[2] - h[1]) / 2
      for (let k = k0; k <= k1; k++) {
        const level = k * step
        const c = (h[0] >= level) | ((h[1] >= level) << 1) | ((h[2] >= level) << 2) | ((h[3] >= level) << 3)
        let pairs = CASES[c]
        if (!pairs) {
          const high = (h[0] + h[1] + h[2] + h[3]) / 4 >= level
          pairs = (c === 5) === high ? SADDLE_A : SADDLE_B
        }
        for (let s = 0; s < pairs.length; s += 2) {
          const ka = edge(h, a, b, pairs[s], level, P),
            kb = edge(h, a, b, pairs[s + 1], level, Q)
          emit(level, P[0], P[1], Q[0], Q[1], ka, kb, gx, gy, q, k)
        }
      }
    }
}

// Contour polylines of a whole grid, chained: a map from level to a list of
// { points, closed }. For tests and tools; the painter stamps segments.
export function isolines(heights, n, rows, step) {
  const byLevel = new Map()
  trace(heights, n, step, 0, n - 1, 0, rows - 1, (level, ax, ay, bx, by, ka, kb) => {
    if (!byLevel.has(level)) byLevel.set(level, [])
    byLevel.get(level).push({ ka, kb, a: [ax, ay], b: [bx, by] })
  })
  const out = new Map()
  for (const [level, segs] of byLevel) {
    const at = new Map()
    for (const s of segs) for (const k of [s.ka, s.kb]) at.set(k, [...(at.get(k) ?? []), s])
    const used = new Set(),
      lines = []
    for (const first of segs) {
      if (used.has(first)) continue
      // Walk one way from the first segment, then the other.
      const walk = (s, key) => {
        const pts = []
        for (;;) {
          const next = at.get(key)?.find((t) => !used.has(t))
          if (!next) return { pts, end: key }
          used.add(next)
          const far = next.ka === key ? next.kb : next.ka
          pts.push(next.ka === key ? next.b : next.a)
          key = far
        }
      }
      used.add(first)
      const ahead = walk(first, first.kb),
        behind = walk(first, first.ka)
      const points = [...behind.pts.reverse(), first.a, first.b, ...ahead.pts]
      lines.push({ points, closed: ahead.end === first.ka && behind.pts.length === 0 })
    }
    out.set(level, lines)
  }
  return out
}

// Text width estimate for a height in CSS pixels: condensed figures run about
// half an em.
const textWidth = (text) => text.length * style.label.type.size * 0.5

// Strokes a band's contours into `overlay` (TILE by TILE RGBA) and returns its
// labels. heights is the n-wide padded height grid whose node (p, p) is the
// centre of tile pixel (0, 0); m metres per pixel; x0, z0 the world corner of
// the tile. ice(u, v) and rock(u, v) say whether a tile pixel is on ice or
// perennial snow, and how much it is drawn rock; cliff(q, slope) how much a
// height grid node of that slope is; water(u, v) whether a tile pixel is a
// lake, where labels never go.
export function* stroke(overlay, size, band, heights, n, p, m, x0, z0, { ice, rock, cliff, water }) {
  const lines = contourLines(band)
  if (!lines) return []
  const w = weights[band].contour
  const minorWidth = w.minor / lines.scale,
    indexWidth = w.index / lines.scale
  const index = new Float32Array(size * size),
    minor = new Float32Array(size * size),
    helper = lines.helper ? new Float32Array(size * size) : null
  const step = lines.helper || lines.minor || lines.index
  // Whole numbers of steps, since a level in feet is no whole number of metres.
  const perIndex = lines.index / step,
    perMinor = lines.minor / step,
    minorMetres = lines.minor * lines.unit
  const thin = style.thin / lines.scale,
    flat = Math.tan(style.flat * RAD) * m,
    period = (style.dash[0] + style.dash[1]) / lines.scale,
    on = style.dash[0] / lines.scale
  const o = 0.5 - p
  const emit = (level, ax, ay, bx, by, ka, kb, gx, gy, q, n) => {
    const g = Math.hypot(gx, gy)
    const u = (ax + bx) / 2 + o,
      v = (ay + by) / 2 + o
    // From the cell's own corner, so both tiles at an edge agree.
    const steepRock = cliff(q, g / m)
    if (n % perIndex === 0) {
      // Index lines stay on cliffs, lighter on steep rock.
      const a = 1 - 0.45 * steepRock
      stamp(index, size, size, ax + o, ay + o, bx + o, by + o, indexWidth, a)
    } else if (perMinor && n % perMinor === 0) {
      const a = smoothstep(thin * 0.8, thin * 1.4, minorMetres / Math.max(g, 1e-6)) * (1 - steepRock)
      if (a > 0.02) stamp(minor, size, size, ax + o, ay + o, bx + o, by + o, minorWidth, a)
    } else if (helper && g < flat) {
      // Dashes fixed to the world along the line's direction.
      const tx = -gy / g,
        ty = gx / g
      const s = (((x0 / m + u) * tx + (z0 / m + v) * ty) % period) + period
      if (s % period < on) stamp(helper, size, size, ax + o, ay + o, bx + o, by + o, minorWidth, 1 - g / flat)
    }
  }
  for (let b = p - 2; b < p + size + 1; b += 32) {
    trace(heights, n, step * lines.unit, p - 2, p + size + 1, b, Math.min(p + size + 1, b + 32), emit)
    yield
  }

  const labels = style.label.bands.includes(band)
    ? ladders(heights, n, p, m, x0, z0, size, lines, { water, rock, ice })
    : []
  yield
  // Break the lines under each number.
  for (const l of labels) {
    const hw = (textWidth(l.t) / 2 + style.label.gap) / lines.scale,
      hh = (style.label.type.size / 2 + style.label.gap / 2) / lines.scale
    const c = Math.cos(l.a),
      s = Math.sin(l.a)
    const r = Math.ceil(Math.hypot(hw, hh))
    for (let v = Math.max(0, Math.floor(l.v - r)); v <= Math.min(size - 1, l.v + r); v++)
      for (let u = Math.max(0, Math.floor(l.u - r)); u <= Math.min(size - 1, l.u + r); u++) {
        const du = u + 0.5 - l.u,
          dv = v + 0.5 - l.v
        // Along the text's baseline and across it.
        const along = Math.abs(du * c + dv * s),
          across = Math.abs(-du * s + dv * c)
        if (along < hw && across < hh) {
          const k = v * size + u
          index[k] = minor[k] = 0
          if (helper) helper[k] = 0
        }
      }
  }

  const ground = rgb(contour.ground),
    blue = rgb(contour.ice)
  const { opacity } = style
  for (let v = 0, k = 0; v < size; v++) {
    if (v % 128 === 0) yield
    for (let u = 0; u < size; u++, k++) {
      const a = Math.max(
        index[k] * opacity.index,
        minor[k] * opacity.minor,
        helper ? helper[k] * opacity.helper : 0,
      )
      const q = k * 4
      if (a <= 0 || water(u, v)) {
        overlay[q + 3] = 0
        continue
      }
      const ink = ice(u, v) ? blue : ground
      overlay[q] = ink[0]
      overlay[q + 1] = ink[1]
      overlay[q + 2] = ink[2]
      overlay[q + 3] = Math.round(a * 255)
    }
  }
  return labels.map(({ x, z, a, t, ice }) => ({ x, z, a, t, ice }))
}

// Index heights in ladders: from seeds on a world lattice `ladders` tile
// pixels apart, walk up and down the fall line and label each index line
// crossed where the lines are far enough apart to hold a number.
function ladders(heights, n, p, m, x0, z0, size, lines, { water, rock, ice }) {
  const { label } = style
  const interval = lines.index * lines.unit
  const at = (a, b) => {
    const i = Math.min(n - 2, Math.max(0, Math.floor(a))),
      j = Math.min(n - 2, Math.max(0, Math.floor(b)))
    const u = Math.min(1, Math.max(0, a - i)),
      v = Math.min(1, Math.max(0, b - j)),
      q = j * n + i
    const top = heights[q] + (heights[q + 1] - heights[q]) * u,
      bottom = heights[q + n] + (heights[q + n + 1] - heights[q + n]) * u
    return top + (bottom - top) * v
  }
  const grad = (a, b) => [(at(a + 1, b) - at(a - 1, b)) / 2, (at(a, b + 1) - at(a, b - 1)) / 2]
  const out = []
  const G = label.ladders,
    textH = label.type.size / lines.scale,
    apart = G * 0.45
  const X0 = x0 / m,
    Z0 = z0 / m
  for (let J = Math.floor(Z0 / G); J * G < Z0 + size; J++)
    for (let I = Math.floor(X0 / G); I * G < X0 + size; I++) {
      const su = (I + 0.25 + 0.5 * hash(I, J, 21)) * G - X0,
        sv = (J + 0.25 + 0.5 * hash(I, J, 22)) * G - Z0
      if (su < 0 || sv < 0 || su >= size || sv >= size) continue
      const ladder = []
      for (const dir of [1, -1]) {
        const before = ladder.length
        let u = su,
          v = sv,
          h = at(u + p - 0.5, v + p - 0.5)
        for (let s = 0; s < 400 && ladder.length - before < label.perLadder; s++) {
          const [gx, gy] = grad(u + p - 0.5, v + p - 0.5)
          const g = Math.hypot(gx, gy)
          if (g < 1e-4) break
          const nu = u + (dir * gx) / g,
            nv = v + (dir * gy) / g
          const nh = at(nu + p - 0.5, nv + p - 0.5)
          const lo = Math.min(h, nh),
            hi = Math.max(h, nh)
          const nth = Math.floor(hi / interval),
            level = nth * interval
          if (level > lo && level <= hi && hi > lo) {
            const t = (level - h) / (nh - h)
            const lu = u + (nu - u) * t,
              lv = v + (nv - v) * t
            const text = String(nth * lines.index)
            const r = (textWidth(text) / 2 + label.gap) / lines.scale + 2
            const spacing = interval / g
            const ok =
              lu > r &&
              lv > r &&
              lu < size - r &&
              lv < size - r &&
              spacing > textH * 1.7 &&
              !water(Math.floor(lu), Math.floor(lv)) &&
              rock(Math.floor(lu), Math.floor(lv)) < 0.3 &&
              // Other ladders keep their distance, and a height repeats only far off.
              out.every((o) => {
                const d = Math.hypot(o.u - lu, o.v - lv)
                return (o.ladder === I * 7919 + J || d > apart) && (o.t !== text || d > G * 1.2)
              }) &&
              ladder.every((o) => Math.hypot(o.u - lu, o.v - lv) > textH * 1.6)
            if (ok) {
              // Turned so the top of the number points uphill.
              const item = { u: lu, v: lv, a: Math.atan2(gx, -gy), t: text, ladder: I * 7919 + J }
              item.x = x0 + lu * m
              item.z = z0 + lv * m
              item.ice = ice(Math.floor(lu), Math.floor(lv))
              ladder.push(item)
              out.push(item)
            }
          }
          u = nu
          v = nv
          h = nh
          if (u < 0 || v < 0 || u >= size || v >= size) break
        }
      }
    }
  return out
}

// The layer: the painter's cached contour overlays and their heights, drawn
// above the ice and the water; the overlays leave lakes clear. Surfaces that want no numbers (the
// minimaps) set contourLabels: false in their preset options.
export const contours = {
  name: 'contours',
  bands: Object.keys(style.bands).filter((b) => style.bands[b]),
  keys: ['contour', 'contour-index', 'contour-helper'],
  draw(c, view, state) {
    // The painter may draw a coarser band's tiles than the view's (#301).
    const lines = contourLines(state.relief?.band?.(view) ?? view.band)
    if (state.relief) {
      if (lines.minor) mark(state, 'contour')
      if (lines.index) mark(state, 'contour-index')
      if (lines.helper) mark(state, 'contour-helper')
    }
    const labels = state.relief?.overlay?.(c, view)
    if (!labels?.length || state.contourLabels === false) return
    const { label } = style
    const f = font(label.type)
    c.save()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = f
    c.lineJoin = 'round'
    for (const pass of [0, 1]) {
      for (const l of labels) {
        const [x, y] = view.xy(l.x, l.z)
        if (x < -20 || y < -20 || x > view.w + 20 || y > view.h + 20) continue
        c.save()
        c.translate(x, y)
        c.rotate(l.a - view.rotation)
        if (pass) {
          c.globalAlpha = 1
          c.fillStyle = l.ice ? label.ice : label.type.colour
          c.fillText(l.t, 0, 0)
        } else {
          c.globalAlpha = label.halo.alpha
          c.lineWidth = label.halo.width
          c.strokeStyle = label.halo.colour
          c.strokeText(l.t, 0, 0)
        }
        c.restore()
      }
    }
    c.restore()
  },
}
