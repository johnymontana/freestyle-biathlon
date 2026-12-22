import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gameDefaults, readControls } from '../src/controls.js'
import { createFlightControls } from '../src/flight-controls.js'
import { DETENT, EXPO, PAD_DEAD, TOUCH_DEAD, curve, hint, pulse, shaper } from '../src/flight-feel.js'

// The controls of flight rules 2 under the Flight settings, and what the pad feels (#357).
const key = (code) => ({ code, preventDefault() {} })
const dt = 1 / 60
function pad(axes = [], triggers = [0, 0]) {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
  triggers.forEach((value, i) => (buttons[6 + i] = { pressed: value > 0.5, value }))
  return { index: 0, axes, buttons }
}
function pilot(options = {}) {
  const p = createFlightControls()
  p.shape(shaper({ ...gameDefaults, ...options }))
  return p
}
const axes = ({ pitch, bank, yaw, lift }) => ({ pitch, bank, yaw, lift })
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b)

test('a held key reaches full deflection in a quarter second and lets go at once', () => {
  const p = pilot()
  p.keydown(key('ArrowUp'))
  for (let k = 1; k <= 15; k++) close(p.frame(null, dt).pitch, k / 15)
  close(p.frame(null, dt).pitch, 1)
  // Reversed, it starts again from the centre.
  p.keydown(key('ArrowDown'))
  assert.equal(p.frame(null, dt).pitch, 0)
  p.keyup(key('ArrowUp'))
  close(p.frame(null, dt).pitch, -1 / 15)
  p.keyup(key('ArrowDown'))
  assert.equal(p.frame(null, dt).pitch, 0)
  // One slow frame is as good as many short ones.
  p.keydown(key('KeyW'))
  close(p.frame(null, 0.25).lift, 1)
})

test('sticks are gentle round the centre, or even, past the same dead zone', () => {
  assert.equal(curve(PAD_DEAD, PAD_DEAD, true), 0)
  assert.equal(curve(1.4, PAD_DEAD, true), 1)
  assert.equal(curve(-1, PAD_DEAD, false), -1)
  const half = (1 + PAD_DEAD) / 2
  close(curve(half, PAD_DEAD, true), 0.5 ** EXPO)
  close(curve(-half, PAD_DEAD, false), -0.5)
  let last = 0
  for (let x = 0; x <= 1; x += 0.01) {
    const y = curve(x, PAD_DEAD, true)
    assert.ok(y >= last && y <= curve(x, PAD_DEAD, false))
    last = y
  }
  close(pilot().frame(pad([0, 0, half, 0]), dt).bank, 0.5 ** EXPO)
  close(pilot({ stickCurve: 'linear' }).frame(pad([0, 0, half, 0]), dt).bank, 0.5)
})

test('sensitivity scales pitch and bank alone and never past full', () => {
  const full = pad([1, -1, 1, -1])
  for (const cyclic of ['0.6', '0.8', '1', '1.2']) {
    const now = axes(pilot({ cyclic }).frame(full, dt))
    const k = Math.min(1, Number(cyclic))
    assert.deepEqual(now, { pitch: k, bank: k, yaw: 1, lift: 1 })
  }
  const half = pad([0, 0, (1 + PAD_DEAD) / 2, 0])
  close(pilot({ cyclic: '1.2', stickCurve: 'linear' }).frame(half, dt).bank, 0.6)
})

test('each inversion flips only its own axis, on the keys and the sticks', () => {
  const held = pad([0.7, -0.7, 0.7, -0.7])
  const keys = (options) => {
    const p = pilot(options)
    for (const code of ['ArrowUp', 'ArrowRight', 'KeyD', 'KeyW']) p.keydown(key(code))
    return axes(p.frame(null, 1))
  }
  const sticks = (options) => axes(pilot(options).frame(held, dt))
  for (const read of [keys, sticks]) {
    const plain = read()
    assert.ok(Object.values(plain).every((v) => v > 0))
    assert.deepEqual(read({ invertPitch: true }), { ...plain, pitch: -plain.pitch })
    assert.deepEqual(read({ invertLift: true }), { ...plain, lift: -plain.lift })
  }
})

test('the triggers map to lift and leave the left stick to yaw', () => {
  const p = pilot({ padLift: 'triggers', stickCurve: 'linear' })
  assert.deepEqual(axes(p.frame(pad([0, -1, 0, 0], [0, 0]), dt)), { pitch: 0, bank: 0, yaw: 0, lift: 0 })
  assert.equal(p.frame(pad([0, 0, 0, 0], [0, 1]), dt).lift, 1)
  assert.equal(p.frame(pad([0, 0, 0, 0], [1, 0]), dt).lift, -1)
  assert.equal(p.frame(pad([0, 0, 0, 0], [1, 1]), dt).lift, 0)
  assert.equal(p.frame(pad([1, 0, 0, 0]), dt).yaw, 1)
  // They say which way they go, so the inversion leaves them alone. By default they do nothing.
  const upside = pilot({ padLift: 'triggers', invertLift: true })
  assert.equal(upside.frame(pad([], [0, 1]), dt).lift, 1)
  assert.equal(pilot().frame(pad([], [0, 1]), dt).lift, 0)
})

