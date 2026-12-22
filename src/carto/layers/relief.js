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
import { boundaryAt, dividesAt, glaciersAt, lakesAt } from '../data.js'
import { W, H, clamp, elevation, mix, sample, tileAt } from '../../terrain.js'
import {
  contours,
  forest,
  ground,
  ice,
  iceTint,
  relief as tokens,
  reliefRGB,
  rgb,
  rock,
  water,
} from '../style.js'
import { fillRings, hash, smoothstep } from '../ink.js'
import { mark } from '../keys.js'
import { FOREST, ICE, ROCK, WATER, coverSampler, krummholz } from '../cover.js'
import { hachure, rockiness } from '../rock.js'
import { stroke } from './contours.js'
import { bounds, toWorld } from '../vectors.js'

export const TILE = 512
// Cached tile pixels by graphics profile (#301), Battery saver first: 13 and 42 MiB, which
// with the one tile being painted stay under 16 and 48 MB.
export const TILE_BUDGET = [13, 42, 42].map((n) => n * TILE * TILE)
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

// A box blur of radius r in both directions, by running sums, clamped at the
// edges of the n-wide square grid.
function blur(a, n, r) {
  const line = new Float32Array(n),
    w = 2 * r + 1
  for (let pass = 0; pass < 2; pass++) {
    const [stride, step] = pass ? [1, n] : [n, 1]
    for (let l = 0; l < n; l++) {
      const o = l * stride
      for (let k = 0; k < n; k++) line[k] = a[o + k * step]
      let sum = line[0] * (r + 1)
      for (let k = 1; k <= r; k++) sum += line[Math.min(k, n - 1)]
      for (let k = 0; k < n; k++) {
        a[o + k * step] = sum / w
        sum += line[Math.min(k + r + 1, n - 1)] - line[Math.max(k - r, 0)]
      }
    }
  }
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

// The side of the Continental Divide, for the treeline (#279): a function of
// (x, z) that is true west of the divide. Crossings of the divide are listed
// per 250 m column; a ray north from a point crosses it an odd number of times
// when the point is on the other side from where the line meets the north
// edge. Without a pack every point counts as west.
const COLUMN = 250
export function divideSide(park) {
  const divide = park && dividesAt(park, 25).find((d) => d.class === 'continental')
  const line = divide?.parts.slice().sort((a, b) => b.length - a.length)[0]
  if (!line) return () => true
  const start = line[0][1] <= line.at(-1)[1] ? line[0] : line.at(-1)
  const columns = Array.from({ length: Math.ceil(W / COLUMN) }, () => [])
  for (let q = 1; q < line.length; q++) {
    const [a, b] = [line[q - 1], line[q]]
    const c0 = Math.ceil(Math.min(a[0], b[0]) / COLUMN - 0.5),
      c1 = Math.floor(Math.max(a[0], b[0]) / COLUMN - 0.5)
    for (let c = Math.max(0, c0); c <= Math.min(columns.length - 1, c1); c++) {
      const x = (c + 0.5) * COLUMN
      if (a[0] === b[0] || x < Math.min(a[0], b[0]) || x >= Math.max(a[0], b[0])) continue
      columns[c].push(a[1] + ((x - a[0]) * (b[1] - a[1])) / (b[0] - a[0]))
    }
  }
  return (x, z) => {
    const c = clamp(Math.floor(x / COLUMN), 0, columns.length - 1)
    let odd = false
    for (const zc of columns[c]) if (zc < z) odd = !odd
    return x <= start[0] !== odd
  }
}

// Paints tile (i, j) of a level (relief.bands or relief.overview in style.js)
// into RGBA `data`, yielding every few rows. `mask` (vectorMask) says where
// the raster water and ice give way to the vector layers. Options: `overlay`,
// an RGBA buffer for the contours, which paint() fills and whose labels it
// returns as the generator's value; `park`, the vector pack, for the glacier
// outlines that turn contours blue; `west`, divideSide(park).
export function* paint(grid, s, i, j, data, mask = null, { overlay = null, park = null, west = null } = {}) {
  const m = s.metres,
    base = grid.at(-1),
    band = s.name
  // Slopes span at least 20 m so bilinear 10 m cells do not show as facets.
  // Two more pixels let contour strokes run on over the tile edge. Where only
  // the 40 m base covers the ground, bands finer than it blur the heights over
  // three quarters of a base cell, so its bilinear facets do not show as
  // blocks (#279).
  const d = Math.max(1, Math.round(10 / m)),
    R = s.base || m >= base.step ? 0 : Math.round((0.75 * base.step) / m),
    p = d + s.smooth + 2 + 2 * R,
    n = TILE + 2 * p
  const x0 = (i * TILE - p + 0.5) * m,
    z0 = (j * TILE - p + 0.5) * m
  const field = s.base ? [base] : grid
  const reach = 12 * m
  const T = {
    s,
    m,
    d,
    p,
    n,
    x0,
    z0,
    grid,
    base,
    band,
    data,
    mask,
    west: west ?? (() => true),
    heights: new Float32Array(n * n),
    fine: R ? new Float32Array(n * n) : null,
    covers: [0, 1, 2, 3].map(() => new Float32Array(n * n)),
    at: coverSampler(field, x0 - reach, z0 - reach, x0 + n * m + reach, z0 + n * m + reach, m),
    ink: new Float32Array(TILE * TILE),
    dots: null,
    rocky: new Float32Array(TILE * TILE),
    snowy: new Uint8Array(TILE * TILE),
    lake: new Uint8Array(TILE * TILE),
  }
  yield
  yield* T.at.prepare()
  for (let v = 0; v < n; v += 24) {
    sampleRows(T, v, Math.min(n, v + 24))
    yield
  }
  for (let k = 0; k < s.smooth; k++) {
    smooth(T.heights, n)
    yield
    smooth(T.covers[FOREST], n)
    yield
  }
  if (R && T.fine.some((f) => f < 1)) {
    const soft = T.heights.slice()
    blur(soft, n, R)
    yield
    blur(soft, n, R)
    yield
    for (let q = 0; q < soft.length; q++) T.heights[q] = soft[q] + (T.heights[q] - soft[q]) * T.fine[q]
  }
  yield
  // Hachures, scree and krummholz, from world positions.
  if (ground.rock.hachure.bands.includes(band)) yield* hachure(T.ink, TILE, s, i, j, field, T.at, shade)
  if (ground.forest.krummholz.bands.includes(band) && T.heights.some((h) => h > lowestTreeline)) {
    T.dots = new Float32Array(TILE * TILE)
    yield* krummholz(T.dots, TILE, s, i, j, (x, z) => elevation(field, x, z), T.at, T.west)
  }
  for (let v = 0; v < TILE; v += 12) {
    colourRows(T, v, Math.min(TILE, v + 12))
    yield
  }
  if (!overlay || !contours.bands[band]) return []
  // Contours draw into the overlay, above the ice and the water: blue where
  // the named glaciers' 2015 ice or perennial snow lies, none on lakes.
  const left = i * TILE * m,
    top = j * TILE * m
  const iceAt = polygonPixels(park, 'glaciers', left, top, m)
  yield
  const lakeAt = polygonPixels(park, 'lakes', left, top, m)
  yield
  const { snowy, rocky, lake, covers } = T
  return yield* stroke(overlay, TILE, band, T.heights, n, p, m, left, top, {
    ice: (u, v) => snowy[v * TILE + u] === 1 || (iceAt != null && iceAt[v * TILE + u] === 1),
    rock: (u, v) => rocky[v * TILE + u],
    cliff: (q, slope) =>
      rockiness(covers[ROCK][q], covers[FOREST][q], covers[WATER][q], covers[ICE][q], slope),
    water: (u, v) => lake[v * TILE + u] === 1 || (lakeAt != null && lakeAt[v * TILE + u] === 1),
  })
}

function sampleRows(T, v0, v1) {
  const { n, m, x0, z0, s, base, grid, heights, fine, at } = T
  const [forest, rocks, wet, frozen] = T.covers
  const f = new Float32Array(4)
  for (let v = v0, q = v0 * n; v < v1; v++)
    for (let u = 0; u < n; u++, q++) {
      const x = x0 + u * m,
        z = z0 + v * m
      // elevation() inlined, so the tile under the point is found once.
      const t = s.base ? base : tileAt(grid, x, z)
      const edge =
        t === base ? 120 : Math.min(x - t.x, z - t.z, t.x + t.w * t.step - x, t.z + t.h * t.step - z)
      heights[q] = edge >= 120 ? sample(t, x, z) : mix(sample(base, x, z), sample(t, x, z), edge / 120)
      if (fine) fine[q] = t === base ? 0 : Math.min(1, edge / 120)
      at.read(t, edge, x, z, f)
      forest[q] = f[0]
      rocks[q] = f[1]
      wet[q] = f[2]
      frozen[q] = f[3]
    }
}

// The lowest height at which the forest fill starts to fade.
const lowestTreeline = (() => {
  const { treeline } = ground.forest
  return Math.min(treeline.west, treeline.east) + treeline.forest - treeline.fade[0]
})()

function colourRows(T, v0, v1) {
  const { s, m, d, p, n, x0, z0, band, data, mask, heights, ink, dots, rocky, snowy, lake } = T
  const [forests, rocks, waters, ices] = T.covers
  const lut = colours(),
    wet = rgb(water.fill),
    shore = rgb(water.shore),
    green = rgb(forest.multiply).map((v) => v / 255 - 1),
    crown = rgb(forest.crown).map((v) => v / 255 - 1),
    stone = rgb(rock.fill).map((v) => v / 255 - 1),
    line = rgb(rock.line),
    pine = rgb(forest.krummholz),
    glacier = rgb(ice.fill)
  const wood = ground.forest,
    { treeline } = wood
  const tone = ground.rock.tone[band] ?? 0,
    crowns = wood.crowns[band] ?? 0
  const lowest = lowestTreeline
  const exaggeration = s.exaggeration,
    run = 2 * d * m
  let e = 0.5
  for (let v = v0, o = v0 * TILE * 4; v < v1; v++) {
    for (let u = 0; u < TILE; u++, o += 4) {
      const q = (v + p) * n + u + p,
        x = x0 + (u + p) * m,
        z = z0 + (v + p) * m,
        k = o >> 2
      if (x < 0 || z < 0 || x > W || z > H) {
        data[o + 3] = 0
        continue
      }
      // The soft edge depends on the cell size under the pixel.
      if ((u & 63) === 0) e = softEdge(T, x, z)
      const h = heights[q]
      data[o + 3] = 255
      const wf = waters[q]
      // Raster water where no vector lake replaces it; contours leave it clear.
      if (wf >= 0.5 && keeps(mask, x, z, 1)) {
        lake[k] = 1
        const edge = waters[q - 1] < 0.5 || waters[q + 1] < 0.5 || waters[q - n] < 0.5 || waters[q + n] < 0.5
        data.set(edge ? shore : wet, o)
        continue
      }
      const hx = (heights[q + d] - heights[q - d]) / run,
        hz = (heights[q + d * n] - heights[q - d * n]) / run
      const light = shade(hx * exaggeration, hz * exaggeration)
      const t = (clamp(Math.round(h / 10), 0, TOP) * (LEVELS + 1) + Math.round(light * LEVELS)) * 3
      let r = lut[t],
        g = lut[t + 1],
        b = lut[t + 2]
      const ff = forests[q],
        fi = ices[q]
      // Rock: a warm grey multiplied over steep rock and bare cliffs.
      let rk = 0
      if (tone) {
        rk = rockiness(rocks[q], ff, wf, fi, Math.sqrt(hx * hx + hz * hz))
        if (rk > 0) {
          rocky[k] = rk
          const a = rk * tone
          r *= 1 + stone[0] * a
          g *= 1 + stone[1] * a
          b *= 1 + stone[2] * a
        }
      }
      // Forest: a soft-edged tint multiplied over the relief, so the shading
      // shows through, fading out above the treeline.
      if (ff > 0.5 - e) {
        let fa = smoothstep(0.5 - e, 0.5 + e, ff) * (1 - rk)
        if (h > lowest) {
          const limit = (T.west(x, z) ? treeline.west : treeline.east) + treeline.forest
          fa *= 1 - smoothstep(-treeline.fade[0], treeline.fade[1], h - limit)
        }
        const cr = crowns ? wood.crownAmount * noise(x / crowns, z / crowns) * fa : 0
        r *= (1 + green[0] * fa) * (1 + crown[0] * cr)
        g *= (1 + green[1] * fa) * (1 + crown[1] * cr)
        b *= (1 + green[2] * fa) * (1 + crown[2] * cr)
      }
      // Perennial snow off the named glaciers keeps a light ice tint.
      if (fi > 0.5 - e) {
        const ia = smoothstep(0.5 - e, 0.5 + e, fi)
        if (ia >= 0.5) snowy[k] = 1
        if (keeps(mask, x, z, 2)) {
          const a = ia * iceTint
          r += (glacier[0] - r) * a
          g += (glacier[1] - g) * a
          b += (glacier[2] - b) * a
        }
      }
      const dot = dots ? dots[k] : 0
      if (dot > 0) {
        r += (pine[0] - r) * dot
        g += (pine[1] - g) * dot
        b += (pine[2] - b) * dot
      }
      const c = ink[k]
      if (c > 0) {
        r += (line[0] - r) * c
        g += (line[1] - g) * c
        b += (line[2] - b) * c
      }
      data[o] = r
      data[o + 1] = g
      data[o + 2] = b
    }
  }
}

// Half the width of the soft class edge, as a fraction: a smoothed class
// fraction moves from 0 to 1 over about two cells of the tile under (x, z).
function softEdge(T, x, z) {
  const step = T.s.base ? T.base.step : tileAt(T.grid, x, z).step
  return clamp((ground.forest.edge * T.m) / (4 * step), 0.04, 0.5)
}

// Smooth value noise in [0, 1) over unit cells.
function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j
  const su = u * u * (3 - 2 * u),
    sv = v * v * (3 - 2 * v)
  const a = hash(i, j, 5),
    b = hash(i + 1, j, 5),
    c = hash(i, j + 1, 5),
    e = hash(i + 1, j + 1, 5)
  return a + (b - a) * su + (c - a + (e - c - b + a) * su) * sv
}

