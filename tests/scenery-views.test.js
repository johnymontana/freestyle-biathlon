import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { randomFrom } from '../src/botany.js'
import { makeCourse } from '../src/geo.js'
import { sceneNames } from '../src/carto/scene-names.js'
import { park } from './park.js'
import { profiles } from '../src/graphics.js'
import { Race } from '../src/race.js'
import { ReplayTape } from '../src/replay.js'
import { Skyline } from '../src/skyline.js'
import { Survey } from '../src/survey.js'
import { unpack } from '../src/terrain.js'
import baseline from './fixtures/scenery.json' with { type: 'json' }
import relief from './fixtures/scenery-relief.json' with { type: 'json' }
import { shootNextTarget } from './race-input.js'
import { inflate } from './scenery-assets.js'

const grid = unpack(inflate('geo/glacier'))
const places = sceneNames(park.gazetteer)
const fetchAsset = async (url) => new Response(readFileSync(new URL('..' + url, import.meta.url)))
// Use the fixed side camera and viewport from scripts/scenery.mjs.
const side = { angle: 1.41, pitch: 0.18, distance: 4.45, zoom: 1, top: 0, bottom: 0, cut: true }

// Load the same asset URL imports and regional globs as the browser. Vite
// runs in middleware mode without sockets or watchers. Only raster decoding,
// canvas paint and the GPU are stubbed. Three still builds the actual scene.
async function setup(t) {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { World } = await vite.ssrLoadModule('/src/world.js')
  const { materials } = await vite.ssrLoadModule('/src/materials.js')
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => new T.Texture())
  // Three's FileLoader needs a browser base URL. Parse the actual GLBs from disk.
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async function (url) {
    const response = await fetchAsset(url)
    return this.parseAsync(await response.arrayBuffer(), '')
  })
  t.mock.method(globalThis, 'fetch', fetchAsset)
  const gradient = () => ({ addColorStop() {} })
  const ctx = new Proxy(
    { measureText: () => ({ width: 1 }), createLinearGradient: gradient, createRadialGradient: gradient },
    { get: (obj, key) => obj[key] ?? (() => {}) },
  )
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    document: { createElement: () => ({ getContext: () => ctx }) },
  })
  t.after(() => {
    for (const k of ['innerWidth', 'innerHeight', 'devicePixelRatio', 'document']) delete globalThis[k]
  })
  const renderer = {
    domElement: Object.assign(new EventTarget(), { height: 720 }),
    setPixelRatio() {},
    setSize() {},
    renderLists: { dispose() {} },
    async compileAsync() {},
    render(scene, camera) {
      scene.updateMatrixWorld()
      camera.updateMatrixWorld()
    },
  }
  const skyline = Object.assign(Object.create(Skyline.prototype), {
    places,
    enabled: true,
    nodes: Array.from({ length: 4 }, () => {
      const name = {}
      return { firstChild: name, children: [name, {}, {}], dataset: {}, style: {} }
    }),
  })
  const world = Object.assign(Object.create(World.prototype), {
    renderer,
    skyline,
    quality: profiles[2],
    camera: new T.PerspectiveCamera(58, 16 / 9, 0.16, 35000),
    sun: new T.DirectionalLight(),
  })
  const survey = Object.assign(Object.create(Survey.prototype), {
    renderer,
    canvas: { clientWidth: 1280, clientHeight: 720 },
    context: ctx,
    camera: new T.PerspectiveCamera(46, 1, 2, 35000),
    north: { style: { setProperty() {} } },
    drapeButton: { setAttribute() {} },
  })
  t.after(() => {
    world.dispose()
    survey.clear()
  })
  async function scout(id, tier) {
    const course = makeCourse(grid, id)
    const assets = await materials(course, profiles[tier])
    assert.equal(assets.layers.relief.region, baseline[id].region)
    survey.open(course, places, 0, assets)
    const { x, y, z } = course.at(0)
    survey.center.set(x, y, z)
    survey.scale = 0.65
    survey.draw()
  }
  return { world, survey, scout, vite }
}

