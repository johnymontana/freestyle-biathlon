// Map lettering (#285): names from the gazetteer by class and rank, letters
// along a path, and a label engine that keeps every name apart at every band.
import test from 'node:test'
import assert from 'node:assert/strict'
import { park } from './park.js'
import { grid } from './grid.js'
import { lines, makeCourse, W, H } from '../src/geo.js'
import { layout } from '../src/carto/layout.js'
import { BAND_RANK, gazetteerNames, lakeAxis } from '../src/carto/names.js'
import { bands, ice, labels, water } from '../src/carto/style.js'
import { along, pathLength, smooth } from '../src/carto/text.js'
import { fit, makeView } from '../src/carto/view.js'

const courses = lines.map(({ id }) => makeCourse(grid, id))
const names = gazetteerNames(park.gazetteer)
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b)

// A text-measure stub: Barlow averages a little over half its size per letter.
function measure() {
  const c = { font: '12px Barlow' }
  c.measureText = (t) => ({ width: String(t).length * 0.55 * Number(/([\d.]+)px/.exec(c.font)[1]) })
  return c
}

const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t
const scales = { park: 150, district: 35, valley: 10, course: 3, detail: 1 }

function map(line, band, w, h, dx = 0, dy = 0) {
  const centre = band === 'park' ? { x: W / 2, z: H / 2 } : fit(line, w, h)
  const k = band === 'park' ? Math.min(w / W, h / H) : 1 / scales[band]
  const view = makeView({ x: centre.x + dx / k, z: centre.z + dy / k, k, w, h })
  const state = { courses, line, active: line.id, names, pinMode: 'course', exclude: {} }
  return { view, out: layout(view, state, measure()) }
}

test('letters follow a path, centred, reading left to right', () => {
  const straight = along(
    [
      [0, 10],
      [100, 10],
    ],
    [10, 10, 10],
  )
  assert.deepEqual(
    straight.map((p) => [p.x, p.y, p.a]),
    [
      [40, 10, 0],
      [50, 10, 0],
      [60, 10, 0],
    ],
  )
  // A path drawn right to left is turned round.
  const back = along(
    [
      [100, 10],
      [0, 10],
    ],
    [10, 10],
  )
  assert.ok(back[0].x < back[1].x && back.every((p) => p.a === 0))
  assert.equal(
    along(
      [
        [0, 0],
        [10, 0],
      ],
      [8, 8],
    ),
    null,
  )
  // On an arc every letter sits on the circle, turned to its tangent.
  const arc = Array.from({ length: 61 }, (_, i) => {
    const a = Math.PI + (i * Math.PI) / 60
    return [100 * Math.cos(a), 100 * Math.sin(a)]
  })
  const letters = along(arc, [12, 12, 12, 12, 12])
  for (const p of letters) close(Math.hypot(p.x, p.y), 100, 0.2)
  for (let i = 1; i < letters.length; i++) assert.ok(letters[i].a > letters[i - 1].a)
  close(letters[2].x, 0, 0.2)
  const curve = smooth([
    [0, 0],
    [50, 40],
    [100, 0],
  ])
  assert.deepEqual(
    [curve[0], curve.at(-1)],
    [
      [0, 0],
      [100, 0],
    ],
  )
  assert.ok(pathLength(curve) < 2 * Math.hypot(50, 40))
})

test('the gazetteer merges duplicate names and ranks map to bands', () => {
  assert.deepEqual(
    bands.map((b) => BAND_RANK[b.name]),
    [1, 2, 3, 4, 4],
  )
  const logan = names.filter((n) => n.name === 'Logan Pass')
  assert.equal(logan.length, 1)
  assert.equal(logan[0].class, 'pass')
  const mcdonald = names.filter((n) => n.name === 'Lake McDonald')
  assert.deepEqual(
    mcdonald.map((n) => [n.class, n.rank]),
    [['lake', 1]],
  )
  assert.equal(names.filter((n) => n.name === 'Coal Creek').length, 2)
  assert.ok(names.find((n) => n.name === 'North Fork').class === 'region')
  // Lake McDonald runs south-west to north-east.
  const axis = lakeAxis(grid, mcdonald[0])
  assert.ok(axis.elongation > 3 && axis.length > 12000)
  assert.ok(axis.angle < -0.6 && axis.angle > -1.2)
})

