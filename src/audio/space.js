// Where a sound is heard from (#178, ADR 0033): the listener is the camera, a source is a point
// on the course in local metres, east +x and south +z. Everything here is plain arithmetic on
// caller-owned objects, so the per-frame path allocates nothing and runs in Node for tests.

// Gain is 1 within NEAR metres and falls as NEAR / distance beyond it (the inverse-distance
// law), faded to nothing between FADE and RANGE. The low-pass closes an octave every MUFFLE
// metres, from OPEN down to SHUT.
export const NEAR = 6
export const FADE = 120
export const RANGE = 180
export const MUFFLE = 45
export const OPEN = 18000
export const SHUT = 700
// The stereo panner is kept (no HRTF): a source fully to one side pans this far.
export const WIDTH = 0.85

// Hard cap on one-shot voices from the field, nearest first; ski loops for this many rivals.
export const VOICES = 12
export const LOOPS = 3

export const listener = () => ({ x: 0, y: 0, z: 0, rx: 1, rz: 0 })
export const point = () => ({ x: 0, y: 0, z: 0 })
export const heard = () => ({ distance: Infinity, gain: 0, pan: 0, cutoff: SHUT })

// Copies a camera's position and its right-hand vector on the ground from a three.js
// matrixWorld (column-major elements). The right vector is the camera's local +x.
export function listenFrom(e, out) {
  out.x = e[12]
  out.y = e[13]
  out.z = e[14]
  const len = Math.hypot(e[0], e[2]) || 1
  out.rx = e[0] / len
  out.rz = e[2] / len
  return out
}

// A rider at distance d along the course and `lateral` metres right of the piste centre, as the
// world places it: the course point plus lateral along the right-hand normal (-dz, dx). Reads
// the course's 2 m samples directly, as course.at does, without allocating.
export function pointOn(course, d, lateral, out) {
  const pts = course.pts
  const n = Math.min(Math.max(d / 2, 0), pts.length - 1)
  const i = Math.min(pts.length - 2, Math.floor(n))
  const f = n - i
  const a = pts[i]
  const b = pts[i + 1]
  const ext = d - n * 2
  const dx = a.dx + (b.dx - a.dx) * f
  const dz = a.dz + (b.dz - a.dz) * f
  out.x = a.x + (b.x - a.x) * f + dx * ext - dz * lateral
  out.z = a.z + (b.z - a.z) * f + dz * ext + dx * lateral
  out.y = a.y + (b.y - a.y) * f
  return out
}

// Gain, pan and low-pass cutoff for a source at p, heard from l.
export function hear(l, p, out) {
  const ex = p.x - l.x
  const ez = p.z - l.z
  const flat = Math.hypot(ex, ez)
  const distance = Math.hypot(flat, p.y - l.y)
  out.distance = distance
  out.gain = falloff(distance)
  // Bearing as the share of the ground direction along the listener's right hand.
  out.pan = flat > 1e-6 ? (WIDTH * (ex * l.rx + ez * l.rz)) / Math.max(flat, 1) : 0
  out.cutoff = cutoff(distance)
  return out
}

export function falloff(distance) {
  if (!(distance < RANGE)) return 0
  const law = distance <= NEAR ? 1 : NEAR / distance
  const fade = distance <= FADE ? 1 : (RANGE - distance) / (RANGE - FADE)
  return law * fade
}

export const cutoff = (distance) => Math.max(SHUT, OPEN * 0.5 ** (Math.max(0, distance - NEAR) / MUFFLE))

// Bookkeeping for a fixed set of one-shot voices. A new sound takes a free voice, else the
// voice whose source is farthest if that is farther than the new one, else it is dropped.
// Voices free themselves when their sound ends. claim returns a slot index or -1.
export class VoicePool {
  constructor(size = VOICES) {
    this.size = size
    this.ends = new Float64Array(size)
    this.distance = new Float64Array(size).fill(Infinity)
  }
  claim(distance, now, end) {
    let slot = -1
    let far = distance
    for (let i = 0; i < this.size; i++) {
      if (this.ends[i] <= now) {
        slot = i
        break
      }
      if (this.distance[i] > far) {
        far = this.distance[i]
        slot = i
      }
    }
    if (slot < 0) return -1
    this.ends[slot] = end
    this.distance[slot] = distance
    return slot
  }
  busy(now) {
    let n = 0
    for (let i = 0; i < this.size; i++) if (this.ends[i] > now) n++
    return n
  }
  clear() {
    this.ends.fill(0)
    this.distance.fill(Infinity)
  }
}

// Indices of the k smallest finite values in `distance`, nearest first, written into `out`
// (length k, -1 where there are fewer). Insertion into a k-slot list, no allocation.
export function nearest(distance, count, k, out) {
  out.fill(-1)
  for (let i = 0; i < count; i++) {
    const d = distance[i]
    if (!(d < RANGE)) continue
    let j = k - 1
    if (out[j] !== -1 && distance[out[j]] <= d) continue
    while (j > 0 && (out[j - 1] === -1 || distance[out[j - 1]] > d)) {
      out[j] = out[j - 1]
      j--
    }
    out[j] = i
  }
  return out
}