test('boarding and ski loads share the forest but each flight gets its own aircraft', async (t) => {
  const { world, vite } = await setup(t)
  const { flightAssets } = await vite.ssrLoadModule('/src/scene-assets.js')
  const first = await flightAssets()
  // The low-elevation McDonald corridor includes lodgepole pines.
  await world.load(new Race(makeCourse(grid, 'lake-mcdonald')))
  const lodgepole = first.plantGeometry('lodgepole', 0, false)
  assert.ok(world.scene.children.some((m) => m.geometry === lodgepole))
  world.dispose()
  const second = await flightAssets()
  assert.equal(second.plantGeometry, first.plantGeometry)
  assert.equal(second.stands, first.stands)
  assert.equal(second.needles, first.needles)
  assert.notEqual(second.helicopter, first.helicopter)
  const calls = (loader) => loader.prototype.loadAsync.mock.calls.map((c) => c.arguments[0])
  assert.equal(calls(GLTFLoader).filter((url) => url.endsWith('/forest.glb')).length, 1)
  for (const file of ['boughs.webp', 'stands.webp'])
    assert.equal(calls(T.TextureLoader).filter((url) => url.endsWith('/' + file)).length, 1)
})

test('replacing World and closing Atlas discard late scenery without disturbing the current race', async (t) => {
  const { world, survey, vite } = await setup(t)
  const { Atlas } = await vite.ssrLoadModule('/src/atlas.js')
  document.getElementById = () => ({ value: '3d', setAttribute() {}, querySelector: () => ({}) })
  const atlas = Object.assign(Object.create(Atlas.prototype), {
    line: makeCourse(grid, 'many-glacier'),
    graphics: { detail: profiles[0] },
    survey,
    profile() {},
  })
  const divide = Promise.withResolvers()
  const many = Promise.withResolvers()
  const pending = Promise.withResolvers()
  globalThis.fetch.mock.mockImplementation(async (url, { signal }) => {
    const file = url.split('/').at(-1)
    if (file === 'divide-canopy.bin' || file === 'many-canopy.bin') {
      const started = file === 'divide-canopy.bin' ? divide : many
      started.resolve(signal)
      await pending.promise // This transport ignores abort.
    }
    return fetchAsset(url)
  })
  const disposed = []
  const surveyReleased = Promise.withResolvers()
  T.TextureLoader.prototype.loadAsync.mock.mockImplementation(async (url) => {
    const map = new T.Texture()
    const file = url.split('/').at(-1)
    map.addEventListener('dispose', () => {
      disposed.push(file)
      if (file === 'many-light.webp') surveyReleased.resolve()
    })
    return map
  })

  const old = world.load(new Race(makeCourse(grid, 'logan-pass')))
  atlas.explore()
  const [raceSignal, scoutSignal] = await Promise.all([divide.promise, many.promise])
  assert.equal(raceSignal, world.request.signal)
  assert.equal(scoutSignal, atlas.request.signal)
  atlas.close()
  assert.ok(scoutSignal.aborted && !raceSignal.aborted)
  const current = new Race(makeCourse(grid, 'rising-wolf'))
  await world.load(current)
  assert.ok(raceSignal.aborted)
  const { scene, assets } = world
  assert.ok(Object.values(assets.layers).every((tile) => !tile.valid && !tile.bands))
  pending.resolve()
  await Promise.all([old, surveyReleased.promise])
  assert.deepEqual(disposed.sort(), ['divide-light.webp', 'divide.webp', 'many-light.webp', 'many.webp'])
  assert.equal(survey.scene, null)
  assert.equal(world.scene, scene)
  assert.equal(world.race, current)
  world.render(1)
  world.dispose()
  assets.release()
  assert.deepEqual(disposed.slice(4).sort(), ['two-light.webp', 'two.webp'])
})

test('terrain and Blender trees load independently of summit labels', async (t) => {
  const { world } = await setup(t)
  world.skyline.enabled = false
  world.skyline.load = () => {}
  const course = makeCourse(grid, 'rising-wolf')
  await world.load(new Race(course, undefined, randomFrom(4869)))
  assert.ok(world.woodland.guide.length)
  assert.ok(world.stands.some((grove) => grove.count > 0))
  assert.ok(world.rocks.some((batch) => batch.count > 0))
})

