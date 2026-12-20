import sheet from '../assets/audio/stems.json'
import coldDrums from '../assets/audio/stems/cold-snap-drums.mp3?url'
import coldBass from '../assets/audio/stems/cold-snap-bass.mp3?url'
import coldHarmony from '../assets/audio/stems/cold-snap-harmony.mp3?url'
import coldLead from '../assets/audio/stems/cold-snap-lead.mp3?url'
import liftDrums from '../assets/audio/stems/lift-off-drums.mp3?url'
import liftBass from '../assets/audio/stems/lift-off-bass.mp3?url'
import liftHarmony from '../assets/audio/stems/lift-off-harmony.mp3?url'
import liftLead from '../assets/audio/stems/lift-off-lead.mp3?url'
import nightDrums from '../assets/audio/stems/night-line-drums.mp3?url'
import nightBass from '../assets/audio/stems/night-line-bass.mp3?url'
import nightHarmony from '../assets/audio/stems/night-line-harmony.mp3?url'
import nightLead from '../assets/audio/stems/night-line-lead.mp3?url'
import stingerUrl from '../assets/audio/stems/stingers.mp3?url'
import { clockOf } from './music.js'

// The race music as stems (#180, ADR 0033): one 8-bar loop per stem, scored by
// scripts/audio/score.py. Every stem of a track starts at the same audio-clock time with the
// same loop points, so the four stay sample-locked for as long as they play. This module is a
// chunk loaded for the first race, and only the current track's stems stay decoded.

export const files = {
  'cold-snap': [coldDrums, coldBass, coldHarmony, coldLead],
  'lift-off': [liftDrums, liftBass, liftHarmony, liftLead],
  'night-line': [nightDrums, nightBass, nightHarmony, nightLead],
}
export { sheet }

// Seconds over which a stem's gain follows a state change.
const GLIDE = 0.08

export class StemPlayer {
  // out: where the stems go (the music filter); sting: where stingers go (after the filter).
  constructor(ctx, out, sting, fetcher = (url) => fetch(url).then((r) => r.arrayBuffer())) {
    this.ctx = ctx
    this.fetcher = fetcher
    this.bus = ctx.createGain()
    this.bus.connect(out)
    this.stingBus = ctx.createGain()
    this.stingBus.connect(sting)
    this.decoded = new Map()
    this.stingers = null
    this.now = null
  }
  async decode(url) {
    return this.ctx.decodeAudioData(await this.fetcher(url))
  }
  // The track's four stems, decoded once and kept while it is current or next.
  load(name) {
    let set = this.decoded.get(name)
    if (!set) {
      set = Promise.all(files[name].map((url) => this.decode(url)))
      this.decoded.set(name, set)
      set.catch(() => this.decoded.delete(name))
    }
    this.stingers ??= this.decode(stingerUrl).catch((error) => {
      this.stingers = null
      throw error
    })
    return set
  }
  // Starts a track's stems at `when` with the gains `mix`, fading in over `fade` seconds. A
  // track already playing fades out over the same time and stops.
  async start(name, when, mix, fade = 0) {
    const gen = (this.gen = (this.gen ?? 0) + 1)
    const buffers = await this.load(name)
    // A later start or a stop superseded this one while it loaded.
    if (gen !== this.gen) return this.now
    const c = this.ctx
    const at = Math.max(when, c.currentTime + 0.02)
    const [loopStart, length] = sheet[name].loop
    // The fade in is on the track's own gain, so a mix change during it leaves it whole.
    const out = c.createGain()
    out.gain.value = 0
    out.gain.setValueAtTime(0, at)
    out.gain.linearRampToValueAtTime(1, at + Math.max(fade, 0.02))
    out.connect(this.bus)
    const gains = buffers.map((buffer, i) => {
      const gain = c.createGain()
      gain.gain.value = mix[i]
      gain.connect(out)
      return gain
    })
    const sources = buffers.map((buffer, i) => {
      const source = c.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.loopStart = loopStart
      source.loopEnd = loopStart + length
      source.connect(gains[i])
      source.start(at, loopStart)
      return source
    })
    this.stop(fade, at)
    this.now = { name, out, gains, sources, clock: clockOf(length, sheet[name].bars, at) }
    // Keep only this track decoded.
    for (const key of this.decoded.keys()) if (key !== name) this.decoded.delete(key)
    return this.now
  }
  get playing() {
    return !!this.now
  }
  // Fades the current stems out from `at` over `fade` seconds and stops them.
  stop(fade = 0.3, at = this.ctx.currentTime) {
    const now = this.now
    this.gen = (this.gen ?? 0) + 1
    if (!now) return
    this.now = null
    now.out.gain.setValueAtTime(now.out.gain.value, at)
    now.out.gain.linearRampToValueAtTime(0, at + Math.max(fade, 0.02))
    for (const source of now.sources) source.stop(at + Math.max(fade, 0.02) + 0.05)
  }
  // Moves to a new mix at time `at`.
  mix(gains, at) {
    if (!this.now) return
    this.now.gains.forEach((gain, i) => gain.gain.setTargetAtTime(gains[i], at, GLIDE))
  }
  // A track change lands on the current track's next bar line and crossfades over one bar.
  async change(name, mix) {
    const now = this.now
    if (!now) return this.start(name, this.ctx.currentTime + 0.05, mix, 0.4)
    await this.load(name)
    const t = this.now?.clock.nextBar(this.ctx.currentTime + 0.05) ?? this.ctx.currentTime
    return this.start(name, t, mix, now.clock.bar)
  }
  nextBar(t) {
    return this.now ? this.now.clock.nextBar(t) : t
  }
  nextBeat(t) {
    return this.now ? this.now.clock.nextBeat(t) : t
  }
  get barLength() {
    return this.now ? this.now.clock.bar : 2
  }
  // Louder on the final leg.
  lift(level) {
    this.bus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.5)
  }
  // A stinger in the current track's key, on the next half beat.
  async sting(track, key) {
    const buffer = await this.stingers?.catch(() => null)
    const cue = sheet.stingers[track + ':' + key]
    if (!buffer || !cue) return
    const c = this.ctx
    const t = this.now ? this.now.clock.nextBeat(c.currentTime) : c.currentTime
    const half = this.now ? this.now.clock.beat / 2 : 0
    const at = half && t - c.currentTime > half ? t - half : t
    const source = c.createBufferSource()
    source.buffer = buffer
    source.connect(this.stingBus)
    source.start(Math.max(at, c.currentTime), cue[0], cue[1])
  }
}
