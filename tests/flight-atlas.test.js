import test from 'node:test'
import assert from 'node:assert/strict'
import { parkView } from './park.js'
import { Atlas, flightGuide } from '../src/atlas.js'
import { lines, makeCourse } from '../src/geo.js'
import { Flight } from '../src/flight-motion.js'
import { dropFor, RING_RADIUS, siteById } from '../src/flight-sites.js'
import { grid } from './grid.js'
import { game, marks, skiMini } from '../src/carto/style.js'

const near = (a, b) => Math.abs(a - b) < 1e-6

const trails = parkView
const courses = lines.map(({ id }) => makeCourse(grid, id))
const target = 'logan-pass'
const base = siteById('west-glacier')

function mount(t, width = 760, height = 640) {
  const arrows = [],
    circles = [],
    labels = [],
    segments = [],
    strokes = []
  let start, origin, project, path
  const pen = {
    beginPath() {
      path = []
    },
    moveTo(x, y) {
      start = [x, y]
    },
    lineTo(x, y) {
      if (start) segments.push([...start, x, y])
      start = null
      path?.push([x, y])
    },
    stroke() {
      strokes.push({ color: this.strokeStyle, width: this.lineWidth, path: [...path] })
    },
    translate(x, y) {
      origin = [x, y]
    },
    rotate(angle) {
      arrows.push([...origin, angle])
    },
    arc(x, y, r) {
      circles.push([x, y, r])
    },
    fillText(text) {
      labels.push(text)
    },
    createLinearGradient: () => ({ addColorStop() {} }),
  }
  const context = new Proxy(pen, { get: (obj, key) => obj[key] ?? (() => {}) })
  const ids = {}
  function element() {
    return {
      clientWidth: width,
      clientHeight: height,
      width,
      height,
      options: [],
      children: [],
      classList: { toggle() {} },
      append(child) {
        this.children.push(child)
        if (child.id) ids[child.id] = child
      },
      replaceChildren(...children) {
        this.children = children
      },
      querySelector: () => ({}),
      getContext: () => context,
      getBoundingClientRect: () => ({ left: 0, top: 0, width }),
      setAttribute(name, value) {
        this[name] = value
      },
      focus() {},
      setPointerCapture() {},
    }
  }
  const $ = (id) => (ids[id] ??= element())
  globalThis.document = { getElementById: $, createElement: element }
  globalThis.window = { location: { search: '?run=13' }, addEventListener() {} }
  globalThis.Option = class {}
  t.after(() => {
    delete globalThis.document
    delete globalThis.window
    delete globalThis.Option
  })
  const atlas = new Atlas(courses, trails, (ctx, view) => {
    project = view.xy
  })
  const flight = new Flight({}, { ...base, heading: 0, vx: 5, y: 1500 })
  const xy = (point) => project(point.x, point.z)
  return { atlas, flight, arrows, circles, labels, segments, strokes, xy, $ }
}

test('compass uses the physical site in horizontal metres after any detour', () => {
  const { x, z } = dropFor(target)
  for (const [dx, dz, angle] of [
    [0, 10, 0],
    [-10, 0, 90],
    [0, -10, 180],
    [10, 0, 270],
  ]) {
    const result = flightGuide({ x: x + dx, z: z + dz, y: 4000 }, target)
    assert.equal(result.distance, 10)
    assert.equal(result.bearing, (angle * Math.PI) / 180)
  }
  const guide = flightGuide({ x: x - 3000, z: z + 4000 }, target)
  assert.equal(guide.distance, 5000)
  assert.equal(guide.bearing, Math.atan2(3, 4))
  assert.equal(flightGuide({ x, z }, 'hidden-lake').distance, 0)
})

