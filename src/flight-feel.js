import { clamp } from './terrain.js'

// The hands of flight rules 2 (#357): what the keys, sticks and triggers ask for under the Flight
// settings, and what the pad's motors answer. Rules 1 keeps its own response in
// src/flight-controls.js. Nothing here feeds the flight model but the four axes.
export const EXPO = 1.6,
  RAMP = 0.25, // seconds for a held key to reach full deflection
  PAD_DEAD = 0.16,
  TOUCH_DEAD = 0.12,
  // The lift stick on a touch screen holds height inside the first and leaves it past the second.
  DETENT = [0.22, 0.3]
const LEFT_TRIGGER = 6,
  RIGHT_TRIGGER = 7

// A stick past its dead zone: straight, or gentle round the centre.
export function curve(x, dead, soft) {
  const u = clamp((Math.abs(x) - dead) / (1 - dead), 0, 1)
  return u && Math.sign(x) * (soft ? u ** EXPO : u)
}

// Reads the options live, so a change in the pause menu applies at once.
export function shaper(options) {
  const held = {}
  let lifting = false
  function key(name, positive, negative, down, dt) {
    const way = Number(down(positive)) - Number(down(negative))
    const now = held[name]
    // A key let go or reversed starts again from the centre.
    held[name] = way && way * Math.min(1, (Math.sign(now) === way ? Math.abs(now) : 0) + dt / RAMP)
    return held[name]
  }
  function clear() {
    held.pitch = held.bank = held.yaw = held.lift = 0
    lifting = false
  }
  clear()
  // `fingers` are the touch sticks as they lie, and `down` says whether a key is held.
  function shape({ down, pad, fingers, dt }) {
    const soft = options.stickCurve !== 'linear'
    const sense = Number(options.cyclic) || 1
    const triggers = options.padLift === 'triggers'
    const stick = (i, sign) => {
      if (i === 1) {
        const push = Math.abs(fingers[1])
        lifting = push > DETENT[lifting ? 0 : 1]
        if (lifting) return sign * curve(fingers[1], DETENT[0], soft)
      }
      const touch = i === 1 ? 0 : curve(fingers[i], TOUCH_DEAD, soft)
      return sign * (touch || (i === 1 && triggers ? 0 : curve(pad?.axes[i] || 0, PAD_DEAD, soft)))
    }
    const pull = (i) => pad?.buttons[i]?.value ?? Number(!!pad?.buttons[i]?.pressed)
    const pitch = key('pitch', 'ArrowUp', 'ArrowDown', down, dt) || stick(3, -1)
    const bank = key('bank', 'ArrowRight', 'ArrowLeft', down, dt) || stick(2, 1)
    let lift = (key('lift', 'KeyW', 'KeyS', down, dt) || stick(1, -1)) * (options.invertLift ? -1 : 1)
    // The triggers say which way they go, so inverting the lift leaves them alone.
    if (triggers) lift ||= curve(pull(RIGHT_TRIGGER) - pull(LEFT_TRIGGER), 0.05, soft)
    return {
      pitch: clamp(pitch * sense * (options.invertPitch ? -1 : 1), -1, 1) || 0,
      bank: clamp(bank * sense, -1, 1) || 0,
      yaw: key('yaw', 'KeyD', 'KeyA', down, dt) || stick(0, 1) || 0,
      lift: lift || 0,
    }
  }
  return { shape, clear }
}

// The lesson's words for the controls as they are set.
export function hint(text, { invertLift, invertPitch, padLift }, touch) {
  if (!text) return text
  const say = (from, to) => (text = text.replace(from, to))
  if (padLift === 'triggers' && !touch) {
    say('Left stick up · Lift off', 'RT · Lift off')
    say('Left stick down · Descend', 'LT · Descend')
  }
  if (invertLift) {
    say('Hold W', 'Hold S')
    say(/^S · Descend/, 'W · Descend')
    say('Push Lift up', 'Push Lift down')
    say('stick up · Lift', 'stick down · Lift')
    say('stick down · Descend', 'stick up · Descend')
  }
  if (invertPitch) {
    say('↑ / ↓', '↓ / ↑')
    say('stick forward', 'stick back')
  }
  return text
}

// The touch sticks' own labels follow the inverted axes.
export function relabel(host, { invertLift, invertPitch }) {
  const sticks = host.querySelectorAll('.flightGrips .stick')
  for (const [stick, inverted, words] of [
    [sticks[0], invertLift, ['Lift', 'Lower']],
    [sticks[1], invertPitch, ['Forward', 'Back']],
  ]) {
    const spans = stick?.querySelectorAll('span') ?? []
    spans.forEach((span, i) => (span.textContent = words[inverted ? 1 - i : i]))
  }
}

// Rumble as [milliseconds, strong, weak]. A pulse plays out before the turbulence comes back.
const CONTACT = 0.02 // metres under the skids that count as touching
const STEADY = [0.1, 140] // seconds between turbulence effects, and how long each lasts
const memory = new WeakMap()
export function pulse(contact, event, dt) {
  const { flight, reading } = contact
  const touching = (reading?.skidGap ?? 1) <= CONTACT
  let m = memory.get(flight)
  if (!m) memory.set(flight, (m = { touching, down: 0, wait: 0 }))
  const landed = touching && !m.touching
  const { down } = m
  m.touching = touching
  m.down = Math.max(0, -(flight.vy ?? 0))
  m.wait -= dt
  const play = (ms, strong, weak, contact = 0) => {
    m.wait = ms / 1000
    return { rumble: [ms, strong, weak], contact }
  }
  if (event?.type === 'impact') return play(400, 1, 0.8, 120)
  if (event?.type === 'firm') return play(220, 0.9, 0.6, 60)
  if (landed) {
    const k = clamp(down / 1.5, 0, 1)
    return play(80 + 70 * k, 0.2 + 0.55 * k, 0.2 + 0.2 * k, 25)
  }
  // The settle arc has come round.
  if (event?.type === 'arrival' || event?.type === 'parked') return play(50, 0.1, 0.5)
  const rough = flight.rough ?? 0
  if (m.wait > 0 || rough < 0.1) return null
  const steady = play(STEADY[1], 0.12 * rough, 0.3 * rough)
  m.wait = STEADY[0]
  return steady
}

// Plays it: `rumble` on the pad, and a tick from a touch device that can.
export function feel(contact, event, dt, { rumble, buzz }) {
  const now = pulse(contact, event, dt)
  if (!now) return
  rumble(now.rumble)
  if (buzz && now.contact) globalThis.navigator?.vibrate?.(now.contact)
}
