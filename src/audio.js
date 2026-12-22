import { Announcer, priority, snowMix } from './radio.js'
import { audible, uiLevels } from './audio/ui.js'
import { RushWind, rushLevel } from './rush-wind.js'
import cold from './assets/audio/cold-snap.mp3?url'
import lift from './assets/audio/lift-off.mp3?url'
import night from './assets/audio/night-line.mp3?url'
import booth from './assets/audio/booth.mp3?url'
import callBank from './assets/audio/calls.mp3?url'
import slope from './assets/audio/slope.mp3?url'
import calls from './assets/audio/booth.json'
import effects from './assets/audio/slope.json'

export const tracks = [
  { title: 'Cold Snap', key: 'cold-snap', style: 'Hip-hop', bpm: 104, url: cold },
  { title: 'Lift Off', key: 'lift-off', style: 'Bass house', bpm: 128, url: lift },
  { title: 'Night Line', key: 'night-line', style: 'Trap', bpm: 146, url: night },
]

const defaults = { music: 68, effects: 82, voice: 88 }
const storageKey = 'glacier-rush-mix'
const reducedCalls = new Set(['start', 'go', 'range', 'exit', 'finish', 'best', 'check'])
// Modes in which the rest of the field is heard live.
const fieldModes = new Set(['count', 'ski', 'range'])
const notes = {
  tick: [69],
  go: [81],
  score: [76, 83],
  pass: [72, 79],
  gem: [90, 93, 100],
  lock: [84, 91],
  fork: [64, 71, 78],
  miss: [43],
  fall: [43, 38],
  range: [64, 71],
  rush: [69, 76, 81, 83, 88],
  sweep: [72, 76, 79, 84],
  finish: [64, 67, 71, 76, 79, 83, 88],
}