test('fourteen course numbers lead to thirteen true rings and one shared active double ring', (t) => {
  const { atlas, flight, xy, circles, segments, labels, strokes, $ } = mount(t)
  atlas.openFlight({ flight, target, completed: new Map([['hidden-lake', { points: 90, grade: 'A' }]]) })
  assert.equal(atlas.pins.length, 14)
  for (const { line, x, y } of atlas.pins) {
    const site = dropFor(line.id)
    const [a, b] = xy(site)
    assert.equal(flightGuide(flight, line.id).site, site)
    assert.notDeepEqual([a, b], xy(line.at(0)))
    assert.notDeepEqual([a, b], [x, y])
    assert.ok(segments.some(([u, v, s, t]) => u === a && v === b && s === x && t === y))
    assert.ok(labels.includes(String(line.run).padStart(2, '0')))
    // One ring per pad (#286): r 6 on a drop pad, r 10 on the destination.
    const ring = site === dropFor(target) ? 10 : 6
    assert.equal(circles.filter(([u, v, r]) => u === a && v === b && near(r, ring)).length, 1)
  }
  const drops = new Set(courses.map((l) => dropFor(l.id)))
  const at = (site, ring) =>
    circles.filter(([u, v, r]) => near(r, ring) && near(u, xy(site)[0]) && near(v, xy(site)[1]))
  // Thirteen drop pads: twelve plain rings and the shared destination.
  assert.equal(drops.size, 13)
  assert.equal([...drops].filter((site) => at(site, 6).length === 1).length, 12)
  assert.deepEqual(
    circles.filter(([, , r]) => near(r, 10)).map(([u, v]) => [u, v]),
    [xy(dropFor(target))],
  )
  // The completed run's tick is a drawn acid path, not a glyph.
  assert.ok(!labels.includes('✓'))
  assert.ok(strokes.some((s) => s.color === game.acid && s.width === marks.gameStroke && s.path.length === 2))
  assert.match($('lineList').children[1].innerHTML, /02✓/)
  assert.match($('bearing').textContent, /m · Bearing/)
  assert.equal($('mapHeading').textContent, 'Nose 0°')
  assert.equal($('mapTrack').textContent, 'Track 90°')

  const site = dropFor(target)
  atlas.x = site.x
  atlas.z = site.z
  atlas.zoom(10000)
  assert.deepEqual(
    atlas.pins.map((p) => p.line.run),
    [1, 2],
  )
  for (const { x, y } of atlas.pins) {
    assert.ok(Math.hypot(x - atlas.w / 2, y - atlas.h / 2) > RING_RADIUS * atlas.k + 4 + 13)
  }
})

test('the full map marks Logan Pass without marking its unfinished neighbor', (t) => {
  const { atlas, flight, $ } = mount(t)
  const completed = new Map([[target, { points: 90, grade: 'A' }]])
  atlas.openFlight({ flight, target, completed })
  assert.equal(atlas.air.completed, completed)
  assert.match($('lineList').children[0].innerHTML, /01✓/)
  assert.doesNotMatch($('lineList').children[1].innerHTML, /✓/)
})

test('phone pins remain separate and a tap at the edge of a 44px target previews only', (t) => {
  const { atlas, flight, $ } = mount(t, 305, 290)
  const pose = flight.pose()
  const events = []
  const open = () =>
    atlas.openFlight({
      flight,
      target,
      onGuide: (id) => events.push(id),
      onClose: () => events.push('close'),
    })
  open()
  assert.equal(atlas.pins.length, 14)
  for (const a of atlas.pins) {
    assert.ok(a.radius >= 22)
    assert.ok(atlas.pins.every((b) => a === b || Math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius))
  }
  const pin = atlas.pins.find((p) => p.line.run === 2)
  const point = { clientX: pin.x + 21, clientY: pin.y, pointerId: 1 }
  $('topo').onpointerdown(point)
  $('topo').onpointerup({ ...point, type: 'pointerup' })
  assert.equal(atlas.line.id, 'hidden-lake')
  assert.equal(atlas.selected.id, 'rising-wolf')
  assert.equal(atlas.air.target, target)
  $('closeMap').onclick()
  assert.deepEqual(events, ['close'])
  open()
  $('lineList').children[1].onclick()
  assert.match($('choice').textContent, /Guide me here/)
  $('select').onclick()
  assert.deepEqual(events, ['close', 'hidden-lake', 'close'])
  assert.equal(atlas.selected.id, 'rising-wolf')
  assert.deepEqual(flight.pose(), pose)
})

test('panning, zoom, profiles and place inspection do not change the target', (t) => {
  const { atlas, flight, $, labels } = mount(t)
  let names
  atlas.openFlight({ flight, target, onGuide: assert.fail, onNames: (value) => (names = value) })
  const before = atlas.k
  $('zoomIn').onclick()
  assert.ok(atlas.k > before)
  const x = atlas.x
  $('topo').onpointerdown({ clientX: 300, clientY: 260, pointerId: 1 })
  $('topo').onpointermove({ clientX: 320, clientY: 260, pointerId: 1 })
  $('topo').onpointerup({ type: 'pointerup', pointerId: 1 })
  assert.ok(atlas.x < x)
  $('explore').value = '427'
  $('explore').onchange()
  $('profile').onpointerdown({ clientX: 380 })
  assert.equal(atlas.cursor, atlas.trail.length / 2)
  $('mapNames').onclick()
  assert.equal(names, false)
  // With names off the chart still names the place chosen in the menu (#285).
  $('topo').getContext().measureText = (text) => ({ width: String(text).length * 7 })
  for (const [name, type] of [
    ['Hidden Lake', 'water'],
    ['Hidden Lake Overlook', 'point'],
    ['Clements Mountain', 'peak'],
    ['Logan Pass', 'pass'],
  ]) {
    labels.length = 0
    $('explore').value = name
    $('explore').onchange()
    const place = atlas.places.find((p) => p.name === name)
    assert.equal(place.type, type)
    assert.deepEqual([atlas.x, atlas.z], place.xy)
    assert.ok(labels.join('').includes(name), name)
  }
  assert.equal(atlas.air.target, target)
  assert.equal($('choice').textContent, 'Back to flight')
  $('select').onclick()
})

