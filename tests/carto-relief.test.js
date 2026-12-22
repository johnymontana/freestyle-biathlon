// The winter relief layer (#277): shading, the inset seam and the tile cache.
import test from 'node:test'
import assert from 'node:assert/strict'
import { TILE, paint, reliefPainter, shade } from '../src/carto/layers/relief.js'
import { isolines } from '../src/carto/layers/contours.js'
import { makeView } from '../src/carto/view.js'
import * as style from '../src/carto/style.js'
import { grid } from './grid.js'
import { assertBudget } from '../scripts/relate/engine.mjs'

const luma = (data, u, v) => {
  const o = (v * TILE + u) * 4
  return 0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]
}
const run = (steps) => {
  for (const _ of steps);
}

// A 40 m base whose heights come from f(x, z), all open ground.
function synthetic(f, size = 96) {
  const heights = new Int16Array(size * size)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) heights[j * size + i] = f(i * 40 + 20, j * 40 + 20)
  return [{ x: 0, z: 0, w: size, h: size, step: 40, heights, land: new Uint8Array(size * size) }]
}

test('the north-west face of a ridge is lit and the south-east face is in shadow', () => {
  // Flat ground sits at 0.5; slopes facing the north-west light are lighter.
  assert.equal(shade(0, 0), 0.5)
  assert.ok(shade(0.5, 0.5) > 0.7)
  assert.ok(shade(-0.5, -0.5) < 0.3)
  // Side lights keep both flanks of a ridge running north-west apart.
  assert.notEqual(shade(0.5, -0.5), shade(-0.5, 0.5))

  // A ridge running from north-east to south-west across a painted tile.
  const ridge = synthetic((x, z) => 2000 - (0.6 * Math.abs(x + z - 2560)) / Math.SQRT2)
  const data = new Uint8ClampedArray(TILE * TILE * 4)
  run(paint(ridge, style.relief.bands.course, 0, 0, data))
  // The crest runs where u + v = 512; sample a line on each face.
  let nw = 0,
    se = 0
  for (let k = 0; k < 200; k += 5) {
    nw += luma(data, 150 + k / 2, 150 - k / 2)
    se += luma(data, 362 + k / 2, 362 - k / 2)
  }
  assert.ok(nw > se + 20 * 40, 'north-west ' + nw / 40 + ' vs south-east ' + se / 40)
})

test('summit shadows are stronger and bluer than valley shadows of equal slope', () => {
  const away = (h, light) => {
    const a = style.reliefRGB(h, light),
      b = style.rgb(style.tint(h))
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  }
  const light = shade(-0.4, -0.4)
  assert.ok(away(2800, light) > away(1000, light) * 1.3)
  const [r, , b] = style.reliefRGB(2800, light)
  const [r0, , b0] = style.reliefRGB(1000, light)
  assert.ok(b - r > b0 - r0, 'high shadows are bluer')
  // Flat ground keeps its height tint so lettering reads on it.
  assert.equal(style.reliefTone(1500, 0.5), style.tint(1500))
})

test('shading runs on across the edge of a 10 m inset without a step', () => {
  // Paint the course tile that holds the west edge of the first inset and
  // compare the two pixel columns either side of it with columns elsewhere.
  const inset = grid[0]
  const span = TILE * style.relief.bands.course.metres
  const i = Math.floor(inset.x / span),
    j = Math.floor((inset.z + 2000) / span)
  const edge = Math.round((inset.x - i * span) / style.relief.bands.course.metres)
  assert.ok(edge > 20 && edge < TILE - 20)
  // Open ground everywhere, so the raster cover's 40 m cell edges (interim,
  // #279) do not count as shading steps.
  const open = grid.map((t) => ({ ...t, land: new Uint8Array(t.land.length) }))
  const data = new Uint8ClampedArray(TILE * TILE * 4)
  run(paint(open, style.relief.bands.course, i, j, data))
  const step = (u) => {
    let sum = 0
    for (let v = 0; v < TILE; v++) sum += Math.abs(luma(data, u, v) - luma(data, u - 1, v))
    return sum / TILE
  }
  const across = step(edge)
  const elsewhere = [-90, -60, -30, -8, 8, 30, 60, 90].map((d) => step(edge + d))
  const typical = elsewhere.reduce((a, b) => a + b) / elsewhere.length
  assert.ok(across < typical * 1.5 + 1, 'edge step ' + across.toFixed(2) + ' vs ' + typical.toFixed(2))
})