test('the touch lift holds height in a wide centre, with a detent, and the others in a small one', () => {
  const { shape, clear } = shaper({ ...gameDefaults, stickCurve: 'linear' })
  const lift = (y) => shape({ down: () => false, pad: null, fingers: [0, y, 0, 0], dt }).lift
  const [hold, leave] = DETENT
  assert.equal(lift(-(hold + leave) / 2), 0)
  assert.ok(lift(-(leave + 0.01)) > 0)
  // On the way back it keeps answering down to the inner edge.
  assert.ok(lift(-(hold + leave) / 2) > 0)
  assert.equal(lift(-hold), 0)
  assert.equal(lift(-(hold + leave) / 2), 0)
  assert.equal(lift(1), -1)
  clear()
  assert.equal(lift((hold + leave) / 2), 0)
  const bank = shape({ down: () => false, pad: null, fingers: [0, 0, TOUCH_DEAD + 0.05, 0], dt }).bank
  assert.ok(bank > 0)
})

test('a mode change clears a held key, its ramp and a held trigger', () => {
  const p = pilot({ padLift: 'triggers' })
  const held = pad([0, 0, 0, 0], [0, 1])
  p.keydown(key('ArrowUp'))
  assert.equal(p.frame(held, 1).pitch, 1)
  p.reset(held)
  assert.deepEqual(axes(p.frame(held, dt)), { pitch: 0, bank: 0, yaw: 0, lift: 0 })
  p.keydown(key('ArrowUp'))
  close(p.frame(held, dt).pitch, 1 / 15)
  p.frame(pad(), dt)
  assert.equal(p.frame(held, dt).lift, 1)
})

test('without the rules 2 shaping the settings change nothing', () => {
  const p = createFlightControls()
  p.keydown(key('ArrowUp'))
  assert.equal(p.frame(null, dt).pitch, 1)
  assert.equal(p.frame(pad([], [0, 1]), dt).lift, 0)
})

test('the settings are read with their types and choices, and each has a control on the page', () => {
  const saved = { version: 2, cyclic: '0.6', stickCurve: 'wild', padLift: 'triggers', invertPitch: 'yes' }
  const read = readControls({ getItem: () => JSON.stringify(saved) }, {})
  assert.equal(read.cyclic, '0.6')
  assert.equal(read.stickCurve, 'soft')
  assert.equal(read.padLift, 'triggers')
  assert.equal(read.invertPitch, false)
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  for (const id of ['cyclic', 'stickCurve', 'padLift', 'invertPitch', 'invertLift', 'flightInset'])
    assert.match(page, new RegExp(`<(select|input)[^>]*\\sid="${id}"`))
})

test('the lesson names the controls as they are set', () => {
  assert.equal(hint('Hold W to lift off', { invertLift: true }), 'Hold S to lift off')
  assert.equal(hint('S · Descend', { invertLift: true }), 'W · Descend')
  assert.equal(hint('Left stick down · Descend', { padLift: 'triggers' }), 'LT · Descend')
  assert.equal(hint('Left stick down · Descend', { padLift: 'triggers' }, true), 'Left stick down · Descend')
  assert.equal(hint('Right stick forward · Speed up', { invertPitch: true }), 'Right stick back · Speed up')
  assert.equal(hint('M · Map', { invertPitch: true, invertLift: true }), 'M · Map')
  assert.equal(hint(undefined, {}), undefined)
})

test('the pad pulses on contact by the descent, hard on a strike, and hums in turbulence', () => {
  const fly = () => {
    const contact = { flight: { vy: 0, rough: 0 }, reading: { skidGap: 4 } }
    pulse(contact, null, dt)
    return contact
  }
  const touch = (vy) => {
    const contact = fly()
    contact.flight.vy = vy
    contact.reading.skidGap = 0.3
    pulse(contact, null, dt)
    contact.reading.skidGap = 0
    contact.flight.vy = 0
    const now = pulse(contact, null, dt)
    assert.equal(pulse(contact, null, dt), null, 'once per contact')
    return now.rumble
  }
  assert.ok(touch(-1.4)[1] > touch(-0.4)[1])
  assert.deepEqual(pulse(fly(), { type: 'impact' }, dt).rumble, [400, 1, 0.8])
  assert.ok(pulse(fly(), { type: 'arrival' }, dt).rumble[0] <= 60)
  assert.equal(pulse(fly(), null, dt), null)
  const rough = fly()
  rough.flight.rough = 0.6
  let hums = 0
  for (let k = 0; k < 60; k++) if (pulse(rough, null, dt)) hums++
  assert.ok(hums >= 8 && hums <= 11, hums)
  // The hum never cuts a strike's pulse short.
  pulse(rough, { type: 'impact' }, dt)
  for (let k = 0; k < 20; k++) assert.equal(pulse(rough, null, dt), null)
  // Parked at the start is no contact.
  assert.equal(pulse({ flight: { vy: 0 }, reading: { skidGap: 0 } }, null, dt), null)
})
