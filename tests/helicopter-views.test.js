import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { height as heightText } from '../src/carto/units.js'
import { Flight } from '../src/flight-motion.js'
import { flightGround } from '../src/flight-ground.js'
import { landingZones } from '../src/flight-zones.js'
import { DROOP, LAMP, SHADOW, TILT, castAt, lampOn, strobeOn } from '../src/flight-model.js'
import { sunVector } from '../src/atmosphere.js'
import { dialAngle, instruments } from '../src/flight-instruments.js'
import { rules2 } from '../src/flight-rules2.js'
import { Touchdown } from '../src/touchdown.js'
import { flightTerrain } from '../src/flight-terrain.js'
import { W, H } from '../src/terrain.js'
import { dropFor, RING_RADIUS } from '../src/flight-sites.js'
import { library } from './nature.js'
import { grid } from './grid.js'

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { helicopterViews, PANEL } = await vite.ssrLoadModule('/src/helicopter-views.js')
const { compass } = await vite.ssrLoadModule('/src/compass.js')
await vite.close()

const ground = flightGround(grid)
const { x, z } = dropFor('logan-pass')
const y = ground.height(x, z)
const parked = { x, y, z, heading: -Math.PI / 2, rotor: 1, rotorAngle: 26 }
const drifting = {
  ...parked,
  y: y + 6.25,
  vx: 3,
  vz: 4,
  vy: -1.2,
  pitch: Math.PI / 9,
  bank: -Math.PI / 9,
}
const bearing = (2 + 1 / 3) * Math.PI

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-5, actual + ' vs ' + expected)
}

async function fixture(t, pose = parked, surface = ground) {
  const model = await library('helicopter')
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, 16 / 9, 0.16, 35000)
  const flight = new Flight(ground, pose)
  const labels = [],
    rotations = [],
    translations = []
  const context = {
    fillText(text) {
      labels.push(text)
    },
    rotate(angle) {
      rotations.push(angle)
    },
    translate(x, y) {
      translations.push([x, y])
    },
    createRadialGradient() {
      return { addColorStop() {} }
    },
    fillRect() {},
    save() {},
    restore() {},
    scale() {},
    beginPath() {},
    arc() {},
    clip() {},
  }
  const pen = new Proxy(context, { get: (o, k) => o[k] ?? (() => {}) })
  globalThis.document = { createElement: () => ({ getContext: () => pen }) }
  t.after(() => delete globalThis.document)
  const views = helicopterViews(scene, model, surface)
  translations.length = 0
  const part = (name) => scene.getObjectByName(name)
  const frame = () => views.frame(camera, flight, bearing)
  return { views, scene, model, part, camera, flight, frame, labels, rotations, translations }
}

test('the real cabin and gear follow the contact solver as the two blades spin up independently', async (t) => {
  const { flight, part, frame } = await fixture(t, drifting)
  const main = part('MainRotor'),
    tail = part('TailRotor')
  const mainDisc = part('MainRotorDisc'),
    tailDisc = part('TailRotorDisc')
  flight.rotor = 0.04
  frame()
  near(main.rotation.y, flight.rotorAngle)
  near(tail.rotation.x, 5 * flight.rotorAngle)
  assert.ok(main.visible && tail.visible && !mainDisc.visible && !tailDisc.visible)
  flight.rotor = 0.4
  frame()
  assert.ok(main.material.opacity > 0 && main.material.opacity < 1)
  near(main.material.opacity + mainDisc.material.opacity, 1)
  assert.ok(!tail.visible && tailDisc.visible)
  flight.rotor = 1
  frame()
  assert.ok(!main.visible && mainDisc.visible)
  assert.equal(part('Hardware').material.opacity, 1)
  assert.ok(mainDisc.position.equals(main.position) && tailDisc.position.equals(tail.position))
  for (const name of ['PortAndBeacon', 'Starboard', 'TailLight'])
    assert.ok(part(name).visible && part(name).material.emissiveIntensity > 0)
  const { skids } = ground.footprint(flight)
  for (const [i, name] of ['SkidFrontL', 'SkidRearL', 'SkidFrontR', 'SkidRearR'].entries())
    near(part(name).getWorldPosition(new T.Vector3()).distanceTo(skids[i]), 0)
})

