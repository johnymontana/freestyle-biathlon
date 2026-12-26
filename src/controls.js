import { moves } from './freestyle.js'
import { FORMATS } from './formats.js'
import { HANDLING } from './flight-rules.js'
import { clamp } from './terrain.js'

// Clockwise from the right edge, in CSS coordinates.
export const swipes = ['grab', 'cross', 'front', 'daffy', 'spin', 'rodeo', 'flip', 'cork']
export const arrows = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗']
export function swipe(dx, dy, threshold = 23) {
  if (Math.hypot(dx, dy) < threshold) return null
  return swipes[(Math.round((Math.atan2(dy, dx) * 4) / Math.PI) + 8) % 8]
}
export function axis(x, dead = 0.12) {
  const u = clamp((Math.abs(x) - dead) / (1 - dead), 0, 1)
  return Math.sign(x) * u * (0.65 + 0.35 * u)
}
export function stick(x, y) {
  return { steer: axis(x), tuck: y < -0.65, brake: y > 0.65 }
}

// Horizontal gravity component, including landscape and reversed landscape.
export function bank(beta, gamma, rotation) {
  const rad = Math.PI / 180
  return (
    Math.cos(rotation * rad) * Math.sin(gamma * rad) * Math.cos(beta * rad) +
    Math.sin(rotation * rad) * Math.sin(beta * rad)
  )
}
export function assist(point, discs, hits) {
  const d = discs?.find((d, i) => !hits[i] && Math.hypot(point.x - d.x, point.y - d.y) < 1.55 * d.r)
  return d ? { x: point.x + (d.x - point.x) * 0.19, y: point.y + (d.y - point.y) * 0.19 } : point
}

const padTricks = ['spin', 'flip', 'cork', 'grab', 'front', 'daffy', 'rodeo', 'cross']
// The graded range's own pad buttons, which tricks and boost use only on the snow: D-pad left and
// right click the sight (#315), X loads a spare and B, held, leaves the range (#316).
const RANGE_PAD = [
  [14, 'BracketLeft'],
  [15, 'BracketRight'],
  [2, moves.cork.key],
  [1, 'Enter'],
]
// Seconds B is held to leave a range (#316).
export const LEAVE_HOLD = 0.4
// The codes a sight click reads at a graded range (#315): its own keys, and the front flip and
// rodeo keys, which do nothing there.
export const sightKeys = Object.freeze({
  left: ['BracketLeft', moves.front.key],
  right: ['BracketRight', moves.rodeo.key],
})
// The codes that load a spare and leave a graded range (#316): the Load and Leave actions' codes
// (#320), R, the cork key, which does nothing there, and L; Enter leaves too, kept for menus.
export const spareKeys = Object.freeze({ load: [moves.cork.key], leave: ['KeyL', 'Enter'] })
// The pad's aim at a graded range (#320): rate grows with the square of the right stick's
// deflection, so a small push makes a fine correction and a full one still swings across.
export const aimCurve = (v) => Math.sign(v) * v * v
// Whether a pad press fires at a graded range: the fire button pressed this frame, and not a
// trigger still held from a tuck on the way in, which must not spend a round (#320).
export const padFires = (held, before) => held.has('Space') && !before.has('Space') && !before.has('ArrowUp')
// `buttons` maps an action to its standard gamepad button, as rebound in settings (#189).
// The pad sticks' dead zone.
const STICK_DEAD = 0.16

