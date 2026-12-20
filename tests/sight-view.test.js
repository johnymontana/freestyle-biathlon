import test from 'node:test'
import assert from 'node:assert/strict'
import { Object3D, PerspectiveCamera, Vector3 } from 'three'
import { sightView } from '../src/sight-view.js'

const W = 1280,
  H = 720,
  unit = 0.01

function setup() {
  const camera = new PerspectiveCamera(10, W / H, 0.1, 500)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const anchor = new Object3D()
  anchor.position.set(0, 0, -50)
  anchor.updateMatrixWorld()
  return { camera, anchor, plain: new PerspectiveCamera() }
}
const at = (anchor, x, y, camera) => anchor.localToWorld(new Vector3(x * unit, y * unit, 0)).project(camera)

test("reduce motion's sight shift lasts one frame and never reaches the plain picture (#318)", () => {
  const { camera, anchor, plain } = setup()
  const fresh = camera.projectionMatrix.clone()
  const hold = { x: 0.6, y: -0.4 }
  sightView(camera, plain, { anchor, unit, hold, width: W, height: H })
  assert.ok(camera.view.enabled, 'the view moves by the hold')
  assert.ok(!plain.view?.enabled, 'the plain picture carries no offset')
  assert.deepEqual(plain.projectionMatrix.elements, fresh.elements)
  // The held aim lands where the target's centre is in the plain picture: the rings stay still.
  const held = at(anchor, hold.x, hold.y, camera),
    centre = at(anchor, 0, 0, plain)
  assert.ok(Math.abs(held.x - centre.x) < 1e-9 && Math.abs(held.y - centre.y) < 1e-9)
  // The next frame, with another hold, projects through this frame's picture, not the last hold.
  sightView(camera, plain, { anchor, unit, hold: { x: -0.2, y: 0.3 }, width: W, height: H })
  assert.deepEqual(plain.projectionMatrix.elements, fresh.elements)
  // Off the hold (leaving the range or replay) the camera keeps no shift.
  sightView(camera, plain, { anchor, unit, width: W, height: H })
  assert.ok(!camera.view.enabled)
  assert.deepEqual(camera.projectionMatrix.elements, fresh.elements)
})
