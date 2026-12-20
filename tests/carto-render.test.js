// The layered map renderer (#275): view transform, scale bands, label engine and presets.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { BANDS, HYSTERESIS, LEGACY, bandTracker, isWide } from '../src/carto/bands.js'
import { compose, presets, visible } from '../src/carto/compose.js'
import { placeLabels, rect } from '../src/carto/labels.js'
import { fit, makeView } from '../src/carto/view.js'
import * as style from '../src/carto/style.js'
import { recorder } from './map-calls.js'

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b)

test('the view maps metres to pixels and back, north-up and rotated', () => {
  const base = { x: 5000, z: 8000, k: 0.25, w: 400, h: 300 }
  const north = makeView(base)
  assert.deepEqual(north.xy(5000, 8000), [200, 150])
  // East is right, south is down.
  assert.deepEqual(north.xy(5100, 8000), [225, 150])
  assert.deepEqual(north.xy(5000, 8100), [200, 175])
  assert.deepEqual(north.inverse(225, 175), [5100, 8100])
  assert.equal(north.angle(1), 1)
  assert.equal(north.metresPerPixel, 4)
  assert.equal(north.band, 'course')

  // Heading east: east points up, south points right.
  const east = makeView({ ...base, rotation: Math.PI / 2 })
  const [u, v] = east.xy(5100, 8000)
  close(u, 200)
  close(v, 125)
  const [s, t] = east.xy(5000, 8100)
  close(s, 225)
  close(t, 150)
  close(east.angle(Math.PI / 2), 0)

  for (const rotation of [0, 0.3, -2.1, Math.PI, 5]) {
    const view = makeView({ ...base, rotation })
    for (const [a, b] of [
      [5000, 8000],
      [4321, 9876],
      [6200, 7100],
    ]) {
      const [p, q] = view.inverse(...view.xy(a, b))
      close(p, a, 1e-6)
      close(q, b, 1e-6)
      // Distances are kept at any rotation.
      const [x0, y0] = view.xy(5000, 8000)
      const [x1, y1] = view.xy(a, b)
      close(Math.hypot(x1 - x0, y1 - y0), Math.hypot(a - 5000, b - 8000) * 0.25, 1e-6)
    }
    // A heading equal to the rotation points straight up.
    const ahead = [5000 + 100 * Math.sin(rotation), 8000 - 100 * Math.cos(rotation)]
    const [x, y] = view.xy(...ahead)
    close(x, 200, 1e-6)
    close(y, 125, 1e-6)
  }
  const box = fit(
    {
      pts: [
        { x: 0, z: 0 },
        { x: 1000, z: 500 },
      ],
    },
    200,
    200,
  )
  assert.deepEqual(box, { x: 500, z: 250, k: 0.7 * 0.2 })
})

test('scale bands follow the style limits and hold near a limit', () => {
  assert.deepEqual(BANDS, ['park', 'district', 'valley', 'course', 'detail'])
  const track = bandTracker()
  assert.equal(track(100), 'park')
  assert.equal(track(59), 'park') // inside the margin below park's floor of 60
  assert.equal(track(60 * (1 - HYSTERESIS) - 0.01), 'district')
  assert.equal(track(65), 'district') // inside the margin above
  assert.equal(track(80), 'park')
  assert.equal(track(1), 'detail')
  assert.equal(track(1.6), 'detail')
  assert.equal(track(1.5 * (1 + HYSTERESIS) + 0.01), 'course')
  assert.equal(track(5.5), 'course')
  assert.equal(track(5), 'course')
  assert.equal(track(7.2), 'valley')
  // Without a tracker, a view's band has no memory.
  assert.equal(makeView({ x: 0, z: 0, k: 1 / 59, w: 1, h: 1 }).band, 'district')
  // Today's switches stay exact until each layer moves onto bands.
  assert.deepEqual({ ...LEGACY }, { wide: 0.043, trees: 0.4, trunks: 2, peakHeights: 0.11 })
  assert.equal(isWide({ k: 0.0429 }), true)
  assert.equal(isWide({ k: 0.043 }), false)
})

test('a layer shows only in its bands and when its condition holds', () => {
  const view = makeView({ x: 0, z: 0, k: 1, w: 10, h: 10 })
  assert.equal(view.band, 'detail')
  assert.ok(visible({ draw() {} }, view, {}))
  assert.ok(visible({ bands: ['detail'], draw() {} }, view, {}))
  assert.ok(!visible({ bands: ['park'], draw() {} }, view, {}))
  assert.ok(!visible({ when: (v, s) => s.on, draw() {} }, view, { on: false }))
  const drawn = []
  const layer = (name, bands) => ({ name, bands, draw: (c, v, s) => drawn.push([name, v.band, s.mode]) })
  const { ctx, log } = recorder()
  const out = compose(
    ctx,
    makeView({ x: 0, z: 0, k: 1 / 30, w: 100, h: 50, pixelWidth: 200, pixelHeight: 100 }),
    { track: bandTracker() },
    { layers: [layer('a'), layer('b', ['park']), layer('c', ['district'])], options: { mode: 'x' } },
  )
  assert.deepEqual(log[0], ['setTransform', 2, 0, 0, 2, 0, 0])
  assert.deepEqual(drawn, [
    ['a', 'district', 'x'],
    ['c', 'district', 'x'],
  ])
  assert.deepEqual(out, { keys: new Set() })
})

