import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { loadGround, onApproach } from '../scripts/flight/pilot.mjs'
import { airUniforms } from '../src/atmosphere.js'
import { createAir } from '../src/flight-air.js'
import { gradeFor } from '../src/flight-grades.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { siteById, sites } from '../src/flight-sites.js'
import { SPRITES, createScenery, flatten } from '../src/flight-snow.js'
import {
  FLAT_REACH,
  blow,
  clarity,
  clearAir,
  cloudFor,
  stakeOpacity,
  stakeSpot,
  staked,
  veilFor,
} from '../src/flight-whiteout.js'

const ground = loadGround(2)
const brown = siteById('drop-mount-brown')
const DEG = Math.PI / 180

// A hover held `up` metres over a site, stepping only the cloud unless `air` flies the wind.
function hover(id, { up = 3, handling = 'standard', airspeed = 0, power = 0.8, objective } = {}) {
  const site = siteById(id)
  const flight = {
    ground,
    x: site.x,
    z: site.z,
    height: up,
    heading: site.heading,
    handling,
    airspeed,
    power,
    wind: null,
    objective: objective ?? site.courses[0],
  }
  clearAir(flight)
  return flight
}
const seconds = (flight, t, lift = 0.1, hz = 90) => {
  for (let i = 0; i < Math.round(t * hz); i++) blow(flight, 1 / hz, lift)
  return flight.cloud
}

test('the cloud needs powder, power, a low hover and little airspeed (#349)', () => {
  const full = { powder: 1, power: 0.8, height: 2, airspeed: 1 }
  assert.equal(cloudFor(full), 1)
  assert.equal(cloudFor({ ...full, height: 18 }), 0)
  assert.equal(cloudFor({ ...full, height: 40 }), 0)
  assert.equal(cloudFor({ ...full, powder: 0 }), 0)
  assert.equal(cloudFor({ ...full, power: 0 }), 0)
  assert.equal(cloudFor({ ...full, airspeed: 10 }), 0)
  assert.ok(cloudFor({ ...full, airspeed: 8 }) < cloudFor(full))
  let last = Infinity
  for (let height = 2; height <= 18; height++) {
    const cloud = cloudFor({ ...full, height })
    assert.ok(cloud < last || cloud === 1, 'thinner at ' + height)
    last = cloud
  }
})

test('a 3 m hover over deep powder reaches 0.9 in 1.5 to 2.5 s and a go-around clears slower', () => {
  const flight = hover('drop-mount-brown')
  let t = 0
  while (flight.cloud < 0.9 && t < 10) {
    blow(flight, 1 / 90, 0.1)
    t += 1 / 90
  }
  assert.ok(t >= 1.5 && t <= 2.5, t.toFixed(2) + ' s')
  // Climbing away: a second later it has lost only a quarter.
  const before = flight.cloud
  flight.height = 30
  assert.ok(Math.abs(before - seconds(flight, 1) - 0.25) < 0.01)
  assert.equal(seconds(flight, 4), 0)
})

test('the cloud is the same at 30, 60 and 120 Hz and scales with Handling', () => {
  const at = (hz) => seconds(hover('drop-mount-brown'), 1.2, 0.1, hz)
  assert.ok(Math.abs(at(30) - at(120)) < 1e-9 && Math.abs(at(60) - at(120)) < 1e-9)
  const steady = (handling) => seconds(hover('drop-lake-mcdonald', { handling, power: 1 }), 10)
  assert.ok(Math.abs(steady('assisted') - steady('standard') / 2) < 1e-9)
  assert.ok(Math.abs(steady('expert') - steady('standard') * 1.25) < 1e-9)
})

test('the whiteout grows with the pilot grade: none to grade 4, then Mount Brown the worst', () => {
  const drops = sites.filter((s) => s.role === 'drop')
  const veil = new Map()
  for (const site of drops) {
    const flight = hover(site.id)
    seconds(flight, 12)
    veil.set(gradeFor(site.id).grade, flight.veil)
  }
  for (const [grade, v] of veil) {
    if (grade <= 4) assert.equal(v, 0, 'grade ' + grade)
    else if (grade < 6) assert.ok(v < 0.05, 'grade ' + grade)
    else assert.ok(v > 0.1, 'grade ' + grade + ' ' + v)
  }
  assert.equal(Math.max(...veil.values()), veil.get(12))
  assert.ok(veil.get(12) > 0.7)
})

test('parked with the lift down the cloud clears; the toe-in and a take-off keep it up', () => {
  const flight = hover('drop-mount-brown', { up: 0 })
  assert.equal(seconds(flight, 3, 0), 0)
  assert.ok(seconds(flight, 3, 0.4) > 0.9)
  assert.equal(seconds(flight, 5, 0), 0)
})

