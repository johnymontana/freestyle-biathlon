import * as T from 'three'
import { mix, clamp } from './terrain.js'
import { vec, smoothSeam } from './pelt.js'

// Sample the flank at the current shoulder or haunch position. Blend the
// shading and colour across the overlap as the leg passes under the skin.
export function shoulder(geometry, flank, side, low = 0.59, high = 0.805) {
  const { position, normal, color } = geometry.attributes
  const base = color.clone()
  const body = flank.attributes,
    stride = flank.segments + 1
  const v = vec(),
    sample = vec()
  return (limit, bodyY, pitch) => {
    for (let k = 0; k < limit; k++) {
      const x = position.getX(k),
        y = position.getY(k) - bodyY - x * pitch
      const blend = T.MathUtils.smoothstep(y, low, high)
      let left = 0,
        right = body.position.count / stride - 1
      while (right - left > 1) {
        const mid = (left + right) >> 1
        if (body.position.getX(mid * stride) < x) left = mid
        else right = mid
      }
      const top = body.position.getY(left * stride)
      const bottom = body.position.getY(left * stride + flank.segments / 2)
      const angle = Math.acos(clamp((2 * (y - bottom)) / (top - bottom) - 1, -1, 1))
      const i =
        left * stride +
        Math.round(flank.segments * (side > 0 ? angle / (2 * Math.PI) : 1 - angle / (2 * Math.PI)))
      v.fromBufferAttribute(normal, k)
        .lerp(sample.fromBufferAttribute(body.normal, i), blend * 0.83)
        .normalize()
      normal.setXYZ(k, v.x, v.y, v.z)
      v.fromBufferAttribute(base, k).lerp(sample.fromBufferAttribute(body.color, i), blend * 0.91)
      color.setXYZ(k, v.x, v.y, v.z)
    }
    color.needsUpdate = true
  }
}

function limb(rig, front, side, ram, moose) {
  const { foot, sleeve } = rig.leg(front, side)
  const ankle = moose ? 0.109 : 0.096
  const deform = rig.bend(sleeve, 20, 3, 36)
  const blendShoulder = shoulder(sleeve.geometry, rig.flank, side)
  const s = front ? 1 : -1
  const z = side * (front ? 0.122 : 0.128) * (ram ? 1.06 : 1)
  // Lock each loaded foot in course space until takeoff. Remember the
  // actual release point when changing from a walk into a bound.
  const anchors = Array.from({ length: 13 }, () => vec())
  const rootX = front ? 0.373 : -0.41
  const stepAt = footfall()
  function pose(a, bodyY, pitch, ground) {
    const { cycle, flight: run } = a
    const lag = moose
      ? (front ? 0.49 : 0) + (side === 1 ? 0.5 : 0)
      : (front ? 0.455 : 0) + (side === 1 ? 0.103 : 0)
    const step = cycle - mix((side === 1 ? 0.5 : 0) + (front ? 0.225 : 0), lag, run)
    const reach = mix(ram ? 0.288 : 0.317, moose ? 0.362 : 0.417, run)
    const { swing, dx, u, planted, step: stepId } = stepAt(a, step, reach)
    const rise = swing * swing * (0.127 + (ram ? 0.146 : 0.197) * run) * (0.78 + 0.32 * u)
    const toe = (front ? -0.79 : -0.55) * swing * (1 - u) + 0.095 * run * swing * u
    const px = rootX + dx,
      pz = z + side * swing * 0.024
    const py = ground(px, pz) + rise - 0.009
    foot.position.set(px, py, pz)
    foot.rotation.z = toe + Math.atan(ground(1, 0))
    const ax = px - 0.024 - ankle * Math.sin(toe)
    const ay = py + ankle * Math.cos(toe)
    const lift = bodyY + rootX * pitch + (moose ? 0.054 : 0)
    const shoulderX = rootX + (front ? -0.033 : 0.035) + dx * 0.15
    const elbowX = rootX + (front ? -0.039 : 0.112) + dx * 0.43 + (front ? 0.096 : 0.098) * swing
    const elbowY = (front ? 0.683 : 0.65) + lift + 0.031 * swing + dx * s * 0.037
    // Intersect circles in the sagittal plane to solve the two lower bones.
    const ex = ax - elbowX,
      ey = ay - elbowY
    const distance = Math.max(0.001, Math.hypot(ex, ey))
    const upper = (front ? 0.316 : 0.359) + (moose ? 0.025 : 0),
      lower = (front ? 0.278 : 0.29) + (moose ? 0.025 : 0)
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance)
    const bend = s * Math.sqrt(Math.max(0.0001, upper * upper - along * along))
    const kneeX = elbowX + (along * ex - bend * ey) / distance
    const kneeY = elbowY + (along * ey + bend * ex) / distance
    const b = anchors
    b[0].set(shoulderX - 0.045 * s, 0.969 + lift, z * 0.44)
    b[1].set(shoulderX, 0.874 + lift, z * (ram ? 0.87 : 0.73))
    b[2].set(mix(shoulderX, elbowX, 0.45) + 0.027 * s, 0.762 + lift, z * 0.93)
    b[3].set(elbowX, elbowY, z)
    b[6].set(kneeX, kneeY, pz)
    b[4].lerpVectors(b[3], b[6], 0.3)
    b[5].lerpVectors(b[3], b[6], 0.78)
    b[10].set(ax, ay, pz)
    b[7].lerpVectors(b[6], b[10], 0.19)
    b[8].lerpVectors(b[6], b[10], 0.48)
    b[9].lerpVectors(b[6], b[10], 0.81)
    b[12].set(px - 0.009, py + 0.049, pz)
    b[11].lerpVectors(b[10], b[12], 0.58)
    deform(b)
    blendShoulder(4 * 3 * 21, bodyY, pitch)
    return { x: px, y: py, z: pz, planted, step: stepId }
  }
  return { foot, pose, side, front }
}

