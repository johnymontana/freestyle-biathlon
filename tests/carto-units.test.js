// Units, coordinates and the course's spoken feature list (#300).
import test from 'node:test'
import assert from 'node:assert/strict'
import * as u from '../src/carto/units.js'
import { convergence, convergenceNote, coordinates, setCoordinates } from '../src/carto/coordinates.js'
import { courseList } from '../src/carto/course-list.js'
import { contourLines, stroke } from '../src/carto/layers/contours.js'
import { scalePlate } from '../src/carto/layers/furniture.js'
import { ENTRIES, entryLabel, legendSignature } from '../src/carto/legend.js'
import { profileModel, profileReadout } from '../src/carto/profile.js'
import { bands, typeClasses } from '../src/carto/style.js'
import * as style from '../src/carto/style.js'
import { zoneNote } from '../src/carto/zones.js'
import { makeView } from '../src/carto/view.js'
import { lines, makeCourse, project } from '../src/geo.js'
import { recorder, stubRelief } from './map-calls.js'
import { compose, presets } from '../src/carto/compose.js'
import { parkView } from './park.js'
import { grid } from './grid.js'

const us = (fn) => {
  u.setUnits('us')
  try {
    return fn()
  } finally {
    u.setUnits('metric')
  }
}
const course = makeCourse(grid, 'rising-wolf')

test('metric and US readings of the same lengths', () => {
  const read = () => [
    u.height(2641),
    u.short(3.2),
    u.distance(850),
    u.distance(4210),
    u.distance(27400),
    u.along(1230),
    u.speed(17.5),
    u.rate(70, 0),
    u.depth(25),
    u.inUnits('Range 01 · 120 m · 96 bpm'),
    u.inUnits('Above 1,950 m. Covers 53 hectares.'),
  ]
  assert.deepEqual(read(), [
    '2,641 m',
    '3.2 m',
    '850 m',
    '4.2 km',
    '27 km',
    '1.23 km',
    '63 km/h',
    '70 m/s',
    '25 cm',
    'Range 01 · 120 m · 96 bpm',
    'Above 1,950 m. Covers 53 hectares.',
  ])
  assert.deepEqual(us(read), [
    '8,665 ft',
    '10.5 ft',
    '0.53 mi',
    '2.6 mi',
    '17 mi',
    '0.76 mi',
    '39 mph',
    '230 ft/s',
    '10 in',
    'Range 01 · 394 ft · 96 bpm',
    'Above 6,398 ft. Covers 131 acres.',
  ])
})

const METRIC = /\d ?(m|km|cm|km²|m\/s|km\/h)\b(?!i)/
const US = /\d ?(ft|mi|in|mi²|ft\/s|mph)\b/

// Every string a drawing writes, at one scale of the course map or chart.
function drawn(k, preset, more = {}) {
  const { ctx, log } = recorder('t')
  const mid = course.at(course.length / 2)
  compose(
    ctx,
    makeView({ x: mid.x, z: mid.z, k, w: 900, h: 700 }),
    {
      relief: stubRelief,
      park: parkView.park,
      boundary: parkView.boundary,
      tracks: [],
      courses: [course],
      line: course,
      active: course.id,
      names: parkView.gazetteer.filter((g) => g.class === 'peak').map((g) => ({ ...g, rank: 1 })),
      grid,
      ...more,
    },
    preset,
  )
  return log.filter(([name]) => name === 'fillText').map(([, text]) => String(text))
}

test('the course map and the flight chart mix no units but the scale bar', () => {
  const flight = { x: course.at(0).x, z: course.at(0).z, y: 2600, heading: 1, track: 1, speed: 40 }
  const air = { flight, target: course.id, path: null }
  for (const [preset, more] of [
    [presets.courseMap, {}],
    [presets.flightChart, { air }],
    [presets.flightMini, { air }],
  ])
    for (const k of [1 / 30, 1 / 10, 1 / 3, 1]) {
      // The scale bar alone gives both units: one line of the other unit a drawing.
      const metric = drawn(k, preset, more),
        feet = us(() => drawn(k, preset, more))
      assert.ok(metric.filter((t) => US.test(t)).length <= 1, k + ': ' + metric.filter((t) => US.test(t)))
      assert.ok(feet.filter((t) => METRIC.test(t)).length <= 1, k + ': ' + feet.filter((t) => METRIC.test(t)))
    }
  assert.ok(us(() => drawn(1 / 3, presets.courseMap)).some((t) => US.test(t)))
})