function harness(budgetTiles = 2) {
  const made = []
  const jobs = []
  const canvas = (w, h) => {
    const c = {
      w,
      h,
      getContext: () => ({
        createImageData: (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }),
        putImageData() {},
      }),
    }
    made.push(c)
    return c
  }
  const painter = reliefPainter(grid, {
    canvas,
    schedule: (f) => jobs.push(f),
    budget: budgetTiles * TILE * TILE,
  })
  const calls = []
  const ctx = new Proxy(
    {},
    {
      get:
        (_, key) =>
        (...args) =>
          calls.push([key, ...args]),
    },
  )
  // Run the idle queue until it is empty.
  const idle = () => {
    while (jobs.length) jobs.shift()(() => 50)
  }
  return { painter, made, jobs, calls, ctx, idle }
}

const courseView = (x, z) => makeView({ x, z, k: 1 / 4, w: 120, h: 100 })

test('the tile cache paints missing tiles when idle and serves hits without painting', () => {
  const h = harness(40)
  // The park tiles are queued for idle time, none painted yet.
  assert.equal(h.made.length, 0)
  assert.equal(h.jobs.length, 1)
  let repaints = 0
  const view = courseView(70000, 45000)
  assert.equal(view.band, 'course')
  h.painter(h.ctx, view, () => repaints++)
  // A cold first frame paints only the overview tile it falls back to, and
  // a cold frame elsewhere paints nothing on the spot.
  assert.equal(h.made.length, 1)
  assert.ok(h.calls.some(([k]) => k === 'drawImage'))
  h.painter(h.ctx, courseView(20000, 80000), () => repaints++)
  h.painter(h.ctx, makeView({ x: 60000, z: 56000, k: 1 / 150, w: 600, h: 600 }))
  assert.equal(h.made.length, 1)
  h.idle()
  assert.ok(repaints >= 1)

  // Later frames on cached tiles create, schedule and paint nothing.
  const before = h.made.length
  h.calls.length = 0
  h.painter(h.ctx, view, () => repaints++)
  h.painter(h.ctx, view)
  assert.equal(h.made.length, before)
  assert.equal(h.jobs.length, 0)
  assert.equal(h.calls.filter(([k]) => k === 'drawImage').length, 2)
})

test('the tile cache evicts the least recently used tile over its pixel budget', () => {
  // A course tile is two canvases, the relief and its contour overlay, and
  // counts twice against the budget. The overview tile takes one more.
  const h = harness(6)
  h.idle()
  h.painter(h.ctx, courseView(20000, 80000))
  h.idle()
  h.painter.free()
  assert.equal(h.painter.held(), TILE * TILE)
  const span = TILE * style.relief.bands.course.metres
  const at = (i) => courseView((30 + i) * span + span / 2, 20 * span + span / 2)
  const draw = (i) => {
    const n = h.made.length
    h.painter(h.ctx, at(i))
    h.idle()
    return (h.made.length - n) / 2
  }
  assert.equal(draw(0), 1)
  assert.equal(draw(1), 1)
  assert.equal(draw(0), 0) // a hit, and now the most recent
  assert.equal(draw(2), 1) // evicts tile 1
  assert.equal(draw(0), 0)
  assert.equal(draw(1), 1) // painted again
  // Never over it, and an evicted canvas gives its pixels back.
  assert.ok(h.painter.held() <= 6 * TILE * TILE)
  assert.ok(h.made.some((c) => c.width === 0))
})

test('a relief tile takes under 60 ms to paint and a cached frame under 2 ms', () => {
  const data = new Uint8ClampedArray(TILE * TILE * 4)
  for (const band of ['park', 'course'])
    assertBudget(band + ' tile', () => run(paint(grid, style.relief.bands[band], 26, 17, data)), 60, {
      samples: 3,
      warmup: 1,
    })
  // A course map frame on cached tiles only draws images (#301: pans under 16 ms).
  const h = harness(40)
  const view = makeView({ x: 70000, z: 45000, k: 1 / 5, w: 760, h: 640 })
  h.painter(h.ctx, view)
  h.idle()
  assertBudget('cached frame', () => h.painter(h.ctx, view), 2, { samples: 50, warmup: 5 })
  assert.equal(h.jobs.length, 0)
})

// Ground (#278, #279): contours, forest and rock baked into the tiles.

// A 40 m base whose heights and classes come from f(x, z) and cls(i, j).
function ground(f, cls = () => 0, size = 96) {
  const t = synthetic(f, size)[0]
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) t.land[j * size + i] = cls(i, j)
  return [t]
}
// Paints a tile with its contour overlay; returns both buffers and the labels.
function paintGround(g, band, i = 0, j = 0, options = {}) {
  const data = new Uint8ClampedArray(TILE * TILE * 4),
    overlay = new Uint8ClampedArray(TILE * TILE * 4)
  const steps = paint(g, style.relief.bands[band], i, j, data, null, { overlay, ...options })
  let r
  while (!(r = steps.next()).done);
  return { data, overlay, labels: r.value }
}
const alpha = (overlay, u, v) => overlay[(v * TILE + u) * 4 + 3] / 255

