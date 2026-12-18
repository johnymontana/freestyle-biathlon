import { footfall, shoulder } from './gait.js'
import { animals, goat } from './wildlife.js'
import { tau, vec } from './pelt.js'
import { clamp, mix } from './terrain.js'
const { sin, cos, PI, abs } = Math
// Each limb of the goat aims for a particular patch on the next shelf.
// Resolve the launch and landing height before interpolating the transfer.
function stepUp(a, front, s, x, z, ground) {
  const offset = (front ? 0 : 0.25) + (s > 0 ? 0.5 : 0)
  const phase = a.travel / goat.stride - offset + 0.32
  const step = Math.floor(phase),
    f = phase - step
  let u = clamp((f - 0.64) / 0.36, 0, 1)
  let from = x + (step + offset) * goat.stride - a.travel
  let to = from + goat.stride
  // The far forefoot starts and finishes with a half step.
  if (front && s > 0) {
    if (step === -1) {
      from = x - a.travel
      u = clamp(2 * u - 1, 0, 1)
    }
    if (step === 5) {
      to = x + a.climbLength - a.travel
      u = clamp(2 * u, 0, 1)
    }
  }
  const swing = sin(PI * u)
  const px = mix(from, to, u * u * (3 - 2 * u))
  const start = ground(from, z),
    end = ground(to, z)
  const h = mix(start, end, 1 - (1 - u) ** 3) + swing * (0.105 + 0.21 * abs(end - start))
  return {
    x: px,
    y: Math.max(h, ground(px, z) + 0.051 * swing) - 0.004,
    z,
    planted: u < 1e-8 || u >= 1 - 1e-8,
    step: u >= 1 - 1e-8 ? step + 1 : step,
    u,
    swing,
  }
}

function limb(rig, p, front, s) {
  const { climber, lion, wolf } = p
  const { foot, sleeve } = rig.leg(front, s)
  const deform = rig.bend(sleeve, 22, 4, 36)
  const fur = rig.fur(sleeve, 22, 36, climber, climber ? 1.96 : lion ? 0.62 : 1.42)
  const anchors = Array.from({ length: 10 }, () => vec()),
    stepAt = footfall()
  const shade = shoulder(
    sleeve.geometry,
    rig.flank,
    s,
    climber ? 0.495 : lion ? 0.275 : 0.382,
    climber ? 0.76 : lion ? 0.48 : 0.607,
  )
  const hip = front ? (climber ? 0.38 : lion ? 0.349 : 0.316) : climber ? -0.38 : lion ? -0.379 : -0.334
  const width = s * (climber ? 0.143 : lion ? 0.111 : 0.099)
  const top = climber ? 0.81 : lion ? 0.515 : 0.646
  function pose(a, bob, pitch, ground) {
    const run = a.flight
    let contact
    if (a.climb) contact = stepUp(a, front, s, hip, width, ground)
    else {
      const offset = mix(
        (front ? (wolf ? 0.47 : 0.23) : 0) + (s > 0 ? 0.5 : 0),
        (front ? 0.475 : 0) + (s > 0 ? 0.116 : 0),
        run,
      )
      const step = a.cycle - offset
      const {
        swing,
        dx,
        u,
        planted,
        step: id,
      } = stepAt(a, step, mix(climber ? 0.205 : lion ? 0.309 : 0.366, lion ? 0.439 : 0.41, run))
      const x = hip + dx,
        z = width + 0.035 * s * swing
      const y = ground(x, z) + swing ** 2 * ((wolf ? 0.131 : 0.107) + run * 0.175) - 0.009
      contact = { x, y, z, planted, step: id, u, swing }
    }
    const { x, y, z, swing, u } = contact
    const toe = -0.5 * swing * (1 - u) + run * 0.16 * swing * u
    const slope = (ground(x + 0.04, z) - ground(x - 0.04, z)) / 0.08
    const cross = (ground(x, z + 0.04) - ground(x, z - 0.04)) / 0.08
    foot.position.set(x, y, z)
    foot.rotation.set(-Math.atan(cross), 0, clamp(Math.atan(slope), -0.54, 0.54) + toe)
    const j = anchors
    const hx = hip * cos(pitch) + (x - hip) * 0.17
    const hy = top + bob + hip * sin(pitch) + (front ? 0.029 * sin(a.cycle * tau + (s > 0 ? PI : 0)) : 0)
    const knee = hx + (front ? -0.07 : 0.128) + (x - hip) * 0.27 + 0.08 * swing
    j[0].set(hx, hy + 0.072, width * 0.51)
    j[1].set(hx, hy - 0.025, width * 0.72)
    j[2].set(mix(hx, knee, 0.49) + 0.025, mix(hy, y, 0.21), width)
    j[3].set(knee, mix(hy, y, 0.375) + swing * 0.025, width)
    j[7].set(x - 0.035, y + (climber ? 0.115 : 0.081), z)
    // Intersect the tibia and metatarsal arcs in the sagittal plane.
    const dx = j[7].x - knee,
      dy = j[7].y - j[3].y
    const d = Math.max(0.01, Math.hypot(dx, dy))
    const length = top * (front ? 0.268 : 0.329)
    const flex = Math.sqrt(Math.max(0.0001, length * length - d * d * 0.25))
    const bend = front ? 0.01 + 0.53 * swing * flex : -0.83 * flex
    j[5].lerpVectors(j[3], j[7], 0.5)
    j[5].x -= (dy * bend) / d
    j[5].y += (dx * bend) / d
    j[4].lerpVectors(j[3], j[5], 0.54)
    j[6].lerpVectors(j[5], j[7], 0.6)
    j[8].set(x - 0.015, y + 0.057, z)
    j[9].set(x, y + 0.027, z)
    deform(j)
    if (a.detail !== false) shade(4 * 4 * 23, bob, pitch)
    fur(a.detail)
    return contact
  }
  return { foot, front, side: s, pose }
}

