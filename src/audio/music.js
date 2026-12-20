// Adaptive music (#180, ADR 0033): which stems play for the state of the race. Plain logic on
// numbers and a clock the caller passes in, so it runs in Node with a fake clock. The stem
// player in ./stems.js applies the result on bar lines.

export const STEMS = ['drums', 'bass', 'harmony', 'lead']

// Gains for drums, bass, harmony and lead.
export const MIXES = {
  full: [1, 1, 1, 1],
  pack: [1, 1, 1, 0],
  last: [1, 1, 0, 0],
  fallen: [1, 0, 0, 0],
}

// The music filter in a race: a little closed, opened by a boost or Rush.
export const CLOSED = 9000
export const OPEN = 18500
// Speeds in m/s: a rider below FALLEN is down, and the music comes back above RISEN.
export const FALLEN = 5
export const RISEN = 10
// A new state waits for the next bar and then holds at least HOLD bars, so place swaps in a
// close pack do not flap the mix. A fall cuts in on the next beat and is not held.
export const HOLD = 2
// The final leg: past the last range and this share of the course.
export const FINAL = 0.75
// Louder by this much on the final leg.
export const LIFT = 1.15

export const mood = () => ({ name: 'full', fallen: false, final: false, open: false })

// race: the player's live race or replayed state. place and field: the player's place and the
// number of riders, or field 1 alone. Writes into out, so a frame allocates nothing.
export function moodOf(race, place, field, wasFallen, out = mood()) {
  const speed = race.air ? (race.air.forward ?? race.speed) : race.speed
  const fallen = !!race.down || (race.phase === 'ski' && speed < (wasFallen ? RISEN : FALLEN))
  const final = race.next >= race.course.ranges.length && race.d >= FINAL * race.course.length
  let name
  if (fallen) name = 'fallen'
  else if (field <= 1 || place === 1 || final) name = 'full'
  else if (place === field) name = 'last'
  else name = 'pack'
  out.name = name
  out.fallen = fallen
  out.final = final
  out.open = !!(race.boosting || race.rush > 0)
  return out
}

export class Director {
  constructor() {
    this.change = { state: 'full', at: 0 }
    this.reset()
  }
  reset() {
    this.state = 'full'
    this.until = 0
    this.fallen = false
    this.place = 0
    this.final = false
    this.open = false
  }
  // Called a few times a second with the current mood. now: the audio clock; bar and beat: the
  // stem clock's next bar and beat lines after now. Returns the change to schedule, as
  // { state, at }, or null. The change takes effect at `at` and then holds HOLD bars.
  update(now, mood, bar, beat, barLength) {
    this.final = mood.final
    this.open = mood.open
    this.fallen = mood.fallen
    if (mood.name === this.state) return null
    const falling = mood.name === 'fallen' || this.state === 'fallen'
    if (!falling && now < this.until) return null
    const at = mood.name === 'fallen' ? beat : bar
    this.state = mood.name
    this.until = at + HOLD * barLength
    this.change.state = mood.name
    this.change.at = at
    return this.change
  }
  // True once when the player moves into first place in a field.
  takeLead(place, field) {
    const was = this.place
    this.place = place
    return field > 1 && place === 1 && was > 1
  }
}

// Bar and beat lines of a loop of `bars` bars and `length` seconds that started at `start`.
// The bar comes from the loop's length in whole samples, not the tempo, so bar lines and loop
// boundaries never drift apart.
export function clockOf(length, bars, start) {
  const bar = length / bars
  const beat = bar / 4
  return {
    beat,
    bar,
    start,
    // The first bar or beat line at or after t.
    nextBar: (t) => start + Math.max(0, Math.ceil((t - start - 1e-6) / bar)) * bar,
    nextBeat: (t) => start + Math.max(0, Math.ceil((t - start - 1e-6) / beat)) * beat,
  }
}
