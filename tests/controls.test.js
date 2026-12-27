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
  awaitPad,
  dialogControls,
  panelControls,
  nextFeature,
  keyName,
  sightKeys,
  spareKeys,
  aimCurve,
  padFires,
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

test('at a range the D-pad clicks the sight, X loads and B leaves; keys do the same (#315, #316)', () => {
  const pad = (...down) => ({
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })),
  })
  assert.deepEqual(padState(pad(14), true).held, new Set(['BracketLeft']))
  assert.deepEqual(padState(pad(15), true).held, new Set(['BracketRight']))
  // X loads a spare and B leaves (#316), on the range only.
  assert.deepEqual(padState(pad(2), true).held, new Set(['KeyR']))
  assert.deepEqual(padState(pad(1), true).held, new Set(['Enter']))
  assert.ok(!padState(pad(1), false).held.has('Enter'))
  assert.deepEqual(spareKeys, { load: ['KeyR'], leave: ['KeyL', 'Enter'] })
  // On the snow the D-pad keeps its tricks; at the range it never moves the aim.
  assert.ok(!padState(pad(14), false).held.has('BracketLeft'))
  assert.deepEqual([padState(pad(14), true).x, padState(pad(14), true).y], [0, 0])
  // A player who bound jump to the D-pad keeps it.
  const bound = { ...defaultBindings().pad, jump: 14 }
  assert.deepEqual(padState(pad(14), true, false, bound).held, new Set(['Space']))
  assert.deepEqual(sightKeys.left, ['BracketLeft', 'KeyZ'])
  assert.deepEqual(sightKeys.right, ['BracketRight', 'KeyC'])
  // The rebind list carries the clicks, Load and Leave (#320). They work only at the range, so they
  // may share keys with tricks, which work only on the snow, and with nothing else.
  const b = defaultBindings()
  const { keys } = b
  assert.deepEqual(
    [keys.clickLeft, keys.clickRight, keys.load, keys.leave],
    [['BracketLeft', 'KeyZ'], ['BracketRight', 'KeyC'], ['KeyR'], ['KeyL']],
  )
  assert.equal(keyName('BracketLeft'), '[')
  assert.deepEqual(normalizeBindings(b), b, 'the shared defaults are a valid set')
  const snow = keymap(b),
    range = keymap(b, 'range')
  assert.deepEqual(['KeyZ', 'KeyC', 'KeyR'].map(snow), ['KeyZ', 'KeyC', 'KeyR'], 'tricks on the snow')
  assert.deepEqual(['KeyZ', 'KeyC', 'KeyR', 'KeyL'].map(range), [
    'BracketLeft',
    'BracketRight',
    'KeyR',
    'KeyL',
  ])
  assert.ok(sightKeys.left.includes(range('KeyZ')) && spareKeys.leave.includes(range('KeyL')))
  assert.equal(range('ArrowUp'), 'ArrowUp', 'shared actions keep their keys at the range')
  // A range action may take a trick's key but not one a shared action holds, and a trick may take
  // a range key.
  assert.ok(rebindKey(b, 'load', 0, 'KeyE').bindings)
  assert.deepEqual(rebindKey(b, 'load', 0, 'ArrowUp'), { conflict: 'tuck' })
  assert.deepEqual(rebindKey(b, 'leave', 0, 'BracketLeft'), { conflict: 'clickLeft' })
  assert.ok(rebindKey(b, 'spin', 0, 'KeyL').bindings)
  // A set saved before Load and Leave keeps R for the cork, and Load takes R as well.
  const before = structuredClone(b)
  delete before.keys.load
  delete before.keys.leave
  assert.deepEqual(normalizeBindings(before).keys.load, ['KeyR'])
  // A set saved with the clicks' old defaults alone gains Z and C, so they click at the range;
  // a click the player chose stays, and a key a shared action holds is never taken.
  const old = structuredClone(before)
  old.keys.clickLeft = ['BracketLeft']
  old.keys.clickRight = ['BracketRight']
  const migrated = normalizeBindings(old)
  assert.deepEqual([migrated.keys.clickLeft, migrated.keys.clickRight], [keys.clickLeft, keys.clickRight])
  assert.equal(keymap(migrated, 'range')('KeyZ'), 'BracketLeft')
  assert.equal(keymap(migrated, 'range')('KeyC'), 'BracketRight')
  const chosen = structuredClone(old)
  chosen.keys.clickLeft = ['KeyQ']
  chosen.keys.rodeo = ['KeyO']
  chosen.keys.boost = ['KeyC']
  const kept = normalizeBindings(chosen)
  assert.deepEqual(
    [kept.keys.clickLeft, kept.keys.clickRight, kept.keys.boost],
    [['KeyQ'], ['BracketRight'], ['KeyC']],
  )
  // The pad's range buttons are fixed, and the settings list names them.
  assert.deepEqual(
    actions.filter((a) => a.scope === 'range').map((a) => [a.id, a.button, a.fixed]),
    [
      ['clickLeft', null, 'D-pad ←'],
      ['clickRight', null, 'D-pad →'],
      ['load', null, 'X'],
      ['leave', null, 'B, held'],
    ],
  )
})

