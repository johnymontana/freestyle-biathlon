// The winter relief layer (#277): shading, the inset seam and the tile cache.
import test from 'node:test'
import assert from 'node:assert/strict'
import { TILE, paint, reliefPainter, shade } from '../src/carto/layers/relief.js'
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
  const h = harness(2)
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
  const h = harness(2)
  h.idle()
  const span = TILE * style.relief.bands.course.metres
  const at = (i) => courseView((30 + i) * span + span / 2, 20 * span + span / 2)
  const draw = (i) => {
    const n = h.made.length
    h.painter(h.ctx, at(i))
    h.idle()
    return h.made.length - n
  }
  assert.equal(draw(0), 1)
  assert.equal(draw(1), 1)
  assert.equal(draw(0), 0) // a hit, and now the most recent
  assert.equal(draw(2), 1) // evicts tile 1
  assert.equal(draw(0), 0)
  assert.equal(draw(1), 1) // painted again
  // Park tiles stay as every band's fallback.
  const park = makeView({ x: 60000, z: 56000, k: 1 / 150, w: 600, h: 600 })
  const n = h.made.length
  h.painter(h.ctx, park)
  assert.equal(h.made.length, n)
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