test('changing scout regions leaves the Logan Pass chase, panorama and replay attached to the same ridges', async (t) => {
  const { world, survey, scout } = await setup(t)
  const course = makeCourse(grid, 'logan-pass')
  const race = new Race(course, undefined, randomFrom(4869))
  await world.load(race)
  const { skyline, camera } = world
  const labels = () =>
    skyline.nodes.filter((n) => !n.hidden).map((n) => [n.firstChild.textContent, n.style.transform])
  const view = () => [camera.matrixWorld.toArray(), camera.fov, labels()]
  Object.assign(race, { phase: 'ski', speed: 20 })
  Object.assign(world, { mode: 1, seconds: 12, lastTime: 12 })
  // The rivals choose their levels of detail by the drawing buffer's height and the frame's clock (#451).
  let given
  world.rivals = { views: [], live: [], update: (...all) => (given = all.at(-1)), effects: () => [] }
  world.render(12)
  assert.deepEqual([given.height, given.t], [720, 12])
  world.rivals = null
  const chase = view()
  assert.ok(labels().some(([name]) => name === 'Piegan Mountain'))
  const tape = new ReplayTape(race)
  tape.record(race, 0, world)
  const forward = { angle: 0, pitch: 0.04 }
  world.showWeather(12, forward)
  const panorama = view()
  // Gazetteer names (#294): peaks first, and a pass where one is near.
  assert.ok(labels().some(([name]) => name === 'Piegan Mountain'))
  assert.ok(labels().some(([name]) => name === 'Hidden Lake Pass'))
  // Centre each summit so a missing tag cannot be attributed to the frustum.
  for (const [name, visible] of [
    ['Reynolds Mountain', true],
    ['Mount Oberlin', false],
  ]) {
    const { point } = skyline.peaks.find((p) => p.name === name)
    assert.ok(Math.abs(skyline.height(point.x, point.z) - point.y) < 0.001)
    const v = point.clone().sub(camera.position),
      p = course.at(0)
    world.showWeather(12, {
      angle: Math.atan2(v.x, v.z) - Math.atan2(p.dx, p.dz),
      pitch: Math.atan2(v.y, Math.hypot(v.x, v.z)),
    })
    assert.equal(
      labels().some(([label]) => label === name),
      visible,
    )
  }
  await scout('many-glacier', 0)
  assert.ok(Math.abs(survey.height(80532.5, 36002.5) - (1488 - 0.45)) < 0.001)
  await scout('garden-wall', 2)
  // Read across the survey boundary at 1396 m and back on the indexed
  // scout triangles. The comparison fixture is an independent 1 m survey.
  const join = relief['garden-wall'].filter(([d]) => Math.abs(d - 1396) <= 20)
  assert.equal(join.length, 21)
  const sample = ([d, , , reference]) => {
    const { x, z } = survey.line.at(d)
    const y = survey.height(x, z)
    assert.ok(Math.abs(y + 0.45 - reference) < 3)
    return y
  }
  assert.deepEqual(join.map(sample), join.toReversed().map(sample).reverse())
  survey.clear()
  // Replay letters the skyline (#294), the same for a frame however it is reached.
  const ahead = { ...side, angle: 0, pitch: 0.06, state: tape.sample(0) }
  world.render(12, ahead)
  const replayed = labels()
  assert.ok(replayed.length)
  world.render(12)
  world.showWeather(12, forward)
  world.render(12, ahead)
  assert.deepEqual(labels(), replayed)
  world.setQuality(profiles[0])
  world.render(12)
  assert.deepEqual(view(), chase)
  world.setQuality(profiles[2])
  world.showWeather(12, forward)
  assert.deepEqual(view(), panorama)
})

