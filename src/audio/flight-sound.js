import { audible } from './ui.js'
import { beds, cues } from './flight-cues.js'
import { heard, hear as place, listenFrom, listener } from './space.js'

// The sounds of flight rules 2 (#360), synthesised in the Web Audio graph like the range's, so no
// file ships: the blades' slap, the snow cloud's hiss, the cabin's rattle, skids, a strike, the
// warning tones and the radio's squelch. The rotor, turbine and wind are the loops rules 1 flies
// with. All on the effects bus but the tones, which have their own level, so the mixer and mute
// hold. The beds and the two one-shot gains are among the Sound's loops, which it fades to nothing
// in every mode but flight. One set is built for the session and used by every flight.
const BLADES = 18 // passes a second, the shipped rotor loop's own
const EVERY = 1 / 30 // seconds between mixes
const DUCK = 0.5 // seconds a strike holds everything else down

class FlightSound {
  constructor(sound) {
    this.sound = sound
    const c = (this.ctx = sound.ctx)
    const { effects, tones } = sound.bus
    this.at = -1
    this.ear = listener()
    this.heard = heard()
    this.noise = this.buffer(1, (_, random) => random())
    // Slap: each blade a thump under a crack, no two of a second alike.
    let soft = 0
    this.blades = this.buffer(1, (t, random) => {
      const k = Math.floor(t * BLADES)
      const s = t - k / BLADES
      soft += 0.3 * (random() - soft)
      const beat = 0.8 + 0.2 * Math.sin(2.4 * k)
      return beat * Math.min(1, s / 0.0015) * Math.exp(-s / 0.012) * (0.75 * Math.sin(620 * s) + 0.9 * soft)
    })
    // Everything outside the cabin: placed, dulled by the cabin and held down by a strike.
    const duck = (this.duck = sound.gain(effects))
    this.pan = c.createStereoPanner()
    this.pan.connect(duck)
    this.dull = c.createBiquadFilter()
    this.dull.type = 'lowpass'
    this.dull.connect(this.pan)
    const slope = (name) => sound.sample(name, 0, { loop: true, to: this.dull })
    this.beds = {
      rotor: slope('rotor'),
      turbine: slope('turbine'),
      wind: slope('wind'),
      slap: this.bed(this.blades, this.dull),
      hiss: this.bed(this.noise, this.dull, 'bandpass', 3600),
      rattle: this.bed(this.noise, duck, 'bandpass', 240),
    }
    this.shots = sound.gain(effects, 1)
    this.pips = sound.gain(tones, 1)
    this.opened = [{ gain: this.shots.gain }, { gain: this.pips.gain }]
    const all = [...Object.values(this.beds), ...this.opened]
    all.forEach((loop, i) => (sound.loops['flight' + i] = loop))
  }

