import { CLOSED, Director, LIFT, MIXES, OPEN, mood, moodOf } from './music.js'
import { StemPlayer } from './stems.js'

// The music during a race (#180, ADR 0033). Menus, results and replay keep the full tracks on
// the media element; from the countdown to the finish the current track plays as stems that
// follow the race. A chunk loaded with the first race. Sound (src/audio.js) owns the buses, the
// track list and the play state, and hands this the calls that concern a race.

// Seconds the media element and the stems take to hand over.
const HANDOVER = 0.6

export class RaceMusic {
  constructor(sound) {
    this.sound = sound
    this.player = new StemPlayer(sound.ctx, sound.filter, sound.duck)
    this.director = new Director()
    this.mood = mood()
    this.racing = false
    this.place = 0
    this.field = 1
    this.lifted = false
  }
  get track() {
    return this.sound.tracks[this.sound.index].key
  }
  // The music filter's resting cutoff in a race, or null to leave it as it is elsewhere.
  get cutoff() {
    return this.racing && this.player.playing ? (this.director.open ? OPEN : CLOSED) : null
  }
  begin() {
    this.racing = true
    this.director.reset()
    this.place = 0
    this.field = 1
    this.lifted = false
    this.player.lift(1)
    if (this.sound.playing && !this.player.playing) this.toStems()
  }
  async toStems() {
    const { sound } = this
    const now = sound.ctx.currentTime
    try {
      await this.player.start(this.track, now + 0.05, MIXES[this.director.state], HANDOVER)
    } catch (error) {
      // The full track keeps playing.
      console.warn('Race music stems unavailable', error)
      return
    }
    if (!this.racing || !sound.playing) return this.player.stop(0.2)
    sound.fade(sound.trackGain.gain, 0, HANDOVER / 3)
    setTimeout(() => {
      if (this.racing && this.player.playing) sound.player.pause()
    }, HANDOVER * 1500)
  }
  // Back to the full track, for results, menus and flight.
  toTrack() {
    const { sound } = this
    this.racing = false
    this.player.stop(1)
    sound.fade(sound.trackGain.gain, 1, 0.3)
    if (sound.playing && sound.player.paused) sound.player.play().catch(() => {})
  }
  // Every second frame from Sound.mix.
  update(mode, race) {
    if (!this.racing) return
    if (mode === 'results' || mode === 'menu' || mode === 'flight') return this.toTrack()
    if (!race || mode !== 'ski' || !this.player.playing) return
    const ctx = this.sound.ctx
    const now = ctx.currentTime
    moodOf(race, this.place, this.field, this.director.fallen, this.mood)
    const change = this.director.update(
      now,
      this.mood,
      this.player.nextBar(now),
      this.player.nextBeat(now),
      this.player.barLength,
    )
    if (change) this.player.mix(MIXES[change.state], change.at)
    if (this.director.final !== this.lifted) {
      this.lifted = this.director.final
      this.player.lift(this.lifted ? LIFT : 1)
    }
  }
  // The play button and track skips during a race: the stems change on a bar line.
  play(value, index) {
    const { sound } = this
    sound.playing = value
    sound.index = index
    sound.player.pause()
    if (!value) this.player.stop(0.3)
    else this.player.change(this.track, MIXES[this.director.state]).catch(() => {})
    sound.onChange?.()
  }
  // The player's place in a heat, twice a second while it shows.
  standing(place, of) {
    this.field = of
    if (this.director.takeLead(place, of)) this.sting('lead')
    this.place = place
  }
  // Stingers for the player's own events.
  cue(type, race) {
    if (type === 'trick' && new Set(race.air.rot.map((m) => m.type)).size === 2) this.sting('step')
    else if (type === 'rush') this.sting('rush')
    else if (type === 'sweep') this.sting('clean')
    else if (type === 'finish') this.sting('finish')
  }
  sting(key) {
    if (this.sound.playing && !this.sound.muted) this.player.sting(this.track, key).catch(() => {})
  }
}
