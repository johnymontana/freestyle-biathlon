import test from 'node:test'
import assert from 'node:assert/strict'
import { Controls, axis, padState } from '../src/controls.js'
import { createTouch } from '../src/touch.js'
import { createFlightControls } from '../src/flight-controls.js'

const neutral = { pitch: 0, bank: 0, yaw: 0, lift: 0, commands: [] }
const key = (code, repeat = false) => ({ code, repeat, preventDefault() {} })
function pad(axes = [], held = []) {
  return {
    index: 0,
    axes,
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: held.includes(i) })),
  }
}

test('arrows and WASD fly together, opposing keys cancel until released', () => {
  const pilot = createFlightControls()
  const positive = ['ArrowUp', 'ArrowRight', 'KeyD', 'KeyW']
  for (const code of positive) pilot.keydown(key(code))
  assert.deepEqual(pilot.frame(null), { pitch: 1, bank: 1, yaw: 1, lift: 1, commands: [] })
  for (const code of ['ArrowDown', 'ArrowLeft', 'KeyA', 'KeyS']) pilot.keydown(key(code))
  assert.deepEqual(pilot.frame(null), neutral)
  for (const code of positive) pilot.keyup(key(code))
  assert.deepEqual(pilot.frame(null), { pitch: -1, bank: -1, yaw: -1, lift: -1, commands: [] })
})

test('both analog sticks use the standard dead zone and bound all four axes', () => {
  const pilot = createFlightControls()
  assert.deepEqual(pilot.frame(pad([0.1, -0.12, 0.16, -0.16])), neutral)
  const half = axis(0.5, 0.16)
  assert.deepEqual(pilot.frame(pad([-0.5, -1.2, 1.4, 0.5])), {
    pitch: -half,
    bank: 1,
    yaw: -half,
    lift: 1,
    commands: [],
  })
  pilot.keydown(key('KeyS'))
  assert.deepEqual(pilot.frame(pad([1, -0.5, -1, -1])), {
    pitch: 1,
    bank: -1,
    yaw: 1,
    lift: -1,
    commands: [],
  })
  pilot.keyup(key('KeyS'))
  assert.equal(pilot.frame(pad([0, 1])).lift, -1)
})

test('each shortcut and gamepad button sends one command per press', () => {
  const pilot = createFlightControls()
  for (const [action, code, button] of [
    ['cruise', 'ShiftLeft', 1],
    ['cruise', 'ShiftRight', 1],
    ['autopilot', 'KeyT', 2],
    ['camera', 'KeyC', 3],
    ['map', 'KeyM', 8],
    ['names', 'KeyN', 12],
    ['pause', 'KeyP', 9],
    ['pause', 'Escape', 9],
  ]) {
    pilot.keydown(key(code))
    assert.deepEqual(pilot.frame(null).commands, [action])
    pilot.keydown(key(code, true))
    pilot.keydown(key(code))
    assert.deepEqual(pilot.frame(null), neutral)
    pilot.keyup(key(code))
    const held = pad([], [button])
    assert.deepEqual(pilot.frame(held).commands, [action])
    assert.deepEqual(pilot.frame(held), neutral)
    pilot.frame(pad())
    assert.deepEqual(pilot.frame(held).commands, [action])
    pilot.reset(held)
    assert.deepEqual(pilot.frame(held), neutral)
  }
})

test('mode handoff suppresses held buttons and axes until each returns to neutral', () => {
  const pilot = createFlightControls()
  const held = pad([1, 0, 0, -1], [0, 1, 2, 3, 8, 9, 12])
  pilot.frame(held)
  pilot.keydown(key('KeyC'))
  pilot.keydown(key('KeyW'))
  pilot.dispose(held)
  const ski = padState(pilot.filterPad(held), false)
  assert.deepEqual(ski, { held: new Set(), steer: 0, x: 0, y: 0 })
  pilot.filterPad(pad([0, 0, 0, -1], [2, 3, 8]))
  const pressed = padState(pilot.filterPad(held), false)
  assert.equal(pressed.steer, 1)
  assert.equal(pressed.y, 0)
  assert.ok(pressed.held.has('Space'))
  assert.ok(!pressed.held.has('KeyI') && !pressed.held.has('KeyE'))
  pilot.reset(held)
  pilot.keydown(key('KeyC', true))
  assert.deepEqual(pilot.frame(held), neutral)
  pilot.frame(pad())
  assert.deepEqual(pilot.frame(held).commands, ['cruise', 'autopilot', 'camera', 'map', 'names', 'pause'])
})

function stick(x) {
  const button = new EventTarget()
  const knob = { style: {} }
  button.querySelector = () => knob
  button.getBoundingClientRect = () => ({ x, y: 0, width: 100, height: 100 })
  button.setPointerCapture = (id) => (button.capture = id)
  button.hasPointerCapture = (id) => button.capture === id
  button.releasePointerCapture = () => (button.capture = null)
  button.send = (type, pointerId, dx = 0, dy = 0) =>
    button.dispatchEvent(
      Object.assign(new Event(type), { pointerId, clientX: x + 50 + dx, clientY: 50 + dy }),
    )
  return button
}

