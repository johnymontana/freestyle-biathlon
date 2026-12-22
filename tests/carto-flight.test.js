// The flight maps (#291, #292, #293): terrain awareness, maximum elevation
// figures, range rings, route legs, the chart's ruler and the minimap's view.
import test from 'node:test'
import assert from 'node:assert/strict'
import { grid } from './grid.js'
import { flightGround } from '../src/flight-ground.js'
import { planRoute } from '../src/flight-route.js'
import { flightGuide, sites } from '../src/flight-sites.js'
import { FAST } from '../src/flight-motion.js'
import { gameDefaults, readControls, writeControls } from '../src/controls.js'
import {
  heightBlock,
  heightPyramid,
  highest,
  MEF_SIZE,
  mefOrigin,
  mefSquare,
  TAWS,
  tawsCells,
  tawsClass,
} from '../src/carto/heights.js'
import {
  bearing,
  clock,
  degrees,
  flightSpan,
  flightView,
  headingUp,
  routeLegs,
  SPAN,
} from '../src/carto/flight-view.js'
import { distance as km } from '../src/carto/units.js'
import { measure, ringStep, rings } from '../src/carto/layers/flight.js'

const near = (a, b, tolerance, message) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${message ?? ''} ${a} vs ${b}`)
const MOUNT_BROWN = { x: 68326, z: 52969, top: 2610 }
// A context that accepts every call.
const ctx = () =>
  new Proxy(
    {},
    {
      get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 10 }) : () => {}),
      set: (o, k, v) => ((o[k] = v), true),
    },
  )

test('each pyramid level holds the highest base cell beneath it', () => {
  const levels = heightPyramid(grid)
  assert.equal(levels.length, 3)
  assert.equal(heightPyramid(grid), levels, 'the pyramid is built once per grid')
  const [base, mid, top] = levels
  assert.equal(mid.cell, base.cell * 4)
  assert.equal(top.cell, base.cell * 16)
  for (const [i, j] of [
    [3, 5],
    [10, 12],
    [mid.w - 1, mid.h - 1],
  ]) {
    let max = -Infinity
    for (let v = j * 4; v < Math.min(base.h, j * 4 + 4); v++)
      for (let u = i * 4; u < Math.min(base.w, i * 4 + 4); u++) max = Math.max(max, base.max[v * base.w + u])
    assert.equal(mid.max[j * mid.w + i], max)
  }
  let all = -Infinity
  for (const v of base.max) all = Math.max(all, v)
  assert.equal(Math.max(...top.max), all, 'the coarsest level keeps the park top')
})

test('terrain awareness turns ground at or above the aircraft red and the 150 m below it amber', () => {
  assert.equal(TAWS.caution, 150)
  assert.equal(tawsClass(2610, 2000), 2)
  assert.equal(tawsClass(2000, 2000), 2)
  assert.equal(tawsClass(1900, 2000), 1)
  assert.equal(tawsClass(1849, 2000), 0)
  // Mount Brown's summit under a 2000 m altitude is red in the minimap's block.
  const levels = heightPyramid(grid)
  const view = flightView({ x: MOUNT_BROWN.x, z: MOUNT_BROWN.z, heading: 0 }, { w: 180, h: 180, span: 6000 })
  const block = heightBlock(levels, view, 160)
  const cells = tawsCells(block, 2000)
  const { level, i0, j0, n } = block
  const i = Math.floor((MOUNT_BROWN.x - level.x) / level.cell) - i0,
    j = Math.floor((MOUNT_BROWN.z - level.z) / level.cell) - j0
  assert.equal(cells[j * n + i], 2)
  // And clear of it a kilometre above the top.
  assert.ok(tawsCells(block, 3700).every((c) => c === 0))
  near(
    highest(block, MOUNT_BROWN.x, MOUNT_BROWN.z, 400).height,
    MOUNT_BROWN.top,
    60,
    'highest near the summit',
  )
})

test('a maximum elevation figure is the highest ground in its square rounded up to 100 m', () => {
  const size = MEF_SIZE
  const [ox, oz] = mefOrigin(size)
  const i = Math.floor((MOUNT_BROWN.x - ox) / size),
    j = Math.floor((MOUNT_BROWN.z - oz) / size)
  const sq = mefSquare(grid, i, j, size)
  // Brute force over every cell centre of every tile.
  let top = -Infinity
  for (const t of grid)
    for (let v = 0; v < t.h; v++)
      for (let u = 0; u < t.w; u++) {
        const x = t.x + (u + 0.5) * t.step,
          z = t.z + (v + 0.5) * t.step
        if (x >= sq.x && x < sq.x + size && z >= sq.z && z < sq.z + size)
          top = Math.max(top, t.heights[v * t.w + u])
      }
  assert.equal(sq.top, top)
  assert.equal(sq.mef, Math.ceil(top / 100) * 100)
  assert.ok(sq.mef >= 2700, 'Mount Brown lifts its square to at least 2700 m')
  assert.equal(mefSquare(grid, i, j, size), sq, 'squares are memoized')
  // Squares line up with the 10 km UTM grid.
  assert.equal((sq.x + 224000) % size, 0)
})

test('range ring labels state the true radius and the scale holds in a heading-up view', () => {
  for (const span of [1500, 6000, 20000]) {
    const flight = { x: 60000, z: 50000, heading: 1.1 }
    const view = flightView(flight, { w: 180, h: 180, span, up: true, ahead: 0.1 })
    const state = { air: { flight }, out: {} }
    rings.draw(ctx(), view, state)
    assert.ok(state.out.rings.length >= 1, 'span ' + span)
    for (const r of state.out.rings) {
      near(r.radius / view.k, r.metres, r.metres * 0.02)
      assert.equal(r.label, km(r.metres))
    }
    // A kilometre on the ground measures k·1000 px whichever way it runs.
    const [a, b] = view.xy(flight.x, flight.z),
      [u, v] = view.xy(flight.x + 600, flight.z + 800)
    near(Math.hypot(u - a, v - b), view.k * 1000, view.k * 1000 * 0.02)
    // The inner ring sits within the inner third of the span, or is the smallest step.
    assert.ok(ringStep(span) <= span * 0.3 || ringStep(span) === 500)
  }
})

test('heading-up puts the nose at the top, and auto turns north-up when parked', () => {
  assert.equal(headingUp('auto', false), true)
  assert.equal(headingUp('auto', true), false)
  assert.equal(headingUp('heading', true), true)
  assert.equal(headingUp('north', false), false)
  const flight = { x: 50000, z: 50000, heading: 2.2 }
  const view = flightView(flight, { w: 180, h: 180, span: 6000, up: true })
  const [a, b] = view.xy(flight.x, flight.z)
  const [u, v] = view.xy(
    flight.x + 1000 * Math.sin(flight.heading),
    flight.z - 1000 * Math.cos(flight.heading),
  )
  near(u, a, 1e-6)
  assert.ok(v < b)
  // The span widens with speed and tightens on the approach.
  assert.equal(flightSpan(0, 1e6), SPAN.hover)
  near(flightSpan(FAST, 1e6), SPAN.cruise, 1e-6)
  assert.equal(flightSpan(FAST, 100), SPAN.approach)
  assert.ok(flightSpan(200, 1e6) > SPAN.hover && flightSpan(200, 1e6) < SPAN.cruise)
})

test('route legs add up to the planned route and the ruler agrees with the guidance', () => {
  const ground = flightGround(grid)
  const base = sites.find((s) => s.role === 'base')
  const drop = sites.find((s) => s.role === 'drop')
  const from = { x: base.x, y: ground.height(base.x, base.z), z: base.z }
  const path = planRoute(ground, from, drop).points
  let length = 0
  for (let n = 1; n < path.length; n++)
    length += Math.hypot(path[n].x - path[n - 1].x, path[n].z - path[n - 1].z)
  const legs = routeLegs(path)
  assert.ok(legs.length >= 1)
  near(
    legs.reduce((s, l) => s + l.distance, 0),
    length,
    length * 0.01,
    'legs sum',
  )
  for (const l of legs) near(l.bearing, bearing(l.from, l.to), 1e-9)
  // The chart's ruler from the aircraft to a pad reads the same as the HUD.
  const flight = { x: from.x + 3000, z: from.z - 1200 }
  const guide = flightGuide(flight, drop.courses[0])
  assert.equal(guide.site, drop)
  const m = measure(flight, guide.site)
  near(m.distance, guide.distance, 1e-6)
  near(m.bearing, guide.bearing, 1e-9)
})

test('flight map figures read as a pilot expects', () => {
  assert.equal(km(850), '850 m')
  assert.equal(km(1500), '1.5 km')
  assert.equal(km(5000), '5 km')
  assert.equal(km(12400), '12 km')
  assert.equal(degrees(Math.PI / 4), '045°')
  assert.equal(degrees(0), '000°')
  assert.equal(degrees(2 * Math.PI - 1e-9), '000°')
  assert.equal(clock(65), '1:05')
  // The minimap orientation setting keeps its three choices.
  assert.equal(gameDefaults.mapUp, 'auto')
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  for (const [saved, read] of [
    ['north', 'north'],
    ['heading', 'heading'],
    ['sideways', 'auto'],
  ]) {
    writeControls(storage, { ...gameDefaults, mapUp: saved })
    assert.equal(readControls(storage, {}).mapUp, read)
  }
})
