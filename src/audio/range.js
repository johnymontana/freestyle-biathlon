import { gustTerm } from '../marksmanship.js'

// The graded range's sounds (#322, ADR 0050), synthesised in the Web Audio graph so no file ships:
// the heartbeat, breath in and out with a strained note past the held breath's window, the
// shot's crack and its slap off the far slope, a hit's plink pitched by target and a miss's thud
// in the snow bank, the bolt, a sight click, a spare dropping into the breech, and the wind. All
// on the effects bus, so the mixer, mute and the effects level hold. A chunk loaded with the first
// graded range; src/audio/range-cues.js decides what plays.

// Seconds from the crack to the plate's plink or the bank's thud, and to the slap echo; the echo's
// level, and its share in a Snow squall's gusts, which deaden it.
export const ECHO = Object.freeze({ impact: 0.18, slap: 0.3, level: 0.22, squall: 0.4 })

export class RangeSound {
  constructor(ctx, out) {
    this.ctx = ctx
    this.out = out
    // One second of white noise, shared by every burst and the breath and wind beds.
    const noise = (this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate))
    const data = noise.getChannelData(0)
    let seed = 22
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647
      data[i] = (seed / 2147483647) * 2 - 1
    }
    this.beds = null
  }
  // A gain into the bus, optionally panned.
  amp(level, pan = 0) {
    const g = this.ctx.createGain()
    g.gain.value = level
    if (pan) {
      const p = this.ctx.createStereoPanner()
      p.pan.value = Math.max(-1, Math.min(1, pan))
      g.connect(p).connect(this.out)
    } else g.connect(this.out)
    return g
  }
  // A noise burst through a filter, with a fast attack and an exponential decay.
  burst(t, { level, decay, type = 'bandpass', freq = 2000, q = 1, pan = 0 }) {
    const c = this.ctx
    const src = c.createBufferSource()
    src.buffer = this.noise
    const filter = c.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    filter.Q.value = q
    const g = this.amp(0, pan)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    src.connect(filter).connect(g)
    src.start(t, Math.random() * 0.5)
    src.stop(t + decay + 0.02)
  }
  // A decaying tone.
  tone(t, { freq, level, decay, type = 'sine', pan = 0, drop = 1 }) {
    const c = this.ctx
    const osc = c.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (drop !== 1) osc.frequency.exponentialRampToValueAtTime(freq * drop, t + decay)
    const g = this.amp(0, pan)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    osc.connect(g)
    osc.start(t)
    osc.stop(t + decay + 0.02)
  }
  // One cue from rangeCues. gusts: the weather's (world.conditions.gusts), which deaden the slap
  // echo, fully in a Snow squall.
  play(cue, { gusts = 0, volume = 1, pan = 0, delay = 0 } = {}) {
    const t = this.ctx.currentTime + delay
    const v = volume
    switch (cue.kind) {
      case 'beat':
        // Lub-dub, fuller while the breath is held.
        for (const [dt, level] of [
          [0, 0.5],
          [0.13, 0.32],
        ])
          this.tone(t + dt, { freq: 58, level: level * v * (cue.held ? 1 : 0.55), decay: 0.12, drop: 0.7 })
        break
      case 'shot': {
        // The .22's crack, and its slap off the far slope.
        this.burst(t, { level: 0.9 * v, decay: 0.05, type: 'highpass', freq: 1800, q: 0.7, pan })
        this.tone(t, { freq: 900, level: 0.35 * v, decay: 0.03, type: 'triangle', drop: 0.4, pan })
        const echo = ECHO.level * (1 - (1 - ECHO.squall) * gustTerm(gusts)) * v
        this.burst(t + ECHO.slap, { level: echo, decay: 0.16, freq: 900, q: 0.6, pan: -pan * 0.5 })
        break
      }
      case 'hit': {
        // The paddle's metal plink, pitched up by target from the left.
        const f = 2350 * (1 + 0.045 * (cue.i ?? 0))
        this.tone(t + ECHO.impact, { freq: f, level: 0.32 * v, decay: 0.32, pan })
        this.tone(t + ECHO.impact, { freq: f * 2.76, level: 0.12 * v, decay: 0.14, pan })
        this.burst(t + ECHO.impact, { level: 0.2 * v, decay: 0.03, freq: 5000, q: 2, pan })
        break
      }
      case 'miss':
        // A dull thud in the snow bank.
        this.tone(t + ECHO.impact, { freq: 95, level: 0.45 * v, decay: 0.16, drop: 0.6, pan })
        this.burst(t + ECHO.impact, { level: 0.3 * v, decay: 0.12, type: 'lowpass', freq: 320, q: 0.8, pan })
        break
      case 'bolt':
        // Back and forward: two dry clacks.
        this.burst(t, { level: 0.32 * v, decay: 0.035, freq: 3200, q: 3, pan })
        this.burst(t + 0.09, { level: 0.4 * v, decay: 0.04, freq: 2600, q: 3, pan })
        break
      case 'click':
        this.burst(t, { level: 0.22 * v, decay: 0.012, freq: 6000, q: 4 })
        break
      case 'load':
        // A round dropping into the breech, and the bolt closing on it.
        this.tone(t, { freq: 3100, level: 0.16 * v, decay: 0.09, pan })
        this.burst(t + 0.12, { level: 0.36 * v, decay: 0.04, freq: 2600, q: 3, pan })
        break
      case 'wind':
        // A gust's swell or its easing: the wind bed carries the level; this marks the change.
        this.burst(t, {
          level: (cue.rising ? 0.2 : 0.08) * v,
          decay: cue.rising ? 0.9 : 0.5,
          type: 'lowpass',
          freq: cue.rising ? 700 : 400,
          q: 0.5,
          pan,
        })
        break
    }
  }
  // The breath, the strain past the window and the wind, once a drawn frame. live: at a graded
  // range and heard; else they fade out.
  update(race, live) {
    const c = this.ctx
    const s = live ? race?.shooting : null
    if (!this.beds) {
      if (!s) return
      const bed = (type, freq, q) => {
        const src = c.createBufferSource()
        src.buffer = this.noise
        src.loop = true
        const filter = c.createBiquadFilter()
        filter.type = type
        filter.frequency.value = freq
        filter.Q.value = q
        const g = this.amp(0)
        const pan = c.createStereoPanner()
        src.connect(filter).connect(pan).connect(g)
        src.start()
        return { gain: g.gain, filter, pan: pan.pan }
      }
      const strain = c.createOscillator()
      strain.type = 'triangle'
      strain.frequency.value = 190
      const strainGain = this.amp(0)
      strain.connect(strainGain)
      strain.start()
      this.beds = {
        breath: bed('bandpass', 900, 0.9),
        wind: bed('lowpass', 500, 0.4),
        strain: { gain: strainGain.gain, osc: strain },
      }
      this.last = s.breath
    }
    const { breath, wind, strain } = this.beds
    const now = c.currentTime
    if (!s) {
      for (const b of [breath, wind, strain]) b.gain.setTargetAtTime(0, now, 0.08)
      return
    }
    // In as the breath rises, out as it falls, silent while held; the out breath lower.
    const flow = s.breath - (this.last ?? s.breath)
    this.last = s.breath
    const moving = s.held ? 0 : Math.min(1, Math.abs(flow) * 40)
    breath.gain.setTargetAtTime(0.16 * moving, now, 0.06)
    breath.filter.frequency.setTargetAtTime(flow > 0 ? 1300 : 750, now, 0.08)
    // A strained hum as the held breath runs past its window.
    strain.gain.setTargetAtTime(s.held ? 0.05 * s.strain : 0, now, 0.1)
    strain.osc.frequency.setTargetAtTime(190 + 70 * s.strain, now, 0.1)
    // The wind, louder and brighter as it rises, from the side it blows from.
    const w = Math.abs(s.wind ?? 0)
    wind.gain.setTargetAtTime(0.03 + 0.22 * w, now, 0.25)
    wind.filter.frequency.setTargetAtTime(380 + 900 * w, now, 0.25)
    wind.pan.setTargetAtTime(-0.6 * Math.sign(s.wind ?? 0) * Math.min(1, w * 2), now, 0.25)
  }
}
