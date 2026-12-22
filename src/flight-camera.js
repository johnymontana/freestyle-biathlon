import { PerspectiveCamera, Vector2 } from 'three'
import { stroke } from './carto/draw.js'
import { timing } from './flight-timing.js'
import { H, W, clamp, mix } from './terrain.js'

// How the camera of flight rules 2 moves (#357), after src/helicopter-views.js has framed the view
// as rules 1 does. With reduced motion none of it runs. It reads the flight on the flight's clock
// and never writes to it, so a pause holds the picture still and the flight never feels it.
const DEG = Math.PI / 180
export const LAG = 0.3, // seconds the chase camera takes to follow a change of speed
  SHAKE = 0.3, // metres, the most it ever moves
  HEAD_BOB = 0.02,
  LEAN = { yaw: 25 * DEG, pitch: 15 * DEG }
const REACH = 3, // metres the chase camera may trail behind or run ahead
  ROLL = 0.2, // share of the bank
  WIDEN = 8, // degrees of field of view between 40 and 70 m/s, and in cruise
  LOOK = 150, // metres from the pad where the cockpit starts to look toward it
  PANEL = 30 * DEG, // half the cockpit panel's width in the view, which must stay in it
  CLOSE = { drop: 2.4, back: 1.12, tilt: [0.06, 0.17], fov: 7 } // the chase view low over a pad