// Polygons (lists of rings, each filled with the even-odd rule) with their
// boxes, once per pack and layer.
const boxed = new WeakMap()
function polygons(park, layer) {
  if (!boxed.has(park)) boxed.set(park, {})
  const cache = boxed.get(park)
  cache[layer] ??= (layer === 'lakes' ? lakesAt(park, 0) : glaciersAt(park, 0)).map(({ rings }) => {
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity
    for (const ring of rings)
      for (const [x, z] of ring)
        ((l = Math.min(l, x)), (r = Math.max(r, x)), (t = Math.min(t, z)), (b = Math.max(b, z)))
    return { rings, l, t, r, b }
  })
  return cache[layer]
}

// A pack layer's polygons as a TILE by TILE mask of the tile whose world
// corner is (x0, z0) at m metres per pixel, or null when none reaches it.
function polygonPixels(park, layer, x0, z0, m) {
  if (!park) return null
  const x1 = x0 + TILE * m,
    z1 = z0 + TILE * m
  const rings = []
  for (const p of polygons(park, layer))
    if (p.r > x0 && p.l < x1 && p.b > z0 && p.t < z1)
      for (const ring of p.rings) rings.push(ring.map(([x, z]) => [(x - x0) / m, (z - z0) / m]))
  if (!rings.length) return null
  const out = new Uint8Array(TILE * TILE)
  fillRings(out, TILE, TILE, rings)
  return out
}