test('contour intervals and weights follow the bands, index lines 1.6 times the minor weight', () => {
  const { bands } = style.contours
  assert.equal(bands.park, null)
  assert.deepEqual([bands.district.minor, bands.district.index], [0, 100])
  assert.deepEqual([bands.valley.minor, bands.valley.index], [50, 250])
  assert.deepEqual([bands.course.minor, bands.course.index], [20, 100])
  assert.deepEqual([bands.detail.minor, bands.detail.index, bands.detail.helper], [20, 100, 10])
  for (const band of ['valley', 'course', 'detail']) {
    const w = style.weights[band].contour
    assert.ok(Math.abs(w.index / w.minor - 1.6) < 0.01, band)
  }
  // No contours at the park band, so its tiles make no overlay.
  const { overlay } = paintGround(
    ground((x, z) => 1000 + z * 0.3),
    'park',
  )
  assert.ok(overlay.every((v, k) => k % 4 !== 3 || v === 0))
})

test('marching squares close every ring of a cone and find each level once', () => {
  const n = 120
  const heights = new Float32Array(n * n)
  for (let b = 0; b < n; b++)
    for (let a = 0; a < n; a++) heights[b * n + a] = 2000 - 8 * Math.hypot(a - 60.3, b - 59.7)
  const lines = isolines(heights, n, n, 50)
  // From 2000 down to the lowest ring that stays inside the grid (radius 59).
  const levels = [...lines.keys()].filter((l) => (2000 - l) / 8 < 59)
  assert.equal(levels.length, Math.floor((8 * 59) / 50))
  for (const level of levels) {
    const rings = lines.get(level)
    assert.equal(rings.length, 1, 'one ring at ' + level)
    assert.ok(rings[0].closed, 'closed at ' + level)
    const r = (2000 - level) / 8
    for (const [a, b] of rings[0].points) assert.ok(Math.abs(Math.hypot(a - 60.3, b - 59.7) - r) < 0.1)
  }
})

test('a contour keeps its width on a 10 degree and a 50 degree slope', () => {
  // Planes rising to the south; index lines (100 m) cross every column. The
  // width is the run of pixels at half the line's peak or more.
  const m = style.relief.bands.course.metres
  const width = (degrees) => {
    const rise = Math.tan((degrees * Math.PI) / 180)
    const { overlay } = paintGround(
      ground(
        (x, z) => 1000 + z * rise,
        () => 0,
        192,
      ),
      'course',
      1,
      1,
    )
    const widths = []
    for (let u = 40; u < TILE - 40; u += 23)
      for (let level = 1100; level < 8000; level += 100) {
        // Pixel v's centre lies (TILE + v + 0.5) * m south of the origin.
        const v = Math.round((level - 1000) / rise / m - TILE - 0.5)
        if (v < 4 || v > TILE - 5) continue
        const a = [-1, 0, 1].map((d) => alpha(overlay, u, v + d))
        const peak = Math.max(...a)
        if (peak > 0.3) widths.push(a.filter((x) => x >= peak / 2).length)
      }
    assert.ok(widths.length > 20, degrees + '°: ' + widths.length + ' crossings')
    return widths.reduce((x, y) => x + y) / widths.length
  }
  const gentle = width(10),
    steep = width(50)
  assert.ok(Math.abs(gentle - steep) < 0.25, gentle.toFixed(2) + ' vs ' + steep.toFixed(2))
})

test('contours are blue on ice and perennial snow and brown-grey elsewhere', () => {
  // A cone, with the ice class on its eastern half.
  const g = ground(
    (x, z) => 3000 - 0.4 * Math.hypot(x - 3840, z - 3840),
    (i) => (i >= 96 ? 4 : 0),
    192,
  )
  const { overlay } = paintGround(g, 'course', 1, 1)
  const ice = style.rgb(style.contour.ice),
    brown = style.rgb(style.contour.ground)
  let blue = 0,
    other = 0
  for (let v = 0; v < TILE; v += 3)
    for (let u = 0; u < TILE; u += 3) {
      const o = (v * TILE + u) * 4
      if (overlay[o + 3] === 0) continue
      const x = (TILE + u + 0.5) * style.relief.bands.course.metres
      if (Math.abs(x - 3840) < 60) continue
      const ink = [overlay[o], overlay[o + 1], overlay[o + 2]]
      const want = x > 3840 ? ice : brown
      assert.deepEqual(ink, want, 'at ' + u + ', ' + v)
      if (x > 3840) blue++
      else other++
    }
  assert.ok(blue > 50 && other > 50)
})