const smooth = (x, a, b) => {
  const u = clamp((x - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}

const memory = new WeakMap()
function follow(flight) {
  const { clock = 0, x, y, z, vx, vy, vz } = flight
  let m = memory.get(flight)
  const dt = m ? clock - m.clock : 0
  // A strike or a restart puts the aircraft elsewhere, and the camera with it.
  const far = m && Math.hypot(x - m.x, y - m.y, z - m.z) > 5 + 2 * dt * Math.hypot(vx, vy, vz)
  if (!m || dt < 0 || far) memory.set(flight, (m = { vx, vy, vz, yaw: 0, pitch: 0 }))
  else {
    const k = 1 - Math.exp(-dt / LAG)
    m.vx = mix(m.vx, vx, k)
    m.vy = mix(m.vy, vy, k)
    m.vz = mix(m.vz, vz, k)
  }
  m.dt = Math.max(0, far ? 0 : dt)
  Object.assign(m, { clock, x, y, z })
  return m
}

// Metres right, up and radians of roll: turbulence, the torque limit, and a kick from a strike or
// a hard landing that dies with the snow it threw up.
export function shakeOf(flight) {
  const { clock = 0, rough = 0, overTorque, burst = 0, reduceMotion } = flight
  if (reduceMotion) return { right: 0, up: 0, roll: 0 }
  const size = Math.min(SHAKE, 0.07 * rough + (overTorque ? 0.03 : 0) + 0.3 * burst * burst)
  const wave = (a, b, p) => 0.6 * Math.sin(a * clock + p) + 0.4 * Math.sin(b * clock + 2 * p)
  return {
    right: size * wave(47, 71, 1),
    up: size * wave(53, 83, 2.4),
    roll: size * 0.05 * wave(41, 61, 4),
  }
}

// How much the chase view closes in on the landing, 0 to 1.
export const closing = (height, distance) => (1 - smooth(height, 25, 45)) * (1 - smooth(distance, 60, 120))
export const widen = ({ speed, cruising }) =>
  cruising ? Math.max(0.5, smooth(speed, 40, 70)) : smooth(speed, 40, 70)

function chase(camera, flight, ground, m, distance) {
  const { x, y, z } = flight
  const near = closing(flight.height, distance)
  let dx = (m.vx - flight.vx) * LAG,
    dy = (m.vy - flight.vy) * LAG,
    dz = (m.vz - flight.vz) * LAG
  const k = Math.min(1, REACH / (Math.hypot(dx, dy, dz) || 1))
  const shake = shakeOf(flight)
  dx *= k
  dy *= k
  dz *= k
  // Back along its own line, lower and wider over a pad, then on its spring.
  const back = mix(1, CLOSE.back, near)
  const { position } = camera
  position.x = clamp(x + (position.x - x) * back + dx, 0, W)
  position.z = clamp(z + (position.z - z) * back + dz, 0, H)
  position.y += dy - CLOSE.drop * near
  // Higher up it looks further down, so the ground below stays in view.
  camera.rotateX(-mix(...CLOSE.tilt, clamp(flight.height / 25, 0, 1)) * near)
  camera.rotateZ(-ROLL * flight.bank + shake.roll)
  camera.translateX(shake.right)
  camera.translateY(shake.up)
  position.x = clamp(position.x, 0, W)
  position.z = clamp(position.z, 0, H)
  // The same three samples that keep the framed camera clear of the snow.
  let rise = position.y - y - 1.6
  for (const u of [0.33, 0.67, 1])
    rise = Math.max(rise, (ground.height(mix(x, position.x, u), mix(z, position.z, u)) - y) / u)
  position.y = y + 1.6 + rise
  camera.fov += WIDEN * widen(flight) + CLOSE.fov * near
}

// Which way the cockpit looks: toward the pad when it is ahead, never so far that the panel leaves
// the view, and straight again over it.
export function leanTo(flight, pad, aspect) {
  const dx = pad.x - flight.x,
    dz = pad.z - flight.z
  const distance = Math.hypot(dx, dz)
  const turn = Math.atan2(dx, -dz) - flight.heading
  const yaw = Math.atan2(Math.sin(turn), Math.cos(turn))
  const near = 1 - smooth(distance, 0.7 * LOOK, LOOK)
  const ahead = 1 - smooth(Math.abs(yaw), 70 * DEG, 110 * DEG)
  const room = clamp(Math.atan(0.65 * aspect) - PANEL, 0, LEAN.yaw)
  const below = Math.atan2(flight.height, Math.max(1, distance))
  return {
    yaw: near * ahead * smooth(distance, 3, 15) * clamp(yaw, -room, room),
    pitch: -near * ahead * clamp(below - 0.18, 0, LEAN.pitch),
  }
}

function cockpit(camera, flight, m, pad) {
  const { rough = 0, clock = 0 } = flight
  const want = pad && flight.height > 0.5 ? leanTo(flight, pad, camera.aspect) : { yaw: 0, pitch: 0 }
  const k = 1 - Math.exp(-m.dt / 0.6)
  m.yaw = mix(m.yaw, want.yaw, k)
  m.pitch = mix(m.pitch, want.pitch, k)
  // Turn about the cabin's own upright, not the tilted view's.
  camera.rotateX(0.18)
  camera.rotateY(-m.yaw)
  camera.rotateX(-0.18 + m.pitch)
  camera.translateY(HEAD_BOB * Math.min(1, rough) * Math.sin(17 * clock) * Math.cos(5.3 * clock))
}

export function moveCamera(camera, view, flight, ground, contact) {
  const m = follow(flight)
  if (view === 'downward') return
  const { distance = Infinity, nearest } = contact?.reading ?? {}
  if (view === 'chase') chase(camera, flight, ground, m, distance)
  else cockpit(camera, flight, m, nearest)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

// The downward view in a corner (#357). It keeps clear of the boxes in
// `occupied`; `grip` is the touch sticks' size, or 0 with none, and `under` the landing instrument's
// lower edge. Returns the box in CSS pixels, or null.
export const INSET = 256 // device pixels along each side at most
export function insetBox({ w, h, bottom, grip, under, occupied, ratio }) {
  const size = Math.round(Math.max(84, Math.min(0.3 * Math.min(w, h), INSET / ratio)))
  const right = w - 8 - size
  const spots = grip
    ? w > h
      ? [[w * 0.96 - grip - 8 - size, h - 8 - size]]
      : [
          [right, bottom - size],
          [right, under + 8],
        ]
    : [[right, h - 8 - size]]
  const clear = (left, top) =>
    left > 4 &&
    top > 4 &&
    top + size < h - 4 &&
    occupied.every(
      (p) => left > p.right + 4 || left + size < p.left - 4 || top > p.bottom + 4 || top + size < p.top - 4,
    )
  for (const [left, top] of spots) if (clear(left, top)) return { left, top, size }
  return null
}
export function frameInset(c, { left, top, size }) {
  const box = [
    [left, top],
    [left + size, top],
    [left + size, top + size],
    [left, top + size],
    [left, top],
  ]
  c.beginPath()
  box.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)))
  stroke(c, '#04182e', 6)
  stroke(c, 'white', 2)
}

const camera = new PerspectiveCamera(58, 1, 0.5, 35000)
const drawn = new Vector2()
// One more render of the scene into that box, after the frame.
export function drawInset(renderer, scene, views, flight) {
  const { inset } = flight
  if (!inset) return
  const t0 = performance.now()
  const { left, top, size } = inset
  const { x: w, y: h } = renderer.getSize(drawn)
  const { autoUpdate } = renderer.shadowMap
  views.below(camera, flight, () => {
    renderer.shadowMap.autoUpdate = false
    renderer.setScissorTest(true)
    renderer.setScissor(left, h - top - size, size, size)
    renderer.setViewport(left, h - top - size, size, size)
    renderer.render(scene, camera)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, w, h)
    renderer.shadowMap.autoUpdate = autoUpdate
  })
  timing('inset', performance.now() - t0)
}
