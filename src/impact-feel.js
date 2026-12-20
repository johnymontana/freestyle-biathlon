// Impact feedback (#160): a short hit-stop on the render clock, a flash and gamepad rumble for
// landings and knockdowns, and shake for the chase camera (#159). It reads race events and race
// state and never writes them: the simulation steps on whatever the render clock does.

// Seconds the picture holds for a top-tier landing and for a knockdown; how long the flash lasts.
export const HIT_STOP = { top: 0.07, knockdown: 0.09, flash: 0.18 }
// Rumble strength (0 to 1) and milliseconds by what happened.
const RUMBLE = {
  stomp: [0.55, 120],
  clean: [0.3, 90],
  sketchy: [0.7, 160],
  fall: [0.9, 260],
  knockdown: [1, 320],
}

// A stomped landing with two or more moves is top tier; rules 1 and 2 have no grade, so a stomp
// counts. A completed Rush hits as hard through its own event.
export const topTier = (race) =>
  (race.impact?.grade ?? (race.impact?.stomp ? 'stomp' : null)) === 'stomp' && race.impact.tricks >= 2

export class ImpactFeel {
  // options: the settings, read live for reduceMotion and rumble. pad: returns the gamepad to
  // rumble, or null.
  constructor(options = {}, pad = () => null) {
    this.options = options
    this.pad = pad
    this.stop = 0
    this.flash = 0
  }
  // Hears one race event. Returns the shake to add (0 to 1) for the camera.
  hear(kind, race) {
    if (kind === 'land' || kind === 'rush') {
      const grade = race.impact?.grade ?? (race.impact?.stomp ? 'stomp' : 'clean')
      this.rumble(grade)
      if (topTier(race)) this.hit(HIT_STOP.top)
      // The camera already shakes for a landing from its impact (#159).
      return 0
    }
    if (kind === 'rush-complete') {
      this.hit(HIT_STOP.top)
      return 0.4
    }
    if (kind === 'fall') {
      const knock = race.down?.cause === 'knockdown'
      this.rumble(knock ? 'knockdown' : 'fall')
      if (knock) this.hit(HIT_STOP.knockdown)
      return knock ? 0.9 : 0.7
    }
    return 0
  }
  // Starts a hit-stop and a flash, unless the player asked for less motion.
  hit(seconds) {
    if (this.options.reduceMotion) return
    this.stop = Math.max(this.stop, seconds)
    this.flash = HIT_STOP.flash
  }
  // Ends any hit-stop and flash, for a pause, the menu or the results.
  clear() {
    this.stop = this.flash = 0
  }
  // One render frame of dt seconds: whether to draw it, and the flash's opacity from 0 to 1.
  // The caller steps the simulation the same either way.
  frame(dt) {
    const draw = this.stop <= 0
    this.stop = Math.max(0, this.stop - dt)
    this.flash = Math.max(0, this.flash - dt)
    return { draw, flash: this.options.reduceMotion ? 0 : this.flash / HIT_STOP.flash }
  }
  // Rumbles the gamepad where the browser has the haptics API and the setting allows it.
  rumble(what) {
    if (this.options.rumble === false) return
    const [strength, duration] = RUMBLE[what] ?? RUMBLE.clean
    try {
      this.pad()
        ?.vibrationActuator?.playEffect?.('dual-rumble', {
          duration,
          strongMagnitude: strength,
          weakMagnitude: strength * 0.6,
        })
        ?.catch?.(() => {})
    } catch {
      /* No haptics here. */
    }
  }
}
