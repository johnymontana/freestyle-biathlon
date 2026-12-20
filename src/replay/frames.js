import { mix } from '../terrain.js'

// How the player's replay frames pack a skier: the fields, the snow contact, the wildlife and
// the capture and restore between two frames (#56). Rival rows restore through the same code.

// One table for both encodings (#56): every field a player's frame packs, in frame order, and how
// a rival's detail row stores it, or null where a rival's row does not (d and x are in its base
// row; the rest no rival pose reads). UNIT covers ±4 in steps of 1/8192, METRES ±128 in steps
// of 1/256.
export const UNIT = [Int16Array, 1 / 8192]
export const METRES = [Int16Array, 1 / 256]
const skierTable = [
  ['d', null],
  ['x', null],
  ['v', METRES],
  ['speed', METRES],
  ['stanceSpeed', METRES],
  ['grade', UNIT],
  ['elapsed', Float32Array],
  ['lift', METRES],
  ['turn', UNIT],
  ['tuck', UNIT],
  ['edgeChange', UNIT],
  ['bend', UNIT],
  ['boostFlash', UNIT],
  ['braking', UNIT],
  ['landing', null],
]
const snowTable = [
  ['powder', UNIT],
  ['ice', null],
  ['slip', UNIT],
  ['sink', UNIT],
  ['split', UNIT],
  ['tip', UNIT],
  ['bias', UNIT],
  ['roughness', UNIT],
  ['pressure', UNIT],
  ['camera', null],
  ['moguls', null],
  ['well', null],
]
const stored = (table) => Object.fromEntries(table.filter(([, column]) => column))
export const skierFields = skierTable.map(([k]) => k)
export const skierIndex = Object.fromEntries(skierFields.map((k, i) => [k, i]))
export const snowFields = snowTable.map(([k]) => k)
export const snowIndex = Object.fromEntries(snowFields.map((k, i) => [k, i]))
// The rival detail columns these tables give.
export const poseColumns = stored(skierTable)
export const snowColumns = stored(snowTable)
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
      // A held grab changes as it is held (#156), so the frame keeps its own copy and the live move.
      rot: r.air.rot.map((m) => ('hold' in m ? { ...m, source: m } : m)),
    },
    impact: r.impact && { ...r.impact, id: prev?.impact?.id ?? t },
    // Pose inputs (#166): the range and exit clocks, a shot's cooldown, a bump felt, a look back,
    // and the time and mood since the finish. Rules 1 tapes stay frame for frame as they were,
    // as with wipeouts, and keep their range clocks as marks beside the frames (ReplayTape). A
    // shove thrown is kept only on frames while it lasts.
    ...(r.ruleset?.falls && {
      clock: r.clock,
      cooldown: r.cooldown,
      jostle: r.jostle && { ...r.jostle },
      glance: r.glance && { ...r.glance },
      after: r.after,
      mood: r.mood,
    }),
    ...(r.ruleset?.falls && r.shove && { shove: { ...r.shove } }),
    // The graded range's pose inputs (#321), on its frames only (ADR 0050): tapes of other rules
    // stay frame for frame as they were.
    ...(r.rangePose && { rangePose: r.rangePose }),
  }
}
// A timer's state dt seconds after it was captured.
const later = (timer, dt) => timer && { ...timer, t: timer.t + dt }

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
    // b has no contact when a rival leaves the 300 m band, whose far row keeps only where it is.
    contact: a.snow && readSnow(a.snow, b.snow ?? a.snow, f),
    air: a.air && {
      ...a.air,
      t: Math.min(a.air.duration, a.air.t + t - a.t),
      rot: a.air.rot.map((m, i) => heldBetween(m, b.air?.rot[i], f)),
    },
    impact: a.impact && { ...a.impact, t: a.impact.t + t - a.t },
    ...('clock' in a && {
      clock: a.clock - (a.phase === 'range' || a.phase === 'leaving' ? t - a.t : 0),
      cooldown: Math.max(0, a.cooldown - (t - a.t)),
    }),
    ...('mood' in a && {
      jostle: later(a.jostle, t - a.t),
      glance: later(a.glance, t - a.t),
      after: a.after + (a.phase === 'done' ? t - a.t : 0),
      mood: a.mood,
      shove: later(a.shove ?? null, t - a.t),
    }),
    // The breath and a spare's loading run on between frames of one stint at the range.
    ...(a.rangePose && {
      rangePose: {
        ...a.rangePose,
        breath: mix(a.rangePose.breath, b.rangePose?.breath ?? a.rangePose.breath, f),
        load: mix(a.rangePose.load, b.rangePose?.load ?? a.rangePose.load, f),
      },
    }),
  }
}

// A held grab between two frames: its hold and end grow with time, so they interpolate (#156).
function heldBetween(m, other, f) {
  if (!('hold' in m) || liveMove(other) !== liveMove(m)) return m
  return {
    ...m,
    hold: mix(m.hold, other.hold, f),
    end: mix(m.end, other.end, f),
    tweak: mix(m.tweak, other.tweak, f),
  }
}

// The live move a frame's move was copied from (#156), or the move itself.
export const liveMove = (m) => m?.source ?? m

// A fork changes the coordinate origin. Never lerp across origins or through a shooting stop,
// even when scrubbing in reverse.
export const between = (a, b, t) =>
  a === b || a.line !== b.line || a.phase !== b.phase ? 0 : (t - a.t) / (b.t - a.t)
