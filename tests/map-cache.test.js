// Map performance (#301): the tile cache's memory, the length of its idle work, and the time a
// course map takes to first paint and to pan.
import { calibrationUnit } from '../scripts/calibration.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TILE,
  TILE_BUDGET,
  divideSide,
  paint,
  reliefPainter,
  vectorMask,
} from '../src/carto/layers/relief.js'
import { profiles } from '../src/graphics.js'
import { relief as tokens } from '../src/carto/style.js'
import { compose, drawTime, presets } from '../src/carto/compose.js'
import { makeView } from '../src/carto/view.js'
import { makeCourse } from '../src/geo.js'
import { assertBudget } from '../scripts/relate/engine.mjs'
import { parkView } from './park.js'
import { grid } from './grid.js'

const { park } = parkView
const course = makeCourse(grid, 'rising-wolf')
const PIXELS = TILE * TILE

// A context that takes any call.
const blank = () =>
  new Proxy(
    {
      measureText: () => ({ width: 0 }),
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    },
    { get: (o, k) => o[k] ?? (() => {}), set: () => true },
  )
function harness(budget) {
  const jobs = [],
    canvases = []
  const canvas = (width, height) => {
    const c = { width, height, getContext: blank }
    canvases.push(c)
    return c
  }
  const relief = reliefPainter(grid, { canvas, schedule: (f) => jobs.push(f), budget, park })
  const idle = (limit = Infinity) => {
    let n = 0
    while (jobs.length && n++ < limit) jobs.shift()(() => 50)
    return n
  }
  const bytes = () => canvases.reduce((sum, c) => sum + c.width * c.height * 4, 0)
  return { relief, idle, bytes, ctx: blank(), jobs }
}
const at = (w, h, metres) => {
  const p = course.at(course.length / 2)
  return makeView({ x: p.x, z: p.z, k: 1 / metres, w, h })
}

test('the map keeps under 16 MB on the lowest profile and 48 MB on Ultra', () => {
  assert.equal(TILE_BUDGET.length, profiles.length)
  for (const [budget, most, w, h] of [
    [TILE_BUDGET[0], 16e6, 390, 310],
    [TILE_BUDGET[0], 16e6, 805, 718],
    [TILE_BUDGET[2], 48e6, 805, 718],
  ]) {
    const m = harness(budget)
    let peak = 0
    // Zooming in from the park, panning at each stop, tile by tile.
    for (const metres of [150, 45, 19, 8, 5, 3, 1.4, 0.6])
      for (const dx of [0, 300, 600]) {
        const v = at(w, h, metres)
        const view = makeView({ x: v.x + dx * metres, z: v.z, k: v.k, w, h })
        m.relief(m.ctx, view)
        while (m.jobs.length) {
          m.jobs.shift()(() => 0)
          peak = Math.max(peak, m.bytes())
        }
      }
    assert.ok(peak < most, (peak / 1e6).toFixed(1) + ' MB of ' + most / 1e6)
    assert.ok(m.relief.held() <= budget)
    m.relief.free()
    assert.equal(m.relief.held(), PIXELS, 'a race leaves the overview tile only')
    assert.ok(m.bytes() <= 4 * PIXELS)
  }
})

test('a view settles: its own tiles never evict each other', () => {
  for (const budget of TILE_BUDGET)
    for (const [w, h] of [
      [390, 310],
      [805, 718],
      [1400, 1000],
    ])
      for (const metres of [59, 19.9, 5.9, 1.49]) {
        const m = harness(budget)
        const view = at(w, h, metres)
        let repaints = 0
        const draw = () => {
          repaints++
          m.relief(m.ctx, view, draw)
        }
        draw()
        m.idle(2000)
        assert.equal(m.jobs.length, 0, w + ' at ' + metres + ' m still paints after ' + repaints)
        const again = repaints
        draw()
        assert.equal(m.jobs.length, 0, budget / PIXELS + ' tiles: ' + w + ' at ' + metres + ' m')
        assert.equal(repaints, again + 1)
      }
  // On the lowest profile a wide view takes the coarser band, and says so.
  const low = harness(TILE_BUDGET[0]).relief,
    high = harness(TILE_BUDGET[2]).relief
  assert.equal(high.band(at(805, 718, 19)), 'valley')
  assert.equal(low.band(at(805, 718, 19)), 'district')
  assert.equal(low.band(at(390, 310, 3)), 'course')
})

// The limit is a share of the calibration unit (scripts/calibration.mjs), measured in this process,
// so a slow or instrumented run scales the limit with the work.
// 'takes under' in the name keeps it out of the coverage run, like the other timing tests.
test('each step of painting a tile takes under an eighth of the calibration unit', () => {
  const unit = calibrationUnit()
  const mask = vectorMask(park),
    west = divideSide(park)
  const p = course.at(600)
  for (const [name, spec] of Object.entries(tokens.bands)) {
    const span = TILE * spec.metres
    const steps = () => {
      const data = new Uint8ClampedArray(PIXELS * 4),
        overlay = new Uint8ClampedArray(PIXELS * 4)
      const it = paint(grid, spec, Math.floor(p.x / span), Math.floor(p.z / span), data, mask, {
        overlay,
        park,
        west,
      })
      const times = []
      for (let done = false; !done;) {
        const t = performance.now()
        done = it.next().done
        times.push(performance.now() - t)
      }
      return times
    }
    steps()
    // Each step's fastest of four runs, so a collection in one run does not count.
    const runs = [steps(), steps(), steps(), steps()]
    const worst = Math.max(...runs[0].map((_, i) => Math.min(...runs.map((r) => r[i]))))
    const share = worst / unit
    assert.ok(share < 1 / 8, name + ' step ' + worst.toFixed(1) + ' ms, unit ' + unit.toFixed(1) + ' ms')
    console.log('# ' + name + ' step ' + worst.toFixed(1) + ' ms of unit ' + unit.toFixed(1))
  }
})

const state = (relief) => ({
  relief,
  park,
  boundary: parkView.boundary,
  courses: [course],
  line: course,
  active: course.id,
  names: null,
  grid,
  layers: { trails: true, names: true },
})
test('the course map first paints and pans on time', () => {
  const m = harness(TILE_BUDGET[1])
  const view = at(805, 718, 3)
  // First paint on the coarse tiles; the band's own follow in idle time.
  m.relief(m.ctx, view)
  assertBudget('first paint', () => compose(m.ctx, view, state(m.relief), presets.courseMap), 40, {
    samples: 10,
    warmup: 2,
  })
  m.idle()
  drawTime()
  let i = 0
  assertBudget(
    'pan',
    () => {
      const v = makeView({ x: view.x + (i++ % 20) * 9, z: view.z, k: view.k, w: view.w, h: view.h })
      compose(m.ctx, v, state(m.relief), presets.courseMap)
    },
    16,
    { samples: 40, warmup: 5 },
  )
  assert.ok(drawTime() > 0, 'the monitor hears of the drawing')
  assert.equal(drawTime(), 0)
  assert.ok(m.relief.spent() > 0 && m.relief.spent() === 0)
})