export class Sound {
  index = 0
  muted = false
  playing = false
  mode = 'menu'
  levels = { ...defaults }
  announcer = new Announcer()
  loops = {}
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey))
      for (const key in defaults) {
        const level = saved?.[key]
        if (Number.isFinite(level) && level >= 0 && level <= 100) this.levels[key] = level
      }
    } catch {
      /* Storage can be unavailable on file URLs. */
    }
  }
  get name() {
    return tracks[this.index].title
  }
  gain(to, value = 1) {
    const node = this.ctx.createGain()
    node.gain.value = value
    node.connect(to)
    return node
  }
  fade(param, value, seconds = 0.045) {
    param.setTargetAtTime(value, this.ctx.currentTime, seconds)
  }
  init() {
    if (!window.AudioContext) return
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
      return
    }
    const c = (this.ctx = new AudioContext())
    const compressor = c.createDynamicsCompressor()
    compressor.threshold.value = -6
    compressor.knee.value = 7
    compressor.ratio.value = 10
    compressor.attack.value = 0.003
    compressor.release.value = 0.15
    compressor.connect(c.destination)
    this.master = this.gain(compressor, this.muted ? 0 : 0.94)
    this.bus = {}
    for (const key in defaults) this.bus[key] = this.gain(this.master, this.levels[key] / 100)
    this.rushWind = new RushWind(c, this.bus.effects)
    // Stream one song at a time. The small effect and voice banks stay in memory.
    this.duck = this.gain(this.bus.music)
    this.ambience = this.gain(this.duck)
    this.filter = c.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = 18500
    this.filter.Q.value = -0.5
    this.filter.connect(this.ambience)
    this.player = new Audio()
    // The full track fades out while race stems play (#180).
    this.trackGain = this.gain(this.filter)
    c.createMediaElementSource(this.player).connect(this.trackGain)
    this.player.onended = () => {
      if (this.playing) this.skip()
    }
    this.ready = Promise.all([this.load('slope', slope), this.load('booth', booth)])
  }
  async load(key, url) {
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(response.status)
      this[key] = await this.ctx.decodeAudioData(await response.arrayBuffer())
      if (key === 'slope') {
        if (this.field) this.field.buffer = this.slope
        if (this.venue) this.venue.buffer = this.slope
        for (const name of ['wind', 'snow', 'edge', 'powder']) {
          this.loops[name] = this.sample(name, 0, { loop: true })
        }
      }
    } catch (error) {
      console.warn('Could not load audio bank', key, error)
    }
  }
  level(key, value) {
    this.levels[key] = value
    if (this.ctx) this.fade(this.bus[key].gain, value / 100, 0.015)
    if (key === 'voice' && !value) this.stopVoice()
    try {
      localStorage.setItem(storageKey, JSON.stringify(this.levels))
    } catch {
      /* Session only */
    }
  }
  play(value = true, index = this.index) {
    this.init()
    if (!this.ctx) return
    if (this.race?.racing) return this.race.play(value, index)
    this.playing = value
    if (index !== this.index || !this.player.src) {
      this.index = index
      this.player.src = tracks[index].url
    }
    if (value) {
      this.player.play().catch((error) => {
        if (error.name === 'AbortError' || this.index !== index) return
        this.playing = false
        this.onChange?.()
        console.warn('Music playback unavailable', error)
      })
    } else this.player.pause()
    this.onChange?.()
  }
  skip() {
    this.play(true, (this.index + 1) % tracks.length)
  }
  mute() {
    this.init()
    this.muted = !this.muted
    if (this.muted) this.stopVoice()
    if (this.ctx) this.fade(this.master.gain, this.muted ? 0 : 0.94, 0.01)
    this.onChange?.()
  }
  sample(name, volume, { pan = 0, rate = 1, delay = 0, loop = false, voice = false } = {}) {
    const c = this.ctx
    const buffer = voice ? this.booth : this.slope
    if (!buffer) return
    const [offset, length] = (voice ? calls : effects)[name]
    const source = c.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    const gain = this.gain(voice ? this.bus.voice : this.bus.effects, volume)
    const stereo = c.createStereoPanner()
    stereo.pan.value = pan
    source.connect(stereo).connect(gain)
    const t = c.currentTime + delay
    if (loop) {
      source.loop = true
      source.loopStart = offset
      source.loopEnd = offset + length
      source.start(t, offset)
    } else source.start(t, offset, length)
    return { source, gain: gain.gain, pan: stereo.pan }
  }
  // free: the announcer may cue at once. Off when a cue already holds it.
  stopVoice(free = true) {
    if (this.voice) {
      this.fade(this.voice.gain, 0, 0.015)
      this.voice.source.stop(this.ctx.currentTime + 0.09)
      this.voice = null
      this.fade(this.duck.gain, 1)
    }
    if (free) this.announcer.busy = 0
  }
  // Reduced keeps the start, results and range calls and drops commentary (#189).
  voiceMode = 'full'
  speak(event, race = {}, rnd) {
    if (!this.booth || this.muted || !this.levels.voice || this.voiceMode === 'off') return
    if (this.voiceMode === 'reduced' && !reducedCalls.has(event)) return
    // The player's own start, range and finish lines cut off a rival's call (#181), but only for a
    // line that is said: a cue refused, say in its cooldown, leaves the call playing.
    const cut = this.voice?.call && priority.has(event)
    const busy = this.announcer.busy
    if (cut) this.announcer.busy = 0
    const key = this.announcer.cue(event, race, this.ctx.currentTime, calls, rnd)
    if (!key) {
      if (cut) this.announcer.busy = busy
      return
    }
    if (cut) this.stopVoice(false)
    this.fade(this.duck.gain, 0.55, 0.028)
    const voice = (this.voice = this.sample(key, 0.95, { voice: true, delay: 0.035 }))
    voice.source.onended = () => {
      if (this.voice !== voice) return
      this.voice = null
      this.fade(this.duck.gain, 1, 0.13)
    }
  }
  begin(course = null) {
    if (!this.ctx) return
    this.course = course
    this.stopVoice()
    this.announcer.reset()
    this.field?.reset()
    this.count = 0
    this.edgeTime = this.pulse = 0
    this.bigAir = null
    this.mix('count')
    this.raceMusic()
    this.stage(course)
    const started = this.ctx.currentTime
    this.ready.then(() => {
      if (this.mode === 'count' && this.ctx.currentTime - started < 0.85) this.speak('start')
    })
  }
  // Rotor and power are fractions of full speed and output. Speed is in m/s.
  flight({ rotor, power, speed, view }) {
    if (!this.ctx) return
    if (this.mode !== 'flight') this.mix('flight')
    if (!this.slope) return
    // Keep one pair for the session, sharing the ski wind loop and the effects bus.
    const blades = (this.loops.rotor ??= this.sample('rotor', 0, { loop: true }))
    const engine = (this.loops.turbine ??= this.sample('turbine', 0, { loop: true }))
    const { wind } = this.loops
    const cabin = view === 'cockpit'
    const pace = speed / (speed + 65)
    this.fade(blades.gain, rotor * (cabin ? 0.36 : 0.79))
    this.fade(blades.source.playbackRate, Math.max(0.05, rotor))
    this.fade(engine.gain, power * (cabin ? 0.2 : 0.4))
    this.fade(engine.source.playbackRate, 0.53 + power * 0.52)
    this.fade(wind.gain, pace * (cabin ? 0.18 : 0.61))
    this.fade(wind.source.playbackRate, 0.8 + 0.78 * pace)
    this.fade(wind.pan, 0)
  }
  // The radar height's soft tone (#356).
  tone(rate) {
    if (this.slope) this.sample('beep', 0.14, { rate })
  }
  mix(mode, race, gusts = 0) {
    if (!this.ctx) return
    if (this.mode !== mode && ['pause', 'menu', 'mixer', 'flight'].includes(mode)) this.stopVoice()
    // The field's update stops with the race loop, so its ski loops are faded here.
    if (this.mode !== mode && !fieldModes.has(mode) && mode !== 'replay') {
      this.field?.hush()
      this.venue?.hush()
    }
    this.mode = mode
    this.race?.update(mode, race)
    const now = this.ctx.currentTime
    const range = mode === 'range'
    const ski = mode === 'ski' || mode === 'replay' ? snowMix(race) : null
    if (ski) ski.wind += 0.19 * gusts * gusts
    const quiet = mode === 'pause' || range
    const gain = range ? (race.steady ? 0.22 : 0.43) : mode === 'pause' ? 0.25 : 1
    this.fade(this.ambience.gain, gain, 0.12)
    const arc = ski?.arc ?? 0
    const open = this.race?.cutoff ?? 18500
    this.fade(this.filter.frequency, quiet ? (race?.steady ? 470 : 1200) : open * 0.2 ** arc, 0.07)
    this.rushWind?.set(ski ? rushLevel(race) : null)
    for (const [name, loop] of Object.entries(this.loops)) {
      this.fade(loop.gain, ski?.[name] ?? 0, 0.052)
      if (!ski || !(name in ski)) continue
      const pitch =
        name === 'wind'
          ? 0.78 + ski.pace * 0.45 + arc * 0.15 + gusts * 0.13
          : 0.65 + 0.63 * ski.pace + ski.pressure * 0.16
      this.fade(loop.source.playbackRate, pitch, 0.1)
      this.fade(loop.pan, ski.carve * (name === 'wind' ? -0.19 : 0.46))
    }
    // The graded range's breath, strain and wind beds (#322), heard on the mat only.
    if (race?.ruleset?.range === 2) this.loadRange()
    this.range?.update(race, range && !this.muted && !!race?.shooting)
    if (this.muted || !race || mode === 'replay') return
    if (mode === 'count' && this.count !== Math.ceil(race.count)) {
      this.count = Math.ceil(race.count)
      // Three beeps, then the horn and the gate on Go (#183).
      if (this.slope) this.sample('beep', 0.5)
      else this.chime('tick')
    }
    // Under the graded range the heartbeat follows the hold's own beat (rangeCue, #322).
    if (range && race.steady && !race.shooting && now > this.pulse) {
      this.sample('pulse', 0.41)
      this.pulse = now + 60 / race.bpm
    }
    if (!ski) return
    if (race.air) {
      // Give a queued lip trick first dibs on the microphone.
      if (race.air.ramp && race.air.t > 0.38 && !race.air.rot.length && this.bigAir !== race.air) {
        this.bigAir = race.air
        this.speak('bigAir', race)
      }
    } else if (race.launchReady && race.approach && this.charged !== race.approach) {
      this.charged = race.approach
      this.sample('load', 0.31, { rate: 0.9 + ski.pace * 0.3 })
    } else if (Math.abs(race.edgeChange) > 0.36 && now > this.edgeTime && ski.pace > 0.05) {
      this.sample('cut', 0.19 + 0.29 * ski.pace, {
        pan: 0.5 * Math.sign(race.edgeChange),
        rate: 0.88 + ski.pace * 0.29,
      })
      this.edgeTime = now + 0.4
    }
  }
  // The graded range's sounds (#322), synthesised in a chunk loaded with the first graded race.
  loadRange() {
    this.rangeReady ??= import('./audio/range.js').then(
      ({ RangeSound }) => {
        this.range = new RangeSound(this.ctx, this.bus.effects)
      },
      (error) => console.warn('Shooting without range sound', error),
    )
    return this.rangeReady
  }
  // One cue from src/audio/range-cues.js for the player's own rifle: a hit's plink and a miss's
  // thud sound from where they struck across the bank. gusts: the weather's, which deaden the echo.
  rangeCue(cue, gusts = 0) {
    if (!this.ctx || this.muted || !this.range) return
    const pan =
      cue.kind === 'hit'
        ? (cue.i - 2) * 0.21
        : cue.kind === 'miss'
          ? Math.max(-0.6, Math.min(0.6, cue.x * 0.1))
          : 0
    this.range.play(cue, { gusts, pan })
  }
  // Race music as stems (#180), a chunk loaded with the first race.
  tracks = tracks
  async raceMusic() {
    if (!this.race) {
      try {
        const { RaceMusic } = await import('./audio/race-music.js')
        this.race ??= new RaceMusic(this)
      } catch (error) {
        console.warn('Racing to the full tracks', error)
        return
      }
    }
    if (this.mode === 'count' || this.mode === 'ski') this.race.begin()
  }
  // The crowd at the venue points (#183), a chunk loaded with the first race.
  async stage(course) {
    if (!course) return
    if (!this.venue) {
      try {
        const { Venue } = await import('./audio/venue.js')
        this.venue ??= new Venue(this.ctx, this.bus.effects, effects)
      } catch (error) {
        console.warn('Racing without the crowd', error)
        return
      }
    }
    this.venue.buffer = this.slope ?? null
    if (this.course === course) this.venue.setCourse(course)
  }
  // Interface sounds (#183): move, select, back and flip, unplaced, on the effects bus. Silent
  // until the first gesture has started the audio clock.
  ui(name) {
    // The touch controls are buttons too: no menu blips in a race.
    if (!audible(this.ctx) || !this.slope || this.muted || fieldModes.has(this.mode)) return
    this.sample(name, uiLevels[name] ?? 0.4)
  }
  // The podium sting when a heat's results settle, and a medal bell for the top three.
  podium(place, field) {
    if (!this.ctx || !this.slope || this.muted || field < 2) return
    this.sample('podium', 0.5)
    if (place <= 3) this.sample('medal', 0.55, { delay: 0.7, rate: [1, 0.89, 0.79][place - 1] })
  }
  // The player's place in a heat, while the HUD shows it.
  standing(place, of) {
    this.race?.standing(place, of)
  }
  // Rivals are heard from the camera through their own emitters (#178), a chunk loaded only
  // for a heat.
  async hearRivals(heat) {
    this.init()
    this.heat = heat
    this.caller?.reset(heat.seed)
    if (!this.ctx) return
    // Named race calls (#181) load with the first heat that has a field to call, once.
    if (heat.riders.length > 1) this.callsReady ??= this.loadCalls()
    this.fieldReady ??= import('./audio/field.js').then(
      ({ FieldSound }) => {
        this.field = new FieldSound(this.ctx, this.bus.effects, effects)
        this.field.buffer = this.slope ?? null
      },
      (error) => console.warn('Racing without rival sound', error),
    )
    await this.fieldReady
    // Under the graded range a rival's miss thuds into the bank (#322).
    if (this.field) this.field.graded = heat.ruleset?.range === 2
  }
  async loadCalls() {
    try {
      const [{ Caller, TAIL }, { default: sheet }, { default: stories }] = await Promise.all([
        import('./audio/calls.js'),
        import('./assets/audio/calls.json'),
        import('./assets/audio/stories.json'),
      ])
      this.callSheet = sheet
      this.callTail = TAIL
      this.caller = new Caller(sheet, stories)
      this.caller.reset(this.heat.seed)
      await this.load('calls', callBank)
    } catch (error) {
      console.warn('Racing without named calls', error)
    }
  }
  // Any rider's heat event, for the named calls (#181).
  story(event) {
    if (!this.heat || !this.caller) return
    const call = this.caller.story(event, this.heat)
    if (call && this.say(call)) this.caller.said(call)
  }
  // Whether a named call already said the storyteller's lead change or pass (#65), so it is told
  // once. Without the calls bank or below full commentary nothing is called, and nothing covered.
  covers(story) {
    return !!this.caller?.covers(story)
  }
  // A named call: its parts back to back, each overlapping the last one's reverb tail. Played
  // only in full commentary and only while the voice is free; never queued. Says whether it played.
  say(call) {
    if (!call || !this.calls || this.muted || !this.levels.voice || this.voiceMode !== 'full') return false
    if (this.mode !== 'ski' || this.voice) return false
    const c = this.ctx
    const gain = this.gain(this.bus.voice, 0.95)
    let t = c.currentTime + 0.035
    let source = null
    for (const key of call.parts) {
      const [offset, length] = this.callSheet[key]
      source = c.createBufferSource()
      source.buffer = this.calls
      source.connect(gain)
      source.start(t, offset, length)
      t += length - this.callTail
    }
    this.fade(this.duck.gain, 0.55, 0.028)
    const voice = (this.voice = { source, gain: gain.gain, call: true })
    source.onended = () => {
      if (this.voice !== voice) return
      this.voice = null
      this.fade(this.duck.gain, 1, 0.13)
    }
    this.announcer.busy = t + this.callTail
    this.onCaption?.(call.caption)
    return true
  }
  // Another rider's heat event, heard from where it happened (#178). The player's own events
  // come through fx(), unplaced, so a solo run sounds as it did.
  other(course, event) {
    if (this.muted || !fieldModes.has(this.mode)) return
    this.venue?.event(event.kind, event.d)
    this.field?.play(course, event)
  }
  // Once a drawn frame: the camera is the listener, states the other riders' races in rider order.
  hearField(camera, course, states, self) {
    this.venue?.update(camera, !this.muted && fieldModes.has(this.mode))
    if (!this.field || !states) return
    this.field.listen(camera)
    this.field.update(course, states, !this.muted && fieldModes.has(this.mode), self)
  }
  // Replay: the same emitters, from the tape's rival states and the events recorded beside it.
  replayField(camera, course, states, self, events, position, playing) {
    // A tape of another course keeps its own crowd. Replay has the murmur, not the swells.
    if (this.venue && this.venue.course !== course) this.venue.setCourse(course)
    this.venue?.update(camera, !this.muted && playing)
    if (!this.field || !states) return
    this.field.listen(camera)
    this.field.update(course, states, !this.muted && playing, self)
    if (!this.muted) this.field.replay(course, events, position, playing)
  }
  chime(type) {
    notes[type]?.forEach((n, i) => {
      const c = this.ctx
      const t = c.currentTime + i * 0.064
      const osc = c.createOscillator()
      const amp = this.gain(this.bus.effects, 0)
      osc.frequency.value = 440 * 2 ** ((n - 69) / 12)
      amp.gain.setValueAtTime(0, t)
      amp.gain.linearRampToValueAtTime(type === 'go' ? 0.32 : 0.165, t + 0.006)
      amp.gain.exponentialRampToValueAtTime(0.0001, t + (type === 'tick' ? 0.21 : 0.51))
      osc.connect(amp)
      osc.start(t)
      osc.stop(t + 0.52)
    })
  }
  fx(type, race) {
    if (!this.ctx || this.muted) return
    // Under the graded range the crack, plink and thud come from the range's own cues (#322).
    const graded = !!race?.shooting && (type === 'shot' || type === 'hit' || type === 'miss')
    if (graded) {
      if (type === 'hit' && race.lastHit.bull && !race.targets.every(Boolean)) this.speak('bull', race)
    } else if (type === 'go' && this.slope) {
      this.sample('horn', 0.42)
      this.sample('clack', 0.5, { delay: 0.04 })
    } else this.chime(type)
    if (type === 'go' || type === 'range' || type === 'finish') this.venue?.event(type, race.d)
    if (type === 'jump') {
      this.sample('pop', race.air.ramp ? 0.66 : 0.45, { rate: race.air.preload ? 0.84 : 1.09 })
    } else if (type === 'trick') {
      const { side, type: move } = race.air.rot.at(-1)
      const sweep = this.sample('spin', move === 'grab' ? 0.24 : 0.47, {
        rate: move === 'cork' ? 0.76 : 1.12,
        pan: -0.7 * side,
      })
      sweep?.pan.linearRampToValueAtTime(0.7 * side, this.ctx.currentTime + 0.42)
    } else if (type === 'land' || type === 'rush') {
      const weight = Math.min(1, race.impact.speed / 18)
      this.sample('land', 0.38 + weight * 0.44, { rate: 1.23 - 0.41 * weight, pan: race.impact.side * 0.27 })
      if (race.impact.stomp && type !== 'rush') this.chime('lock')
    } else if (type === 'boost') {
      this.sample('boost', race.rush ? 0.61 : 0.48, { rate: race.rush ? 0.82 : 1 })
    } else if (type === 'fall') this.sample('land', 0.9, { rate: 0.62 })
    // A bump from another rider (#263): a short knock from the side it came from.
    else if (type === 'bump') this.sample('land', 0.46, { rate: 1.42, pan: 0.5 * (race.jostle?.side ?? 0) })
    else if (type === 'lock') this.sample('lock', 0.45)
    else if (type === 'range') this.sample('cut', 0.6, { rate: 0.77 })
    // A dry fire while the bolt cycles (#312): a light click of the trigger.
    else if (type === 'dry') this.sample('clack', 0.22, { rate: 1.9 })
    else if (!graded && (type === 'shot' || type === 'hit')) {
      this.sample('shot', 0.61, { rate: 0.96 + Math.random() * 0.08 })
      if (type === 'hit') {
        const { i } = race.lastHit
        this.sample('steel', 0.44, { delay: 0.077, pan: (i - 2) * 0.21, rate: 1 + i * 0.039 })
        if (race.lastHit.bull && !race.targets.every(Boolean)) this.speak('bull', race)
      }
    }
    this.race?.cue(type, race)
    if (type !== 'finish') this.speak(type, race)
  }
}