test('Rising Wolf restores snow, trees and the rider on the first frame after each seek', async (t) => {
  const { world } = await setup(t)
  const course = makeCourse(grid, 'rising-wolf')
  const race = new Race(course, undefined, randomFrom(4869))
  await world.load(race)
  const tape = new ReplayTape(race)
  const keys = new Set(['Space', 'KeyQ'])
  const fork = course.glades[0]
  const dt = 1 / 120
  for (let i = 0; i < 60000 && race.phase !== 'done'; i++) {
    shootNextTarget(race)
    if (race.air && !race.air.attempt && race.air.duration - race.air.t < 0.25) race.jump()
    const approach = fork.enter - race.d
    race.update(dt, keys, approach > 0 && approach < 36 ? fork.side : 0)
    tape.record(race, dt, { mode: 1, seconds: i * dt })
  }
  assert.equal(race.phase, 'done')
  assert.equal(race.hits, 10)
  assert.equal(race.woods, 1)
  const snapshot = () => JSON.stringify({ ...race, course: undefined })
  const before = snapshot()
  const chunks = world.scene.children.filter((m) => m.geometry?.userData.nearCount)
  assert.ok(chunks.length)
  const branch = tape.frames.find((f) => f.line === fork).t + 2
  const stops = tape.moments.filter((m) => m.type === 'range')
  const landing = tape.moments.find((m) => m.type === 'landing').at
  assert.ok(tape.sample(landing).impact.stomp)
  assert.equal(tape.sample(branch).line, fork)
  assert.deepEqual(
    stops.map((s) => tape.sample(s.at + 0.3).d),
    baseline[course.id].ranges,
  )
  const trees = world.scene.children.filter(
    (m) => m.isInstancedMesh && !m.userData.stand && m.userData.station == null,
  )
  assert.ok(trees.length)
  function seek(at, tier) {
    const state = tape.sample(at)
    world.setQuality(profiles[tier])
    world.render(at, { ...side, state })
    assert.equal(world.assets.terrain.fineDetail.value, tier === 2)
    const patch = chunks[Math.floor((state.d + 80) / 100)]
    assert.equal(patch.geometry.drawRange.start, 0)
    const active = world.props.stops.map((s) => s.bank.visible)
    assert.deepEqual(
      active,
      [0, 1].map((i) => state.phase === 'range' && state.next === i),
    )
    assert.equal(world.player.root.visible, state.phase !== 'range')
    const foot = world.player.root.position
    const eye = world.camera.position
    if (at === branch || at === landing) {
      const ground = world.contact(state.d, foot)
      assert.ok(Math.abs(ground.point.y - foot.y) <= state.contact.sink + 0.002)
      // A 62 cm minimum camera clearance, with 1 mm of tolerance.
      assert.ok(eye.y - world.contact(state.d, eye).point.y >= 0.619)
    }
    return {
      camera: world.camera.matrixWorld.toArray(),
      skier: world.player.root.matrixWorld.toArray(),
      snow: chunks.map((m) => m.geometry.drawRange.start),
      trees: trees.filter((m) => m.visible).map((m) => m.instanceMatrix.array.slice(0, 16 * m.count)),
    }
  }
  const first = seek(branch, 2)
  assert.ok(first.trees.length)
  seek(stops[1].at + 0.3, 0)
  const impact = seek(landing, 1)
  seek(tape.duration, 2)
  assert.equal(tape.sample(tape.duration).score, race.score)
  seek(stops[0].at + 0.3, 0)
  const compact = seek(branch, 0)
  assert.deepEqual(compact.skier, first.skier)
  assert.notDeepEqual(compact.snow, first.snow)
  assert.deepEqual(seek(landing, 1), impact)
  assert.deepEqual(seek(branch, 2), first)
  assert.equal(snapshot(), before)
})

test('the load goes on when the context is lost while shaders compile', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { compiled } = await vite.ssrLoadModule('/src/world.js')
  const canvas = new EventTarget()
  const renderer = { domElement: canvas, compileAsync: () => new Promise(() => {}) }
  const request = new AbortController()
  let settled = false
  const wait = compiled(renderer, new T.Scene(), new T.PerspectiveCamera(), request.signal).then(
    () => (settled = true),
  )
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(settled, false)
  canvas.dispatchEvent(new Event('webglcontextlost'))
  await wait
  assert.equal(settled, true)
  const aborted = new AbortController()
  const stopped = compiled(renderer, new T.Scene(), new T.PerspectiveCamera(), aborted.signal)
  aborted.abort()
  await stopped
})