test('every surface has a preset of drawable layers', () => {
  for (const name of [
    'coursePicker',
    'courseMap',
    'skiMini',
    'flightMini',
    'flightChart',
    'card',
    'cockpit',
  ]) {
    const preset = presets[name]
    assert.ok(preset?.layers.length, name)
    assert.equal(preset.layers[0].name, 'relief', name)
    for (const layer of preset.layers) {
      assert.equal(typeof layer.draw, 'function', name + ' ' + layer.name)
      assert.ok(layer.name, name)
      for (const b of layer.bands ?? []) assert.ok(BANDS.includes(b))
    }
  }
  assert.equal(presets.flightChart.options.pinMode, 'chart')
  // Each layer module draws with tokens from the style module only.
  const files = readdirSync(new URL('../src/carto/layers/', import.meta.url))
  assert.ok(files.length >= 11)
  for (const file of files) {
    const source = readFileSync(new URL('../src/carto/layers/' + file, import.meta.url), 'utf8')
    assert.match(source, /draw\(/, file)
  }
  assert.ok(Object.isFrozen(style.legacy))
})

// Twelve pins competing for a small area, as on a phone's course picker.
function ringCandidates(dx = 0, dy = 0) {
  const out = []
  for (let i = 0; i < 12; i++) {
    const a = 150 + (i % 4) * 25 + dx,
      b = 120 + Math.floor(i / 4) * 20 + dy
    const slots = []
    for (let j = 0; j < 36; j++) {
      const angle = i * 2.4 + (j * Math.PI) / 6,
        r = 20 + Math.floor(j / 12) * 18
      slots.push([a + Math.cos(angle) * r, b + Math.sin(angle) * r])
    }
    out.push({ class: 'pin', priority: 2, anchor: [a, b], size: 11, inset: 10, keep: 14, slots, id: i })
  }
  return out
}

test('the label engine keeps marks apart, clear of excluded boxes and taken points', () => {
  const exclude = { pin: [rect(undefined, undefined, 140, 100)] }
  const taken = [[200, 140]]
  const placed = placeLabels(ringCandidates(), { width: 400, height: 300, exclude, taken })
  assert.ok(placed.length >= 10)
  for (const a of placed) {
    assert.ok(a.x >= 10 && a.x <= 390 && a.y >= 10 && a.y <= 290)
    assert.ok(!(a.x < 140 && a.y < 100), 'inside the excluded box')
    assert.ok(Math.hypot(a.x - 200, a.y - 140) >= 14)
    for (const b of placed) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 22, 'pins overlap')
  }
  // Names keep a box around every earlier mark, unless forced.
  const names = [
    { class: 'place', priority: 1, anchor: [100, 100], keep: [120, 42], id: 'a' },
    { class: 'place', priority: 1, anchor: [150, 120], keep: [120, 42], id: 'b' },
    { class: 'place', priority: 1, anchor: [160, 110], keep: [120, 42], force: true, id: 'c' },
    { class: 'place', priority: 1, anchor: [390, 100], keep: [120, 42], id: 'd' },
    { class: 'place', priority: 1, anchor: [500, 100], keep: [120, 42], id: 'off the map' },
  ]
  assert.deepEqual(
    placeLabels(names, { width: 400, height: 300 }).map((p) => p.id),
    ['a', 'c', 'd'],
  )
})

test('the label engine places higher priority first, then in the order given', () => {
  const spot = (id, priority) => ({ class: 'place', priority, anchor: [50, 50], keep: [10, 10], id })
  const one = (list) => placeLabels(list, { width: 100, height: 100 }).map((p) => p.id)
  assert.deepEqual(one([spot('low', 1), spot('high', 3), spot('mid', 2)]), ['high'])
  assert.deepEqual(one([spot('first', 1), spot('second', 1)]), ['first'])
  // A pin with higher priority takes the contested slot; the other moves on.
  const pin = (id, priority) => ({
    class: 'pin',
    priority,
    anchor: [50, 50],
    size: 10,
    slots: [
      [50, 30],
      [50, 70],
    ],
    id,
  })
  const placed = placeLabels([pin('b', 1), pin('a', 2)], { width: 100, height: 100 })
  assert.deepEqual(
    placed.map((p) => [p.id, p.y]),
    [
      ['a', 30],
      ['b', 70],
    ],
  )
})

test('labels are stable under a pan of a few pixels', () => {
  const options = { width: 400, height: 300 }
  const before = placeLabels(ringCandidates(), options)
  for (const [dx, dy] of [
    [3, 0],
    [-2, 4],
    [5, -5],
  ]) {
    const after = placeLabels(ringCandidates(dx, dy), options)
    assert.deepEqual(
      after.map((p) => p.id),
      before.map((p) => p.id),
    )
    for (const [i, p] of after.entries()) {
      close(p.x - before[i].x, dx, 1e-9)
      close(p.y - before[i].y, dy, 1e-9)
    }
  }
})