// The relief painter for a terrain grid: draw(ctx, view, repaint) fills the
// view from cached tiles and calls repaint() once tiles it lacked are ready.
// canvas(w, h) makes a tile canvas; schedule(run) calls run(remaining) when
// the page is idle, where remaining() gives the milliseconds left.
// park, if given, is the vector pack, whose water and ice replace the raster's.
// budget caps the cached pixels (4 bytes each), the overview tile among them. A view that
// needs more tiles than fit takes the next coarser band's, so its own tiles never evict each
// other; draw.band(view) names the band drawn, for the contours and the key.
export function reliefPainter(grid, { canvas, schedule, budget = TILE_BUDGET[1], park = null }) {
  const mask = park && vectorMask(park),
    west = divideSide(park)
  // Cached tiles by key: { image, overlay, labels, size }. The overlay holds
  // the contours (#278), drawn above the ice by the contours layer.
  const tiles = new Map(),
    queue = new Map(),
    waiting = new Set()
  let used = 0,
    spent = 0,
    job = null,
    busy = false,
    ready = false
  const key = (b, i, j) => b + '/' + i + '/' + j
  // A tile job; its canvases are made when it first runs.
  const start = (b, i, j) => {
    const t = { k: key(b, i, j), b }
    t.steps = (function* () {
      t.image = canvas(TILE, TILE)
      t.c = t.image.getContext('2d')
      t.frame = t.c.createImageData(TILE, TILE)
      const lines = b > 0 && contours.bands[SPECS[b].name]
      if (lines) {
        t.overlay = canvas(TILE, TILE)
        t.o = t.overlay.getContext('2d')
        t.oframe = t.o.createImageData(TILE, TILE)
      }
      t.labels = yield* paint(grid, SPECS[b], i, j, t.frame.data, mask, {
        overlay: t.oframe?.data ?? null,
        park,
        west,
      })
      yield
      t.c.putImageData(t.frame, 0, 0)
      if (!lines) return
      yield
      t.o.putImageData(t.oframe, 0, 0)
    })()
    return t
  }
  const finish = (t) => {
    const entry = {
      image: t.image,
      overlay: t.overlay ?? null,
      labels: t.labels ?? [],
      size: TILE * TILE * (t.overlay ? 2 : 1),
    }
    tiles.set(t.k, entry)
    queue.delete(t.k)
    used += entry.size
    trim()
    return entry
  }
  const drop = (k, e) => {
    tiles.delete(k)
    used -= e.size
    // Give the pixels back now rather than at the next collection.
    e.image.width = 0
    if (e.overlay) e.overlay.width = 0
  }
  // Drops the least recently used tiles over the budget. The one overview tile stays: it is
  // every band's last fallback.
  const trim = () => {
    for (const [k, e] of tiles) {
      if (used <= budget) break
      if (k[0] !== '0') drop(k, e)
    }
  }
  function run(remaining) {
    // The maps that waited for a tile draw again in a slice of their own.
    if (ready) {
      ready = false
      const calls = [...waiting]
      waiting.clear()
      for (const f of calls) f()
      busy = queue.size > 0
      if (busy) schedule(run)
      return
    }
    const began = performance.now()
    do {
      job ??= [...queue.values()].at(-1)
      if (!job) break
      // A tile warmed ahead never pushes out one that a map drew.
      if (job.warm && used + TILE * TILE > budget) {
        queue.delete(job.k)
        job = null
        continue
      }
      if (job.steps.next().done) {
        finish(job)
        job = null
        ready = true
      }
    } while (remaining() > 2)
    busy = queue.size > 0 || ready
    if (busy) schedule(run)
    spent += performance.now() - began
  }
  const want = (b, i, j, repaint, warm = false) => {
    const k = key(b, i, j)
    if (repaint) waiting.add(repaint)
    if (queue.has(k)) {
      const t = queue.get(k)
      queue.delete(k)
      queue.set(k, t)
    } else queue.set(k, start(b, i, j))
    queue.get(k).warm = warm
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
      entry = tiles.get(k)
    if (entry) {
      tiles.delete(k)
      tiles.set(k, entry)
    }
    return entry
  }
  // Warm the park tiles in idle time so later fallbacks rarely wait. They leave the cache
  // like any other when it is full.
  const size = (b) => TILE * SPECS[b].metres
  for (let i = 0; i * size(1) < W; i++) for (let j = 0; j * size(1) < H; j++) want(1, i, j, null, true)

  // Calls each(i, j, x, z, put) for the band's tiles over the view, inside
  // the view's transform; put(image, sx, sy, sw, x, z, side) draws part of a
  // tile image over the world square at (x, z), `side` metres.
  const over = (c, view, b, each) => {
    const span = size(b)
    const { l, t, r, b: bottom } = bounds(view, 0)
    const range = (lo, hi, limit) => [
      Math.max(0, Math.floor(lo / span)),
      Math.min(Math.ceil(limit / span) - 1, Math.floor(hi / span)),
    ]
    const [i0, i1] = range(l, r, W),
      [j0, j1] = range(t, bottom, H)
    const { rotation, k } = view
    c.save()
    if (rotation) toWorld(c, view)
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
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) each(i, j, i * span, j * span, put, span)
    c.restore()
  }
  // Pixels a tile of a level takes, with its contour overlay.
  const weight = (b) => TILE * TILE * (contours.bands[SPECS[b].name] ? 2 : 1)
  // The view's level, or the finest coarser one whose tiles over the view fit the budget.
  const bandOf = (view) => {
    let b = 1 + Math.max(0, BANDS.indexOf(view.band))
    const { l, t, r, b: bottom } = bounds(view, 0)
    for (; b > 1; b--) {
      const span = size(b)
      const n = (lo, hi, limit) =>
        Math.min(Math.ceil(limit / span) - 1, Math.floor(hi / span)) - Math.max(0, Math.floor(lo / span)) + 1
      if (n(l, r, W) * n(t, bottom, H) * weight(b) <= budget - TILE * TILE) break
    }
    return b
  }

  function draw(c, view, repaint) {
    const b = bandOf(view)
    over(c, view, b, (i, j, x, z, put, span) => {
      let entry = hit(b, i, j)
      if (entry) {
        put(entry.image, 0, 0, TILE, x, z, span)
        return
      }
      want(b, i, j, repaint)
      // Meanwhile the next coarser cached tile, scaled. The one overview
      // tile is painted on the spot, once, if nothing else is ready.
      for (let a = b - 1; a >= -1 && !entry; a--) {
        const coarse = Math.max(a, 0),
          outer = size(coarse),
          I = Math.floor(x / outer),
          J = Math.floor(z / outer)
        if (a < 0) {
          const t = queue.get(key(0, I, J)) ?? start(0, I, J)
          for (const _ of t.steps);
          if (job === t) job = null
          entry = finish(t)
        }
        // Not marked as used, or a fallback could push out the view's own tiles.
        else entry = tiles.get(key(coarse, I, J))
        if (entry) {
          const m = SPECS[coarse].metres
          put(entry.image, (x - I * outer) / m, (z - J * outer) / m, span / m, x, z, span)
        }
      }
    })
  }
  // The contour overlays of the view's band that are ready, drawn like the
  // relief; returns their labels. Missing tiles show none until they paint.
  draw.overlay = (c, view) => {
    const b = bandOf(view),
      labels = []
    over(c, view, b, (i, j, x, z, put, span) => {
      const entry = tiles.get(key(b, i, j))
      if (!entry?.overlay) return
      put(entry.overlay, 0, 0, TILE, x, z, span)
      for (const l of entry.labels) labels.push(l)
    })
    return labels
  }
  // Drops the tiles whose contours or colours a setting changed (#300); they paint again on
  // demand. The overview and park tiles have neither contours nor units, so they stay.
  draw.refresh = () => {
    drain(1)
  }
  const drain = (keep) => {
    for (const [k, e] of tiles) if (+k[0] > keep) drop(k, e)
    for (const [k, t] of queue) if (t.b > keep) queue.delete(k)
    if (job && job.b > keep) job = null
  }
  // The band whose tiles draw() uses for a view.
  draw.band = (view) => SPECS[bandOf(view)].name
  // Gives the memory back, all but the overview tile, when a race or a flight loads (#301).
  draw.free = () => drain(0)
  // Sets the cap, in pixels, and trims to it.
  draw.limit = (pixels) => {
    budget = pixels
    trim()
  }
  // Pixels held now.
  draw.held = () => used
  // Milliseconds spent painting tiles since the last call, for the performance monitor.
  draw.spent = () => {
    const ms = spent
    spent = 0
    return ms
  }
  return draw
}

// The layer: the sheet colour beyond the survey, then the painter's tiles.
// It then sets the stroke and text defaults the layers above use.
export const relief = {
  name: 'relief',
  keys: ['height', 'forest', 'krummholz', 'rock', 'rock-steep', 'snow'],
  draw(c, view, state) {
    c.fillStyle = tokens.ramp[0].colour
    c.fillRect(0, 0, view.w, view.h)
    if (state.relief) {
      state.relief(c, view, state.repaint)
      mark(state, 'height', 'forest', 'rock', 'snow')
      if (ground.forest.krummholz.bands.includes(view.band)) mark(state, 'krummholz')
      if (ground.rock.hachure.bands.includes(view.band)) mark(state, 'rock-steep')
    }
    c.lineJoin = c.lineCap = 'round'
    c.textAlign = 'center'
  },
}