test('measured contact, draped shadow and powered powder agree at the snow surface', async (t) => {
  const { flight, part, frame } = await fixture(t)
  frame()
  assert.ok(ground.footprint(flight).supported)
  near(new T.Box3().setFromObject(part('Skids'), true).min.y, y)
  const shadow = part('ContactShadow')
  const powder = part('Downwash')
  assert.ok(shadow.visible && powder.visible)
  near(shadow.position.y, y)
  const opacity = powder.material.opacity
  const puff = new T.Matrix4()
  const radius = () => {
    powder.getMatrixAt(1, puff)
    return new T.Vector3().setFromMatrixPosition(puff).setY(0).length()
  }
  const start = radius()
  flight.rotorAngle += 1
  flight.power = 1
  frame()
  assert.ok(radius() > start && radius() < RING_RADIUS)
  assert.ok(powder.material.opacity > opacity)
  flight.y += 11
  frame()
  assert.ok(powder.material.opacity < opacity)
  flight.y += 45
  frame()
  assert.ok(!powder.visible && !shadow.visible)
})

test('rules 2 hides the old snow puffs for its own cloud and fades the shadow in flat light (#349)', async (t) => {
  const { views, camera, part, flight } = await fixture(t)
  views.frame(camera, flight, bearing)
  const shadow = part('ContactShadow').material
  const { opacity } = shadow
  assert.ok(part('Downwash').visible)
  const two = { ...flight.pose(), height: 0, speed: 0, altitude: flight.y, track: 0, power: 1, rules: 2 }
  views.frame(camera, { ...two, lean: { pitch: 0, bank: 0 }, shade: 0.3 }, bearing)
  assert.ok(!part('Downwash').visible)
  near(shadow.opacity, 0.3 * opacity)
})

test('cockpit attitude, compass, ground speed and vertical readings use the supplied frame', async (t) => {
  const { flight, views, frame, labels, rotations, translations } = await fixture(t, drifting)
  assert.equal(views.cycle(), 'cockpit')
  const panel = frame()
  for (const key of ['pitch', 'bank', 'heading', 'speed', 'vy', 'height', 'altitude'])
    assert.equal(panel[key], flight[key])
  assert.equal(panel.bearing, bearing)
  // The ball turns last; before it the compass arc's bearing bug and track mark (#293),
  // each a turn from the nose clamped to the arc's ends and scaled round it.
  assert.equal(rotations.at(-1), -flight.bank)
  assert.deepEqual(translations.at(-1), [0, flight.pitch * 300])
  const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
  const clampArc = (a) => Math.max(-PANEL.arc.span, Math.min(PANEL.arc.span, a)) * PANEL.arc.scale
  assert.deepEqual(rotations.slice(0, -1), [
    clampArc(turn(flight.heading, bearing)),
    clampArc(turn(flight.heading, flight.track)),
  ])
  assert.deepEqual(labels.slice(0, 10), [
    'DESTINATION',
    '—',
    'GROUND',
    '5.0 m/s',
    'VERTICAL',
    '-1.2 m/s',
    'HEIGHT',
    '6.3 m',
    'ALTITUDE',
    heightText(flight.altitude),
  ])
  // The heading box tops the compass arc; scale labels are tens of degrees or N, E, S and W.
  assert.equal(labels.at(-1), '270°')
  for (const l of labels.slice(10, -1)) assert.match(l, /^([NESW]|\d{1,2})$/)
  assert.equal(compass(-0.0001, 3), '000°')
})

test('the rules 2 cockpit readings draw the power, the hover mark, the wind and the slip (#356)', async (t) => {
  const { flight, views, camera, labels, rotations } = await fixture(t, drifting)
  flight.model = rules2
  Object.assign(flight, { power: 0.95, slip: 0.5, wind: { speed: 7, from: flight.heading + 1, density: 1 } })
  views.cycle()
  const contact = new Touchdown(flight)
  views.frame(camera, flight, bearing, undefined, { distance: 1200, contact })
  for (const word of ['WIND', '7', 'HIGH', '95%', 'RADAR', '6.3 m', 'SLOW', '5.0 m/s', 'AIR', '1.2 km'])
    assert.ok(labels.includes(word), word + ' in ' + labels)
  assert.ok(!labels.includes('DESTINATION'))
  assert.ok(rotations.includes(-flight.bank))
  assert.ok(rotations.some((a) => Math.abs(a - 1 - Math.PI) < 1e-9))
  assert.ok(rotations.includes(dialAngle(instruments(flight).hover)))
})

