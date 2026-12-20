// A wind layer for speed (#159): band-passed noise that rises with ground speed and further with
// a boost. Synthesised, so it needs no asset, and it plays on the effects bus, so the effects
// level and mute apply. Without Web Audio nothing is built and nothing throws.
import { clamp } from './terrain.js'

// Gain and band centre (Hz) for a race state, live or replayed. Silent below 18 m/s.
export function rushLevel(race) {
  if (!race) return { gain: 0, frequency: 600 }
  const speed = race.air?.forward ?? race.speed ?? 0
  const pace = clamp((speed - 18) / 24, 0, 1)
  const boost = clamp(race.boostFlash ?? 0, 0, 1)
  return {
    gain: pace * pace * 0.16 + boost * 0.2 + (race.rush > 0 ? 0.05 : 0),
    frequency: 600 + pace * 900 + boost * 700,
  }
}

export class RushWind {
  constructor(ctx, out) {
    if (!ctx?.createBuffer) return
    this.ctx = ctx
    const length = ctx.sampleRate * 2
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    // Brown-ish noise: softer than white, closer to air past the ears.
    let last = 0
    for (let i = 0; i < length; i++) {
      last = (last + 0.06 * (Math.random() * 2 - 1)) / 1.06
      data[i] = last * 3.2
    }
    this.source = ctx.createBufferSource()
    this.source.buffer = buffer
    this.source.loop = true
    this.band = ctx.createBiquadFilter()
    this.band.type = 'bandpass'
    this.band.Q.value = 0.7
    this.band.frequency.value = 600
    this.gain = ctx.createGain()
    this.gain.gain.value = 0
    this.source.connect(this.band).connect(this.gain).connect(out)
    this.source.start()
  }
  // level from rushLevel, or null to fade out.
  set(level) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const { gain, frequency } = level ?? { gain: 0, frequency: 600 }
    this.gain.gain.setTargetAtTime(gain, now, 0.12)
    this.band.frequency.setTargetAtTime(frequency, now, 0.2)
  }
}