function mount(t) {
  const left = stick(0),
    right = stick(220)
  const map = new EventTarget(),
    names = new EventTarget(),
    pause = new EventTarget()
  const cruise = new EventTarget(),
    autopilot = new EventTarget(),
    camera = new EventTarget()
  autopilot.setAttribute = (name, value) => (autopilot[name] = String(value))
  const row = {
    style: {
      setProperty(name, value) {
        this[name] = value
      },
    },
    classList: {
      toggle(name, value) {
        this[name] = value
      },
    },
    querySelectorAll: () => [left, cruise, autopilot, camera, right],
    remove() {
      this.removed = true
    },
  }
  globalThis.window = new EventTarget()
  globalThis.document = new EventTarget()
  document.createElement = () => row
  const pilot = createFlightControls()
  t.after(() => {
    pilot.dispose()
    delete globalThis.window
    delete globalThis.document
  })
  pilot.mount({ append() {} }, { swap: true, size: 1.16 }, { map, names, pause })
  return { pilot, row, left, right, buttons: { cruise, autopilot, camera, map, names, pause } }
}

test('touch settings swap the sticks and scale the layout, and all touch commands detach', (t) => {
  const { pilot, row, buttons } = mount(t)
  assert.equal(row.style['--scale'], 1.16)
  assert.equal(row.classList.swapped, true)
  for (const [name, button] of Object.entries(buttons)) {
    button.dispatchEvent(new Event('click'))
    assert.deepEqual(pilot.frame(null).commands, [name])
    assert.deepEqual(pilot.frame(null), neutral)
  }
  pilot.dispose()
  assert.ok(row.removed)
  for (const button of Object.values(buttons)) button.dispatchEvent(new Event('click'))
  assert.deepEqual(pilot.frame(null), neutral)
})

test('the touch Auto button sits beside Cruise and dims while autopilot is unavailable', (t) => {
  const { pilot, row, buttons } = mount(t)
  assert.match(row.innerHTML, /<button>Cruise<\/button><button>Auto<\/button>/)
  pilot.autopilotReady(false)
  assert.equal(buttons.autopilot['aria-disabled'], 'true')
  buttons.autopilot.dispatchEvent(new Event('click'))
  assert.deepEqual(pilot.frame(null).commands, ['autopilot'])
  pilot.autopilotReady(true)
  assert.equal(buttons.autopilot['aria-disabled'], 'false')
  pilot.dispose()
  pilot.autopilotReady(false)
  assert.equal(buttons.autopilot['aria-disabled'], 'false')
})

test('two touches work together and releasing, losing or cancelling one pointer leaves the other live', (t) => {
  const { pilot, left, right } = mount(t)
  left.send('pointerdown', 2, 3, -3)
  assert.deepEqual(pilot.frame(null), neutral)
  right.send('pointerdown', 7, 45, -55)
  left.send('pointermove', 2, -40, 40)
  left.send('pointerdown', 3)
  left.send('pointercancel', 3)
  right.send('pointerup', 2)
  assert.deepEqual(pilot.frame(null), { pitch: 1, bank: 1, yaw: -1, lift: -1, commands: [] })
  left.send('pointercancel', 2)
  left.send('pointermove', 2, 40, 40)
  assert.deepEqual(pilot.frame(null), { ...neutral, pitch: 1, bank: 1 })
  left.send('pointerdown', 4, 40, -40)
  right.send('lostpointercapture', 7)
  assert.deepEqual(pilot.frame(null), { ...neutral, yaw: 1, lift: 1 })
  left.send('pointerup', 4)
  assert.deepEqual(pilot.frame(null), neutral)
})

test('rotation, focus loss and unmount release captures and ignore stale moves', (t) => {
  const { pilot, left, right } = mount(t)
  for (const type of ['orientationchange', 'resize', 'blur', 'visibilitychange', 'dispose']) {
    left.send('pointerdown', 1, -50, 50)
    right.send('pointerdown', 2, 50, -50)
    assert.equal(pilot.frame(null).pitch, 1)
    if (type === 'blur' || type === 'visibilitychange' || type === 'dispose') {
      pilot.keydown(key('ArrowUp'))
      pilot.keydown(key('KeyM'))
    }
    if (type === 'dispose') pilot.dispose()
    else if (type === 'visibilitychange') {
      document.hidden = true
      document.dispatchEvent(new Event(type))
    } else window.dispatchEvent(new Event(type))
    assert.equal(left.capture, null)
    assert.equal(right.capture, null)
    left.send('pointermove', 1, 50, -50)
    right.send('pointermove', 2, -50, 50)
    assert.deepEqual(pilot.frame(null), neutral)
  }
  left.send('pointerdown', 3, 50, 50)
  assert.deepEqual(pilot.frame(null), neutral)
})

test('the shared stick still carves, tucks and releases the ski controls independently', (t) => {
  const carve = stick(0)
  carve.dataset = {}
  carve.removeAttribute = () => delete carve.dataset.speed
  globalThis.document = { getElementById: (id) => (id === 'carve' ? carve : {}) }
  t.after(() => delete globalThis.document)
  const keys = new Controls()
  const touch = createTouch(keys, {}, {}, {})
  keys.keyboard.add('ArrowUp')
  carve.send('pointerdown', 5, 40, -40)
  assert.equal(touch.turn, 1)
  assert.equal(carve.dataset.speed, 'tuck')
  assert.ok(keys.fingers.has('ArrowUp'))
  carve.send('pointermove', 5, -40, 40)
  assert.equal(touch.turn, -1)
  assert.ok(keys.fingers.has('ArrowDown'))
  carve.send('pointercancel', 5)
  assert.equal(touch.turn, 0)
  assert.equal(keys.fingers.size, 0)
  assert.ok(keys.has('ArrowUp'))
})