test('the cockpit ball and the chase wings show the same physical attitude while the hold leans the cabin', async (t) => {
  const { flight, model, views, camera, rotations, translations } = await fixture(t, drifting)
  flight.model = rules2
  flight.rules = 2
  rules2.init(flight)
  flight.restore(drifting)
  flight.leanPitch = 0.05
  flight.leanBank = 0.07
  const contact = new Touchdown(flight)
  views.cycle()
  views.frame(camera, flight, bearing, undefined, { contact })
  assert.ok(Math.abs(model.rotation.z + flight.bank) > 0.01, 'the drawn cabin leans')
  assert.ok(rotations.includes(-flight.bank))
  assert.ok(translations.some(([, down]) => down === flight.pitch * 300))
  rotations.length = translations.length = 0
  rules2.horizon(document.createElement('canvas').getContext('2d'), contact, camera, true, () => [0, 0])
  assert.ok(rotations.includes(flight.bank))
  assert.ok(translations.some(([, up]) => up === -flight.pitch * 160))
})

for (const [name, pose] of [
  ['drifting', drifting],
  ['landed', parked],
]) {
  for (const [w, h] of [
    [390, 844],
    [844, 390],
  ]) {
    test(`${name} at ${w}×${h} keeps the aircraft, panel and landing circle visible`, async (t) => {
      const { camera, flight, views, frame, part, model } = await fixture(t, pose)
      Object.freeze(flight)
      camera.aspect = w / h
      function project(p) {
        const v = new T.Vector3().copy(p).project(camera)
        assert.ok(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 1, JSON.stringify(v))
        return v
      }
      assert.equal(views.view, 'chase')
      const readings = frame()
      const chase = camera.matrixWorld.clone()
      near(Math.hypot(camera.position.x - flight.x, camera.position.z - flight.z), 17)
      near(new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).y, 0)
      for (const mesh of model.children) {
        if (!mesh.isMesh || mesh.name.endsWith('Disc')) continue
        const pos = mesh.geometry.attributes.position
        for (let i = 0; i < pos.count; i++)
          project(new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld))
      }

      assert.equal(views.cycle(), 'cockpit')
      assert.deepEqual(frame(), readings)
      near(camera.position.distanceTo(part('PilotEye').getWorldPosition(new T.Vector3())), 0)
      const panel = part('InstrumentPanel')
      const corner = (x, y) => project(panel.localToWorld(new T.Vector3(x, y, 0)))
      for (const v of [-0.18, 0.18]) {
        const pixels = ((corner(0.51, v).x - corner(-0.51, v).x) * w) / 2
        assert.ok(pixels > 260)
      }
      const forward = new T.Vector3(Math.sin(flight.heading), 0, -Math.cos(flight.heading))
      project(camera.position.clone().addScaledVector(forward, 1000))

      assert.equal(views.cycle(), 'downward')
      assert.deepEqual(frame(), readings)
      assert.ok(part('Skids').visible && !part('Cabin').visible)
      near(project(flight).x, 0)
      near(project(flight).y, 0)
      const nose = project(new T.Vector3().copy(flight).add(forward))
      near(nose.x, 0)
      assert.ok(nose.y > 0)
      for (let a = 0; a < Math.PI * 2; a += 0.1)
        project({ x: x + Math.cos(a) * RING_RADIUS, y, z: z + Math.sin(a) * RING_RADIUS })
      assert.equal(views.cycle(), 'chase')
      assert.deepEqual(frame(), readings)
      assert.ok(camera.matrixWorld.equals(chase) && part('Cabin').visible)
    })
  }
}

test('settled on the Piegan Shoulder slope both drawn runners rest on the snow (#347)', async (t) => {
  const slope = flightGround(grid, landingZones({ handling: 'standard' }))
  const site = dropFor('piegan-shoulder')
  // The pad falls 4° to the right of the approach heading.
  const pose = {
    x: site.x,
    z: site.z,
    y: slope.height(site.x, site.z),
    heading: site.heading,
    bank: 4 * T.MathUtils.DEG2RAD,
  }
  pose.y -= slope.footprint({ pitch: 0, ...pose }).skidGap
  const { part, frame } = await fixture(t, { ...pose, rotor: 1 }, slope)
  frame()
  // The lowest drawn point of each runner, against the tilted snow under it.
  const low = [Infinity, Infinity]
  part('Skids').traverse((mesh) => {
    if (!mesh.isMesh) return
    const points = mesh.geometry.attributes.position
    for (let i = 0; i < points.count; i++) {
      const local = new T.Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld)
      const right =
        (local.x - pose.x) * Math.cos(pose.heading) + (local.z - pose.z) * Math.sin(pose.heading) > 0
      low[+right] = Math.min(low[+right], local.y - slope.height(local.x, local.z))
    }
  })
  for (const gap of low) assert.ok(Math.abs(gap) < 0.02, String(low))
})