test('at a graded range the right stick aims on a curve and the triggers breathe and fire (#320)', () => {
  const pad = (axes, ...down) => ({
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })),
  })
  // Rate grows with the square of the deflection past the dead zone; range 1 stays linear.
  const half = padState(pad([0, 0, 0.6, -0.6]), 'graded')
  const linear = padState(pad([0, 0, 0.6, -0.6]), true)
  assert.ok(Math.abs(half.x - aimCurve(linear.x)) < 1e-12 && half.x > 0 && half.x < linear.x)
  assert.ok(half.y < 0 && Math.abs(half.y + linear.x ** 2) < 1e-12)
  assert.equal(padState(pad([0, 0, 1, 0]), 'graded').x, 1, 'a full push still swings across')
  assert.equal(padState(pad([0, 0, 0.1, 0]), 'graded').x, 0, 'inside the dead zone')
  // LT holds the breath, RT fires, the D-pad clicks, X loads and B leaves.
  assert.deepEqual(padState(pad([0, 0, 0, 0], 6), 'graded').held, new Set(['ShiftLeft']))
  assert.deepEqual(padState(pad([0, 0, 0, 0], 7), 'graded').held, new Set(['Space']))
  assert.deepEqual(
    padState(pad([0, 0, 0, 0], 14, 15), 'graded').held,
    new Set(['BracketLeft', 'BracketRight']),
  )
  assert.deepEqual(padState(pad([0, 0, 0, 0], 2), 'graded').held, new Set(['KeyR']))
  assert.deepEqual(padState(pad([0, 0, 0, 0], 1), 'graded').held, new Set(['Enter']))
  // RT held for tuck across the range boundary spends no round; a fresh pull fires.
  const skiing = padState(pad([0, 0, 0, 0], 7), false).held
  const arriving = padState(pad([0, 0, 0, 0], 7), 'graded').held
  assert.deepEqual(skiing, new Set(['ArrowUp']))
  assert.equal(padFires(arriving, skiing), false, 'the tuck trigger carried in does not fire')
  assert.equal(padFires(arriving, arriving), false, 'nor while it stays held')
  const released = padState(pad([0, 0, 0, 0]), 'graded').held
  assert.equal(padFires(arriving, released), true, 'a fresh pull fires')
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

// #189: rebinding, conflicts, toggles and the v2 settings record.
import {
  CONTROLS_V1,
  CONTROLS_V2,
  actions,
  defaultBindings,
  gameDefaults,
  keymap,
  latches,
  menuKey,
  normalizeBindings,
  readControls,
  rebindKey,
  rebindPad,
  writeControls,
} from '../src/controls.js'
import { store } from './storage.js'

const base = { monitor: false, swap: false, size: 1, aim: 'release', quality: 2, adaptive: false }

