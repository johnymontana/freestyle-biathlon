import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parkView } from './park.js'
import { Box2, Group, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three'
import { createServer } from 'vite'
import { height as heightText } from '../src/carto/units.js'
import { Atlas, flightGuide } from '../src/atlas.js'
import { Autopilot } from '../src/autopilot.js'
import { game } from '../src/carto/style.js'
import { flightGround } from '../src/flight-ground.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { dropFor } from '../src/flight-sites.js'
import { flightTerrain } from '../src/flight-terrain.js'
import { lines, makeCourse, project } from '../src/geo.js'
import { profiles } from '../src/graphics.js'
import { Touchdown } from '../src/touchdown.js'
import { grid } from './grid.js'
import { library } from './nature.js'

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { flightGuidance, autopilotStatus, flightLesson } = await vite.ssrLoadModule('/src/flight-guidance.js')
const { helicopterViews } = await vite.ssrLoadModule('/src/helicopter-views.js')
const { compass } = await vite.ssrLoadModule('/src/compass.js')
const { flightMaps } = await vite.ssrLoadModule('/src/flight-maps.js')
await vite.close()
const ground = flightGround(grid)
const target = 'logan-pass'
const drop = dropFor(target)
const y = ground.height(drop.x, drop.z)

async function mount(t, pose, w = 1280, h = 720, coarse = false, size = 1) {
  const labels = [],
    arrows = [],
    panels = [],
    arcs = [],
    maps = [],
    miniLabels = [],
    miniTicks = [],
    symbols = [],
    nodes = new Set()
  let layout, mapWidth
  function resize(width, height, scale = size) {
    w = width
    h = height
    camera.aspect = w / h
    mapWidth = Math.min(180, Math.max(76, Math.min(w * 0.17, h * 0.3)))
    // Match touch.css, including the selected stick scale and centred portrait actions.
    layout = null
    if (!coarse && w > 680) return
    const pad = Math.min(w * 0.29, Math.min(142, Math.max(90, Math.min(w, h) * 0.24)) * scale)
    const grips = Math.max(w > h ? 0 : 94, pad)
    const bottom = h * 0.96 - grips
    const actionWidth = 3 * Math.max(58, Math.min(w * 0.12, 84)) + 12
    const columns = 2 * Math.min(60, w * 0.19) + 6
    const top = bottom + (grips - 94) / 2
    const actions =
      w > h
        ? { left: w - 58 - actionWidth, right: w - 58, top: 8, bottom: 52, width: actionWidth }
        : { left: w / 2 - columns / 2, right: w / 2 + columns / 2, top, bottom: top + 94, width: columns }
    layout = { bottom, actions, pad, grips }
  }
  function element() {
    const canvas = {
      get clientWidth() {
        return w
      },
      get clientHeight() {
        return h
      },
      append() {},
      setAttribute() {},
      remove() {
        nodes.delete(this)
      },
      getBoundingClientRect() {
        if (this.className === 'flightPause') return { left: w - 52, right: w - 8, top: 8, bottom: 52 }
        return { left: 8, right: 8 + mapWidth, top: 8, bottom: 8 + mapWidth }
      },
      getContext() {
        let centre,
          segments = 0
        const ctx = {
          // The minimap's course ticks (#286) are drawn paths: a casing, then acid, over two segments.
          beginPath() {
            segments = 0
          },
          lineTo() {
            segments++
          },
          stroke() {
            if (canvas.className !== 'flightOverlay' && segments === 2 && this.strokeStyle === game.acid)
              miniTicks.push(this.lineWidth)
          },
          canvas,
          createRadialGradient: () => ({ addColorStop() {} }),
          measureText: (text) => ({ width: text.length * 7 }),
          fillText(text, x, y, width) {
            if (canvas.className === 'flightOverlay') labels.push({ text, x, y, width, font: this.font })
            else miniLabels.push(text)
          },
          translate(x, y) {
            centre = { x, y }
          },
          rotate(angle) {
            if (canvas.className === 'flightOverlay') arrows.push({ ...centre, angle })
          },
          roundRect(x, y, width, height) {
            if (canvas.className === 'flightOverlay') panels.push({ x, y, width, height })
          },
          arc(x, y, r, start, end) {
            if (canvas.className === 'flightOverlay') arcs.push({ x, y, r, start, end })
          },
        }
        return new Proxy(ctx, { get: (o, k) => o[k] ?? (() => {}) })
      },
    }
    return canvas
  }
  const names = element()
  globalThis.document = { createElement: element, getElementById: () => names }
  globalThis.window = { devicePixelRatio: 2 }
  t.after(() => {
    delete globalThis.document
    delete globalThis.window
  })
  const host = {
    append(...items) {
      items.forEach((item) => nodes.add(item))
    },
    querySelector(selector) {
      if (!layout) return null
      return {
        getBoundingClientRect: () =>
          selector === '.flightGrips > div' ? layout.actions : { top: layout.bottom, height: layout.grips },
      }
    },
  }
  // The HUD's marks are the maps' drawn symbols (#286); the stub records their ids.
  const atlas = {
    places: [],
    followFlight: (canvas, flight, target) => maps.push(flightGuide(flight, target)),
    flight: { symbol: (c, id) => symbols.push(id) },
  }
  const park = {
    height: ground.height,
    anchor: ({ xy: [x, z] }) => new Vector3(x, ground.height(x, z), z),
    visible: () => true,
  }
  const model = await library('helicopter')
  const views = helicopterViews(new Scene(), model, ground)
  const camera = new PerspectiveCamera(58, w / h, 0.16, 35000)
  const flight = new Flight(ground, pose)
  const contact = new Touchdown(flight)
  const hud = flightGuidance(host, atlas, park)
  assert.ok(nodes.has(hud.map) && nodes.has(hud.pause) && hud.names === names)
  t.after(() => {
    hud.dispose()
    views.dispose()
    assert.equal(nodes.size, 0)
  })
  function draw(options = {}) {
    labels.length = arrows.length = panels.length = arcs.length = miniLabels.length = miniTicks.length = 0
    symbols.length = 0
    return hud.draw(camera, views, contact, { target, ...options })
  }
  const read = () => labels.map((l) => l.text).join('\n')
  resize(w, h)
  return {
    draw,
    read,
    labels,
    atlas,
    park,
    contact,
    camera,
    views,
    flight,
    maps,
    miniLabels,
    miniTicks,
    symbols,
    panels,
    arrows,
    arcs,
    get layout() {
      return layout
    },
    resize,
    screen: model.getObjectByName('InstrumentPanel'),
  }
}

test('bearing and warnings survive a turn away, an obstructed marker and retargeting', async (t) => {
  const { draw, read, flight, arrows, maps, park, symbols } = await mount(t, {
    x: drop.x,
    z: drop.z - 800,
    y: y + 490,
    heading: 0,
  })
  flight.terrainWarning = flight.edgeWarning = true
  const panel = draw()
  assert.equal(panel.bearing, Math.PI)
  assert.equal(maps[0].bearing, panel.bearing)
  assert.match(read(), /^01 Logan Pass\n800 m  ·  Bearing 180°/)
  assert.equal(symbols[0], 'pad-target')
  assert.doesNotMatch(read(), /Hidden Lake Overlook/)
  assert.ok(arrows.some((a) => a.angle === Math.PI && a.x > 1200))
  flight.heading = Math.PI
  park.visible = () => false
  draw({ names: false })
  assert.doesNotMatch(read(), /Overlook/)
  assert.match(read(), /TERRAIN AHEAD · MAP EDGE/)
  assert.ok(arrows.some((a) => a.angle === 0))
  const next = draw({ target: 'rising-wolf', names: false })
  assert.equal(next.bearing, flightGuide(flight, 'rising-wolf').bearing)
  assert.equal(maps.at(-1).bearing, next.bearing)
  assert.match(read(), /^13 Rising Wolf/)
  assert.ok(read().includes(compass(next.bearing, 3)))
  park.visible = () => true
  draw({ target: 'rising-wolf', completed: new Set(['hidden-lake']) })
  assert.match(read(), /\n01 \/ 02  Hidden Lake Overlook/)
  // A drop pad's ring, then a tick for its completed run: drawn symbols, not glyphs.
  assert.deepEqual(symbols.slice(1), ['pad-drop', 'check'])
  assert.doesNotMatch(read(), /[◎○✓▲≈◇●]/)
  draw({ target: 'hidden-lake' })
  assert.match(read(), /^02 Hidden Lake/)
  assert.equal(maps.at(-1).site, drop)
})

test('course checkmarks survive repeated mini-map refreshes and intervening frames', async (t) => {
  const { draw, read, atlas, miniLabels, miniTicks, symbols } = await mount(t, {
    x: drop.x,
    z: drop.z + 900,
    y: y + 490,
    heading: 0,
  })
  atlas.boundary = parkView.boundary
  atlas.courses = lines.map(({ id }) => makeCourse(grid, id))
  atlas.relief = () => {}
  atlas.followFlight = Atlas.prototype.followFlight
  atlas.flight = { ...flightMaps(atlas), symbol: (c, id) => symbols.push(id) }
  const completed = new Map([[target, { points: 90, grade: 'A' }]])

  for (const refreshes of [true, false, true, false]) {
    draw({ completed, dt: refreshes ? 0.1 : 1 / 60 })
    assert.match(read(), /^01 Logan Pass/)
    assert.deepEqual(symbols.slice(0, 2), ['pad-target', 'check'])
    assert.doesNotMatch(read(), /✓/)
    if (refreshes) {
      assert.ok(miniLabels.includes('01') && miniLabels.includes('02'))
      assert.ok(!miniLabels.includes('✓'))
      assert.equal(miniTicks.length, 1)
    } else {
      assert.deepEqual(miniLabels, [])
      assert.deepEqual(miniTicks, [])
    }
  }
})

async function realAtlas(t, pose) {
  const m = await mount(t, pose)
  m.atlas.boundary = parkView.boundary
  m.atlas.courses = lines.map(({ id }) => makeCourse(grid, id))
  m.atlas.relief = () => {}
  m.atlas.followFlight = Atlas.prototype.followFlight
  m.atlas.flight = flightMaps(m.atlas)
  return m
}

test('the real mini-map overlay call survives autopilot being inactive and active', async (t) => {
  const { draw, flight } = await realAtlas(t, { x: drop.x, z: drop.z + 900, y: y + 490, heading: 0 })
  const autopilot = new Autopilot(flight)
  draw({ autopilot, dt: 0.1 })
  autopilot.engage(drop)
  draw({ autopilot, dt: 0.1 })
})

test('the flight HUD draws without a destination when the tour has no objective', async (t) => {
  const { draw, read, symbols } = await realAtlas(t, { x: drop.x, z: drop.z + 900, y: y + 490, heading: 0 })
  draw({ target: null, dt: 0.1 })
  assert.doesNotMatch(read(), /Logan Pass\n/)
  assert.ok(!symbols.includes('pad-target'))
})

test('the browser passes the tour completion map to guidance and the full map', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  assert.match(main, /hud\.draw\(camera, views, contact, \{[^}]*completed: tour\.completed,/)
  assert.match(main, /atlas\.openFlight\(\{[^}]*completed: tour\.completed,/)
})

test('the autopilot banner names the drop and the time left as m:ss', () => {
  const site = { name: 'Hidden Lake Overlook' }
  assert.equal(autopilotStatus({ site, eta: 65.4 }), 'Autopilot → Hidden Lake Overlook · 1:05')
  assert.equal(autopilotStatus({ site, eta: 59.6 }), 'Autopilot → Hidden Lake Overlook · 1:00')
  assert.equal(autopilotStatus({ site, eta: 4 }), 'Autopilot → Hidden Lake Overlook · 0:04')
})

test('flight lessons prompt takeoff and autopilot on the pad, then teach by elapsed time', () => {
  const contact = { parked: true, flight: { canCruise: false } }
  const keys = { touch: false, sticks: false, swap: false }
  assert.equal(flightLesson(contact, null, keys), 'Hold W to lift off · T · Autopilot')
  assert.equal(
    flightLesson(contact, null, { ...keys, sticks: true }),
    'Left stick up · Lift off · X · Autopilot',
  )
  assert.equal(
    flightLesson(contact, null, { touch: true, sticks: true, swap: false }),
    'Push Lift up or tap Auto',
  )
  contact.parked = false
  assert.equal(flightLesson(contact, null, keys), undefined)
  assert.equal(flightLesson(contact, 2, keys), 'A / D · Turn the nose')
  assert.equal(
    flightLesson(contact, 2, { touch: true, sticks: true, swap: true }),
    'Right stick sideways · Turn',
  )
  contact.flight.canCruise = true
  assert.equal(flightLesson(contact, 40, keys), 'Shift · Cruise')
})

test('autopilot shows its banner and route while engaged, and says why when it cannot engage', async (t) => {
  const { draw, read, atlas, flight } = await mount(t, {
    x: drop.x,
    z: drop.z + 3000,
    y: y + 400,
    heading: 0,
  })
  const paths = []
  atlas.followFlight = (canvas, flight, target, completed, path) => paths.push(path)
  const autopilot = new Autopilot(flight)
  draw({ autopilot, notice: 'at-objective' })
  assert.match(read(), /ALREADY HERE/)
  draw({ autopilot, notice: 'no-objective' })
  assert.match(read(), /PICK A RUN ON THE MAP/)
  assert.equal(paths.at(-1), null)
  draw({ autopilot, dt: 1 })
  assert.match(read(), /PICK A RUN ON THE MAP/)
  draw({ autopilot, dt: 2 })
  assert.doesNotMatch(read(), /PICK A RUN/)

  autopilot.engage(drop)
  draw({ autopilot, dt: 0.1 })
  const status = autopilotStatus(autopilot)
  assert.match(status, /^Autopilot → Hidden Lake Overlook · \d+:\d\d$/)
  assert.ok(read().includes(status.toUpperCase()))
  assert.equal(paths.at(-1), autopilot.route.points)

  autopilot.disengage()
  draw({ autopilot, dt: 0.1 })
  assert.doesNotMatch(read(), /AUTOPILOT/)
  assert.equal(paths.at(-1), null)
})

test('the full flight map draws the planned route only while autopilot is engaged', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  const atlas = readFileSync(new URL('../src/atlas.js', import.meta.url), 'utf8')
  const layer = readFileSync(new URL('../src/carto/layers/aircraft.js', import.meta.url), 'utf8')
  assert.match(main, /path: air\.autopilot\.isActive \? air\.autopilot\.route\.points : null/)
  assert.match(atlas, /air: this\.air,/)
  assert.match(layer, /when: \(view, state\) => !!state\.air\?\.path,/)
})

test('the live Clements summit is suppressed behind terrain, then visible with elevation', async (t) => {
  const pose = ground.approach(drop)
  // A summit just behind the ridge from the approach, at the point the 3D views
  // used before the gazetteer (#294), so the test keeps its sight line.
  const peak = { name: 'Clements Mountain', type: 'peak', xy: project(-113.741, 48.6925) }
  const terrain = flightTerrain(new Group(), ground, new MeshBasicMaterial())
  t.after(() => terrain.dispose())
  terrain.update(pose, profiles[0])
  const summit = terrain.anchor(peak)
  pose.heading = Math.atan2(summit.x - pose.x, pose.z - summit.z) + 0.22
  const { atlas, park, draw, read, camera, flight, symbols } = await mount(t, pose)
  atlas.places = [peak]
  park.anchor = terrain.anchor
  park.visible = terrain.visible
  draw()
  assert.equal(terrain.visible(camera.position, summit), false)
  assert.doesNotMatch(read(), /Clements/)
  flight.y += 600
  draw()
  assert.equal(terrain.visible(camera.position, summit), true)
  assert.ok(read().includes('Clements Mountain · ' + heightText(summit.y)), read())
  assert.ok(symbols.includes('peak'))
  draw({ names: false })
  assert.doesNotMatch(read(), /Clements/)
})

test('water, viewpoints and passes have separate anchors, symbols and collision checks', async (t) => {
  const { draw, read, park, atlas, flight, symbols } = await mount(t, {
    x: drop.x,
    z: drop.z + 1100,
    y: y + 400,
    heading: 0.22,
  })
  const place = (name, type, x) => ({ name, type, xy: [flight.x + x, flight.z - 1000] })
  atlas.places = [
    place('Hidden Lake', 'water', -420),
    place('Overlap', 'point', -420),
    place('Hidden Lake Overlook', 'point', 300),
    place('Logan Pass', 'pass', 550),
  ]
  park.anchor = ({ xy: [x, z] }) => new Vector3(x, y, z)
  draw({ target: 'hidden-lake' })
  assert.match(read(), /^02 Hidden Lake/)
  // Lakes go by their colour; viewpoints and passes keep their map symbols.
  assert.match(read(), /\nHidden Lake\n|\nHidden Lake$/)
  assert.match(read(), /\nHidden Lake Overlook/)
  assert.match(read(), /\nLogan Pass/)
  assert.ok(symbols.includes('place') && symbols.includes('pass'))
  assert.doesNotMatch(read(), /Overlap/)
  draw({ target: 'hidden-lake', names: false })
  assert.match(read(), /^02 Hidden Lake/)
  assert.ok(!symbols.includes('place') && !symbols.includes('pass'))
})

for (const [w, h, coarse, size] of [
  [320, 568, true, 1.16],
  [600, 800, true, 1],
  [768, 1024, true, 1.16],
  [480, 320, false, 1],
  [568, 320, false, 1.16],
  [844, 390, true, 1.16],
]) {
  test(
    'all three cameras keep sideways drift and touchdown cues clear of both thumbs at ' + w + '×' + h,
    async (t) => {
      const pose = { x: drop.x, z: drop.z + 2.4, y: y + 6, heading: 0, vx: 3.1, vy: -0.8 }
      const fixture = await mount(t, pose, w, h, coarse, size)
      const { draw, read, contact, flight, views, arrows, panels, arcs, camera, screen } = fixture
      const { bottom, actions, pad, grips } = fixture.layout
      flight.terrainWarning = true
      const before = flight.pose()
      for (const view of ['chase', 'cockpit', 'downward']) {
        assert.equal(views.view, view)
        const panel = draw({ names: false })
        assert.equal(panel.bearing, flightGuide(flight, target).bearing)
        assert.equal(panel.speed, contact.reading.speed)
        assert.equal(panel.height, 6)
        assert.deepEqual(flight.pose(), before)
        assert.match(read(), /SLOW DOWN · DRIFTING RIGHT/)
        assert.match(read(), /TERRAIN AHEAD/)
        assert.match(read(), /Drift  3.1 \/ 2.0 m\/s/)
        assert.match(read(), /Descent  0.8 \/ 1.5 m\/s/)
        assert.match(read(), /Height  6.0 m/)
        assert.match(read(), /Centre 2.4 m/)
        assert.match(read(), /Edge 8.0 m/)
        assert.ok(arcs.length)
        assert.ok(arrows.some((a) => a.angle === Math.PI / 2))
        if (view === 'cockpit') {
          // Canvas pixels on the 1.02 × 0.36 m screen, including the full 314 px value width.
          function bounds(left, top, right, base) {
            const box = new Box2()
            for (const x of [left, right])
              for (const y of [top, base]) {
                const point = new Vector3((x - 510) / 1000, (180 - y) / 1000, 0)
                const p = screen.localToWorld(point).project(camera)
                assert.ok(Math.abs(p.z) <= 1)
                box.expandByPoint({ x: (w * (1 + p.x)) / 2, y: (h * (1 - p.y)) / 2 })
              }
            return box
          }
          const horizon = bounds(356, 26, 664, 334)
          const vertical = bounds(10, 240, 324, 360)
          const altitude = bounds(696, 240, 1010, 360)
          if (w === 568) assert.ok(horizon.containsPoint({ x: 284, y: 244 }))
          if (w === 844) assert.ok(horizon.containsPoint({ x: 422, y: 297 }))
          const sticksTop = bottom + (grips - pad) / 2
          for (const { min, max } of [horizon, vertical, altitude]) {
            assert.ok(min.x >= 0 && max.x <= w && min.y >= 0 && max.y <= h)
            assert.ok(max.y < sticksTop || (min.x > w * 0.04 + pad && max.x < w * 0.96 - pad))
            // Cruise and Camera share this strip above the panel or this stack below it.
            assert.ok(min.y > actions.bottom || max.y < actions.top)
          }
          if (w <= h) assert.ok(bounds(0, 0, 1020, 360).max.y < bottom)
        } else assert.ok(!camera.view?.enabled)
        if (view === 'downward')
          assert.ok(arrows.some((a) => a.x > w / 2 && a.y === h / 2 && a.angle === Math.PI / 2))
        const occupied = [
          { x: actions.left, y: actions.top, width: actions.width, height: actions.bottom - actions.top },
        ]
        for (const p of panels) {
          assert.ok(p.x >= 0 && p.x + p.width <= w)
          assert.ok(p.y + p.height < bottom, JSON.stringify(p))
          for (const q of occupied)
            assert.ok(
              p.x + p.width <= q.x || p.x >= q.x + q.width || p.y + p.height <= q.y || p.y >= q.y + q.height,
              JSON.stringify([p, q]),
            )
          occupied.push(p)
        }
        views.cycle()
      }
    },
  )
}

test('cockpit framing follows stick size and clears on rotation or with hidden controls', async (t) => {
  const { draw, views, camera, resize } = await mount(t, { ...drop, y }, 600, 800, true)
  views.cycle()
  draw()
  assert.ok(camera.view?.enabled)
  const regular = camera.view.offsetY
  resize(600, 800, 1.16)
  draw()
  assert.ok(camera.view.offsetY > regular)
  resize(800, 600)
  draw()
  assert.ok(!camera.view?.enabled)
  resize(600, 800)
  draw()
  assert.equal(camera.view.offsetY, regular)
  const desktop = await mount(t, { ...drop, y }, 768, 1024)
  desktop.views.cycle()
  desktop.draw()
  assert.ok(!desktop.camera.view?.enabled)
})

test('a drop preview frames the aircraft and ski line, then returns to the live camera', async (t) => {
  const catalog = lines.map((l) => makeCourse(grid, l.id))
  for (const [w, h] of [
    [320, 568],
    [568, 320],
    [1280, 720],
  ]) {
    const { draw, read, flight, camera, arcs } = await mount(t, { ...drop, y }, w, h)
    draw({ lesson: 'Hold W to lift off' })
    assert.match(read(), /HOLD W TO LIFT OFF/)
    for (const course of catalog) {
      const site = dropFor(course.id)
      flight.restore({ ...site, y: ground.height(site.x, site.z) })
      const before = flight.pose()
      draw({ drop: course })
      const p = new Vector3(flight.x, flight.y + 1, flight.z).project(camera)
      const [pin] = arcs
      assert.ok(pin, course.id + ' has no route label at ' + w + '×' + h)
      const bodyX = ((1 + p.x) * w) / 2,
        bodyY = ((1 - p.y) * h) / 2
      for (const [x, y] of [
        [bodyX, bodyY],
        [pin.x, pin.y],
      ]) {
        assert.ok(
          x > (w > h ? Math.min(w * 0.46, 430) + 12 : 0) && x < w && y > 0 && y < (w > h ? h : h * 0.48),
          course.id + ' ' + [w, h, x, y],
        )
      }
      assert.deepEqual(flight.pose(), before)
      draw()
      assert.equal(camera.view.enabled, false)
    }
  }
})

test('cruise and slowdown cues follow the current flight mode', async (t) => {
  const { draw, read, flight } = await mount(t, { x: drop.x, z: drop.z, y: y + 600 })
  flight.canCruise = true
  draw()
  assert.match(read(), /FAST CRUISE READY/)
  flight.canCruise = false
  flight.cruising = true
  draw()
  assert.match(read(), /FAST CRUISE\b/)
  flight.cruising = false
  flight.vx = 95
  draw()
  assert.match(read(), /SLOWING FOR APPROACH/)
})

test('a diversion tracks the actual ring through settling, with the original objective retained', async (t) => {
  const { draw, read, contact, arcs, flight } = await mount(t, {
    x: drop.x,
    z: drop.z,
    y: y + 0.04,
    vy: -0.8,
    rotor: 1,
  })
  const options = { target: 'rising-wolf', names: false }
  contact.update(0.1, {})
  draw(options)
  assert.match(read(), /^13 Rising Wolf/)
  assert.match(read(), /01\/02 · Hidden Lake Overlook/)
  assert.match(read(), /SETTLING · \d+%/)
  assert.ok(contact.progress > 0 && contact.progress < 1)
  assert.ok(arcs.some((a) => Math.abs(a.end - a.start - contact.progress * Math.PI * 2) < 1e-9))
  const before = contact.progress
  draw(options)
  assert.equal(contact.progress, before)
  assert.equal(flight.speed, 0)
  let event
  for (let i = 0; i < 10 && !event; i++) event = contact.update(0.1, {})
  assert.equal(event.type, 'arrival')
  assert.deepEqual(event.courses, ['logan-pass', 'hidden-lake'])
  draw(options)
  assert.match(read(), /PARKED · HIDDEN LAKE OVERLOOK/)
  assert.match(read(), /^13 Rising Wolf/)
})

test('impact preserves the failure reason after recovery and clears on elapsed flight time', async (t) => {
  const { draw, read, contact } = await mount(t, { x: drop.x, z: drop.z, y: y + 0.04, vy: -1.51, rotor: 1 })
  draw()
  assert.match(read(), /Descent  >1.5 \/ 1.5 m\/s/)
  assert.match(read(), /EASE DESCENT/)
  const event = contact.update(0.1, {})
  assert.equal(event.type, 'impact')
  draw({ event })
  draw({ names: false, dt: 0 })
  assert.match(read(), /IMPACT · EASE DESCENT/)
  draw({ dt: 3 })
  assert.doesNotMatch(read(), /IMPACT/)
})

test('rules 2 words a hard landing, a strike and the way back, for 3 s after it is back (#351)', async (t) => {
  const { draw, read } = await mount(t, { x: drop.x, z: drop.z, y: y + 600 })
  draw({ event: { type: 'firm', reason: 'Hard landing', banner: 'Hard landing' } })
  assert.match(read(), /HARD LANDING/)
  draw({ dt: 3 })
  assert.doesNotMatch(read(), /HARD LANDING/)
  draw({ event: { type: 'impact', reason: 'Tail rotor strike', banner: 'Strike · Tail rotor strike' } })
  assert.match(read(), /STRIKE · TAIL ROTOR STRIKE/)
  assert.doesNotMatch(read(), /IMPACT/)
  draw({ dt: 0.9 })
  draw({ event: { type: 'back', banner: 'Strike · Tail rotor strike · back on approach' }, dt: 0 })
  assert.match(read(), /STRIKE · TAIL ROTOR STRIKE · BACK ON APPROACH/)
  draw({ dt: 2.9 })
  assert.match(read(), /BACK ON APPROACH/)
  draw({ dt: 0.2 })
  assert.doesNotMatch(read(), /STRIKE/)
})

// As src/main.js draws a frame: the guide's caption (#353) from the flight, then the HUD.
const radioed =
  (hud) =>
  ({ dt = 1 / 60, target: objective = target, ...options } = {}) => {
    hud.flight.objective = objective
    const caption = rules2.radio(hud.contact, null, dt)?.text
    hud.draw({ dt, target: objective, caption, ...options })
  }

test('rules 2 vertical air shows as lift or sink under the descent, and the guide calls the sink twice a leg', async (t) => {
  const hud = await mount(t, { x: drop.x, z: drop.z, y: y + 600 })
  const { read, flight } = hud
  const draw = radioed(hud)
  flight.model = rules2
  // The pad comes in sight first.
  draw()
  assert.match(read(), /PAD IN SIGHT/)
  draw({ dt: 9 })
  assert.doesNotMatch(read(), /Lift|Sink/)
  flight.updraft = 2
  draw()
  assert.match(read(), /Lift {2}2\.0 m\/s/)
  flight.updraft = -3.5
  draw()
  assert.match(read(), /Sink {2}3\.5 m\/s/)
  assert.match(read(), /WE ARE IN THE SINK\. ADD POWER, TURN TOWARD THE LIFT\./)
  draw({ dt: 5 })
  assert.match(read(), /Sink {2}3\.5 m\/s/)
  assert.doesNotMatch(read(), /IN THE SINK/)
  for (const again of [true, false]) {
    flight.updraft = 0
    draw({ dt: 9 })
    flight.updraft = -4
    draw()
    assert.equal(/IN THE SINK/.test(read()), again)
  }
  draw({ target: 'rising-wolf' })
  assert.match(read(), /IN THE SINK/)
})

test('rules 2 warns of sink rate, settling, the torque limit and limited power, and clears after', async (t) => {
  const { draw, read, flight } = await mount(t, { x: drop.x, z: drop.z, y: y + 600 })
  flight.model = rules2
  const banners = /SINK RATE|SETTLING · NOSE|TORQUE LIMIT|POWER LIMITED/
  draw()
  assert.doesNotMatch(read(), banners)
  flight.settlingRisk = 0.4
  draw()
  assert.doesNotMatch(read(), banners)
  flight.settlingRisk = 0.6
  draw()
  assert.match(read(), /SINK RATE · FLY FORWARD/)
  flight.settling = true
  draw()
  assert.match(read(), /SETTLING · NOSE DOWN, FLY OUT/)
  assert.doesNotMatch(read(), /SINK RATE/)
  flight.settling = false
  flight.settlingRisk = 0
  flight.overTorque = true
  draw()
  assert.match(read(), /TORQUE LIMIT/)
  flight.overTorque = false
  flight.spent = true
  draw()
  assert.match(read(), /POWER LIMITED/)
  assert.doesNotMatch(read(), /TORQUE LIMIT/)
  flight.spent = false
  draw()
  assert.doesNotMatch(read(), banners)
})

test('the guide calls a hover with the tail to the wind, and a warning takes the line', async (t) => {
  const hud = await mount(t, { x: drop.x, z: drop.z, y: y + 600 })
  const { read, flight } = hud
  const draw = radioed(hud)
  flight.model = rules2
  draw()
  draw({ dt: 9 })
  flight.tailwind = true
  draw()
  assert.match(read(), /WIND ON THE TAIL\. TURN INTO IT\./)
  flight.terrainWarning = true
  draw()
  assert.match(read(), /TERRAIN AHEAD/)
  assert.doesNotMatch(read(), /WIND ON THE TAIL/)
  // Whatever the caller passes, a warning wins.
  hud.draw({ caption: 'Gust. Hold what you have.' })
  assert.doesNotMatch(read(), /GUST/)
  flight.terrainWarning = false
  draw({ dt: 5 })
  assert.doesNotMatch(read(), /WIND ON THE TAIL/)
  draw()
  assert.doesNotMatch(read(), /WIND ON THE TAIL/)
})

test('rules 2 names the shared pad beside its run, and the caption takes the lesson line', async (t) => {
  const { draw, read, flight } = await mount(t, { x: drop.x, z: drop.z - 2500, y: y + 600 })
  draw({ lesson: 'A lesson' })
  assert.match(read(), /^01 Logan Pass\n/)
  flight.model = rules2
  draw({ lesson: 'A lesson', caption: 'A call' })
  assert.match(read(), /^01 Logan Pass · Hidden Lake Overlook\n/)
  assert.match(read(), /A CALL/)
  assert.doesNotMatch(read(), /A LESSON/)
  draw({ target: 'reynolds-creek', lesson: 'A lesson' })
  assert.match(read(), /^03 Reynolds Creek\n/)
  assert.match(read(), /A LESSON/)
})

test('flight school draws its instruction, how far the step has come and a tick, over the key', async (t) => {
  const { draw, read, arcs, symbols } = await mount(t, { x: drop.x, z: drop.z - 2500, y: y + 600 })
  const drawn = (share) => {
    draw({ caption: 'Hold it there', share, lesson: 'A key' })
    return arcs.some((a) => Math.abs(a.end - a.start - share * Math.PI * 2) < 1e-9)
  }
  assert.ok(drawn(0.4))
  assert.match(read(), /HOLD IT THERE/)
  assert.match(read(), /A KEY/)
  assert.ok(!symbols.includes('check'))
  assert.ok(drawn(1))
  assert.ok(symbols.includes('check'))
})

// The instruments of rules 2 on the overlay (#356).
for (const [w, h, coarse, size] of [
  [1280, 720, false, 1],
  [390, 844, true, 1],
  [320, 568, true, 1.16],
  [568, 320, false, 1.16],
  [844, 390, true, 1.16],
])
  test(`rules 2 shows power, wind and height in every view at ${w}×${h}, clear of the controls`, async (t) => {
    const pose = { x: drop.x, z: drop.z + 2.4, y: y + 6, heading: 0, vx: 3.1, vy: -0.8 }
    const fixture = await mount(t, pose, w, h, coarse, size)
    const { draw, read, flight, views, panels, labels, layout } = fixture
    flight.model = rules2
    flight.power = 0.95
    flight.wind = { speed: 6, from: 1, density: 1 }
    flight.updraft = -2
    flight.terrainWarning = true
    for (const view of ['chase', 'cockpit', 'downward']) {
      assert.equal(views.view, view)
      draw({ names: false, caption: 'A caption', callout: 'A place', lesson: 'A lesson' })
      assert.match(read(), /High/)
      assert.match(read(), /95%/)
      assert.match(read(), /6 m\/s/)
      assert.match(read(), /6\.0 m/)
      assert.match(read(), /Drift {2}3\.1 \/ 2\.0 m\/s/)
      assert.match(read(), /Descent {2}0\.8 \/ 1\.5 m\/s/)
      // The cockpit panel has the bearing, nose and track.
      assert.equal(/Bearing|Nose/.test(read()), view !== 'cockpit')
      assert.doesNotMatch(read(), /A CAPTION|A PLACE|A LESSON/)
      for (const { text, font } of labels)
        assert.ok(+/(\d+(\.\d+)?)px/.exec(font)[1] >= 12, text + ' in ' + font)
      const { bottom, actions } = layout ?? { bottom: h }
      const occupied = actions
        ? [{ x: actions.left, y: actions.top, width: actions.width, height: actions.bottom - actions.top }]
        : []
      // The slip tube is drawn inside its panel.
      for (const p of panels.filter((q) => q.height > 14)) {
        assert.ok(p.x >= 0 && p.x + p.width <= w && p.y + p.height < bottom, JSON.stringify(p))
        for (const q of occupied)
          assert.ok(
            p.x + p.width <= q.x || p.x >= q.x + q.width || p.y + p.height <= q.y || p.y >= q.y + q.height,
            JSON.stringify([view, p, q]),
          )
        occupied.push(p)
      }
      views.cycle()
    }
  })

test('rules 2 labels ground speed and airspeed away from a pad, and the limits only near one', async (t) => {
  const { draw, read, flight, contact } = await mount(t, { x: drop.x, z: drop.z, y: y + 600, vx: 30 })
  draw()
  assert.match(read(), /Drift .*\/ 2\.0/)
  assert.doesNotMatch(read(), /Ground speed|Airspeed|Power/)
  flight.model = rules2
  draw()
  assert.match(read(), /Ground speed {2}30\.0 m\/s/)
  assert.match(read(), /Airspeed/)
  assert.match(read(), /Vertical/)
  assert.doesNotMatch(read(), /Drift|Descent|\/ 2\.0/)
  assert.ok(!contact.parked)
})

test('rules 2 draws the chase horizon only near a pad or in a steep attitude', async (t) => {
  const { draw, flight, arrows, views } = await mount(t, { x: drop.x, z: drop.z, y: y + 600 })
  flight.model = rules2
  const whisker = () => (draw(), arrows.some((a) => a.angle === flight.bank && flight.bank))
  flight.bank = 0.1
  assert.ok(!whisker())
  flight.bank = 0.25
  assert.ok(whisker())
  views.cycle()
  assert.ok(!whisker())
})