// Deform one continuous tail along a travelling wave. The distal curl
// lags behind the pelvis and tightens as the animal accelerates.

function train(rig, p) {
  const { climber, lion } = p
  const { tail, brush } = rig
  const length = climber ? 0.182 : lion ? 0.904 : 0.574
  const knots = Array.from({ length: 13 }, () => vec())
  const skin = rig.bend(brush, 22, 4, 48)
  const hairs = rig.fur(brush, 22, 48, !lion, lion ? 0.42 : 2.33)
  function wave(t, phase, run, pitch, detail) {
    for (let i = 1; i < knots.length; i++) {
      const f = (i - 0.5) / 12
      const drop =
        (climber ? -0.19 : lion ? 0.98 - f * f * 1.69 : 1.04 - 0.58 * f) -
        run * 0.49 -
        pitch +
        0.119 * cos(phase - 2.9 * f)
      const yaw = lion
        ? 0.49 * sin(t * 2.22 - 3 * f) + run * 0.17 * cos(phase - 4 * f)
        : 0.18 * sin(phase - f * 2.34)
      const dl = length / 12
      knots[i].copy(knots[i - 1])
      knots[i].x -= dl * cos(drop) * cos(yaw)
      knots[i].y -= dl * sin(drop)
      knots[i].z += dl * sin(yaw)
    }
    skin(knots)
    hairs(detail)
  }
  return { tail, wave }
}

export function alpineAnimal(rig, name) {
  const wolf = name === 'Gray wolf',
    climber = name === 'Mountain goat',
    lion = name === 'Mountain lion'
  const p = { wolf, climber, lion }
  const kind = climber ? goat : animals[name]
  const { root, body, skull, neck, eyes, ears, jaw, beard, muzzle } = rig
  const { tail, wave } = train(rig, p)
  const legs = [-1, 1].flatMap((s) => [limb(rig, p, true, s), limb(rig, p, false, s)])
  const height = climber ? 0.74 : lion ? 0.51 : 0.61
  function pose(a, ground = () => 0) {
    const { clock: t, cycle, flight: run, alert, gaze } = a,
      phase = cycle * tau
    const angle = Math.atan((ground(0.38, 0) - ground(-0.38, 0)) / 0.76)
    const pitch =
      angle * (a.climb ? 0.89 : 0.65) + mix(0.021 * sin(phase * 2), 0.126 * sin(phase + 0.33), run)
    const bob =
      mix((climber ? 0.022 : 0.017) * cos(phase * 2 + 0.4), 0.042 + 0.084 * sin(phase - 1.41), run) +
      0.004 * sin(t * 3.87)
    body.rotation.set(0.037 * cos(phase), 0.027 * sin(phase), pitch, 'YXZ')
    body.position.set(height * sin(pitch), bob + height * (1 - cos(pitch)), 0)
    body.scale.z = 1 + 0.019 * sin(t * 3.85)
    const raise =
      (climber ? 0.64 : lion ? 0.25 : 0.41) +
      alert * (lion ? 0.46 : 0.33) -
      run * 0.24 +
      0.04 * sin(t * 3.45) -
      (a.climb ? 0.92 : 0.44) * pitch
    neck.rotation.set(0, -gaze * 0.36, raise, 'YXZ')
    skull.rotation.set(
      -0.19 * gaze,
      -gaze * 0.64,
      -raise - (climber ? 0.29 : 0.092) + alert * 0.091 - 0.56 * pitch + 0.036 * cos(t * 4.36),
      'YXZ',
    )
    jaw.rotation.z = wolf ? -0.017 - (0.046 + 0.127 * run) * (0.81 + 0.17 * sin(t * 9)) : -0.008
    beard.rotation.z = climber ? 0.43 + 0.075 * sin(phase + 0.5) - 0.4 * pitch : 0
    for (const [i, s] of [-1, 1].entries()) {
      const flick = Math.max(0, cos(t * 2.65 + i * 2.6)) ** 23
      ears[i].rotation.set(
        s * ((climber ? 1.21 : lion ? 0.43 : 0.21) + 0.31 * run - 0.15 * alert + 0.21 * flick),
        -s * 0.31 + 0.41 * gaze + 0.16 * flick,
        0.16 + 0.39 * run - 0.17 * alert,
      )
      eyes[i].scale.y = 1 - 0.969 * Math.max(0, cos(t * 1.76 + 0.87)) ** 248
    }
    wave(t, phase, run, pitch, a.detail)
    const frame = { ...a, kind }
    for (const leg of legs) leg.contact = leg.pose(frame, bob, pitch, ground)
  }
  function walk(clock, speed = kind.walk) {
    pose({ clock, cycle: (clock * speed) / kind.stride, travel: clock * speed, flight: 0, alert: 0, gaze: 0 })
  }
  walk(0)
  return { root, body, pose, walk, skull, muzzle, neck, tail, legs }
}