test('a key rebinding survives a save and a reload and drives the code the race reads', () => {
  const storage = store()
  const options = readControls(storage, base)
  const moved = rebindKey(options.bindings, 'tuck', 0, 'KeyO')
  assert.ok(moved.bindings)
  const padMoved = rebindPad(moved.bindings, 'boost', 5)
  assert.equal(padMoved.conflict, 'cork', 'RB already does the cork')
  const swapped = rebindPad(rebindPad(moved.bindings, 'cork', 16).bindings, 'boost', 5)
  options.bindings = swapped.bindings
  options.toggleTuck = true
  options.voice = 'reduced'
  writeControls(storage, options)
  const again = readControls(storage, base)
  assert.deepEqual(again.bindings, options.bindings)
  assert.equal(again.toggleTuck, true)
  assert.equal(again.voice, 'reduced')
  const map = keymap(again.bindings)
  assert.equal(map('KeyO'), 'ArrowUp')
  assert.equal(map('KeyW'), 'ArrowUp', 'the second key still tucks')
  assert.deepEqual(rebindKey(again.bindings, 'flip', 0, 'KeyO'), { conflict: 'tuck' })
  assert.equal(map('ArrowUp'), null, 'the old primary key no longer tucks')
  assert.equal(map('KeyG'), 'KeyG', 'menu keys pass through')
  const pad = { buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 5 })), axes: [0, 0, 0, 0] }
  assert.ok(padState(pad, false, false, again.bindings.pad).held.has('ShiftLeft'))
  // The right stick shoves toward the side the left stick leans, right when it is centred, on the
  // codes the race reads, and not at a range.
  const press = (lean) => ({
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 11 })),
    axes: [lean, 0, 0, 0],
  })
  assert.deepEqual([...padState(press(0), false).held], ['Period'])
  assert.deepEqual([...padState(press(0.8), false).held], ['Period'])
  assert.deepEqual([...padState(press(-0.8), false).held], ['Comma'])
  // Past steering's dead zone the shove follows the carve.
  assert.deepEqual([...padState(press(-0.2), false).held], ['Comma'])
  assert.deepEqual([...padState(press(-0.1), false).held], ['Period'])
  assert.equal(padState(press(-0.8), true).held.size, 0)
  assert.equal(JSON.parse(storage.getItem(CONTROLS_V2)).tilt, undefined)
})

test('a key already in use is refused and names the action that holds it', () => {
  const b = defaultBindings()
  assert.deepEqual(rebindKey(b, 'jump', 0, 'KeyA'), { conflict: 'left' })
  assert.deepEqual(rebindKey(b, 'pause', 0, 'Escape'), { reserved: 'Escape' })
  assert.deepEqual(rebindKey(b, 'jump', 0, null), { empty: true })
  // Rebinding to the key an action already has is not a conflict, and a second slot can clear.
  assert.deepEqual(rebindKey(b, 'left', 1, 'KeyA').bindings.keys.left, ['ArrowLeft', 'KeyA'])
  assert.deepEqual(rebindKey(b, 'left', 1, null).bindings.keys.left, ['ArrowLeft'])
  assert.equal(b.keys.left.length, 2, 'refusals and changes leave the input untouched')
  // A tampered record that binds one key twice falls back to the defaults.
  const dup = structuredClone(b)
  dup.keys.jump = ['KeyA']
  assert.deepEqual(normalizeBindings(dup).keys, b.keys)
  // A set saved before look-back (#187) that already uses B and the left stick keeps every
  // binding, and look-back starts unbound.
  const before = structuredClone(b)
  delete before.keys.look
  delete before.pad.look
  before.keys.boost = ['ShiftLeft', 'KeyB']
  before.pad.spin = 10
  const upgraded = normalizeBindings(before)
  assert.deepEqual(upgraded.keys.boost, ['ShiftLeft', 'KeyB'])
  assert.equal(upgraded.pad.spin, 10)
  assert.deepEqual(upgraded.keys.look, [])
  assert.equal(upgraded.pad.look, null)
  assert.deepEqual(
    normalizeBindings(JSON.parse(JSON.stringify(upgraded))),
    upgraded,
    'it stays so once saved',
  )
  assert.deepEqual(normalizeBindings({ keys: {}, pad: {} }), b, 'a set without look-back otherwise gains it')
  // Bindings saved before the shoves existed (#147) keep a Comma the player chose; Shove left
  // starts unbound and can be bound later, and the other new action takes its default.
  const old = structuredClone(b)
  delete old.keys.shoveLeft
  delete old.keys.shoveRight
  old.keys.jump = ['Comma']
  const kept = normalizeBindings(old).keys
  assert.deepEqual([kept.jump, kept.shoveLeft, kept.shoveRight], [['Comma'], [], ['Period']])
  assert.deepEqual(rebindKey({ keys: kept, pad: b.pad }, 'shoveLeft', 0, 'KeyH').bindings.keys.shoveLeft, [
    'KeyH',
  ])
  // The same on the pad: a right-stick press the player gave a trick stays the trick's, and the
  // shove that defaults to it starts unbound.
  delete old.pad.shoveRight
  old.pad.cork = 11
  const pad = normalizeBindings(old).pad
  assert.equal(pad.cork, 11)
  assert.equal(pad.shoveRight, null)
  assert.equal(rebindPad({ keys: kept, pad }, 'shoveRight', 16).bindings.pad.shoveRight, 16)
})

