// The track-up ski minimap (#290): how fast it turns, where the skier sits,
// what the compact map keeps, the setting, and that a replay frame draws the
// same map however the playhead reached it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { lines, makeCourse } from '../src/geo.js'
import {
  courseMarks,
  headingTable,
  nextMarks,
  skiMiniView,
  trackBearing,
  TURN,
} from '../src/carto/minimap.js'
import { skiMini } from '../src/carto/style.js'
import { presets } from '../src/carto/compose.js'
import { readControls } from '../src/controls.js'
import { fakeDom, stubRelief } from './map-calls.js'
import { parkView } from './park.js'
import { grid } from './grid.js'

const courses = lines.map(({ id }) => makeCourse(grid, id))
const byRun = (run) => courses.find((c) => c.run === run)

test('the map never turns faster than 30 degrees a second at the top speed, on any course', () => {
  const limit = (skiMini.turnRate * Math.PI) / 180 / skiMini.topSpeed
  assert.ok(Math.abs(TURN - limit) < 1e-12)
  for (const course of courses) {
    const table = headingTable(course)
    let fastest = 0
    for (let i = 1; i < table.length; i++) fastest = Math.max(fastest, Math.abs(table[i] - table[i - 1]) / 2)
    const degreesPerSecond = (fastest * skiMini.topSpeed * 180) / Math.PI
    assert.ok(degreesPerSecond <= skiMini.turnRate + 1e-6, course.id + ' turns ' + degreesPerSecond)
    // Sampled between points too.
    for (let d = 0; d + 1 < course.length; d += 7.3)
      assert.ok(Math.abs(trackBearing(course, d + 1) - trackBearing(course, d)) <= TURN + 1e-9, course.id)
  }
})

test('the heading follows the course, not the skier, and stays near the line direction', () => {
  for (const course of [byRun(1), byRun(13)]) {
    for (let d = 300; d < course.length - 300; d += 97) {
      const p = course.at(d)
      const line = Math.atan2(p.dx, -p.dz)
      let diff = trackBearing(course, d) - line
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      // Smoothing lags a bend a little; it never points across the course.
      assert.ok(Math.abs(diff) < Math.PI / 3, course.id + ' at ' + d)
    }
  }
})

test('track-up puts the skier a quarter up from the bottom with the course ahead above', () => {
  const course = byRun(13)
  const w = 160,
    h = w * skiMini.aspect
  for (const [d, lateral] of [
    [400, 0],
    [900, 12],
  ]) {
    const view = skiMiniView({ course, distance: d, lateral, w, h })
    const p = course.at(d)
    const [u, v] = view.xy(p.x - p.dz * lateral, p.z + p.dx * lateral)
    assert.ok(
      Math.abs(u - w / 2) < 1e-6 &&
        Math.abs(v - (h * skiMini.ahead) / (skiMini.behind + skiMini.ahead)) < 1e-6,
    )
    // 100 m further on is above the skier.
    const q = course.at(d + 100)
    assert.ok(view.xy(q.x, q.z)[1] < v - 0.6 * 100 * view.k)
    assert.ok(Math.abs(view.k - h / (skiMini.behind + skiMini.ahead)) < 1e-12)
  }
  // North-up fits the whole course without turning.
  assert.equal(skiMiniView({ course, distance: 400, w, h, north: true }).rotation, 0)
})

test('features come in course order, and the compact map keeps the next two on the main line', () => {
  for (const course of courses) {
    const marks = courseMarks(course)
    assert.equal(marks.at(-1).kind, 'finish')
    for (let i = 1; i < marks.length; i++) assert.ok(marks[i].d >= marks[i - 1].d)
    assert.equal(marks.filter((m) => m.kind === 'range').length, course.ranges.length)
    assert.equal(marks.filter((m) => m.kind === 'fork').length, course.glades.length)
    const next = nextMarks(course, course.length * 0.4)
    assert.equal(next.length, 2)
    assert.ok(next.every((m) => m.d > course.length * 0.4 && !m.fork))
  }
  assert.deepEqual(nextMarks(byRun(1), byRun(1).length), [])
})

test('the minimap setting is saved with the other settings and defaults to track-up', () => {
  const store = (value) => ({ getItem: () => JSON.stringify({ version: 2, minimap: value }) })
  assert.equal(readControls(null, {}).minimap, 'track')
  for (const value of ['track', 'north', 'off']) assert.equal(readControls(store(value), {}).minimap, value)
  assert.equal(readControls(store('sideways'), {}).minimap, 'track')
})

test('a replay frame draws the same minimap whichever way the playhead came', async () => {
  const { Atlas } = await import('../src/atlas.js')
  const dom = fakeDom(180, 225)
  dom.install()
  try {
    const atlas = new Atlas(courses, parkView, stubRelief, { detail: {} })
    const course = byRun(13)
    const canvas = dom.$('mini')
    const frame = (d) => ({
      d,
      x: 1.5,
      line: null,
      rivals: [{ d: d + 30, lateral: -2 }, { d: d - 20, lateral: 3 }, null],
    })
    const draw = (d) => {
      const log = dom.reset('mini')
      atlas.followReplay(canvas, course, frame(d), ['#ff5533', '#33aaff'])
      return JSON.stringify(log)
    }
    const a = draw(800)
    const b = draw(300)
    const c = draw(800)
    assert.equal(a, c)
    assert.notEqual(a, b)
    // The state is only read.
    const state = frame(800)
    const copy = JSON.stringify(state)
    atlas.followReplay(canvas, course, state)
    assert.equal(JSON.stringify(state), copy)
    // Off hides the map and draws nothing.
    atlas.miniMode = 'off'
    const log = dom.reset('mini')
    atlas.followReplay(canvas, course, state)
    assert.equal(log.length, 0)
    assert.equal(canvas.hidden, true)
  } finally {
    dom.remove()
  }
})

test('the compact map draws no relief and only the line, two features, the skier and north', async () => {
  assert.deepEqual(
    presets.skiCompact.layers.map((l) => l.name),
    ['relief', 'mini course', 'mini features', 'mini skier', 'north'],
  )
  const { Atlas } = await import('../src/atlas.js')
  const dom = fakeDom(96, 120)
  dom.install()
  try {
    let tiles = 0
    const atlas = new Atlas(courses, parkView, (...args) => (tiles++, stubRelief(...args)), { detail: {} })
    const course = byRun(1)
    // The constructor drew the course card; count from here.
    tiles = 0
    const log = dom.reset('mini')
    atlas.follow(course, course.length * 0.3, 0, 0.2, [{ d: 10, lateral: 0, colour: '#ff5533' }])
    assert.equal(tiles, 0)
    assert.ok(log.length > 0)
  } finally {
    dom.remove()
  }
})