test('the park band names both ranges, the districts, the great lakes and Logan Pass', () => {
  const { out } = map(courses[0], 'park', 805, 718)
  const shown = out.places.map((p) => p.g.name)
  for (const name of [
    'Lewis Range',
    'Livingston Range',
    'North Fork',
    'Lake McDonald',
    'St. Mary Lake',
    'Logan Pass',
  ])
    assert.ok(shown.includes(name), name + ' missing from ' + shown.join(', '))
  assert.ok(out.places.filter((p) => p.g.class === 'peak').length <= 12)
  // The course map groups its pins by district at the park band (#287).
  assert.equal(out.pins.length, 0)
  assert.equal(out.badges.length, 5)
  for (const name of ['Many Glacier', 'Two Medicine'])
    assert.ok(shown.includes(name), name + ' missing from ' + shown.join(', '))
})

test('no two labels overlap, nor cover a pin or the race line, at any band', () => {
  for (const [w, h] of [
    [805, 718],
    [374, 311],
  ])
    for (const line of courses)
      for (const { name: band } of bands) {
        const { view, out } = map(line, band, w, h)
        const where = line.id + ' ' + band + ' ' + w
        assert.equal(view.band, band)
        const boxes = out.places.map((p) => p.boxes)
        assert.ok(out.places.length <= Math.max(6, Math.floor((w * h) / labels.density)), where)
        for (let i = 0; i < boxes.length; i++) {
          for (const q of boxes[i]) assert.ok(q.l >= 0 && q.t >= 0 && q.r <= w && q.b <= h, where)
          for (let j = 0; j < i; j++)
            for (const a of boxes[i])
              for (const b of boxes[j])
                assert.ok(!hit(a, b), where + ': ' + out.places[i].g.name + ' / ' + out.places[j].g.name)
          for (const pin of [...out.pins, ...out.badges]) {
            const body = {
              l: pin.x - pin.size,
              t: pin.y - pin.size,
              r: pin.x + pin.size,
              b: pin.y + pin.size,
            }
            for (const a of boxes[i]) assert.ok(!hit(a, body), where + ': pin under ' + out.places[i].g.name)
          }
          for (const p of line.pts) {
            const [x, y] = view.xy(p.x, p.z)
            const dot = { l: x - 1, t: y - 1, r: x + 1, b: y + 1 }
            for (const a of boxes[i])
              if (!a.s) assert.ok(!hit(a, dot), where + ': race line under ' + out.places[i].g.name)
          }
        }
        for (const p of out.places)
          for (const r of p.runs) assert.ok(Number(/([\d.]+)px/.exec(r.f)[1]) >= labels.minSize, r.f)
      }
})

test('water names are italic and blue', () => {
  let seen = 0
  for (const line of courses)
    for (const band of ['park', 'valley', 'course']) {
      for (const p of map(line, band, 805, 718).out.places) {
        const kind = p.g.class
        if (!['lake', 'stream', 'fall', 'glacier'].includes(kind)) continue
        seen++
        for (const r of p.runs) {
          assert.match(r.f, /^italic /)
          assert.equal(r.k, kind === 'glacier' ? ice.label : water.label)
        }
      }
    }
  assert.ok(seen > 20)
})

test('names stay put while the map pans a few pixels', () => {
  for (const line of [courses[0], courses[12]])
    for (const band of ['park', 'valley', 'course']) {
      const before = map(line, band, 805, 718).out.places
      for (const [dx, dy] of [
        [3, 0],
        [-2, 4],
      ]) {
        const after = map(line, band, 805, 718, dx, dy).out.places
        // Names well inside the map keep their slot, moved with the map.
        const inner = (p) => p.boxes.every((q) => q.l > 40 && q.t > 40 && q.r < 765 && q.b < 678)
        for (const p of before.filter(inner)) {
          const q = after.find((a) => a.g === p.g)
          assert.ok(q, p.g.name + ' dropped at ' + band)
          close(q.x - p.x, -dx, 1e-6)
          close(q.y - p.y, -dy, 1e-6)
        }
      }
    }
})