test('glacier.controls.v1 migrates to v2 and stays in place', () => {
  const v1 = JSON.stringify({ monitor: true, swap: true, size: 1.16, aim: 'tap', quality: 0, steerX: 0.2 })
  const storage = store({ [CONTROLS_V1]: v1 })
  const options = readControls(storage, { ...base, steerX: 0.06 })
  assert.equal(options.monitor, true)
  assert.equal(options.swap, true)
  assert.equal(options.aim, 'tap')
  assert.equal(options.steerX, 0.2)
  for (const [key, value] of Object.entries(gameDefaults)) assert.equal(options[key], value)
  assert.deepEqual(options.bindings, defaultBindings())
  writeControls(storage, options)
  assert.equal(storage.getItem(CONTROLS_V1), v1)
  // A newer v2 record wins over v1, and bad values fall back one by one.
  storage.setItem(
    CONTROLS_V2,
    JSON.stringify({ version: 2, swap: false, voice: 'loud', difficulty: 'expert' }),
  )
  const next = readControls(storage, base)
  assert.equal(next.swap, false)
  assert.equal(next.voice, 'full')
  assert.equal(next.difficulty, 'expert')
})

test('toggles latch held inputs and menus answer the arrow keys', () => {
  const keys = new Controls({ autoLoad: false })
  assert.equal(latches({ toggleBrake: true }, 'ArrowDown'), true)
  assert.equal(latches({ toggleBrake: true }, 'ArrowUp'), false)
  keys.toggle('ArrowDown')
  assert.ok(keys.has('ArrowDown'))
  keys.toggle('ArrowDown')
  assert.ok(!keys.has('ArrowDown'))
  keys.toggle('ArrowUp')
  keys.clear()
  assert.ok(!keys.has('ArrowUp'))
  assert.ok(!keys.has('Space'))
  keys.options.autoLoad = true
  assert.ok(keys.has('Space'))
  assert.equal(actions.filter((a) => a.button != null).length, Object.keys(defaultBindings().pad).length)

  const doc = { activeElement: null }
  const buttons = [0, 1, 2].map((i) => ({
    i,
    focus: () => (doc.activeElement = buttons[i]),
    matches: () => false,
  }))
  const panel = {
    ownerDocument: doc,
    querySelectorAll: () => buttons,
    querySelector: () => buttons[0],
  }
  doc.activeElement = buttons[0]
  assert.equal(menuKey(panel, 'ArrowDown'), true)
  assert.equal(doc.activeElement, buttons[1])
  menuKey(panel, 'ArrowUp')
  menuKey(panel, 'ArrowUp')
  assert.equal(doc.activeElement, buttons[2])
  assert.equal(menuKey(panel, 'KeyA'), false)
})

test('left and right move between the halves of a switch and mean nothing elsewhere in a menu', () => {
  const doc = { activeElement: null }
  const item = (inSwitch) => {
    const el = {
      focus: () => (doc.activeElement = el),
      matches: () => false,
      closest: (at) => at === inSwitch,
    }
    return el
  }
  const [card, rivals, alone, ride] = [item(), item('.company'), item('.company'), item()]
  rivals.nextElementSibling = alone
  alone.previousElementSibling = rivals
  const panel = {
    ownerDocument: doc,
    querySelectorAll: () => [card, rivals, alone, ride],
    querySelector: () => ride,
  }
  ride.focus()
  for (const code of ['ArrowLeft', 'ArrowRight']) assert.equal(menuKey(panel, code), false)
  assert.equal(doc.activeElement, ride)
  menuKey(panel, 'ArrowUp')
  assert.equal(doc.activeElement, alone)
  assert.equal(menuKey(panel, 'ArrowRight'), true)
  assert.equal(doc.activeElement, alone, 'nothing further right')
  menuKey(panel, 'ArrowLeft')
  assert.equal(doc.activeElement, rivals)
  menuKey(panel, 'ArrowLeft')
  assert.equal(doc.activeElement, rivals, 'nothing further left')
  // The controller's D-pad and left stick.
  const pad = (buttons, axes = [0, 0]) => {
    const { held } = padState({ axes, buttons: buttons.map((i) => i && { pressed: true }) }, false, true)
    panelControls(panel, (code) => held.has(code))
  }
  const press = (button) => pad(Array.from({ length: 16 }, (_, i) => i === button))
  press(15)
  assert.equal(doc.activeElement, alone)
  press(14)
  assert.equal(doc.activeElement, rivals)
  pad([], [1, 0])
  assert.equal(doc.activeElement, alone)
  pad([], [-1, 0])
  assert.equal(doc.activeElement, rivals)
})