export function padState(pad, range, menu = false, buttons = defaultBindings().pad) {
  const held = new Set()
  const down = (i) => i != null && !!pad.buttons[i]?.pressed
  const add = (index, key) => {
    if (down(index)) held.add(key)
  }
  add(buttons.pause, 'KeyP')
  add(buttons.replay, 'KeyI')
  // Menus always confirm with A, whatever jump is bound to.
  add(menu ? 0 : buttons.jump, 'Space')
  if (menu) {
    if (down(12) || pad.axes[1] < -0.65) held.add('MenuUp')
    if (down(13) || pad.axes[1] > 0.65) held.add('MenuDown')
    if (down(14) || pad.axes[0] < -0.65) held.add('MenuLeft')
    if (down(15) || pad.axes[0] > 0.65) held.add('MenuRight')
  } else if (range) {
    add(buttons.tuck, 'Space')
    add(buttons.brake, 'ShiftLeft')
    // Sight clicks (#315) on the D-pad, unless the player bound jump, tuck or brake there.
    const taken = new Set([buttons.jump, buttons.tuck, buttons.brake])
    for (const [index, code] of RANGE_PAD) if (!taken.has(index)) add(index, code)
  } else {
    add(buttons.boost, 'ShiftLeft')
    add(buttons.brake, 'ArrowDown')
    add(buttons.tuck, 'ArrowUp')
    add(buttons.look, 'KeyB')
    for (const type of padTricks) add(buttons[type], moves[type].key)
    // Shoves (#147), on the codes race.js's shoveKeys read. The pad has one free button for both:
    // shove right shoves toward the side the left stick leans, right when it is centred.
    add(buttons.shoveLeft, 'Comma')
    // The same dead zone as steering, so a shove goes the way the rider carves.
    if (down(buttons.shoveRight)) held.add((pad.axes[0] || 0) < -STICK_DEAD ? 'Comma' : 'Period')
  }
  const x = axis(pad.axes[2] || 0, 0.16),
    y = axis(pad.axes[3] || 0, 0.16)
  return {
    held,
    steer: axis(pad.axes[0] || 0, STICK_DEAD),
    // At a graded range the stick's rate follows aimCurve (#320); under range 1 it stays linear.
    x: range === 'graded' ? aimCurve(x) : x,
    y: range === 'graded' ? aimCurve(y) : y,
  }
}

// The rider select's switch between rivals and riding alone (ADR 0063), whose halves stand side by side.
const SWITCH = '.company'

export function panelControls(panel, pressed) {
  const side = Number(pressed('MenuRight')) - Number(pressed('MenuLeft'))
  const at = side && panel.ownerDocument.activeElement
  if (at && at.closest?.(SWITCH))
    return (side > 0 ? at.nextElementSibling : at.previousElementSibling)?.focus()
  const step = Number(pressed('MenuDown')) - Number(pressed('MenuUp'))
  if (!step && !pressed('Space')) return
  // The panel's own buttons and, in document order, any marked to join them, such as the results
  // story's Watch buttons (#66) and the logbook's rows (#355).
  const buttons = [...panel.querySelectorAll(':scope > button:not(:disabled), .watch:not(:disabled)')]
  if (!buttons.length) return
  let current = buttons.indexOf(panel.ownerDocument.activeElement)
  if (current < 0) current = Math.max(0, buttons.indexOf(panel.querySelector('.primary')))
  const button = buttons[(current + step + buttons.length) % buttons.length]
  if (step) button.focus()
  if (pressed('Space')) button.click()
}

// Waits for a new press on the controller and hands its index to `done`. The table is marked until
// that button is up again, so the press that binds does not also work the dialog. Returns a cancel.
export function awaitPad(table, done, read = readPad, next = requestAnimationFrame) {
  let frame,
    armed = false,
    taken = false
  table.dataset.waiting = ''
  const poll = () => {
    const index = read()?.buttons.findIndex((b) => b.pressed) ?? -1
    if (index < 0 && taken) return void delete table.dataset.waiting
    if (index < 0) armed = true
    else if (armed && !taken) {
      taken = true
      done(index)
    }
    frame = next(poll)
  }
  poll()
  return () => {
    cancelAnimationFrame(frame)
    delete table.dataset.waiting
  }
}

// The settings dialog by controller (#357): up and down move between what the open page shows, A
// presses it or steps a list to its next choice, and Menu closes the dialog. The table of bindings
// is left out, because it reads the next button itself.
export function dialogControls(dialog, pressed) {
  if (dialog.querySelector('#bindings[data-waiting]')) return
  if (pressed('KeyP')) return dialog.close()
  const step = Number(pressed('MenuDown')) - Number(pressed('MenuUp'))
  if (!step && !pressed('Space')) return
  const items = [...dialog.querySelectorAll('button, select, input')].filter(
    (el) => !el.disabled && el.offsetParent && !el.closest('#bindings'),
  )
  const current = items.indexOf(dialog.ownerDocument.activeElement)
  if (step) return items[current < 0 ? 0 : (current + step + items.length) % items.length]?.focus()
  const el = items[current]
  if (el?.localName !== 'select') return el?.click()
  el.selectedIndex = (el.selectedIndex + 1) % el.options.length
  el.dispatchEvent(new Event('change'))
}