export function gait(rig, ram, moose) {
  const legs = []
  for (const side of [-1, 1]) for (const front of [true, false]) legs.push(limb(rig, front, side, ram, moose))
  return legs
}

// Keep a planted foot fixed in world space, even while the stride changes.
// Convert travel to each model's units once before evaluating the swing.
export function footfall() {
  let plant,
    lastCycle,
    release,
    lastTravel = -1
  return (a, step, reach) => {
    if (a.rest) return { dx: 0.05 * Math.cos(step * Math.PI * 2), swing: 0, u: 0, planted: true, step: 0 }
    const { travel, flight: run } = a
    const phase = step - Math.floor(step)
    const span = mix(a.kind.stride, a.kind.runStride, run) / a.kind.scale
    const duty = (2 * reach) / span
    const x = travel / a.kind.scale
    if (lastCycle !== Math.floor(step) || travel < lastTravel || travel - lastTravel > a.kind.stride * 0.29) {
      lastCycle = Math.floor(step)
      plant = phase < duty ? x + reach - span * phase : null
      release = { phase: duty, x: -reach }
    }
    if (plant !== null && (phase >= duty || x - plant >= reach)) {
      release = { phase, x: Math.max(-reach, plant - x) }
      plant = null
    }
    lastTravel = travel
    const u = plant !== null ? 0 : clamp((phase - release.phase) / (1 - release.phase), 0, 1)
    const swing = Math.sin(Math.PI * u)
    const dx =
      plant !== null
        ? plant - x
        : mix(release.x, reach, u * u * (3 - 2 * u)) - span * (1 - release.phase) * u * (1 - u) * (1 - 2 * u)
    return { dx, swing, u, planted: plant !== null, step: Math.floor(step) }
  }
}

// The editable mesh stands on its feet in Blender. Express each sculpted
// vertex in its original ring frame so it follows the live gait on a slope.
export function limbSkin(sleeve, n, sub, rows) {
  const buf = sleeve.geometry.attributes.position
  sleeve.frustumCulled = false
  buf.setUsage(T.DynamicDrawUsage)
  const profile = buf.clone()
  const bind = sleeve.userData.bind
  const center = vec(),
    dir = vec(),
    m1 = vec(),
    m2 = vec()
  function sweep(b, inverse) {
    for (let row = 0; row <= rows; row++) {
      const k = Math.min(Math.floor(row / sub), b.length - 2),
        t = row / sub - k
      m1.subVectors(b[k + 1], b[Math.max(0, k - 1)]).multiplyScalar(0.5)
      m2.subVectors(b[Math.min(b.length - 1, k + 2)], b[k]).multiplyScalar(0.5)
      center
        .lerpVectors(b[k], b[k + 1], t * t * (3 - 2 * t))
        .addScaledVector(m1, t * (1 - t) ** 2)
        .addScaledVector(m2, t * t * (t - 1))
      dir
        .subVectors(b[k + 1], b[k])
        .multiplyScalar(6 * t * (1 - t))
        .addScaledVector(m1, 1 - 4 * t + 3 * t * t)
        .addScaledVector(m2, 3 * t * t - 2 * t)
        .normalize()
      const lateral = Math.hypot(dir.x, dir.y) || 1
      const dx = dir.x / lateral,
        dy = dir.y / lateral
      for (let i = 0; i <= n; i++) {
        const index = row * (n + 1) + i
        if (inverse) {
          const x = buf.getX(index) - center.x,
            y = buf.getY(index) - center.y
          profile.setXYZ(index, y * dx - x * dy, x * dx + y * dy, buf.getZ(index) - center.z)
        } else {
          const width = profile.getX(index),
            along = profile.getY(index)
          buf.setXYZ(
            index,
            center.x - dy * width + dx * along,
            center.y + dx * width + dy * along,
            center.z + profile.getZ(index),
          )
        }
      }
    }
  }
  if (bind) {
    const rest = []
    for (let i = 0; i < bind.length; i += 3) rest.push(vec().fromArray(bind, i))
    sweep(rest, true)
  }
  return (knots) => {
    sweep(knots, false)
    buf.needsUpdate = true
    sleeve.geometry.computeVertexNormals()
    smoothSeam(sleeve.geometry, n)
  }
}