test('live mini-map distinguishes heading, sideways track and an off-screen destination with names hidden', (t) => {
  const { atlas, flight, arrows, labels, $ } = mount(t)
  const canvas = $('mini')
  canvas.width = 360
  canvas.height = 240
  atlas.followFlight(canvas, flight, target)
  assert.deepEqual(arrows.slice(1), [
    [113, 60, Math.PI / 2],
    [90, 60, 0],
  ])
  assert.equal(arrows[0][2], flightGuide(flight, target).bearing)
  assert.ok(!labels.includes('01'))
  arrows.length = 0
  Object.assign(flight, { x: dropFor(target).x, z: dropFor(target).z + 900, vx: 0 })
  atlas.followFlight(canvas, flight, target)
  assert.deepEqual(arrows, [[90, 60, 0]])
  assert.ok(labels.includes('01') && labels.includes('02'))
})

test('the flight map and mini-map draw a planned route from points, over a dark outline', (t) => {
  const { atlas, flight, strokes, xy, $ } = mount(t)
  const points = [
    { x: base.x, z: base.z },
    { x: base.x + 1000, z: base.z - 500 },
    { x: base.x + 3000, z: base.z - 800 },
  ]
  const planned = () => strokes.filter((s) => s.width === 2.5)
  function assertDrawn() {
    const k = strokes.indexOf(planned().at(-1))
    const expected = points.map(xy)
    assert.deepEqual(strokes[k], { color: '#ddff31', width: 2.5, path: expected })
    assert.deepEqual(strokes[k - 1], { color: '#04172b', width: 5, path: expected })
  }
  atlas.openFlight({ flight, target })
  atlas.followFlight($('mini'), flight, target)
  assert.deepEqual(planned(), [])
  atlas.openFlight({ flight, target, path: points })
  assertDrawn()
  atlas.close()
  atlas.followFlight($('mini'), flight, target, undefined, points)
  assertDrawn()
})

test('tour maps follow the earned descent without changing the Quick Run selection', (t) => {
  const { atlas, circles, xy, $ } = mount(t)
  const course = courses.find((line) => line.id === target)
  assert.equal(atlas.selected.id, 'rising-wolf')
  atlas.open({ course, distance: 250 })
  assert.equal(atlas.line, course)
  assert.equal($('choice').textContent, 'Back to run')
  $('select').onclick()
  atlas.follow(course, 250)
  // The track-up minimap (#290) puts the skier at the centre, a quarter up from the bottom.
  const [x, y] = xy(course.at(250))
  assert.ok(circles.some(([a, b, r]) => near(a, x) && near(b, y) && r === skiMini.skier.radius))
  assert.ok(near(x, 380) && near(y, 760 * skiMini.aspect * 0.75))
  assert.equal(atlas.selected.id, 'rising-wolf')
  atlas.open()
  assert.equal(atlas.line, atlas.selected)
})

test('title selection and the in-race map retain their original behavior after flight', (t) => {
  const { atlas, flight, $ } = mount(t)
  atlas.openFlight({ flight, target })
  atlas.close()
  atlas.open()
  assert.equal($('choice').textContent, 'Select course')
  assert.equal($('airNav').hidden, true)
  assert.equal(atlas.selected.run, 13)
  $('lineList').children[0].onclick()
  $('select').onclick()
  assert.equal(atlas.selected.run, 1)
  atlas.open({ course: atlas.selected, distance: 250, lateral: 4 })
  assert.equal($('choice').textContent, 'Back to run')
  assert.equal(atlas.distance, 250)
  assert.ok($('lineList').children[1].disabled)
  atlas.follow(atlas.selected, 250, 4)
  assert.match($('alt').textContent, /250 m/)
  $('select').onclick()
  assert.equal(atlas.selected.run, 1)
})