export function readPad() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected && p.mapping === 'standard')
  } catch {
    return null
  }
}

// Distinct owners keep a lost touch from releasing a physical key. `keyboard` holds physical keys,
// read through the player's bindings, so releasing ↑ leaves a held W tucking. A latched code stays
// held until its next press, for players who choose toggles over holds (#189). With `autoLoad`
// set, Space reads as held, so every ramp launches loaded without holding a key.
export class Controls {
  keyboard = new Set()
  fingers = new Set()
  buttons = new Set()
  latched = new Set()
  constructor(options = {}) {
    this.options = options
  }
  #pressed(code) {
    const { bindings } = this.options
    if (!bindings) return this.keyboard.has(code)
    for (const key of this.keyboard) if (mapKey(bindings, key) === code) return true
    return false
  }
  has(key) {
    return (
      this.#pressed(key) ||
      this.fingers.has(key) ||
      this.buttons.has(key) ||
      this.latched.has(key) ||
      (key === 'Space' && !!this.options.autoLoad)
    )
  }
  toggle(key) {
    if (!this.latched.delete(key)) this.latched.add(key)
    return this.latched.has(key)
  }
  clear() {
    this.keyboard.clear()
    this.fingers.clear()
    this.buttons.clear()
    this.latched.clear()
  }
}

// Rebindable actions (#189). The race reads each action's first default key, its `code`, so
// rebinding only changes which physical key or button produces it.
export const actions = [
  ['left', 'Carve left · aim left', ['ArrowLeft', 'KeyA'], null],
  ['right', 'Carve right · aim right', ['ArrowRight', 'KeyD'], null],
  ['tuck', 'Tuck · aim up · pad: fire', ['ArrowUp', 'KeyW'], 7],
  ['brake', 'Brake · aim down · pad: breath', ['ArrowDown', 'KeyS'], 6],
  ['jump', 'Jump, land and fire', ['Space'], 0],
  ['boost', 'Boost · breath · tweak a held grab', ['ShiftLeft', 'ShiftRight'], 1],
  ...padTricks.map((type, i) => [
    type,
    moves[type].name,
    [moves[type].key],
    [2, 3, 5, 4, 12, 15, 13, 14][i],
    'snow',
  ]),
  // The next signature trick in a Rush window (#158). Its pad button waits for #190.
  ['signature', 'Signature trick (Rush window)', ['KeyT'], null, 'snow'],
  // Shoves (#147): the codes are race.js's shoveKeys. On the pad one button, the right stick, shoves
  // toward the side the left stick leans until #190 refines it.
  ['shoveLeft', 'Shove left', ['Comma'], null],
  ['shoveRight', 'Shove right · pad: toward the stick', ['Period'], 11],
  ['pause', 'Pause', ['KeyP'], 9],
  ['replay', 'Instant replay', ['KeyI'], 8],
  ['look', 'Look back', ['KeyB'], 10],
  ['map', 'Course map', ['KeyM'], null],
  // The graded range's own actions (#315, #316, #320), which only work there, so they may share
  // keys with tricks, which only work on the snow: the sight clicks with the front flip and rodeo
  // keys, Load with the cork's. Enter leaves too. On the pad they sit on fixed buttons (fixed).
  ['clickLeft', 'Sight click left · range', ['BracketLeft', moves.front.key], null, 'range', 'D-pad ←'],
  ['clickRight', 'Sight click right · range', ['BracketRight', moves.rodeo.key], null, 'range', 'D-pad →'],
  ['load', 'Load a spare · range', [moves.cork.key], null, 'range', 'X'],
  ['leave', 'Leave the range · range', ['KeyL'], null, 'range', 'B, held'],
].map(([id, label, keys, button, scope = 'all', fixed = null]) => ({
  id,
  label,
  keys,
  button,
  code: keys[0],
  scope,
  fixed,
}))
const byId = new Map(actions.map((a) => [a.id, a]))
// Whether two actions can be wanted at once: a range action and a snow action never are (#320).
const overlap = (a, b) => a.scope === 'all' || b.scope === 'all' || a.scope === b.scope
// Menus, the monitor and peak names keep their keys. Modifiers are never bound.
export const reserved = new Set([
  'Escape',
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'KeyG',
  'KeyN',
  'CapsLock',
  'MetaLeft',
  'MetaRight',
  'AltLeft',
  'AltRight',
  'ControlLeft',
  'ControlRight',
])
const gameKeys = new Set(actions.flatMap((a) => a.keys))
export const toggles = { tuck: 'ArrowUp', brake: 'ArrowDown', boost: 'ShiftLeft' }

