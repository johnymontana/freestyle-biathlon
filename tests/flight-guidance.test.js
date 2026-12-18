import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box2, Group, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three'
import { createServer } from 'vite'
import { Atlas, flightGuide } from '../src/atlas.js'
import { flightGround } from '../src/flight-ground.js'
import { Flight } from '../src/flight-motion.js'
import { dropFor } from '../src/flight-sites.js'
import { flightTerrain } from '../src/flight-terrain.js'
import { lines, makeCourse, places } from '../src/geo.js'
import { profiles } from '../src/graphics.js'
import { Touchdown } from '../src/touchdown.js'
import { grid } from './grid.js'
import { library } from './nature.js'

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { flightGuidance } = await vite.ssrLoadModule('/src/flight-guidance.js')
const { helicopterViews, compass } = await vite.ssrLoadModule('/src/helicopter-views.js')
await vite.close()
const ground = flightGround(grid)
const target = 'logan-pass'
const drop = dropFor(target)
const y = ground.height(drop.x, drop.z)

async function mount(t, pose, w = 1280, h = 720, coarse = false) {
  const labels = [],
    arrows = [],
    panels = [],
    arcs = [],
    maps = [],
    miniLabels = [],
    nodes = new Set()
  const mapWidth = Math.min(180, Math.max(76, Math.min(w * 0.17, h * 0.3)))
  // Match touch.css at the largest stick setting, including wide touch screens.
  const touch = coarse || w <= 680
  const pad = Math.min(w * 0.29, Math.min(142, Math.max(90, Math.min(w, h) * 0.24)) * 1.16)
  const grips = touch ? Math.max(w > h ? 0 : 94, pad) : 0
  const bottom = h * 0.96 - grips
  const width = 2 * Math.max(58, Math.min(w * 0.12, 84)) + 6
  const actions =
    w > h
      ? { left: w - 58 - width, right: w - 58, top: 8, bottom: 52, width }
      : { left: w / 2 - 42, right: w / 2 + 42, top: bottom, bottom: bottom + grips, width: 84 }
  function element() {
    const canvas = {
      clientWidth: w,
      clientHeight: h,
      append() {},
      setAttribute() {},
      remove() {
        nodes.delete(this)
      },
      getBoundingClientRect() {
        if (this.className === 'flightPause') return { left: w - 52, right: w - 8, top: 8, bottom: 52 }
        return { left: 8, right: 8 + mapWidth, top: 8, bottom: 8 + (mapWidth * 2) / 3 }
      },
      getContext() {
        let centre
        const ctx = {
          canvas,
          createRadialGradient: () => ({ addColorStop() {} }),
          measureText: (text) => ({ width: text.length * 7 }),
          fillText(text, x, y, width) {
            if (canvas.className === 'flightOverlay') labels.push({ text, x, y, width })
            else miniLabels.push(text)
          },
          translate(x, y) {
            centre = { x, y }
          },
          rotate(angle) {
            if (canvas.className === 'flightOverlay') arrows.push({ ...centre, angle })
          },
          roundRect(x, y, width, height) {
            panels.push({ x, y, width, height })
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
      if (!touch) return null
      return {
        getBoundingClientRect: () =>
          selector === '.flightGrips > div' ? actions : { top: bottom, height: grips },
      }
    },
  }
  const atlas = {
    places: [],
    followFlight: (canvas, flight, target) => maps.push(flightGuide(flight, target)),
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
    labels.length = arrows.length = panels.length = arcs.length = miniLabels.length = 0
    return hud.draw(camera, views, contact, { target, ...options })
  }
  const read = () => labels.map((l) => l.text).join('\n')
  const layout = touch ? { bottom, actions, pad, screen: model.getObjectByName('InstrumentPanel') } : null
  return {
    draw,
    read,
    atlas,
    park,
    contact,
    camera,
    views,
    flight,
    maps,
    miniLabels,
    panels,
    arrows,
    arcs,
    layout,
  }
}

test('bearing and warnings survive a turn away, an obstructed marker and retargeting', async (t) => {
  const { draw, read, flight, arrows, maps, park } = await mount(t, {
    x: drop.x,
    z: drop.z - 800,
    y: y + 490,
    heading: 0,
  })
  flight.terrainWarning = flight.edgeWarning = true
  const panel = draw()
  assert.equal(panel.bearing, Math.PI)
  assert.equal(maps[0].bearing, panel.bearing)
  assert.match(read(), /◎ 01 Logan Pass\n800 m  ·  Bearing 180°/)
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
  assert.match(read(), /◎ 13 Rising Wolf/)
  assert.ok(read().includes(compass(next.bearing)))
  park.visible = () => true
  draw({ target: 'rising-wolf', completed: new Set(['hidden-lake']) })
  assert.match(read(), /○ 01 \/ 02✓  Hidden Lake Overlook/)
  draw({ target: 'hidden-lake' })
  assert.match(read(), /◎ 02 Hidden Lake/)
  assert.equal(maps.at(-1).site, drop)
})

test('course checkmarks survive repeated mini-map refreshes and intervening frames', async (t) => {
  const { draw, read, atlas, miniLabels } = await mount(t, {
    x: drop.x,
    z: drop.z + 900,
    y: y + 490,
    heading: 0,
  })
  const trails = JSON.parse(readFileSync(new URL('../src/assets/geo/trails.json', import.meta.url)))
  atlas.boundary = trails.boundary
  atlas.courses = lines.map(({ id }) => makeCourse(grid, id))
  atlas.relief = () => {}
  atlas.followFlight = Atlas.prototype.followFlight
  const completed = new Map([[target, { points: 90, grade: 'A' }]])

  for (const refreshes of [true, false, true, false]) {
    draw({ completed, dt: refreshes ? 0.1 : 1 / 60 })
    assert.match(read(), /01✓ Logan Pass/)
    assert.doesNotMatch(read(), /02✓/)
    if (refreshes) {
      assert.ok(miniLabels.includes('01') && miniLabels.includes('02'))
      assert.equal(miniLabels.filter((label) => label === '✓').length, 1)
    } else assert.deepEqual(miniLabels, [])
  }
})

test('the browser passes the tour completion map to guidance and the full map', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  assert.match(main, /hud\.draw\(camera, views, contact, \{[^}]*completed: tour\.completed,/)
  assert.match(main, /atlas\.openFlight\(\{[^}]*completed: tour\.completed,/)
})

test('the live Clements summit is suppressed behind terrain, then visible with elevation', async (t) => {
  const pose = ground.approach(drop)
  const peak = places.find((p) => p.name === 'Clements Mountain')
  const terrain = flightTerrain(new Group(), ground, new MeshBasicMaterial())
  t.after(() => terrain.dispose())
  terrain.update(pose, profiles[0])
  const summit = terrain.anchor(peak)
  pose.heading = Math.atan2(summit.x - pose.x, pose.z - summit.z) + 0.22
  const { atlas, park, draw, read, camera, flight } = await mount(t, pose)
  atlas.places = [peak]
  park.anchor = terrain.anchor
  park.visible = terrain.visible
  draw()
  assert.equal(terrain.visible(camera.position, summit), false)
  assert.doesNotMatch(read(), /Clements/)
  flight.y += 600
  draw()
  assert.equal(terrain.visible(camera.position, summit), true)
  assert.ok(read().includes('▲  Clements Mountain · ' + Math.round(summit.y) + ' m'), read())
  draw({ names: false })
  assert.doesNotMatch(read(), /Clements/)
})

test('water, viewpoints and passes have separate anchors, symbols and collision checks', async (t) => {
  const { draw, read, park, atlas, flight } = await mount(t, {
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
  assert.match(read(), /◎ 02 Hidden Lake/)
  assert.match(read(), /≈  Hidden Lake/)
  assert.match(read(), /●  Hidden Lake Overlook/)
  assert.match(read(), /◇  Logan Pass/)
  assert.doesNotMatch(read(), /Overlap/)
  draw({ target: 'hidden-lake', names: false })
  assert.match(read(), /◎ 02 Hidden Lake/)
  assert.doesNotMatch(read(), /≈|●|◇/)
})

for (const [w, h, coarse] of [
  [320, 568, true],
  [480, 320, false],
  [568, 320, false],
  [844, 390, true],
]) {
  test(
    'all three cameras keep sideways drift and touchdown cues clear of both thumbs at ' + w + '×' + h,
    async (t) => {
      const pose = { x: drop.x, z: drop.z + 2.4, y: y + 6, heading: 0, vx: 3.1, vy: -0.8 }
      const fixture = await mount(t, pose, w, h, coarse)
      const { draw, read, contact, flight, views, arrows, panels, arcs, camera } = fixture
      const { bottom, actions, pad, screen } = fixture.layout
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
          // The 154 px horizon radius on the 1020 px display spans 0.154 m.
          const horizon = new Box2()
          for (const x of [-0.154, 0.154])
            for (const y of [-0.154, 0.154]) {
              const p = screen.localToWorld(new Vector3(x, y, 0)).project(camera)
              horizon.expandByPoint({ x: (w * (1 + p.x)) / 2, y: (h * (1 - p.y)) / 2 })
            }
          if (w === 568) assert.ok(horizon.containsPoint({ x: 284, y: 244 }))
          if (w === 844) assert.ok(horizon.containsPoint({ x: 422, y: 297 }))
          assert.ok(horizon.min.x > w * 0.04 + pad && horizon.max.x < w * 0.96 - pad)
          // Both actions occupy this strip beside Pause, or the portrait stack below the panel.
          assert.ok(horizon.min.y > actions.bottom || horizon.max.y < actions.top)
        }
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
  assert.match(read(), /◎ 13 Rising Wolf/)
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
  assert.match(read(), /◎ 13 Rising Wolf/)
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
