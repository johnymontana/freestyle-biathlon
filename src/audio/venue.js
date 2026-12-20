import { CROWD, placements } from '../venue.js'
import { VoicePool, hear, heard, listenFrom, listener, point, pointOn } from './space.js'

// The crowd (#183, ADR 0033): a murmur loop at each venue point and a swell when the start goes,
// when the first rider reaches each range and at the first finish. Heard from the camera through
// the same distance law as the riders. All of it goes into the effects bus.

// Where the crowd stands: the venue kit's crowd cards (#168) at the start and the finish, a point
// on each side of the piste for each card, and beside each range, where the kit has none, on the
// right of the piste at the kit's crowd distance.
export const STANDS = CROWD
export function venuePoints(course) {
  const points = []
  for (const site of placements(course)) {
    const kind = site.name === 'start' || site.name === 'finish' ? site.name : null
    if (kind)
      for (const item of site.items)
        if (item.piece === 'CrowdCard') points.push({ kind, d: item.d, lateral: item.x })
  }
  const ranges = course.ranges.map((d, i) => ({ kind: 'range', i, d, lateral: STANDS }))
  return [
    ...points.filter((p) => p.kind === 'start'),
    ...ranges,
    ...points.filter((p) => p.kind === 'finish'),
  ]
}

// Loops for this many nearest points, and cheers at once.
const LOOPS = 2
const CHEERS = 3
const GLIDE = 0.12
// A rider within this many metres of a range point has reached it.
const REACH = 60
// The crowd is louder than one rider: its distance law starts this many times farther out.
const CARRY = 2.5

export class Venue {
  constructor(ctx, bus, sheet) {
    this.ctx = ctx
    this.bus = bus
    this.sheet = sheet
    this.buffer = null
    this.points = []
    this.loops = null
    this.cheers = null
    this.pool = new VoicePool(CHEERS)
    this.ear = listener()
    this.heard = heard()
    this.scaled = point()
    this.distance = new Float64Array(16).fill(Infinity)
    this.owner = new Int8Array(LOOPS).fill(-1)
    this.swelled = 0
  }
  // points: venuePoints(course) or the venue kit's own, each { kind, d, lateral }.
  setCourse(course, points = venuePoints(course)) {
    this.course = course
    this.points = points
      .slice(0, this.distance.length)
      .map((p) => ({ ...p, at: pointOn(course, p.d, p.lateral, point()) }))
    this.reset()
  }
  chain() {
    const c = this.ctx
    const filter = c.createBiquadFilter()
    filter.type = 'lowpass'
    const stereo = c.createStereoPanner()
    const gain = c.createGain()
    gain.gain.value = 0
    filter.connect(stereo).connect(gain).connect(this.bus)
    return { filter, stereo, gain, source: null }
  }
  build() {
    if (this.loops || !this.buffer) return !!this.loops
    const [offset, length] = this.sheet.crowd
    this.loops = Array.from({ length: LOOPS }, (_, i) => {
      const loop = this.chain()
      const source = this.ctx.createBufferSource()
      source.buffer = this.buffer
      source.loop = true
      source.loopStart = offset
      source.loopEnd = offset + length
      source.connect(loop.filter)
      source.start(this.ctx.currentTime, offset + (length * i) / LOOPS)
      loop.source = source
      return loop
    })
    this.cheers = Array.from({ length: CHEERS }, () => this.chain())
    return true
  }
  // The crowd heard from where p is, as if CARRY times nearer.
  hearPoint(p) {
    const s = this.scaled
    s.x = this.ear.x + (p.x - this.ear.x) / CARRY
    s.y = this.ear.y + (p.y - this.ear.y) / CARRY
    s.z = this.ear.z + (p.z - this.ear.z) / CARRY
    return hear(this.ear, s, this.heard)
  }
  // Once a drawn frame. live: whether a race or replay is running.
  update(camera, live) {
    if (!this.points.length || !this.build()) return
    listenFrom(camera.matrixWorld.elements, this.ear)
    const n = this.points.length
    for (let i = 0; i < n; i++)
      this.distance[i] = live ? this.hearPoint(this.points[i].at).distance : Infinity
    const now = this.ctx.currentTime
    // The nearest LOOPS points, in a fixed small loop.
    let a = -1
    let b = -1
    for (let i = 0; i < n; i++) {
      const d = this.distance[i]
      if (!(d < Infinity)) continue
      if (a < 0 || d < this.distance[a]) {
        b = a
        a = i
      } else if (b < 0 || d < this.distance[b]) b = i
    }
    for (let s = 0; s < LOOPS; s++) {
      const loop = this.loops[s]
      const i = s ? b : a
      if (i < 0) {
        loop.gain.gain.setTargetAtTime(0, now, GLIDE)
        this.owner[s] = -1
        continue
      }
      const h = this.hearPoint(this.points[i].at)
      if (this.owner[s] !== i) {
        loop.gain.gain.setValueAtTime(0, now)
        loop.stereo.pan.setValueAtTime(h.pan, now)
        this.owner[s] = i
      }
      loop.gain.gain.setTargetAtTime(0.5 * h.gain, now, GLIDE)
      loop.stereo.pan.setTargetAtTime(h.pan, now, GLIDE)
      loop.filter.frequency.setTargetAtTime(h.cutoff, now, GLIDE)
    }
  }
  hush() {
    if (!this.loops) return
    for (const loop of this.loops) loop.gain.gain.setTargetAtTime(0, this.ctx.currentTime, GLIDE)
    this.owner.fill(-1)
  }
  // A swell at point i, once per race. Returns whether it played.
  swell(i) {
    if (i < 0 || this.swelled & (1 << i) || !this.build()) return false
    this.swelled |= 1 << i
    const [offset, length] = this.sheet.cheer
    const h = this.hearPoint(this.points[i].at)
    const now = this.ctx.currentTime
    if (!h.gain) return false
    const slot = this.pool.claim(h.distance, now, now + length)
    if (slot < 0) return false
    const voice = this.cheers[slot]
    try {
      voice.source?.stop(now)
    } catch {
      /* Already stopped */
    }
    const source = this.ctx.createBufferSource()
    source.buffer = this.buffer
    source.connect(voice.filter)
    voice.gain.gain.setValueAtTime(0.75 * h.gain, now)
    voice.stereo.pan.setValueAtTime(h.pan, now)
    voice.filter.frequency.setValueAtTime(h.cutoff, now)
    source.start(now, offset, length)
    voice.source = source
    return true
  }
  // The point of a kind, or for 'range', the range point within REACH of distance d.
  find(kind, d = 0) {
    return this.points.findIndex((p) => p.kind === kind && (kind !== 'range' || Math.abs(p.d - d) < REACH))
  }
  // Any rider's event: the start, the first to reach each range and the first finish swell.
  event(kind, d) {
    if (kind === 'go') return this.swell(this.find('start'))
    if (kind === 'range') return this.swell(this.find('range', d))
    if (kind === 'finish') return this.swell(this.find('finish'))
    return false
  }
  reset() {
    this.swelled = 0
    this.pool.clear()
    this.hush()
  }
}