export function defaultBindings() {
  return {
    keys: Object.fromEntries(actions.map((a) => [a.id, [...a.keys]])),
    pad: Object.fromEntries(actions.filter((a) => a.button != null).map((a) => [a.id, a.button])),
  }
}

function keyOwner(bindings, code, except) {
  const self = byId.get(except)
  return (
    actions.find((a) => a.id !== except && (!self || overlap(a, self)) && bindings.keys[a.id]?.includes(code))
      ?.id ?? null
  )
}
// Whether no key is bound twice among actions that can be wanted at once.
function distinct(keys) {
  const owners = new Map()
  for (const a of actions)
    for (const code of keys[a.id] ?? []) {
      const list = owners.get(code) ?? []
      if (list.some((b) => b === a || overlap(a, b))) return false
      owners.set(code, [...list, a])
    }
  return true
}

// Binds `code` to one of an action's two key slots, or clears the slot when `code` is null.
// Returns { bindings } or the reason it was refused: { conflict: actionId }, { reserved } or
// { empty } when the action would be left with no key.
export function rebindKey(bindings, id, slot, code) {
  if (!byId.has(id) || ![0, 1].includes(slot)) throw new Error('Unknown key slot')
  if (code !== null) {
    if (reserved.has(code) || !/^[A-Za-z0-9]+$/.test(code)) return { reserved: code }
    const owner = keyOwner(bindings, code, id)
    if (owner) return { conflict: owner }
  }
  const keys = [...bindings.keys[id]]
  if (code === null) keys.splice(slot, 1)
  else keys[Math.min(slot, keys.length)] = code
  const unique = [...new Set(keys.filter(Boolean))]
  if (!unique.length) return { empty: true }
  return { bindings: { ...bindings, keys: { ...bindings.keys, [id]: unique } } }
}

export function rebindPad(bindings, id, button) {
  if (!byId.has(id) || byId.get(id).button == null) throw new Error('Not a button action')
  if (!Number.isInteger(button) || button < 0 || button > 16) return { reserved: button }
  const owner = Object.keys(bindings.pad).find((other) => other !== id && bindings.pad[other] === button)
  if (owner) return { conflict: owner }
  return { bindings: { ...bindings, pad: { ...bindings.pad, [id]: button } } }
}

// The sight clicks' defaults before #320 gave them Z and C.
const legacyKeys = { clickLeft: ['BracketLeft'], clickRight: ['BracketRight'] }