test('index contours carry upright heights, top uphill, with the line broken under them', () => {
  const rise = Math.tan((14 * Math.PI) / 180)
  const { overlay, labels } = paintGround(
    ground(
      (x, z) => 3000 - z * rise,
      () => 0,
      192,
    ),
    'course',
    1,
    1,
  )
  assert.ok(labels.length >= 4, labels.length + ' labels')
  const m = style.relief.bands.course.metres
  for (const l of labels) {
    assert.equal(Number(l.t) % 100, 0)
    // The number's height is the contour's: 3000 - z * rise.
    assert.ok(Math.abs(3000 - l.z * rise - Number(l.t)) < 2, l.t + ' at ' + l.z)
    // Uphill is north here, so the text stands upright.
    assert.ok(Math.abs(Math.sin(l.a)) < 1e-6 && Math.cos(l.a) > 0, 'angle ' + l.a)
    const u = Math.floor(l.x / m - TILE),
      v = Math.floor(l.z / m - TILE)
    assert.equal(alpha(overlay, u, v), 0, 'gap under ' + l.t)
  }
  // Any 300 px square holds a labelled index line.
  for (const [u0, v0] of [
    [0, 0],
    [212, 0],
    [0, 212],
    [212, 212],
    [106, 106],
  ]) {
    const inside = labels.filter((l) => {
      const u = l.x / m - TILE,
        v = l.z / m - TILE
      return u >= u0 && u < u0 + 300 && v >= v0 && v < v0 + 300
    })
    assert.ok(inside.length > 0, 'no label in the square at ' + u0 + ', ' + v0)
  }
})

test('the forest edge is smooth, not a staircase of cover cells', () => {
  // A diagonal staircase of 40 m forest cells on flat ground.
  const g = ground(
    () => 1200,
    (i, j) => (i > j + 4 ? 1 : 0),
  )
  const { data } = paintGround(g, 'course', 0, 0)
  const open = style.reliefRGB(1200, 0.5)[0]
  const wooded = open * (style.rgb(style.forest.multiply)[0] / 255)
  const edges = []
  for (let v = 60; v < 400; v++) {
    let u = 0
    while (u < TILE - 1 && data[(v * TILE + u) * 4] > (open + wooded) / 2) u++
    edges.push(u)
  }
  // A staircase of 8 px cells jumps 8 px every 8 rows; the soft edge moves
  // a pixel or two a row and never stands still for a whole cell.
  let run = 1,
    longest = 1,
    jump = 0
  for (let k = 1; k < edges.length; k++) {
    jump = Math.max(jump, Math.abs(edges[k] - edges[k - 1]))
    run = edges[k] === edges[k - 1] ? run + 1 : 1
    longest = Math.max(longest, run)
  }
  assert.ok(jump <= 2, 'edge jumps ' + jump + ' px')
  assert.ok(longest <= 4, 'edge stands still for ' + longest + ' rows')
})

test('neighbouring tiles join without a seam in relief, rock, forest or contours', () => {
  // Two course tiles side by side across the Garden Wall and the forest below it.
  const s = style.relief.bands.course,
    span = TILE * s.metres
  const i = Math.floor(74100 / span),
    j = Math.floor(44000 / span)
  const a = paintGround(grid, 'course', i, j),
    b = paintGround(grid, 'course', i + 1, j)
  const px = (t, u, v) => luma(t.data, u, v)
  let across = 0,
    within = 0
  for (let v = 0; v < TILE; v++) {
    across += Math.abs(px(a, TILE - 1, v) - px(b, 0, v))
    within += Math.abs(px(a, TILE - 2, v) - px(a, TILE - 1, v)) + Math.abs(px(b, 0, v) - px(b, 1, v))
  }
  assert.ok(across < (within / 2) * 1.5 + TILE, 'seam ' + across / TILE + ' vs ' + within / 2 / TILE)
  // Contours that cross the edge run on over it.
  let lines = 0,
    joined = 0
  for (let v = 2; v < TILE - 2; v++)
    if (alpha(b.overlay, 0, v) > 0.3 && alpha(b.overlay, 1, v) > 0.3 && alpha(b.overlay, 2, v) > 0.3) {
      lines++
      if ([-1, 0, 1].some((d) => alpha(a.overlay, TILE - 1, v + d) > 0.15)) joined++
    }
  assert.ok(lines > 5 && joined >= lines * 0.9, joined + ' of ' + lines + ' lines join')
})
