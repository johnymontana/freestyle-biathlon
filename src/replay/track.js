// The run track (#299): the player's line read back from a replay tape's frames, a point every
// STEP metres along the course with its time, speed and air, and the run's jumps, range stops
// and falls. Reads only what the tape already records; it never writes to the tape or a race,
// so building it before, during or after playback changes nothing. No DOM or three.
import { along } from '../carto/draw.js'
import { MARK } from '../formats.js'
import { skierIndex } from './frames.js'

export const STEP = 5
// Seconds gained or lost over a stretch before the map shades it.
export const SHADE = 0.3

const D = skierIndex.d,
  X = skierIndex.x,
  SPEED = skierIndex.speed,
  LIFT = skierIndex.lift

// A frame's distance, lateral offset from the course line (race.js lateralOf) and speed.
function read(f) {
  const d = f.skier[D]
  return { d, lateral: f.skier[X] + (f.line?.offset?.(d) ?? 0), speed: f.skier[SPEED] }
}

// tape: a ReplayTape (or one read from a file). Returns { points, jumps, ranges, falls, length }:
// points [{ d, t, lateral, x, z, speed, air }] every `step` m in course distance, times
// interpolated between the frames either side; jumps [{ d0, d1, t0, t1, lift }];
// ranges [{ d, t, index, hits, shots }]; falls [{ d, t, cause }].
export function buildTrack(tape, step = STEP) {
  const course = tape.course
  const frames = tape.frames
  const points = [],
    jumps = [],
    ranges = [],
    falls = []
  let next = 0,
    prev = null,
    jump = null,
    stop = null
  for (const f of frames) {
    const here = read(f)
    // A point at each multiple of `step` passed since the last frame, on one line and phase.
    if (prev && here.d >= next && prev.f.phase === f.phase && prev.f.line === f.line) {
      while (next <= here.d) {
        const span = here.d - prev.here.d
        const u = span > 1e-9 ? Math.max(0, (next - prev.here.d) / span) : 1
        const lateral = prev.here.lateral + (here.lateral - prev.here.lateral) * u
        const p = along(course, next, lateral)
        points.push({
          d: next,
          t: prev.f.t + (f.t - prev.f.t) * u,
          lateral,
          x: p.x,
          z: p.z,
          speed: prev.here.speed + (here.speed - prev.here.speed) * u,
          air: !!(prev.f.air && f.air),
        })
        next += step
      }
    } else if (!prev) {
      next = Math.ceil(here.d / step) * step
    } else if (here.d >= next) next = Math.ceil(here.d / step) * step
    // Jumps: from takeoff to touchdown, with the highest lift above the snow.
    if (f.air && !jump) jump = { d0: here.d, t0: f.t, lift: 0 }
    if (jump) jump.lift = Math.max(jump.lift, f.skier[LIFT])
    if (!f.air && jump) {
      jumps.push({ ...jump, d1: here.d, t1: f.t })
      jump = null
    }
    // Range stops: hits and shots from arriving to leaving.
    if (f.phase === 'range' && !stop)
      stop = { d: here.d, t: f.t, index: f.next, hits0: f.hits, fired0: f.fired }
    if (stop && f.phase !== 'range' && f.phase !== 'leaving') {
      ranges.push({
        d: stop.d,
        t: stop.t,
        index: stop.index,
        hits: f.hits - stop.hits0,
        shots: f.fired - stop.fired0,
      })
      stop = null
    }
    // Falls under rules with wipeouts (#148).
    if (f.down && !prev?.f.down) falls.push({ d: here.d, t: f.t, cause: f.down.cause ?? null })
    prev = { f, here }
  }
  if (jump && prev) jumps.push({ ...jump, d1: prev.here.d, t1: prev.f.t })
  if (stop && prev)
    ranges.push({
      d: stop.d,
      t: stop.t,
      index: stop.index,
      hits: prev.f.hits - stop.hits0,
      shots: prev.f.fired - stop.fired0,
    })
  return { points, jumps, ranges, falls, length: course.length }
}

// Five speed steps for a track, in `per` units to a metre a second (km/h, or mph for US
// units, #300): bounds rounded to 5 between its 5th and 95th
// percentiles, so each step holds part of the run. Returns the four inner limits, ascending.
export function speedSteps(points, per = 3.6) {
  const kmh = points.map((p) => p.speed * per).sort((a, b) => a - b)
  if (!kmh.length) return [20, 40, 60, 80]
  const lo = kmh[Math.floor(kmh.length * 0.05)],
    hi = kmh[Math.min(kmh.length - 1, Math.floor(kmh.length * 0.95))]
  const width = Math.max(5, Math.round((hi - lo) / 5 / 5) * 5)
  const first = Math.max(5, Math.round((lo + width) / 5) * 5)
  return [0, 1, 2, 3].map((i) => first + i * width)
}
export const speedStep = (limits, speed, per = 3.6) => {
  const kmh = speed * per
  let i = 0
  while (i < limits.length && kmh >= limits[i]) i++
  return i
}

// The tape time at each ghost mark (every MARK m from 0), or null past the run's last point.
export function markTimes(track) {
  const out = []
  for (const p of track.points) if (p.d % MARK === 0) out[p.d / MARK] = p.t
  return out
}

// Stretches where the run gained (delta < 0) or lost (delta > 0) more than SHADE seconds on a
// ghost of times at each 50 m mark (ADR 0042): runs of marks with the same sign of difference,
// [{ d0, d1, delta }]. Offsets between the clocks cancel, as only differences are compared.
export function ghostStretches(track, ghost, limit = SHADE) {
  if (!ghost?.times?.length) return []
  const mine = markTimes(track)
  const n = Math.min(mine.length, ghost.times.length)
  const out = []
  let run = null
  for (let k = 1; k < n; k++) {
    if (mine[k] == null || mine[k - 1] == null) continue
    const delta = mine[k] - mine[k - 1] - (ghost.times[k] - ghost.times[k - 1])
    const sign = Math.sign(delta)
    if (run && sign === Math.sign(run.delta)) {
      run.d1 = k * MARK
      run.delta += delta
    } else {
      if (run && Math.abs(run.delta) > limit) out.push(run)
      run = sign ? { d0: (k - 1) * MARK, d1: k * MARK, delta } : null
    }
  }
  if (run && Math.abs(run.delta) > limit) out.push(run)
  return out
}

// Each rival's line from the tape's rival tracks, sampled every `every` seconds of tape time:
// [{ id, points: [{ x, z }] }], leaving out stretches where the rival was far from the player.
export function rivalLines(tape, every = 0.25) {
  return tape.rivals.map((track) => {
    const points = []
    let last = -Infinity
    for (let t = 0; t <= tape.duration; t += every) {
      const s = tape.sampleRival(track, t)
      if (!s || !Number.isFinite(s.d) || s.d <= last + 0.5) continue
      last = s.d
      const p = along(tape.course, s.d, s.lateral ?? 0)
      points.push({ x: p.x, z: p.z, d: s.d })
    }
    return { id: track.id, points }
  })
}

// The point nearest course distance d, for the playhead and for seeking.
export function pointAt(track, d) {
  const i = Math.max(0, Math.min(track.points.length - 1, Math.round((d - (track.points[0]?.d ?? 0)) / STEP)))
  return track.points[i] ?? null
}
