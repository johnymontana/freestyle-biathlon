import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import {
  HEAD_BOB,
  LEAN,
  SHAKE,
  closing,
  insetBox,
  leanTo,
  moveCamera,
  shakeOf,
  widen,
} from '../src/flight-camera.js'

// The camera of flight rules 2 (#357) on a flat floor.
const DEG = Math.PI / 180
const ground = { height: () => 100 }
const flight = (over = {}) => ({
  clock: 0,
  x: 5000,
  y: 400,
  z: 5000,
  vx: 0,
  vy: 0,
  vz: 0,
  speed: 0,
  height: 300,
  heading: 0,
  bank: 0,
  pitch: 0,
  rough: 0,
  burst: 0,
  ...over,
})
function behind(f) {
  const camera = new PerspectiveCamera(58, 16 / 9, 0.5, 35000)
  camera.position.set(f.x, f.y + 8.1, f.z + 17)
  camera.rotation.set(-0.3, 0, 0, 'YXZ')
  return camera
}
const step = (f, dt) => {
  f.clock += dt
  f.x += f.vx * dt
  f.y += f.vy * dt
  f.z += f.vz * dt
}

test('shake is bounded, repeats on the flight clock and is nothing with reduced motion', () => {
  let most = 0
  for (let clock = 0; clock < 20; clock += 0.013) {
    const f = flight({ clock, rough: 1.5, overTorque: true, burst: 1 })
    const { right, up, roll } = shakeOf(f)
    most = Math.max(most, Math.abs(right), Math.abs(up))
    assert.ok(Math.abs(right) <= SHAKE && Math.abs(up) <= SHAKE && Math.abs(roll) <= 1 * DEG)
    assert.deepEqual(shakeOf(f), { right, up, roll })
    assert.deepEqual(shakeOf({ ...f, reduceMotion: true }), { right: 0, up: 0, roll: 0 })
  }
  assert.ok(most > SHAKE / 2)
  const calm = shakeOf(flight({ clock: 3 }))
  assert.ok(!calm.right && !calm.up && !calm.roll)
})

test('the chase camera trails a change of speed, settles, and stays with a jump', () => {
  const offset = (f) => {
    const camera = behind(f)
    moveCamera(camera, 'chase', f, ground, null)
    return camera.position.z - f.z - 17
  }
  for (const rate of [30, 144]) {
    const f = flight()
    offset(f)
    // Accelerating north at 7 m/s² leaves it behind, to the south.
    for (let t = 0; t < 1; t += 1 / rate) ((f.vz -= 7 / rate), step(f, 1 / rate), offset(f))
    const trailing = offset(f)
    assert.ok(trailing > 0.4 && trailing < 0.8, trailing)
    for (let t = 0; t < 3; t += 1 / rate) (step(f, 1 / rate), offset(f))
    assert.ok(Math.abs(offset(f)) < 0.01)
    f.x += 900
    f.vz = 0
    assert.ok(Math.abs(offset(f)) < 0.01)
  }
})

test('it takes a fifth of the bank and widens from 40 to 70 m/s and in cruise', () => {
  const f = flight({ bank: 0.3 })
  const camera = behind(f)
  const { fov } = camera
  moveCamera(camera, 'chase', f, ground, null)
  const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
  assert.ok(Math.abs(Math.asin(right.y) + 0.06) < 0.005, right.y)
  assert.equal(camera.fov, fov)
  assert.deepEqual(
    [0, 40, 70, 600].map((speed) => widen({ speed })),
    [0, 0, 1, 1],
  )
  assert.ok(widen({ speed: 50, cruising: true }) >= 0.5)
  const fast = flight({ speed: 80 })
  const wide = behind(fast)
  moveCamera(wide, 'chase', fast, ground, null)
  assert.equal(wide.fov, fov + 8)
})

test('low over a pad the chase view closes in, and only there', () => {
  assert.equal(closing(20, 30), 1)
  assert.equal(closing(60, 30), 0)
  assert.equal(closing(20, 200), 0)
})

test('the cockpit looks toward a pad ahead within its limits, and never moves the head over 2 cm', () => {
  const f = flight({ height: 40 })
  const pad = (right, ahead) => ({ x: f.x + right, z: f.z - ahead })
  for (const aspect of [390 / 844, 4 / 3, 16 / 9, 844 / 390])
    for (let a = -Math.PI; a < Math.PI; a += 0.1)
      for (const d of [1, 10, 40, 100, 140]) {
        const { yaw, pitch } = leanTo(f, pad(d * Math.sin(a), d * Math.cos(a)), aspect)
        assert.ok(Math.abs(yaw) <= LEAN.yaw + 1e-9 && pitch <= 0 && pitch >= -LEAN.pitch - 1e-9)
      }
  assert.ok(leanTo(f, pad(40, 40), 16 / 9).yaw > 10 * DEG)
  assert.ok(leanTo(f, pad(-40, 40), 16 / 9).yaw < -10 * DEG)
  assert.ok(leanTo(f, pad(0, 40), 16 / 9).pitch < -10 * DEG)
  // The panel fills a phone held upright, so the view does not turn there.
  assert.equal(Math.abs(leanTo(f, pad(40, 40), 390 / 844).yaw), 0)
  for (const [right, ahead] of [
    [100, 200],
    [0, -40],
  ]) {
    const { yaw, pitch } = leanTo(f, pad(right, ahead), 16 / 9)
    assert.ok(!yaw && !pitch)
  }
  for (let clock = 0; clock < 10; clock += 0.05) {
    const g = flight({ clock, rough: 3 })
    const camera = new PerspectiveCamera()
    camera.position.set(g.x, g.y, g.z)
    moveCamera(camera, 'cockpit', g, ground, null)
    assert.ok(camera.position.distanceTo(new Vector3(g.x, g.y, g.z)) <= HEAD_BOB + 1e-9)
  }
})

test('nothing it does writes to the flight', () => {
  const f = Object.freeze(flight({ rough: 1, burst: 1, bank: 0.2, vx: 12 }))
  for (const view of ['chase', 'cockpit', 'downward'])
    moveCamera(behind(f), view, f, ground, { reading: { distance: 20, nearest: { x: 5000, z: 4980 } } })
})

test('the corner view finds a free corner clear of the sticks, or stays away', () => {
  const all = { occupied: [], ratio: 1, under: 230 }
  const desk = insetBox({ ...all, w: 1280, h: 720, bottom: 712, grip: 0 })
  assert.ok(desk.left + desk.size <= 1272 && desk.top + desk.size <= 712)
  const side = insetBox({ ...all, w: 844, h: 390, bottom: 280, grip: 94 })
  assert.ok(side.left + side.size < 844 * 0.96 - 94)
  const upright = insetBox({ ...all, w: 390, h: 844, bottom: 700, grip: 94, ratio: 2 })
  assert.ok(upright.top + upright.size <= 700)
  assert.ok(upright.size * 2 <= 256)
  const taken = insetBox({
    ...all,
    w: 390,
    h: 844,
    bottom: 700,
    grip: 94,
    occupied: [{ left: 0, right: 390, top: 400, bottom: 640 }],
  })
  assert.equal(taken.top, 238)
  assert.equal(
    insetBox({
      ...all,
      w: 390,
      h: 844,
      bottom: 700,
      grip: 94,
      occupied: [{ left: 0, right: 390, top: 0, bottom: 844 }],
    }),
    null,
  )
})
