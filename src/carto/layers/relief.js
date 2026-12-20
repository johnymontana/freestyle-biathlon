// The ground: a winter shaded relief on a light sheet (#277, ADR 0048).
//
// Heights come through elevation(), which blends each 10 m inset into the
// 40 m base over a 120 m margin, on a grid of 512 px tiles aligned to the
// world, so inset edges leave no seam. Each band shades at its own resolution
// and the park and district bands smooth the 40 m base first (style.js,
// relief.bands). Tiles live in a least recently used cache and render a few
// rows at a time from the caller's idle scheduler; a missing tile shows the
// next coarser cached one meanwhile. The caller injects the canvas factory and
// the scheduler (src/relief.js), so this file stays free of the browser.
import { BANDS } from '../bands.js'
import { boundaryAt, glaciersAt, lakesAt } from '../data.js'
import { W, H, clamp, elevation, sample, tileAt } from '../../terrain.js'
import { contour, forest, ice, iceTint, relief as tokens, reliefRGB, rgb, water } from '../style.js'

export const TILE = 512
const RAD = Math.PI / 180
// Level 0 is one overview tile of the whole park, the fallback of last
// resort; levels 1 to 5 are the bands. Each level's tiles nest in the last's.
const SPECS = [tokens.overview, ...BANDS.map((name) => tokens.bands[name])]
const RISE = Math.sin(tokens.altitude * RAD),
  RUN = Math.cos(tokens.altitude * RAD)
// Weight, east and south components of each light, flattened.
const LIGHTS = tokens.lights.flatMap(({ azimuth, weight }) => [
  weight,
  RUN * Math.sin(azimuth * RAD),
  -RUN * Math.cos(azimuth * RAD),
])

// Light level in [0, 1] for a ground gradient (east and south rise per metre)
// under the three map lights: 0.5 on flat ground, more on slopes facing the
// north-west and less on slopes facing away.
export function shade(hx, hz) {
  const n = Math.sqrt(1 + hx * hx + hz * hz)
  let s = 0
  for (let i = 0; i < LIGHTS.length; i += 3)
    s += LIGHTS[i] * Math.max(0, RISE - hx * LIGHTS[i + 1] - hz * LIGHTS[i + 2])
  return clamp(0.5 + tokens.gain * (s / n - RISE), 0, 1)
}

// Colour table over height (10 m steps) and light (64 levels).
const LEVELS = 64,
  TOP = 360
let table
function colours() {
  if (table) return table
  table = new Uint8Array((TOP + 1) * (LEVELS + 1) * 3)
  for (let h = 0, q = 0; h <= TOP; h++)
    for (let l = 0; l <= LEVELS; l++) for (const v of reliefRGB(h * 10, l / LEVELS)) table[q++] = v
  return table
}

// Three-tap smoothing in both directions, one light pass.
function smooth(a, n) {
  const b = new Float32Array(a.length)
  for (let pass = 0; pass < 2; pass++) {
    const [from, to, step] = pass ? [b, a, n] : [a, b, 1]
    for (let q = 0; q < a.length; q++) {
      const u = pass ? (q / n) | 0 : q % n,
        e = u > 0 ? step : 0,
        f = u < n - 1 ? step : 0
      to[q] = (from[q - e] + 2 * from[q] + from[q + f]) / 4
    }
  }
  return a
}

const cell = (t, x, z) =>
  t.land[
    clamp(Math.floor((z - t.z) / t.step), 0, t.h - 1) * t.w +
      clamp(Math.floor((x - t.x) / t.step), 0, t.w - 1)
  ]