test('the downward camera frames the ring the ground reports, smaller rings closer (#346)', async (t) => {
  const heights = []
  for (const ring of [undefined, 8]) {
    const surface = ring ? { ...ground, ring: () => ring } : ground
    const { camera, views, frame } = await fixture(t, drifting, surface)
    while (views.view !== 'downward') views.cycle()
    frame()
    heights.push(camera.position.y - drifting.y)
  }
  near(heights[0], (RING_RADIUS + 4) / 0.55)
  near(heights[1], (8 + 4) / 0.55)
})

test('chase camera samples only the rendered grid at all four flight edges', async (t) => {
  const material = new T.MeshBasicMaterial()
  const terrain = flightTerrain(new T.Group(), ground, material)
  t.after(() => {
    terrain.dispose()
    material.dispose()
  })
  const samples = []
  const surface = {
    ...ground,
    height(x, z) {
      const height = terrain.height(x, z)
      assert.ok(Number.isFinite(height), `height at ${x}, ${z}`)
      samples.push([x, z])
      return height
    },
  }
  const { camera, flight, frame, model, views } = await fixture(t, parked, surface)
  t.after(() => views.dispose())
  for (const [x, z, heading] of [
    [12, 56000, Math.PI / 2 + 0.22],
    [W - 12, 56000, -Math.PI / 2 + 0.1],
    [60000, 12, Math.PI + 0.1],
    [60000, H - 12, 0.1],
  ]) {
    flight.restore({ ...parked, x, z, y: Math.max(terrain.height(x, z), ground.height(x, z)) + 40, heading })
    const pose = flight.pose()
    samples.length = 0
    frame()
    assert.equal(samples.length, 3)
    assert.ok(camera.position.x >= 0 && camera.position.x <= W)
    assert.ok(camera.position.z >= 0 && camera.position.z <= H)
    assert.ok(Math.hypot(camera.position.x - x, camera.position.z - z) < 17)
    assert.ok(camera.position.toArray().every(Number.isFinite))
    assert.ok(camera.quaternion.toArray().every(Number.isFinite))
    assert.ok(camera.matrixWorld.elements.every(Number.isFinite))
    assert.deepEqual(flight.pose(), pose)
    assert.deepEqual(model.position.toArray(), [pose.x, pose.y, pose.z])
  }
})

// The camera of rules 2 (#357), over the real snow and at the grid's edges.
test('the sprung chase camera stays over the snow and inside the grid while the aircraft is thrown about', async (t) => {
  const { camera, flight, frame } = await fixture(t)
  flight.model = rules2
  rules2.init(flight)
  for (const [x, z] of [
    [parked.x, parked.z],
    [12, 56000],
    [W - 12, 56000],
    [60000, 12],
    [60000, H - 12],
  ]) {
    flight.restore({ ...parked, x, z, y: ground.height(x, z) + 6 })
    for (let k = 0; k < 90; k++) {
      flight.clock += 1 / 30
      Object.assign(flight, { vx: 60 * Math.sin(k), vy: -20 * Math.cos(3 * k), vz: 60 * Math.cos(2 * k) })
      Object.assign(flight, { rough: 1, burst: 1, bank: 0.3 * Math.sin(k), overTorque: true })
      frame()
      const { x: cx, y: cy, z: cz } = camera.position
      assert.ok(cx >= 0 && cx <= W && cz >= 0 && cz <= H)
      assert.ok(cy >= ground.height(cx, cz) + 1, `${cy} over ${ground.height(cx, cz)}`)
    }
  }
})

test('with reduced motion every view of rules 2 is framed exactly as today', async (t) => {
  const { camera, flight, frame, views } = await fixture(t, drifting)
  for (const view of ['chase', 'cockpit', 'downward']) {
    assert.equal(views.view, view)
    flight.model = null
    frame()
    const today = [camera.fov, ...camera.matrixWorld.elements]
    flight.model = rules2
    Object.assign(flight, { reduceMotion: true, rough: 1, burst: 1, overTorque: true, clock: 3 })
    frame()
    assert.deepEqual([camera.fov, ...camera.matrixWorld.elements], today)
    flight.reduceMotion = false
    frame()
    if (view !== 'downward') assert.notDeepEqual([...camera.matrixWorld.elements], today.slice(1))
    views.cycle()
  }
})