test('the veil is thinner with the nose into the wind and never steps faster than half a second', () => {
  const wind = { speed: 6, from: 1 }
  assert.equal(veilFor(1, 1 + Math.PI, wind), 0.75)
  assert.ok(Math.abs(veilFor(1, 1 + 25 * DEG, wind) - 0.45) < 1e-12)
  assert.equal(veilFor(1, 1 - 60 * DEG, wind), 0.75)
  assert.equal(veilFor(1, 1, null), 0.75)
  assert.equal(veilFor(0, 1, wind), 0)
  const flight = hover('drop-mount-brown')
  let last = 0
  for (let i = 0; i < 900; i++) {
    // Spinning the nose through the wind is the fastest change there is.
    flight.wind = wind
    flight.heading += 0.05
    blow(flight, 1 / 90, 0.1)
    assert.ok(Math.abs(flight.veil - last) <= 1.5 / 90 + 1e-12)
    last = flight.veil
  }
})

test('flat light covers 3 km round Lake McDonald and Mount Brown and thins the contact shadow', () => {
  const lit = (site, out) => {
    const flight = hover(site, { up: 200 })
    flight.x += out
    blow(flight, 1 / 90, 0)
    return flight
  }
  for (const id of ['drop-lake-mcdonald', 'drop-mount-brown']) {
    assert.equal(lit(id, 0).flat, 1)
    assert.ok(Math.abs(lit(id, 0).shade - 0.3) < 1e-12)
  }
  const far = hover('drop-mount-brown', { up: 200 })
  // Away from every site, whatever the leg.
  Object.assign(far, { x: brown.x, z: brown.z - 60000 })
  clearAir(far)
  assert.ok(sites.every((s) => Math.hypot(s.x - far.x, s.z - far.z) > FLAT_REACH))
  blow(far, 1 / 90, 0)
  assert.deepEqual([far.flat, far.shade], [0, 1])
  for (const id of ['drop-bowman-lake', 'drop-rising-wolf', 'hidden-lake-overlook'])
    assert.equal(lit(id, 0).flat, 0, id)
  // Flying in, it closes over two seconds or more.
  const flight = lit('drop-mount-brown', 0)
  flight.x += 60000
  blow(flight, 0.1, 0)
  assert.ok(Math.abs(flight.flat - 0.95) < 1e-9)
})

test('the stake stands 4 m left of the centre at every drop from grade 6, off the obstacle map', () => {
  const marked = sites.filter(staked)
  assert.deepEqual(
    marked.map((s) => gradeFor(s.id).grade).sort((a, b) => a - b),
    [6, 7, 8, 9, 10, 11, 12, 13, 14],
  )
  for (const site of marked) {
    const spot = stakeSpot(site)
    const dx = spot.x - site.x,
      dz = spot.z - site.z
    const right = dx * Math.cos(site.heading) + dz * Math.sin(site.heading)
    const ahead = dx * Math.sin(site.heading) - dz * Math.cos(site.heading)
    assert.ok(Math.abs(right + 4) < 1e-9 && Math.abs(ahead + 1) < 1e-9)
    assert.equal(ground.obstacle(spot.x, spot.z), ground.height(spot.x, spot.z))
    assert.equal(ground.ringAt(spot.x, spot.z), site)
  }
  assert.equal(stakeOpacity(0), 1)
  assert.equal(stakeOpacity(1), 0.6)
})

test('on Expert the plan-view instrument fades with the cloud', () => {
  assert.equal(clarity({ handling: 'expert', cloud: 0.7 }), 1 - 0.7)
  assert.equal(clarity({ handling: 'standard', cloud: 0.7 }), 1)
})

test('a real rules 2 flight carries the cloud, and a restore clears it', () => {
  const air = createAir(ground)
  const pose = { x: brown.x, z: brown.z, y: ground.height(brown.x, brown.z) + 3, heading: 0, rotor: 1 }
  const flight = new Flight(ground, pose, { model: rules2, air })
  flight.objective = 'mount-brown'
  for (let i = 0; i < 240; i++) {
    flight.update(1 / 60, { lift: 0.1 })
    Object.assign(flight, pose, { vx: 0, vy: 0, vz: 0, pitch: 0, bank: 0 })
  }
  assert.ok(flight.cloud > 0.4 && flight.veil > 0, String(flight.cloud))
  assert.equal(flight.flat, 1)
  flight.restore(pose)
  assert.deepEqual([flight.cloud, flight.veil, flight.flat, flight.shade], [0, 0, 1, 1 - 0.7])
  // Rules 1 has none of it.
  const one = new Flight(ground, pose)
  one.update(1 / 60, { lift: 0.1 })
  assert.ok(!('cloud' in one) && !('flat' in one) && !('shade' in one))
})

