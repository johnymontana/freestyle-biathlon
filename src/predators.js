import { footfall } from './gait.js'
import { tau, vec } from './pelt.js'
import { mix } from './terrain.js'
const { sin, cos } = Math
function leg(rig, cat, front, s) {
  const { foot, sleeve } = rig.leg(front, s)
  const deform = rig.bend(sleeve, 22, 4, 36)
  const fur = rig.fur(sleeve, 22, 36, cat)
  const anchors = Array.from({ length: 10 }, () => vec()),
    stepAt = footfall()
  const rootX = front ? 0.218 : -0.224
  const height = cat ? 0.452 : 0.337
  const z = s * (front ? 0.081 : 0.09)
  function pose(a, bob, pitch, ground) {
    const run = a.flight
    const offset = mix(
      (s > 0 ? 0.5 : 0) + (front ? 0.21 : 0),
      (s > 0 ? (cat ? 0.106 : 0.154) : 0) + (front ? 0.452 : 0),
      run,
    )
    const step = a.cycle - offset
    const {
      swing,
      dx,
      u,
      planted,
      step: id,
    } = stepAt(a, step, mix(cat ? 0.218 : 0.179, cat ? 0.289 : 0.22, run))
    const strideLift = swing * swing * ((cat ? 0.118 : 0.102) + 0.105 * run)
    const x = rootX + dx,
      side = z + s * swing * 0.022
    const y = ground(x, side) + strideLift - 0.009
    const toe = -0.45 * swing * (1 - u) + 0.085 * run * swing * u
    foot.position.set(x, y, side)
    foot.rotation.set(-Math.atan(ground(0, 1)), 0, Math.atan(ground(1, 0)) + toe)
    const pivot = height + bob + rootX * pitch + (front ? 0 : 0.028)
    const b = anchors
    const tx = rootX + dx * 0.23
    const elbow = rootX + (front ? -0.052 : 0.099) + dx * 0.4 + 0.04 * swing
    const jointY = mix(pivot, y, 0.36) + 0.014 * swing
    const ankleX = x - 0.029
    b[0].set(tx, pivot + 0.032, z * 0.5)
    b[1].set(tx, pivot - 0.021, z * 0.81)
    b[2].set(mix(tx, elbow, 0.44) + (front ? 0.01 : 0.024), mix(pivot, jointY, 0.56), z)
    b[3].set(elbow, jointY, z)
    // The carpus folds forward and the hind hock projects behind the knee.
    const wrist = mix(elbow, ankleX, 0.51) + (front ? 0.021 : -0.089) + (front ? 0.042 : -0.024) * swing
    const wy = mix(jointY, y, 0.48) + 0.025
    b[5].set(wrist, wy, side)
    b[4].lerpVectors(b[3], b[5], 0.48)
    b[7].set(ankleX, y + 0.069, side)
    b[6].lerpVectors(b[5], b[7], 0.63)
    b[8].set(x - 0.022, y + 0.047, side)
    b[9].set(x - 0.006, y + 0.021, side)
    deform(b)
    fur(a.detail)
    return { x, y, z: side, planted, step: id }
  }
  return { pose, foot, front, side: s }
}

export function predator(rig, kind) {
  const cat = kind.toes === 4
  const { root, body, neck, skull, ears, eyes, tail, muzzle } = rig
  const legs = [-1, 1].flatMap((s) => [leg(rig, cat, true, s), leg(rig, cat, false, s)])
  function pose(a, ground = () => 0) {
    const { clock: t, cycle, flight: run, alert, gaze } = a
    const phase = cycle * tau
    const stride = mix(
      (cat ? 0.013 : 0.021) * cos(phase * 2),
      (0.038 + 0.061 * sin(phase - 1.3)) * (cat ? 1 : 0.81),
      run,
    )
    const pitch = mix(0.021 * sin(phase * 2), 0.137 * sin(phase + 0.2), run) + Math.atan(ground(1, 0)) * 0.55
    const bob = stride + 0.003 * sin(t * 4)
    body.rotation.set(0.033 * cos(phase), 0.035 * sin(phase), pitch, 'YXZ')
    body.position.set((cat ? 0.45 : 0.34) * sin(pitch), bob, 0)
    body.scale.z = 1 + 0.017 * sin(4.4 * t)
    const raise =
      (cat ? 0.41 : -0.12) + alert * (cat ? 0.36 : 0.56) - run * 0.23 + 0.063 * sin(t * 3.1) - 0.34 * pitch
    neck.rotation.set(0, -gaze * 0.28, raise, 'YXZ')
    skull.rotation.set(
      0.061 * gaze,
      -gaze * 0.72,
      -raise - 0.14 + 0.097 * alert - 0.48 * pitch + 0.045 * cos(t * 5.1),
      'YXZ',
    )
    for (const [i, s] of [-1, 1].entries()) {
      ears[i].rotation.set(
        s * ((cat ? 0.14 : 0.64) + 0.24 * run + 0.22 * Math.max(0, sin(t * 3 + s)) ** 10),
        -s * 0.24 + gaze * 0.32,
        0.08 + run * 0.43 - 0.11 * alert,
      )
      eyes[i].scale.y = 1 - 0.98 * Math.max(0, cos(1.74 * t + 0.09)) ** 245
    }
    tail.rotation.set(
      0,
      (cat ? 0.12 : 0.23) * sin(phase + 0.7) + 0.08 * sin(3 * t),
      Math.PI + (cat ? 0.91 : 0.85) - 0.62 * run + 0.16 * sin(phase * 2 + 0.34) - pitch,
      'YXZ',
    )
    const frame = { ...a, kind }
    for (const l of legs) l.contact = l.pose(frame, bob, pitch, ground)
  }
  function walk(clock, speed = kind.walk) {
    pose({ clock, cycle: (clock * speed) / kind.stride, travel: clock * speed, flight: 0, alert: 0, gaze: 0 })
  }
  walk(0)
  return { root, skull, neck, tail, muzzle, legs, pose, walk }
}