for (const [w, h] of [
  [1280, 720],
  [390, 844],
])
  test(`under 25 m at ${w}×${h} the chase view keeps the skids, the ring's centre and the ground below in frame`, async (t) => {
    const { camera, flight, views } = await fixture(t)
    flight.model = rules2
    rules2.init(flight)
    camera.aspect = w / h
    for (const height of [2, 10, 20, 24]) {
      flight.restore({ ...parked, z: parked.z + 4, y: y + height })
      const contact = new Touchdown(flight)
      views.frame(camera, flight, bearing, undefined, { contact })
      const at = (p) => new T.Vector3(p.x, p.y, p.z).project(camera)
      const low = { x: flight.x, y: ground.height(flight.x, flight.z), z: flight.z }
      for (const p of [...contact.reading.skids, { x, y, z }, low]) {
        const v = at(p)
        assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1, height + ' m ' + JSON.stringify(v))
      }
    }
  })

test('the corner view draws only the skids from above and puts the model back', async (t) => {
  const { camera, flight, frame, views, part } = await fixture(t, drifting)
  frame()
  const inset = new T.PerspectiveCamera(58, 1)
  let drawn = 0
  views.below(inset, flight, () => {
    drawn++
    assert.ok(part('Skids').visible && !part('Cabin').visible)
  })
  assert.equal(drawn, 1)
  assert.ok(part('Cabin').visible)
  assert.ok(inset.position.y > flight.y && inset.getWorldDirection(new T.Vector3()).y < -0.999)
  assert.notDeepEqual(inset.position, camera.position)
})

// A rules 2 aircraft hovering `height` metres up, and a way to fly `seconds` of the view with the
// controls held.
async function hovering(t, height = 12) {
  const scene = await fixture(t)
  const { flight, views, camera } = scene
  flight.model = rules2
  rules2.init(flight)
  flight.restore({ ...parked, y: y + height })
  const contact = new Touchdown(flight)
  const fly = (controls = {}, seconds = 0) => {
    contact.controls = { pitch: 0, bank: 0, yaw: 0, lift: 0, ...controls }
    for (let i = 0; i <= seconds * 60; i++) {
      flight.clock = (flight.clock ?? 0) + (seconds && 1 / 60)
      views.frame(camera, flight, bearing, undefined, { contact })
    }
  }
  return { ...scene, contact, fly }
}

test('the rotor disc leans with the stick, lies flat without it and cones with power (#358)', async (t) => {
  const { part, flight, fly } = await hovering(t)
  const disc = part('MainRotorDisc')
  // The disc's own axis in the cabin's frame: which way the lift points.
  const axis = () => new T.Vector3(0, 0, 1).applyQuaternion(disc.quaternion)
  fly()
  near(axis().angleTo(new T.Vector3(0, 1, 0)), 0)
  for (const [stick, x, z] of [
    [{ pitch: 1 }, 0, -1],
    [{ pitch: -1 }, 0, 1],
    [{ bank: 1 }, 1, 0],
    [{ bank: -1 }, -1, 0],
  ]) {
    fly(stick, 0.35)
    const a = axis()
    assert.ok(a.x * x + a.z * z > 0.9 * Math.sin(TILT), JSON.stringify([stick, a]))
    assert.ok(a.angleTo(new T.Vector3(0, 1, 0)) <= TILT + 1e-6)
    fly({}, 2)
    near(axis().angleTo(new T.Vector3(0, 1, 0)), 0)
  }
  flight.power = 0
  fly()
  const flat = disc.scale.z
  flight.power = 1
  fly()
  near(flat, 0)
  near(Math.atan(disc.scale.z), (3 * Math.PI) / 180)
})

test('the blades hang 12 cm at rest and straighten as they turn', async (t) => {
  const { part, flight, fly } = await hovering(t, 0)
  const { position } = part('MainRotor').geometry.attributes
  const tip = Array.from({ length: position.count }, (_, i) => i).reduce((a, b) =>
    Math.hypot(position.getX(b), position.getZ(b)) > Math.hypot(position.getX(a), position.getZ(a)) ? b : a,
  )
  const straight = position.getY(tip)
  flight.rotor = 0
  fly()
  assert.ok(Math.abs(straight - position.getY(tip) - DROOP) < 0.002)
  flight.rotor = 0.2
  fly()
  near(position.getY(tip), straight)
})

