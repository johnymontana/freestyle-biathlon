import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Controls,
  axis,
  stick,
  swipe,
  assist,
  position,
  bank,
  padState,
  panelControls,
  nextFeature,
} from '../src/controls.js'
import { moves } from '../src/freestyle.js'
import { Graphics, pixelRatio, profiles } from '../src/graphics.js'

test('stick has a dead zone and proportional turns independent of tuck and braking', () => {
  assert.equal(axis(0.08), 0)
  assert.ok(axis(0.5) > 0 && axis(0.5) < 0.5)
  assert.equal(axis(-0.5), -axis(0.5))
  assert.deepEqual(stick(-2, 0.8), { steer: -1, tuck: false, brake: true })
  assert.deepEqual(stick(1, -0.9), { steer: 1, tuck: true, brake: false })
  assert.ok(Math.abs(bank(0, 20, 0) - bank(20, 0, 90)) < 1e-6)
  assert.ok(Math.abs(bank(0, 20, 0) - bank(-20, 0, 270)) < 1e-6)
  assert.equal(position(0.5, 800, 100), 150)
  assert.equal(position(1, 250, 130), 0)
})

test('eight flicks cover every move, little motion stays a tap', () => {
  assert.equal(swipe(12, -10), null)
  assert.equal(swipe(2, -26), 'flip')
  assert.equal(swipe(-40, 1), 'spin')
  assert.equal(swipe(40, -40), 'cork')
  assert.equal(swipe(44, -1), 'grab')
  const tricks = new Set()
  for (let i = 0; i < 8; i++)
    tricks.add(swipe(40 * Math.cos((Math.PI * i) / 4), 40 * Math.sin((Math.PI * i) / 4)))
  assert.deepEqual(tricks, new Set(Object.keys(moves)))
})

test('assist only nudges toward a nearby, unhit target', () => {
  const point = { x: 36, y: 21 },
    discs = [{ x: 24, y: 21, r: 10 }]
  assert.equal(assist(point, discs, [true]), point)
  assert.deepEqual(assist({ x: 5, y: 21 }, discs, [false]), { x: 5, y: 21 })
  const moved = assist(point, discs, [false])
  assert.ok(moved.x > 24 && moved.x < 34)
  assert.equal(moved.y, point.y)
})

test('held keys are independent and standard gamepad controls follow the current phase', () => {
  const input = new Controls()
  input.keyboard.add('ShiftLeft')
  input.fingers.add('ShiftLeft')
  input.fingers.clear()
  assert.ok(input.has('ShiftLeft'))
  const pad = {
    axes: [-0.68, 0, 0.2, 1],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: [3, 6, 7].includes(i) })),
  }
  const ski = padState(pad, false)
  assert.deepEqual(ski.held, new Set(['KeyE', 'ArrowDown', 'ArrowUp']))
  assert.ok(ski.steer < 0 && ski.steer > -1)
  const range = padState(pad, true)
  assert.deepEqual(range.held, new Set(['Space', 'ShiftLeft']))
  assert.equal(range.y, 1)
  input.buttons = range.held
  input.clear()
  assert.ok(!input.has('Space') && !input.has('ShiftLeft'))
})

test('gamepad selects focused landing and finish actions once per press, including a held stick', () => {
  for (const names of [
    ['Ski 01', 'Ski 02', 'Take off'],
    ['Watch replay', 'Run again', 'Fly to next run', 'Main menu'],
  ]) {
    const actions = []
    const buttons = names.map((name) => ({
      focus() {
        panel.ownerDocument.activeElement = this
      },
      click() {
        actions.push(name)
      },
    }))
    const panel = { ownerDocument: { activeElement: buttons[0] }, querySelectorAll: () => buttons }
    let last = new Set()
    function frame(button, y = 0) {
      const pad = { axes: [0, y], buttons: [] }
      if (button != null) pad.buttons[button] = { pressed: true }
      const { held } = padState(pad, false, true)
      panelControls(panel, (code) => held.has(code) && !last.has(code))
      last = held
    }
    frame(13)
    frame(13)
    frame(0)
    frame(0)
    frame(null, 1)
    frame(null, 1)
    frame(0)
    frame(12)
    frame(0)
    assert.deepEqual(actions, [names[1], names[2], names[1]])
  }
})

test('tactical map follows current branch to the next jump and range', () => {
  const fork = { enter: 70, side: -1 }
  const race = {
    course: { ranges: [280], glades: [fork] },
    next: 0,
    d: 13,
    stop: 280,
    line: null,
    items: [
      { kind: 'jump', line: null, d: 42 },
      { kind: 'jump', line: fork, d: 120, large: true },
    ],
  }
  assert.equal(nextFeature(race), 'Jump · 29 m')
  race.d = 60
  assert.equal(nextFeature(race), '← Forest fork · 10 m')
  race.d = 78
  assert.equal(nextFeature(race), 'Range · 202 m')
  race.line = fork
  assert.equal(nextFeature(race), 'XL jump · 42 m')
})

test('sustained frame pressure drops detail slowly and recovers within the requested budget', () => {
  const g = new Graphics(1, true)
  const feed = (frames, rate) => {
    for (let i = 0; i < frames; i++) g.sample(1 / rate)
  }
  feed(31, 30)
  assert.equal(g.detail.shadows, 1024)
  feed(34, 30)
  assert.equal(g.detail.shadows, 512)
  feed(650, 60)
  assert.deepEqual(g.detail, profiles[1])
  g.configure(0, true)
  feed(230, 18)
  assert.ok(g.detail.ratio > 0.65 && g.detail.ratio < 1)
  g.configure(2, false)
  feed(180, 22)
  assert.deepEqual(g.detail, profiles[2])
  assert.equal(pixelRatio(g.detail, 800, 600, 3), 1.6)
  assert.ok(pixelRatio(g.detail, 3840, 2160, 2) < 1)
})
test('battery saver caps drawing on a 120 Hz screen', () => {
  const g = new Graphics(0, true)
  const frames = Array.from({ length: 120 }, (_, i) => g.due((i * 1000) / 120))
  assert.equal(frames.filter(Boolean).length, 30)
})