// Where the vector layers draw water and ice (#280, #281), the tiles leave out
// their interim raster water and ice tint, so no blocky lake shows under a
// vector one. On a MASK metre grid: bit 1 keeps raster water, outside the park
// and away from every vector lake, so lakes beyond the pack's coverage (the
// Hungry Horse Reservoir) stay; bit 2 keeps the ice tint for perennial snow
// away from the named glaciers' 2015 and 1966 margins.
export const MASK = 40
export function vectorMask(park, w = Math.ceil(W / MASK), h = Math.ceil(H / MASK)) {
  const cells = new Uint8Array(w * h)
  // Even-odd scanline fill of a polygon's rings at cell centres, with `pad` cells around.
  const fill = (rings, value, pad = 0) => {
    let z0 = Infinity,
      z1 = -Infinity
    for (const r of rings) for (const p of r) ((z0 = Math.min(z0, p[1])), (z1 = Math.max(z1, p[1])))
    const j0 = Math.max(0, Math.floor(z0 / MASK - 0.5)),
      j1 = Math.min(h - 1, Math.ceil(z1 / MASK))
    for (let j = j0; j <= j1; j++) {
      const zc = (j + 0.5) * MASK,
        xs = []
      for (const r of rings)
        for (let q = 1; q < r.length; q++) {
          const [a, b] = [r[q - 1], r[q]]
          if (a[1] > zc !== b[1] > zc) xs.push(a[0] + ((zc - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
        }
      xs.sort((a, b) => a - b)
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const i0 = Math.max(0, Math.ceil(xs[q] / MASK - 0.5) - pad),
          i1 = Math.min(w - 1, Math.floor(xs[q + 1] / MASK - 0.5) + pad)
        for (let jj = Math.max(0, j - pad); jj <= Math.min(h - 1, j + pad); jj++)
          for (let i = i0; i <= i1; i++) cells[jj * w + i] |= value
      }
    }
  }
  fill(boundaryAt(park, 25), 1)
  for (const l of lakesAt(park, 0)) fill(l.rings, 1, 2)
  for (const g of glaciersAt(park, 0)) {
    fill(g.rings, 2, 1)
    fill(g.rings1966, 2, 1)
  }
  for (let q = 0; q < cells.length; q++) cells[q] ^= 3
  return { w, h, cells }
}
const keeps = (mask, x, z, bit) => {
  if (!mask) return true
  const i = Math.floor(x / MASK),
    j = Math.floor(z / MASK)
  return i < 0 || j < 0 || i >= mask.w || j >= mask.h || (mask.cells[j * mask.w + i] & bit) > 0
}

// Paints tile (i, j) of a level (relief.bands or relief.overview in style.js)
// into RGBA `data`, yielding every few rows. `mask` (vectorMask) says where
// the raster water and ice give way to the vector layers.
export function* paint(grid, s, i, j, data, mask = null) {
  const m = s.metres,
    base = grid.at(-1)
  // Slopes span at least 20 m so bilinear 10 m cells do not show as facets.
  const d = Math.max(1, Math.round(10 / m)),
    p = d + s.smooth,
    n = TILE + 2 * p
  const x0 = (i * TILE - p + 0.5) * m,
    z0 = (j * TILE - p + 0.5) * m
  const field = s.base ? [base] : grid
  const heights = new Float32Array(n * n),
    land = new Uint8Array(n * n),
    wood = new Float32Array(n * n)
  for (let v = 0, q = 0; v < n; v++) {
    for (let u = 0; u < n; u++, q++) {
      const x = x0 + u * m,
        z = z0 + v * m
      heights[q] = s.base ? sample(base, x, z) : elevation(grid, x, z)
      // Cover blends into an inset over the same 120 m margin as the heights.
      const t = tileAt(field, x, z),
        own = cell(t, x, z)
      const edge =
        t === base ? 120 : Math.min(x - t.x, z - t.z, t.x + t.w * t.step - x, t.z + t.h * t.step - z)
      const under = edge < 120 ? cell(base, x, z) : own,
        f = Math.min(1, edge / 120)
      land[q] = f < 0.5 ? under : own
      wood[q] = (under === 1) * (1 - f) + (own === 1) * f
    }
    if (v % 48 === 47) yield
  }
  for (let k = 0; k < s.smooth; k++) {
    smooth(heights, n)
    smooth(wood, n)
  }
  yield
  const lut = colours(),
    ex = s.exaggeration / (2 * d * m),
    wet = rgb(water.fill),
    shore = rgb(water.shore),
    green = rgb(forest.multiply).map((v) => v / 255 - 1),
    glacier = rgb(ice.fill),
    inks = [rgb(contour.ground), rgb(contour.ice)],
    lines = [...s.contours].sort((a, b) => a - b)
  for (let v = 0, o = 0; v < TILE; v++) {
    for (let u = 0; u < TILE; u++, o += 4) {
      const q = (v + p) * n + u + p,
        x = x0 + (u + p) * m,
        z = z0 + (v + p) * m
      if (x < 0 || z < 0 || x > W || z > H) {
        data[o + 3] = 0
        continue
      }
      const h = heights[q],
        kind = land[q]
      data[o + 3] = 255
      if (kind === 3 && keeps(mask, x, z, 1)) {
        const edge = land[q - 1] !== 3 || land[q + 1] !== 3 || land[q - n] !== 3 || land[q + n] !== 3
        data.set(edge ? shore : wet, o)
        continue
      }
      const light = shade(
        (heights[q + d] - heights[q - d]) * ex,
        (heights[q + d * n] - heights[q - d * n]) * ex,
      )
      const t = (clamp(Math.round(h / 10), 0, TOP) * (LEVELS + 1) + Math.round(light * LEVELS)) * 3
      let r = lut[t],
        g = lut[t + 1],
        b = lut[t + 2]
      // Interim cover until #279 (forest) and #281 (ice) draw their own layers.
      const f = wood[q]
      if (f > 0) {
        r *= 1 + green[0] * f
        g *= 1 + green[1] * f
        b *= 1 + green[2] * f
      }
      if (kind === 4 && keeps(mask, x, z, 2)) {
        r += (glacier[0] - r) * iceTint
        g += (glacier[1] - g) * iceTint
        b += (glacier[2] - b) * iceTint
      }
      // Interim contours until #278: one pixel where a level falls between
      // this pixel and its east or south neighbour.
      for (let li = 0; li < lines.length; li++) {
        const step = lines[li]
        const level = Math.floor(h / step)
        if (level !== Math.floor(heights[q + 1] / step) || level !== Math.floor(heights[q + n] / step)) {
          const ink = inks[kind === 4 ? 1 : 0],
            a = step === contour.intervals.index ? contour.opacity.index : contour.opacity.minor
          r += (ink[0] - r) * a
          g += (ink[1] - g) * a
          b += (ink[2] - b) * a
        }
      }
      data[o] = r
      data[o + 1] = g
      data[o + 2] = b
    }
    if (v % 24 === 23) yield
  }
}

// The relief painter for a terrain grid: draw(ctx, view, repaint) fills the
// view from cached tiles and calls repaint() once tiles it lacked are ready.
// canvas(w, h) makes a tile canvas; schedule(run) calls run(remaining) when
// the page is idle, where remaining() gives the milliseconds left.
// park, if given, is the vector pack, whose water and ice replace the raster's.
export function reliefPainter(grid, { canvas, schedule, budget = 20 * TILE * TILE, park = null }) {
  const mask = park && vectorMask(park)
  const tiles = new Map(),
    queue = new Map(),
    waiting = new Set()
  let used = 0,
    job = null,
    busy = false
  const key = (b, i, j) => b + '/' + i + '/' + j
  // A tile job; its canvas is made when it first runs.
  const start = (b, i, j) => {
    const t = { k: key(b, i, j), b }
    t.steps = (function* () {
      t.image = canvas(TILE, TILE)
      t.c = t.image.getContext('2d')
      t.frame = t.c.createImageData(TILE, TILE)
      yield* paint(grid, SPECS[b], i, j, t.frame.data, mask)
    })()
    return t
  }
  const finish = (t) => {
    t.c.putImageData(t.frame, 0, 0)
    tiles.set(t.k, t.image)
    queue.delete(t.k)
    // The overview and park tiles stay: they are every other band's fallback.
    if (t.b > 1) used += TILE * TILE
    for (const [k] of tiles) {
      if (used <= budget) break
      if (k[0] < '2') continue
      tiles.delete(k)
      used -= TILE * TILE
    }
    return t.image
  }
  function run(remaining) {
    do {
      job ??= [...queue.values()].at(-1)
      if (!job) break
      if (job.steps.next().done) {
        finish(job)
        job = null
        const calls = [...waiting]
        waiting.clear()
        for (const f of calls) f()
      }
    } while (remaining() > 2)
    busy = queue.size > 0
    if (busy) schedule(run)
  }
  const want = (b, i, j, repaint) => {
    const k = key(b, i, j)
    if (repaint) waiting.add(repaint)
    if (queue.has(k)) {
      const t = queue.get(k)
      queue.delete(k)
      queue.set(k, t)
    } else queue.set(k, start(b, i, j))
    // Forget the oldest requests a moving map no longer shows.
    for (const [old, t] of queue) {
      if (queue.size <= 32) break
      if (t !== job) queue.delete(old)
    }
    if (!busy) {
      busy = true
      schedule(run)
    }
  }
  const hit = (b, i, j) => {
    const k = key(b, i, j),
      image = tiles.get(k)
    if (image) {
      tiles.delete(k)
      tiles.set(k, image)
    }
    return image
  }
  // Warm the park tiles in idle time so later fallbacks rarely wait.
  const size = (b) => TILE * SPECS[b].metres
  for (let i = 0; i * size(1) < W; i++) for (let j = 0; j * size(1) < H; j++) want(1, i, j)

  return function draw(c, view, repaint) {
    const b = 1 + Math.max(0, BANDS.indexOf(view.band)),
      span = size(b)
    const corners = [
      [0, 0],
      [view.w, 0],
      [0, view.h],
      [view.w, view.h],
    ].map(([u, v]) => view.inverse(u, v))
    const range = (axis, limit) => {
      const vs = corners.map((p) => p[axis])
      return [
        Math.max(0, Math.floor(Math.min(...vs) / span)),
        Math.min(Math.ceil(limit / span) - 1, Math.floor(Math.max(...vs) / span)),
      ]
    }
    const [i0, i1] = range(0, W),
      [j0, j1] = range(1, H)
    const { rotation, k } = view
    c.save()
    if (rotation) {
      c.translate(view.w / 2, view.h / 2)
      c.rotate(-rotation)
      c.scale(k, k)
      c.translate(-view.x, -view.z)
    }
    // Draws part of a tile image over the world square at (x, z), `side` metres.
    const put = (image, sx, sy, sw, x, z, side) => {
      if (rotation) {
        const o = 0.5 / k
        c.drawImage(image, sx, sy, sw, sw, x - o, z - o, side + 2 * o, side + 2 * o)
        return
      }
      const [a, e] = view.xy(x, z),
        A = Math.round(a),
        E = Math.round(e)
      c.drawImage(image, sx, sy, sw, sw, A, E, Math.round(a + side * k) - A, Math.round(e + side * k) - E)
    }
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const x = i * span,
          z = j * span
        let image = hit(b, i, j)
        if (image) {
          put(image, 0, 0, TILE, x, z, span)
          continue
        }
        want(b, i, j, repaint)
        // Meanwhile the next coarser cached tile, scaled. The one overview
        // tile is painted on the spot, once, if nothing else is ready.
        for (let a = b - 1; a >= -1 && !image; a--) {
          const coarse = Math.max(a, 0),
            outer = size(coarse),
            I = Math.floor(x / outer),
            J = Math.floor(z / outer)
          if (a < 0) {
            const t = queue.get(key(0, I, J)) ?? start(0, I, J)
            for (const _ of t.steps);
            if (job === t) job = null
            image = finish(t)
          } else image = hit(coarse, I, J)
          if (image) {
            const m = SPECS[coarse].metres
            put(image, (x - I * outer) / m, (z - J * outer) / m, span / m, x, z, span)
          }
        }
      }
    c.restore()
  }
}

// The layer: the sheet colour beyond the survey, then the painter's tiles.
// It then sets the stroke and text defaults the layers above use.
export const relief = {
  name: 'relief',
  draw(c, view, state) {
    c.fillStyle = tokens.ramp[0].colour
    c.fillRect(0, 0, view.w, view.h)
    state.relief?.(c, view, state.repaint)
    c.lineJoin = c.lineCap = 'round'
    c.textAlign = 'center'
  },
}