  // Seeded, so every session makes the same sounds.
  buffer(seconds, shape) {
    const { sampleRate } = this.ctx
    const buffer = this.ctx.createBuffer(1, seconds * sampleRate, sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 360
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
    for (let i = 0; i < data.length; i++) data[i] = shape(i / sampleRate, random)
    return buffer
  }

  source(buffer, to, type, frequency, q = 0.7) {
    const c = this.ctx
    const source = c.createBufferSource()
    source.buffer = buffer
    if (!type) return (source.connect(to), source)
    const filter = c.createBiquadFilter()
    filter.type = type
    filter.frequency.value = frequency
    filter.Q.value = q
    source.connect(filter).connect(to)
    return source
  }

  bed(buffer, to, type, frequency) {
    const gain = this.sound.gain(to, 0)
    const source = this.source(buffer, gain, type, frequency)
    source.loop = true
    source.start()
    return { source, gain: gain.gain }
  }

  // An attack and a decay on a new gain, which goes with its source.
  envelope(t, to, level, decay, attack = 0.003) {
    const { gain } = to
    gain.setValueAtTime(0, t)
    gain.linearRampToValueAtTime(level, t + attack)
    gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  }
  burst(delay, level, decay, type, frequency, q, attack) {
    const t = this.ctx.currentTime + delay
    const amp = this.sound.gain(this.shots, 0)
    const source = this.source(this.noise, amp, type, frequency, q)
    this.envelope(t, amp, level, decay, attack)
    // Longer sounds run round the loop.
    source.loop = true
    source.start(t, (0.37 * frequency) % 1)
    source.stop(t + decay + 0.1)
  }
  tone(delay, level, decay, frequency, { type = 'sine', drop = 1, to = this.shots } = {}) {
    const t = this.ctx.currentTime + delay
    const amp = this.sound.gain(to, 0)
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(frequency, t)
    if (drop !== 1) osc.frequency.exponentialRampToValueAtTime(frequency * drop, t + decay)
    osc.connect(amp)
    this.envelope(t, amp, level, decay, 0.006)
    osc.start(t)
    osc.stop(t + decay + 0.1)
  }

  play({ kind, level = 1, which = 0, times = 1 }) {
    const { levels } = this.sound
    const pip = { to: this.pips }
    const warning = kind === 'low' || kind === 'high' || kind === 'master'
    if (!levels[warning ? 'tones' : 'effects']) return
    switch (kind) {
      case 'skid': {
        // Runners into the crust, one a little higher than the other.
        const k = which ? 1.18 : 1
        this.burst(0, 0.55 * level, 0.4, 'lowpass', 520 * k, 0.8)
        this.burst(0.012, 0.3 * level, 0.5, 'bandpass', 1900 * k, 0.8)
        this.tone(0, 0.42 * level, 0.3, 84 * k, { drop: 0.6 })
        break
      }
      case 'scrape':
        this.burst(0.03, 0.6 * level, 1.4, 'bandpass', 1300, 1.4, 0.05)
        this.burst(0.03, 0.2 * level, 1.1, 'bandpass', 4200, 0.7, 0.08)
        break
      case 'strike':
        // Metal and snow for 0.8 s, and nothing that booms.
        for (const [frequency, loud, decay] of [
          [212, 0.4, 1.3],
          [337, 0.3, 1.1],
          [561, 0.22, 0.8],
          [903, 0.14, 0.5],
        ])
          this.tone(0, loud, decay, frequency, { type: 'triangle', drop: 0.94 })
        this.burst(0, 0.75, 0.12, 'bandpass', 2300, 0.8)
        this.burst(0.05, 0.7, 1.5, 'lowpass', 800, 0.6, 0.04)
        this.hold()
        break
      case 'squelch':
        this.burst(0, 0.3, 0.2, 'bandpass', 2100, 1.6)
        this.burst(0.13, 0.12, 0.05, 'bandpass', 3400, 0.7)
        break
      case 'low':
        for (let i = 0; i < times; i++) this.tone(0.17 * i, 0.3, 0.3, 494, pip)
        break
      case 'high':
        for (const at of [0, 0.13]) this.tone(at, 0.34, 0.2, 1319, { type: 'triangle', ...pip })
        break
      case 'master':
        this.tone(0, 0.26, 0.6, 880, { type: 'triangle', ...pip })
        this.tone(0.2, 0.26, 0.9, 659, { type: 'triangle', ...pip })
    }
  }

  // Half a second of quiet round a strike, for the beds and the music.
  hold() {
    const now = this.ctx.currentTime
    for (const { gain } of [this.duck, this.sound.duck]) {
      gain.setTargetAtTime(0.2, now, 0.02)
      gain.setTargetAtTime(1, now + DUCK, 0.12)
    }
  }

  mix(flight, view, camera) {
    const { sound, ctx } = this
    if (ctx.currentTime - this.at < EVERY) return
    this.at = ctx.currentTime
    const level = beds(flight, view)
    for (const name of ['rotor', 'turbine', 'wind', 'slap', 'hiss'])
      sound.fade(this.beds[name].gain, level[name] * level.outside)
    sound.fade(this.beds.rattle.gain, level.rattle)
    for (const { gain } of this.opened) sound.fade(gain, 1, 0.01)
    sound.fade(this.beds.rotor.source.playbackRate, level.turn)
    sound.fade(this.beds.slap.source.playbackRate, level.turn)
    sound.fade(this.beds.turbine.source.playbackRate, level.spool)
    sound.fade(this.beds.wind.source.playbackRate, level.rush)
    sound.fade(this.dull.frequency, level.cutoff, 0.08)
    // Only the chase view stands off from the aircraft; it is heard from where it is drawn.
    let pan = 0
    if (view === 'chase' && camera)
      ({ pan } = place(listenFrom(camera.matrixWorld.elements, this.ear), flight, this.heard))
    sound.fade(this.pan.pan, pan, 0.1)
  }
}

// Once a flight update under rules 2. The cues are read even when nothing can sound, so none is
// kept back for later.
export function hear(sound, contact, event, { view, camera, caption }) {
  const due = cues(contact, event, caption)
  if (!sound.ctx) return
  const entering = sound.mode !== 'flight'
  if (entering) sound.mix('flight')
  if (!sound.slope) return
  const heli = (sound.heli ??= new FlightSound(sound))
  if (entering) heli.at = -1
  heli.mix(contact.flight, view, camera)
  // Nothing is queued for a clock that is not running.
  if (sound.muted || !audible(sound.ctx)) return
  for (const cue of due) heli.play(cue)
}
