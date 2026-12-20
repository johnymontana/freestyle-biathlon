import {
  LOOPS,
  VOICES,
  VoicePool,
  heard,
  hear,
  listenFrom,
  listener,
  nearest,
  point,
  pointOn,
} from './space.js'
import { resolve, rivalCue } from './cues.js'

// The rest of the field, heard from the camera (#178, ADR 0033): a fixed set of one-shot voices
// and ski loops for the nearest rivals, each a filter, panner and gain into the effects bus.
// Nothing is built until a rival makes a sound, so a solo run's audio graph and mix are as they
// were. After build, the per-frame update only sets audio parameters on nodes it already holds.

const MAX_FIELD = 16
// Seconds over which emitter parameters follow their targets.
const GLIDE = 0.06
// A replay step longer than this is a seek: its events are skipped, not played at once.
const SEEK = 0.5

export class FieldSound {
  constructor(ctx, bus, sheet) {
    this.ctx = ctx
    this.bus = bus
    this.sheet = sheet
    this.buffer = null
    this.voices = null
    this.loops = null
    this.pool = new VoicePool(VOICES)
    this.ear = listener()
    this.at = point()
    this.heard = heard()
    this.cue = {}
    this.points = Array.from({ length: MAX_FIELD }, point)
    this.distance = new Float64Array(MAX_FIELD).fill(Infinity)
    this.pick = new Int8Array(LOOPS)
    // Rival index each loop slot follows, -1 for none.
    this.owner = new Int8Array(LOOPS).fill(-1)
    this.cursor = 0
    this.last = 0
    this.loopsBuilt = 0
  }
  chain() {
    const c = this.ctx
    const filter = c.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 0.3
    const stereo = c.createStereoPanner()
    const gain = c.createGain()
    gain.gain.value = 0
    filter.connect(stereo).connect(gain).connect(this.bus)
    return { filter, stereo, gain, source: null }
  }
  build() {
    if (this.voices || !this.buffer) return !!this.voices
    this.voices = Array.from({ length: VOICES }, () => this.chain())
    this.loops = Array.from({ length: LOOPS }, () => {
      const loop = this.chain()
      const name = resolve(this.sheet, 'carve')
      const [offset, length] = this.sheet[name]
      const source = this.ctx.createBufferSource()
      source.buffer = this.buffer
      source.loop = true
      source.loopStart = offset
      source.loopEnd = offset + length
      source.connect(loop.filter)
      // Stagger the slots so three rivals never share one phase of the loop.
      source.start(this.ctx.currentTime, offset + (length * this.loopsBuilt++) / LOOPS)
      loop.source = source
      return loop
    })
    return true
  }
  // Copies the listener from a camera (three.js Object3D, matrixWorld up to date).
  listen(camera) {
    listenFrom(camera.matrixWorld.elements, this.ear)
  }
  // One emitter per rider: states[i] is rider i's live race or replayed state, null when absent.
  // live: whether the race is running (ski or replay), so loops play.
  update(course, states, live) {
    const count = Math.min(states?.length ?? 0, MAX_FIELD)
    if (!count || !this.build()) return
    for (let i = 0; i < count; i++) {
      const r = states[i]
      const on = live && r && r.phase === 'ski' && !r.air && !r.down
      if (!on) {
        this.distance[i] = Infinity
        continue
      }
      pointOn(course, r.d, r.lateral, this.points[i])
      this.distance[i] = hear(this.ear, this.points[i], this.heard).distance
    }
    for (let i = count; i < MAX_FIELD; i++) this.distance[i] = Infinity
    nearest(this.distance, count, LOOPS, this.pick)
    const now = this.ctx.currentTime
    for (let s = 0; s < LOOPS; s++) {
      const loop = this.loops[s]
      const i = this.pick[s]
      if (i < 0) {
        loop.gain.gain.setTargetAtTime(0, now, GLIDE)
        this.owner[s] = -1
        continue
      }
      const r = states[i]
      const h = hear(this.ear, this.points[i], this.heard)
      const pace = r.speed / (r.speed + 14)
      // A new owner starts from silence rather than gliding in from the last rider's place.
      if (this.owner[s] !== i) {
        loop.gain.gain.setValueAtTime(0, now)
        loop.stereo.pan.setValueAtTime(h.pan, now)
        loop.filter.frequency.setValueAtTime(h.cutoff, now)
        this.owner[s] = i
      }
      loop.gain.gain.setTargetAtTime(0.55 * pace * h.gain, now, GLIDE)
      loop.stereo.pan.setTargetAtTime(h.pan, now, GLIDE)
      loop.filter.frequency.setTargetAtTime(h.cutoff, now, GLIDE)
      loop.source.playbackRate.setTargetAtTime(0.7 + 0.6 * pace, now, GLIDE)
    }
  }
  // Fades the loops out, for menus, pauses, the range and results.
  hush() {
    if (!this.loops) return
    const now = this.ctx.currentTime
    for (const loop of this.loops) loop.gain.gain.setTargetAtTime(0, now, GLIDE)
    this.owner.fill(-1)
  }
  // A rival's heat event (Heat's hear hook), heard from where it happened.
  play(course, event, delay = 0) {
    const cue = rivalCue(event, this.cue)
    if (!cue || !this.build()) return
    pointOn(course, event.d, event.ax, this.at)
    this.shot(cue.cue, cue.volume, cue.rate, delay)
    if (cue.then) this.shot(cue.then, cue.volume * 0.7, 1, delay + 0.08)
  }
  // One sound from the slope bank at this.at, if a voice is free or nearer than the farthest.
  shot(name, volume, rate, delay = 0) {
    const key = resolve(this.sheet, name)
    if (!key) return -1
    const h = hear(this.ear, this.at, this.heard)
    if (!h.gain) return -1
    const [offset, length] = this.sheet[key]
    const now = this.ctx.currentTime
    const t = now + delay
    const slot = this.pool.claim(h.distance, now, t + length / rate)
    if (slot < 0) return -1
    const voice = this.voices[slot]
    if (voice.source) {
      voice.source.onended = null
      try {
        voice.source.stop(t)
      } catch {
        /* Already stopped */
      }
    }
    const source = this.ctx.createBufferSource()
    source.buffer = this.buffer
    source.playbackRate.value = rate
    source.connect(voice.filter)
    voice.gain.gain.setValueAtTime(volume * h.gain, t)
    voice.stereo.pan.setValueAtTime(h.pan, t)
    voice.filter.frequency.setValueAtTime(h.cutoff, t)
    source.start(t, offset, length)
    voice.source = source
    source.onended = () => {
      if (voice.source === source) voice.source = null
      source.disconnect()
    }
    return slot
  }
  // Replay (#56): plays the rival events between the last position and this one, in tape time,
  // while playback runs forward. events: [{ t, event }] sorted by t, as recorded during the run. A seek or a paused frame only moves the cursor.
  replay(course, events, position, playing) {
    if (!events?.length) return
    const step = position - this.last
    if (!playing || step <= 0 || step > SEEK) {
      this.cursor = seekEvents(events, position)
      this.last = position
      return
    }
    while (this.cursor < events.length && events[this.cursor].t <= position) {
      const { t, event } = events[this.cursor++]
      if (t > this.last) this.play(course, event)
    }
    this.last = position
  }
  reset() {
    this.pool.clear()
    this.owner.fill(-1)
    this.cursor = 0
    this.last = 0
    if (!this.voices) return
    for (const voice of this.voices) {
      try {
        voice.source?.stop()
      } catch {
        /* Already stopped */
      }
      voice.source = null
    }
    this.hush()
  }
}

// Index of the first event after time t in a list sorted by t.
export function seekEvents(events, t) {
  let lo = 0
  let hi = events.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (events[mid].t <= t) lo = mid + 1
    else hi = mid
  }
  return lo
}
