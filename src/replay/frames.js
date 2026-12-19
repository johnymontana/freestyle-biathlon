import { mix } from '../terrain.js'

// How the player's replay frames pack a skier: the fields, the snow contact, the wildlife and
// the capture and restore between two frames (#56). Rival rows restore through the same code.

export const skierFields = [
  'd',
  'x',
  'v',
  'speed',
  'stanceSpeed',
  'grade',
  'elapsed',
  'lift',
  'turn',
  'tuck',
  'edgeChange',
  'bend',
  'boostFlash',
  'braking',
  'landing',
]
export const skierIndex = Object.fromEntries(skierFields.map((k, i) => [k, i]))
export const snowFields = [
  'powder',
  'ice',
  'slip',
  'sink',
  'split',
  'tip',
  'bias',
  'roughness',
  'pressure',
  'camera',
  'moguls',
  'well',
]
export const snowIndex = Object.fromEntries(snowFields.map((k, i) => [k, i]))
export const pack = (value, keys) => {
  const data = new Float32Array(keys.length)
  for (let i = 0; i < keys.length; i++) data[i] = value[keys[i]]
  return data
}
function unpack(keys, a, b, f) {
  const state = {}
  for (let i = 0; i < keys.length; i++) state[keys[i]] = mix(a[i], b[i], f)
  return state
}
function captureSnow(s) {
  return {
    values: pack(s, snowFields),
    flex: s.legs.value,
    velocity: s.legs.velocity,
    spine: s.body.value,
  }
}
function readSnow(a, b, f) {
  return {
    ...unpack(snowFields, a.values, b.values, f),
    legs: { value: mix(a.flex, b.flex, f), velocity: mix(a.velocity, b.velocity, f) },
    body: { value: mix(a.spine, b.spine, f) },
  }
}
export function readActors(a, b, f) {
  const active = new Map()
  for (const { source, pose } of a) {
    const other = b.find((entry) => entry.source === source)?.pose
    const state = { ...pose }
    if (other)
      for (const key of Object.keys(state)) {
        if (typeof state[key] === 'number' && typeof other[key] === 'number')
          state[key] = mix(state[key], other[key], f)
      }
    active.set(source, state)
  }
  return active
}

// One rider's presentation state at time t, as a frame stores it. prev is the rider's previous
// capture, which carries a landing's id across frames.
export function capture(r, prev, t) {
  return {
    phase: r.phase,
    next: r.next,
    line: r.line,
    ramp: r.ramp,
    approach: r.approach,
    launchReady: r.launchReady,
    boosting: r.boosting,
    skier: pack(r, skierFields),
    lean: r.weight.value,
    transfer: r.weight.velocity,
    snow: r.contact && captureSnow(r.contact),
    air: r.air && {
      t: r.air.t,
      duration: r.air.duration,
      forward: r.air.forward,
      height: r.air.height,
      ramp: r.air.ramp,
      exitPitch: r.air.exitPitch,
      rot: r.air.rot.slice(),
    },
    impact: r.impact && { ...r.impact, id: prev?.impact?.id ?? t },
  }
}

// The rider state between captures a and b, f of the way from a, at time t. Shaped like the
// race state that motion(), the rig pose and the world's placement read, in the key order replay
// fingerprints have always seen.
export function restore(a, b, f, t, course) {
  return {
    ...unpack(skierFields, a.skier, b.skier, f),
    course,
    phase: a.phase,
    next: a.next,
    line: a.line,
    ramp: a.ramp,
    approach: a.approach,
    launchReady: a.launchReady,
    boosting: a.boosting,
    weight: { value: mix(a.lean, b.lean, f), velocity: mix(a.transfer, b.transfer, f) },
    contact: a.snow && readSnow(a.snow, b.snow, f),
    air: a.air && { ...a.air, t: Math.min(a.air.duration, a.air.t + t - a.t) },
    impact: a.impact && { ...a.impact, t: a.impact.t + t - a.t },
  }
}

// A fork changes the coordinate origin. Never lerp across origins or through a shooting stop,
// even when scrubbing in reverse.
export const between = (a, b, t) =>
  a === b || a.line !== b.line || a.phase !== b.phase ? 0 : (t - a.t) / (b.t - a.t)