// Keeps a saved set only if every entry is valid and nothing is bound twice. An action the set
// leaves unbound, or that was added since it was saved, takes its defaults less any key or
// button the set already uses: it starts unbound rather than costing every other binding.
export function normalizeBindings(saved) {
  const base = defaultBindings()
  const keys = { ...base.keys }
  const pad = { ...base.pad }
  // Actions added since the bindings were saved, such as the shoves (#147) or look-back (#187).
  const open = new Set()
  const openPad = new Set()
  for (const { id } of actions) {
    const list = saved?.keys?.[id]
    if (Array.isArray(list) && list.length >= 1 && list.length <= 2)
      keys[id] = list.filter((c) => typeof c === 'string' && /^[A-Za-z0-9]+$/.test(c) && !reserved.has(c))
    else if (saved?.keys) open.add(id)
    if (!(id in pad)) continue
    if (Number.isInteger(saved?.pad?.[id]) && saved.pad[id] >= 0 && saved.pad[id] <= 16)
      pad[id] = saved.pad[id]
    else if (saved?.pad) openPad.add(id)
  }
  // A key or button the player bound before an action existed stays theirs, and the new action
  // starts without it, unbound if it had no other.
  // Only keys held by actions that can be wanted at once count (#320).
  const used = (id) =>
    new Set(actions.filter((a) => !open.has(a.id) && overlap(a, byId.get(id))).flatMap((a) => keys[a.id]))
  // A sight click saved as its old default alone (#315) takes the key #320 added to it, Z or C,
  // unless an action that can be wanted with it holds that key. A list the player chose stays.
  for (const [id, old] of Object.entries(legacyKeys)) {
    const list = saved?.keys?.[id]
    if (!Array.isArray(list) || list.join() !== old.join()) continue
    const taken = used(id)
    keys[id] = base.keys[id].filter((c) => old.includes(c) || !taken.has(c))
  }
  const usedButtons = new Set(Object.keys(pad).flatMap((id) => (openPad.has(id) ? [] : [pad[id]])))
  for (const id of open) {
    const taken = used(id)
    keys[id] = keys[id].filter((c) => !taken.has(c))
  }
  for (const id of openPad) if (usedButtons.has(pad[id])) pad[id] = null
  const ok = distinct(keys) && Object.entries(keys).every(([id, list]) => list.length || open.has(id))
  const buttons = Object.values(pad).filter((b) => b != null)
  return {
    keys: ok ? keys : base.keys,
    pad: buttons.length === new Set(buttons).size ? pad : base.pad,
  }
}

// Turns a physical key into the code the race reads. A default game key that is no longer bound
// returns null. Any other key passes through for menus and shortcuts. scope: 'snow', or 'range'
// at a graded range, where the range's own actions take their keys (#320).
export function keymap(bindings, scope = 'snow') {
  const index = new Map()
  for (const { id, code, scope: s } of actions)
    if (s === 'all' || s === scope) for (const key of bindings.keys[id] ?? []) index.set(key, code)
  return (key) => index.get(key) ?? (gameKeys.has(key) ? null : key)
}

const names = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ShiftLeft: 'L Shift',
  ShiftRight: 'R Shift',
  Space: 'Space',
  Comma: ',',
  Period: '.',
  BracketLeft: '[',
  BracketRight: ']',
}
export function keyName(code) {
  return names[code] ?? code.replace(/^(Key|Digit|Numpad)/, '')
}
export const padNames = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'View',
  'Menu',
  'Left stick',
  'Right stick',
  'D-pad ↑',
  'D-pad ↓',
  'D-pad ←',
  'D-pad →',
  'Home',
]

const maps = new WeakMap()
// The code the race reads for a physical key under the current bindings, cached per bindings.
export function mapKey(bindings, key, scope = 'snow') {
  let cache = maps.get(bindings)
  if (!cache) maps.set(bindings, (cache = {}))
  cache[scope] ??= keymap(bindings, scope)
  return cache[scope](key)
}
// Whether the player chose a toggle for the held input behind this code.
export const latches = (options, code) =>
  Object.entries(toggles).some(
    ([id, key]) => key === code && options['toggle' + id[0].toUpperCase() + id.slice(1)],
  )

// Menu arrows for players without a mouse. Sliders and fields keep their own arrows, and left and
// right mean something only in a switch.
const menuKeys = { ArrowUp: 'MenuUp', ArrowDown: 'MenuDown', ArrowLeft: 'MenuLeft', ArrowRight: 'MenuRight' }
export function menuKey(panel, code) {
  const key = menuKeys[code]
  const at = panel.ownerDocument.activeElement
  if (!key || at?.matches?.('input, select, textarea')) return false
  if ((code === 'ArrowLeft' || code === 'ArrowRight') && !at?.closest?.(SWITCH)) return false
  panelControls(panel, (c) => c === key)
  return true
}