test('the stick, lever and pedals follow the input in the cockpit', async (t) => {
  const { part, views, fly } = await hovering(t)
  views.view = 'cockpit'
  fly({ pitch: 1, bank: 1, yaw: 1, lift: 0 }, 1)
  // Forward and right at the grip, and the right pedal forward.
  const grip = new T.Vector3(0, 0.5, 0).applyQuaternion(part('Cyclic').quaternion)
  assert.ok(grip.z < -0.05 && grip.x > 0.05)
  assert.ok(part('PedalR').rotation.x < 0 && part('PedalL').rotation.x > 0)
  const level = part('Collective').rotation.x
  fly({ lift: 1 }, 1)
  near(part('Cyclic').rotation.x, 0)
  assert.ok(part('Collective').rotation.x > level)
})

test('the landing light comes on below 60 m, and the strobe flashes twice in 1.2 s', async (t) => {
  const { part, flight, fly } = await hovering(t, LAMP.height + 1)
  fly()
  const lamp = part('LandingLamp')
  assert.equal(lamp.intensity, 0)
  assert.equal(part('LandingPool').visible, false)
  flight.restore({ ...parked, y: y + 20 })
  fly()
  assert.ok(lamp.intensity > 0 && part('LandingPool').visible && !lamp.castShadow)
  near(lamp.angle, (17.5 * Math.PI) / 180)
  assert.equal(lampOn(60), 0)
  assert.equal(lampOn(54), 1)
  let flashes = 0
  for (let i = 1; i <= 1200; i++) if (strobeOn(i / 1000) && !strobeOn((i - 1) / 1000)) flashes++
  // The flash that starts the cycle is counted as it comes round again.
  assert.equal(flashes, 2)
  flight.clock = 1.2 * 5 + 0.01
  fly()
  assert.ok(part('StrobeFlash').visible)
  flight.reduceMotion = true
  fly()
  assert.equal(part('StrobeFlash').visible, false)
})

test('both shadows fall along the sun and show up to 120 m', async (t) => {
  const { part, flight, fly } = await hovering(t, 40)
  fly()
  const { position, visible } = part('ContactShadow')
  assert.ok(visible)
  const dx = position.x - flight.x,
    dz = position.z - flight.z
  near(Math.atan2(dx, dz), Math.atan2(-sunVector.x, -sunVector.z))
  const slope = Math.hypot(dx, dz) / (flight.y - position.y)
  assert.ok(Math.abs(slope - Math.hypot(sunVector.x, sunVector.z) / sunVector.y) < 0.01)
  assert.ok(part('RotorShadow').visible)
  const level = { height: () => 0 }
  assert.deepEqual(castAt({ x: 900, y: 0, z: 900 }, level), { x: 900, z: 900, reach: SHADOW })
  flight.restore({ ...parked, y: y + SHADOW + 1 })
  fly()
  assert.ok(!part('ContactShadow').visible && !part('RotorShadow').visible)
})

test('the door on the group’s side slides aft while they are out, clear of the cabin', async (t) => {
  const { part, flight, contact, fly } = await hovering(t, 0)
  const at = part('DoorL').position.clone(),
    other = part('DoorR').position.clone()
  fly({}, 0.1)
  assert.ok(part('DoorL').position.equals(at))
  contact.stage = {}
  flight.huddle = { out: 0.4 }
  fly({}, 1)
  assert.ok(part('DoorL').position.z > at.z + 1 && part('DoorL').position.x < at.x)
  assert.ok(part('DoorR').position.equals(other))
  contact.stage = flight.huddle = null
  fly({}, 1)
  assert.ok(part('DoorL').position.equals(at))
})

for (const rules of [1, 2])
  test(`disposal under rules ${rules} releases shared GLB materials once, all canvas textures, geometry and instances`, async (t) => {
    const { scene, views, frame, fly } = await (rules === 2 ? hovering : fixture)(t)
    ;(fly ?? frame)()
    const resources = new Set()
    scene.traverse((m) => {
      if (!m.geometry) return
      resources.add(m.geometry).add(m.material)
      if (m.isInstancedMesh) resources.add(m)
      if (m.material.map) resources.add(m.material.map)
    })
    for (const r of resources) r.addEventListener('dispose', () => assert.ok(resources.delete(r)))
    views.dispose()
    assert.equal(scene.children.length, 0)
    assert.equal(resources.size, 0)
  })
