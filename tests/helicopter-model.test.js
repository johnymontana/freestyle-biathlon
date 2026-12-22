import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import { MAIN_ROTOR, SKID_POINTS, TAIL_ROTOR } from '../src/airframe.js'
import { library } from './nature.js'

const scene = await library('helicopter')
scene.updateMatrixWorld()
const part = (name) => scene.getObjectByName(name)

function vertices(mesh) {
  const positions = mesh.geometry.attributes.position
  return Array.from({ length: positions.count }, (_, i) =>
    new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld),
  )
}

test('the four contact markers coincide with the ends of the flat runners in metres', () => {
  const contacts = vertices(part('Skids')).filter((p) => p.y < 1e-5)
  assert.ok(Math.abs(new Box3().setFromObject(scene, true).min.y) < 1e-5)
  const anchors = ['SkidFrontL', 'SkidRearL', 'SkidFrontR', 'SkidRearR']
  for (const [i, name] of anchors.entries()) {
    const point = part(name).getWorldPosition(new Vector3())
    assert.ok(point.distanceTo(SKID_POINTS[i]) < 1e-5, name)
    assert.ok(
      contacts.some((p) => p.distanceTo(point) < 1e-5),
      name,
    )
  }
  for (const p of contacts) assert.ok(SKID_POINTS.some((q) => p.distanceTo(q) < 1e-5))
})

test('independent rotor hubs turn around the measured main and tail axes', () => {
  const main = part('MainRotor')
  const tail = part('TailRotor')
  for (const [rotor, axis, hub] of [
    [main, 'y', MAIN_ROTOR],
    [tail, 'x', TAIL_ROTOR],
  ]) {
    assert.equal(rotor.parent, scene)
    assert.ok(rotor.position.distanceTo(hub) < 1e-5)
    assert.ok(rotor.quaternion.angleTo(scene.quaternion) < 1e-5)
    const radii = vertices(rotor).map((p) => {
      p.sub(hub)
      p[axis] = 0
      return p.length()
    })
    assert.ok(Math.abs(Math.max(...radii) - hub.radius) < 0.001)
  }
})

test('both blade sweeps clear the airframe, one another and the ground', () => {
  const main = MAIN_ROTOR
  const tail = TAIL_ROTOR
  assert.ok(tail.z - tail.radius > main.z + main.radius)
  assert.ok(tail.y - tail.radius > 1.19)
  for (const mesh of scene.children) {
    if (!mesh.isMesh || ['MainRotor', 'TailRotor'].includes(mesh.name)) continue
    for (const p of vertices(mesh)) {
      // Omit the central shafts where the rotors attach.
      const r = Math.hypot(p.x - main.x, p.z - main.z)
      if (r > 0.34 && r <= main.radius) assert.ok(p.y < main.y - 0.03, mesh.name)
      const t = Math.hypot(p.y - tail.y, p.z - tail.z)
      if (t > 0.12 && t <= tail.radius) assert.ok(p.x < tail.x - 0.015, mesh.name)
    }
  }
})

test('the seat has a clear horizon and room for a 1.02 × 0.36 m instrument display', () => {
  const eye = part('PilotEye').getWorldPosition(new Vector3())
  const ray = new Raycaster(eye, new Vector3(0, -1, 0))
  const [seat] = ray.intersectObject(scene)
  assert.equal(seat.object, part('PilotSeat'))
  assert.ok(seat.distance > 0.6 && seat.distance < 0.9)
  for (const x of [-0.35, 0, 0.35]) {
    ray.set(eye, new Vector3(x, 0, -1).normalize())
    assert.equal(ray.intersectObject(scene).length, 0)
  }
  const panel = part('InstrumentPanel')
  const normal = panel.getWorldDirection(new Vector3())
  assert.ok(normal.dot(eye.clone().sub(panel.position).normalize()) > 0.95)
  for (const x of [-0.51, 0, 0.51]) {
    for (const y of [-0.18, 0, 0.18]) {
      const offset = panel.localToWorld(new Vector3(x, y, 0)).sub(eye)
      const distance = offset.length()
      ray.set(eye, offset.normalize())
      const [hit] = ray.intersectObject(scene)
      assert.equal(hit.object, part('Hardware'))
      assert.ok(hit.distance > distance && hit.distance < distance + 0.02)
    }
  }
})

test('the moving controls, doors and lights are pivoted at their own bases, level with the cabin (#358)', () => {
  for (const [name, x, y, z] of [
    ['Cyclic', 0, 0.74, -0.99],
    ['Collective', -0.33, 0.75, -0.35],
    ['PedalL', -0.17, 0.75, -1.44],
    ['PedalR', 0.17, 0.75, -1.44],
    ['DoorL', -0.95, 1.5, 0.1],
    ['DoorR', 0.95, 1.5, 0.1],
    ['LandingLight', 0, 0.42, -1.32],
    ['Strobe', 0, 3, 6.99],
  ]) {
    const node = part(name)
    assert.equal(node?.parent, scene, name)
    assert.ok(node.quaternion.angleTo(scene.quaternion) < 1e-5, name)
    assert.ok(node.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-5, name)
    assert.ok(node.position.distanceTo(new Vector3(x, y, z)) < 1e-5, name)
    const box = new Box3().setFromObject(node, true).expandByScalar(0.1)
    assert.ok(box.containsPoint(node.position), name + ' turns about its own base')
  }
  const left = new Box3().setFromObject(part('DoorL'), true),
    right = new Box3().setFromObject(part('DoorR'), true)
  assert.ok(left.max.x < -0.5 && right.min.x > 0.5)
})

test('the landing light hangs below the belly, over the skids and outside both rotor sweeps', () => {
  const lens = new Box3().setFromObject(part('LandingLight'), true)
  const belly = new Box3().setFromObject(part('Cabin'), true)
  assert.ok(lens.max.y < belly.min.y + 0.05, lens.max.y + ' under ' + belly.min.y)
  assert.ok(lens.min.y > 0.3)
  assert.ok(lens.max.y < MAIN_ROTOR.y - 1)
  assert.ok(lens.max.z < TAIL_ROTOR.z - TAIL_ROTOR.radius)
})

test('the bear paws stay above the four contact ends, and the whole model within its budget', () => {
  const low = vertices(part('Skids')).filter((p) => p.y < 0.01)
  for (const p of low)
    assert.ok(SKID_POINTS.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.05) || p.y > 0, JSON.stringify(p))
  let triangles = 0
  scene.traverse((o) => {
    if (o.geometry) triangles += o.geometry.index.count / 3
    if (o.material) assert.equal(o.material.map, null, 'no textures')
  })
  assert.ok(triangles < 18000, triangles + ' triangles')
})