test('the key, the profile and the notes follow the units', () => {
  for (const { name } of bands)
    for (const e of ENTRIES) {
      assert.doesNotMatch(entryLabel(e, name), US, e.id)
      const label = us(() => entryLabel(e, name))
      assert.doesNotMatch(label, METRIC, e.id + ': ' + label)
      assert.doesNotMatch(label, /metres/, e.id)
    }
  const keys = new Set(['contour'])
  assert.notEqual(
    legendSignature(keys, 'course'),
    us(() => legendSignature(keys, 'course')),
  )
  const model = us(() => profileModel(course, 300, 85))
  for (const a of model.heights)
    assert.ok(Math.abs(a / 0.3048 - Math.round(a / 3.048) * 10) < 1e-6, 'a tick at a round foot')
  assert.ok(Math.abs(model.distances[0] - 1609.344 / 4) < 1e-6)
  assert.match(profileReadout(course, 400), / m · 0\.40 km · /)
  assert.match(
    us(() => profileReadout(course, 400)),
    / ft · 0\.25 mi · /,
  )
  assert.doesNotMatch(
    us(() => zoneNote(course)),
    METRIC,
  )
})

test('contours in feet fall on round feet, index lines labelled in feet', () => {
  us(() => {
    assert.deepEqual(
      ['valley', 'course', 'detail'].map((b) => [contourLines(b).minor, contourLines(b).index]),
      [
        [200, 1000],
        [80, 400],
        [80, 400],
      ],
    )
    // A plane rising 2 m a pixel from 2,000 m.
    const size = 128,
      p = 4,
      n = size + 2 * p + 2
    const heights = Float32Array.from({ length: n * n }, (_, i) => 2000 + 2 * (i % n))
    const overlay = new Uint8ClampedArray(size * size * 4)
    const clear = { ice: () => false, rock: () => 0, cliff: () => 0, water: () => false }
    const steps = stroke(overlay, size, 'course', heights, n, p, 4, 0, 0, clear)
    let r
    do r = steps.next()
    while (!r.done)
    const strong = []
    for (let u = 1; u < size - 1; u++) {
      const a = (i) => overlay[(64 * size + i) * 4 + 3]
      if (a(u) > 150 && a(u) >= a(u - 1) && a(u) > a(u + 1)) strong.push(2000 + 2 * (u - 0.5 + p))
    }
    assert.ok(strong.length >= 1)
    for (const m of strong) {
      const ft = m / 0.3048
      assert.ok(Math.abs(ft - Math.round(ft / 400) * 400) < 8, 'an index line at ' + ft.toFixed(0) + ' ft')
    }
    for (const l of r.value) assert.equal(+l.t % 400, 0)
  })
})

test('the scale bar is a round length in both units, over 50 px', () => {
  for (const units of ['metric', 'us']) {
    u.setUnits(units)
    for (let k = 0.005; k < 2.6; k *= 1.3) {
      const s = scalePlate({ k, w: 900, h: 700 })
      assert.ok(s.length >= 50 && s.length < 190, units + ' ' + k + ': ' + s.length)
      assert.match(
        u.distance(s.metres),
        /^(1|2|5)0* (m|km)$|^((0\.(25|5)|[125]0*|30) mi|[125]0* ft|1,000 ft)$/,
      )
    }
  }
  u.setUnits('metric')
})

test('coordinates in degrees or UTM, and grid north against true north', () => {
  // Logan Pass.
  const [x, z] = project(-113.7184, 48.6966)
  assert.equal(coordinates(x, z), '48.6966° N  113.7184° W')
  setCoordinates('utm')
  assert.match(coordinates(x, z), /^12U 29\d{4} E 539\d{4} N$/)
  setCoordinates('latlon')
  // Against the direction of a short meridian on the grid.
  const [a, b] = project(-113.7184, 48.7066)
  const measured = (Math.atan2(a - x, z - b) * 180) / Math.PI
  assert.ok(Math.abs(-convergence(x, z) - measured) < 0.01, convergence(x, z) + ' against ' + measured)
  assert.equal(convergenceNote(x, z), 'Grid north here lies 2.0° west of true north.')
})

test('the feature list names every range, jump and fork in order', () => {
  for (const { id } of lines) {
    const line = makeCourse(grid, id)
    const list = courseList(line)
    assert.match(list[0].text, /^Start, [\d,]+ m$/)
    assert.match(list.at(-1).text, /^Finish, /)
    assert.equal(list.filter((f) => f.text.startsWith('Range')).length, line.ranges.length)
    assert.equal(list.filter((f) => /fork on the/i.test(f.text)).length, line.glades.length)
    for (let i = 1; i < list.length; i++) assert.ok(list[i].d >= list[i - 1].d)
    assert.equal(new Set(list.map((f) => f.id)).size, list.length)
  }
})

test('no map text is under 11 px', () => {
  assert.ok(typeClasses.peak.size >= 11)
  const small = []
  const walk = (v, path) => {
    if (!v || typeof v !== 'object') return
    if ('family' in v && v.size < 11) small.push(path + ' ' + v.size)
    for (const [k, w] of Object.entries(v)) walk(w, path + '.' + k)
  }
  walk({ ...style }, 'style')
  assert.deepEqual(small, [])
})