test('releasing one of two keys bound to an action keeps the other held', () => {
  const keys = new Controls({ bindings: defaultBindings() })
  keys.keyboard.add('KeyW')
  keys.keyboard.add('ArrowUp')
  keys.keyboard.delete('ArrowUp')
  assert.ok(keys.has('ArrowUp'))
  keys.options.bindings = rebindKey(defaultBindings(), 'tuck', 0, 'KeyO').bindings
  keys.keyboard.clear()
  keys.keyboard.add('KeyO')
  assert.ok(keys.has('ArrowUp'))
  keys.keyboard.add('ArrowUp')
  keys.keyboard.delete('KeyO')
  assert.ok(!keys.has('ArrowUp'), 'an unbound key does nothing')
})

test('the settings dialog answers a controller: move, press, step a list, close', () => {
  const doc = { activeElement: null }
  const changed = []
  const item = (localName, extra = {}) => {
    const el = {
      localName,
      offsetParent: {},
      closest: () => null,
      focus: () => (doc.activeElement = el),
      click: () => changed.push(el.id),
      dispatchEvent: (e) => changed.push(el.id + ' ' + e.type + ' ' + el.selectedIndex),
      ...extra,
    }
    return el
  }
  const items = [
    item('button', { id: 'tab' }),
    item('select', { id: 'hidden', offsetParent: null }),
    item('select', { id: 'cyclic', selectedIndex: 2, options: { length: 4 } }),
    item('button', { id: 'bound', closest: () => ({}) }),
    item('input', { id: 'invertPitch' }),
  ]
  let closed = 0
  let waiting = false
  const dialog = {
    ownerDocument: doc,
    querySelector: (at) => (at === '#bindings[data-waiting]' && waiting ? {} : null),
    querySelectorAll: () => items,
    close: () => closed++,
  }
  const press = (code) => dialogControls(dialog, (k) => k === code)
  press('Space')
  assert.deepEqual(changed, [])
  press('MenuDown')
  press('Space')
  press('MenuDown')
  press('Space')
  press('Space')
  press('MenuDown')
  press('Space')
  press('MenuDown')
  assert.equal(doc.activeElement, items[0])
  assert.deepEqual(changed, ['tab', 'cyclic change 3', 'cyclic change 0', 'invertPitch'])
  // A rebind waiting for a button has the controller to itself.
  waiting = true
  for (const code of ['KeyP', 'MenuDown', 'Space']) press(code)
  assert.equal(closed, 0)
  assert.equal(doc.activeElement, items[0])
  assert.equal(changed.length, 4)
  waiting = false
  press('KeyP')
  assert.equal(closed, 1)
})

test('a controller rebind takes one new press and holds the dialog until it is up', () => {
  const table = { dataset: {} }
  const taken = []
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false }))
  let step
  const waiting = () => 'waiting' in table.dataset
  // The press that opened the rebind is still down.
  buttons[0].pressed = true
  awaitPad(
    table,
    (index) => taken.push(index),
    () => ({ buttons }),
    (next) => (step = next),
  )
  step()
  buttons[0].pressed = false
  step()
  assert.deepEqual(taken, [])
  buttons[9].pressed = true
  step()
  step()
  assert.deepEqual(taken, [9])
  assert.ok(waiting())
  buttons[9].pressed = false
  step()
  assert.ok(!waiting())
})