// Settings, saved as glacier.controls.v2 (#189). Version 1 held the touch and display options;
// its record stays for older builds.
export const CONTROLS_V1 = 'glacier.controls.v1'
export const CONTROLS_V2 = 'glacier.controls.v2'
export const gameDefaults = {
  difficulty: 'standard',
  field: 'auto',
  // Quick Run's event format (#193), one of src/formats.js FORMATS.
  format: 'race',
  trickAssist: false,
  // Zero the sight for me (#315): the game clicks the sight for the wind at every grade.
  autoZero: false,
  // Range help (#320): 'steadier' cuts the hold's motion by STEADIER and marks the run assisted.
  rangeHelp: 'standard',
  reduceMotion: false,
  rumble: true,
  palette: 'standard',
  captionSize: 'medium',
  captionBackground: true,
  voice: 'full',
  toggleTuck: false,
  toggleBrake: false,
  toggleBoost: false,
  autoLoad: false,
  // Race cameras (#187): the start sweep, the trick camera and the knockdown glance.
  cinematic: true,
  // Flight Handling (ADR 0049): scales the air and the help under flight rules 2.
  handling: 'standard',
  // How the controls answer under flight rules 2 (#357), and the downward view in a corner.
  cyclic: '1',
  stickCurve: 'soft',
  padLift: 'stick',
  invertPitch: false,
  invertLift: false,
  flightInset: false,
  // The ski minimap (#290): track-up, the whole course north-up, or off.
  minimap: 'track',
  // The flight minimap's orientation (#291): heading-up in flight and north-up parked, or fixed.
  mapUp: 'auto',
  // Units and the map readout's coordinates (#300).
  units: 'metric',
  coordinates: 'latlon',
}
// Handling starts on Assisted on a touch-primary device until the player saves a choice.
export const handlingFor = (touch) => (touch ? 'assisted' : gameDefaults.handling)
const choices = {
  difficulty: ['relaxed', 'standard', 'expert'],
  field: ['auto', '2', '4', '6'],
  format: FORMATS.map((f) => f.id),
  palette: ['standard', 'colour-safe'],
  captionSize: ['small', 'medium', 'large'],
  rangeHelp: ['standard', 'steadier'],
  voice: ['full', 'reduced', 'off'],
  handling: HANDLING,
  cyclic: ['0.6', '0.8', '1', '1.2'],
  stickCurve: ['soft', 'linear'],
  padLift: ['stick', 'triggers'],
  minimap: ['track', 'north', 'off'],
  mapUp: ['auto', 'heading', 'north'],
  units: ['metric', 'us'],
  coordinates: ['latlon', 'utm'],
}

// Reads v2, or migrates v1. `base` holds the device's defaults, which win over gameDefaults, and
// with them decides each option's type. A saved value of that type and choice wins over both.
export function readControls(storage, base) {
  const read = (key) => {
    try {
      return JSON.parse(storage?.getItem(key))
    } catch {
      return null
    }
  }
  const v2 = read(CONTROLS_V2)
  const saved = v2?.version === 2 ? v2 : read(CONTROLS_V1)
  const p = { ...gameDefaults, ...base }
  for (const key of Object.keys(p))
    if (typeof saved?.[key] === typeof p[key] && (!choices[key] || choices[key].includes(saved[key])))
      p[key] = saved[key]
  p.bindings = normalizeBindings(saved?.bindings)
  return p
}

export function writeControls(storage, options) {
  const { tilt, ...kept } = options
  storage.setItem(CONTROLS_V2, JSON.stringify({ version: 2, ...kept }))
}

// The HUD and route preview share the course's existing feature stations.
export function nextFeature(race) {
  const { d, course, stop, line, next } = race
  let station = stop
  let label = next < course.ranges.length ? 'Range' : 'Finish'
  const fork = course.glades[next]
  if (fork?.enter > d && !line) {
    station = fork.enter
    label = fork.side < 0 ? '← Forest fork' : 'Forest fork →'
  }
  for (const item of race.items) {
    if (item.kind !== 'jump' || item.line !== line || item.d <= d || item.d >= station) continue
    station = item.d
    label = item.large ? 'XL jump' : 'Jump'
  }
  return label + ' · ' + Math.max(0, Math.round(station - d)) + ' m'
}

export function position(fraction, extent, width) {
  return clamp(fraction * (extent / 2 - width), 0, Math.max(0, extent / 2 - width))
}