function scenery() {
  const scene = new T.Scene(),
    group = new T.Group(),
    sun = new T.DirectionalLight(0xffffff, 2)
  const sky = new T.Object3D()
  group.add(sky, sun)
  scene.add(group)
  const air = airUniforms({ start: 3700, finish: 970 })
  const park = { sky, air, height: ground.height, revision: 0 }
  const views = { view: 'chase' }
  const drawn = createScenery(scene, ground, createAir(ground), park, views)
  const part = (name) => scene.getObjectByName(name)
  const flight = new Flight(ground, onApproach('drop-mount-brown', 20), { model: rules2 })
  flight.objective = 'mount-brown'
  flight.update(1 / 60, {})
  return { scene, sun, air, views, drawn, part, flight }
}

test('the veil is one draw after the snow, stays outside the cabin and leaves the downward view', () => {
  const { views, drawn, part, flight } = scenery()
  Object.assign(flight, { cloud: 1, veil: 0.75 })
  drawn.update(flight, 1 / 60)
  const veil = part('WhiteoutVeil'),
    snow = part('RotorSnow'),
    stake = part('LandingStake')
  assert.ok(snow.visible && snow.geometry.instanceCount <= 220)
  assert.equal(snow.geometry.instanceCount, SPRITES)
  assert.ok(veil.visible)
  assert.equal(veil.material.uniforms.opacity.value, 0.75)
  // The stake draws over the veil at 60%.
  assert.ok(stake.visible && stake.renderOrder > veil.renderOrder && veil.renderOrder > snow.renderOrder)
  assert.equal(stake.material.opacity, 0.6)
  const camera = new T.PerspectiveCamera(66, 16 / 9, 0.16, 35000)
  const depth = () => {
    veil.onBeforeRender(null, null, camera)
    return veil.material.uniforms.depth.value
  }
  assert.equal(depth(), -1)
  views.view = 'cockpit'
  drawn.update(flight, 1 / 60)
  // Behind the instrument panel about a metre ahead, in front of the snow outside.
  const at = (d) => new T.Vector3(0, 0, -d).applyMatrix4(camera.projectionMatrix).z
  assert.ok(depth() > at(1.5) && depth() < at(5))
  views.view = 'downward'
  drawn.update(flight, 1 / 60)
  assert.ok(!veil.visible && snow.visible && stake.visible)
})

test('reduced motion holds the rolling snow still and keeps the veil', () => {
  const { drawn, part, flight } = scenery()
  Object.assign(flight, { cloud: 1, veil: 0.75 })
  drawn.update(flight, 0)
  const phase = part('RotorSnow').material.uniforms.phase
  flight.clock += 0.5
  drawn.update(flight, 0)
  const rolling = phase.value
  assert.ok(rolling > 0)
  flight.reduceMotion = true
  flight.clock += 0.5
  drawn.update(flight, 0)
  assert.equal(phase.value, rolling)
  assert.ok(part('WhiteoutVeil').visible)
})

test('flat light dims the sun and closes the mist, and clears again', () => {
  const { sun, air, drawn, flight, scene } = scenery()
  assert.equal(flight.flat, 1)
  drawn.update(flight, 0)
  assert.ok(sun.intensity < 1 && air.fogBank.value.z > 0 && air.mistLimit.value > 0.8)
  flight.flat = 0
  drawn.update(flight, 0)
  assert.equal(sun.intensity, 2)
  assert.deepEqual([air.vapor.value, air.fogBank.value.x, air.mistLimit.value], [0.64, 1040, 0])
  const left = scene.children.length
  drawn.dispose()
  assert.ok(scene.children.length === 1 && left > 1)
})

test('the flat-light patch finds the terrain shader it edits', async () => {
  const { readFileSync } = await import('node:fs')
  const source = readFileSync(new URL('../src/mountains.js', import.meta.url), 'utf8')
  const material = { uniforms: {}, fragmentShader: source.slice(source.indexOf('fragmentShader: `')) }
  const uniform = flatten(material)
  assert.equal(material.uniforms.flatLight, uniform)
  assert.match(material.fragmentShader, /uniform float flatLight;/)
  assert.match(material.fragmentShader, /flatLight\*smoothstep[\s\S]*aerial\(color,pos\)/)
})

test('a flight that starts at a flat-light site is drawn in it from the first frame', () => {
  const at = { x: brown.x, z: brown.z, y: ground.height(brown.x, brown.z), heading: 0 }
  const flight = new Flight(ground, at, { model: rules2 })
  const from = [flight.flat, flight.shade]
  assert.deepEqual(from, [1, 1 - 0.7])
  const { sun, drawn } = scenery()
  drawn.update(flight, 0)
  const { intensity } = sun
  flight.update(1 / 60, {})
  drawn.update(flight, 0)
  assert.deepEqual([flight.flat, flight.shade], from)
  assert.equal(sun.intensity, intensity)
})
