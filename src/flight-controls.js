import { axis, readPad } from './controls.js'
import { bindStick } from './touch.js'

// Action, standard gamepad button, then keyboard codes.
const bindings = [
  ['cruise', 1, 'ShiftLeft', 'ShiftRight'],
  ['autopilot', 2, 'KeyT'],
  ['camera', 3, 'KeyC'],
  ['map', 8, 'KeyM'],
  ['names', 12, 'KeyN'],
  ['pause', 9, 'KeyP', 'Escape'],
]

export function createFlightControls() {
  const keys = new Set()
  const pending = new Set()
  const fingers = [0, 0, 0, 0]
  const raw = [0, 0, 0, 0] // the same before their curve, for `shaping`
  // Rules 2's response under the Flight settings (#357), or null for the one below.
  let shaping = null
  const blockedAxes = new Set()
  const blockedButtons = new Set()
  let padIndex, unmount, auto
  let sticks = []

  function keydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code.startsWith('Arrow')) e.preventDefault()
    if (e.repeat || keys.has(e.code)) return
    for (const [name, , ...codes] of bindings)
      if (codes.includes(e.code) && !codes.some((code) => keys.has(code))) pending.add(name)
    keys.add(e.code)
  }
  function keyup(e) {
    keys.delete(e.code)
  }

  // Poll through this after handing off to skis too. A held View, Y or A
  // must return to neutral before it can open replay, trick or jump.
  function filterPad(pad = readPad()) {
    if (!pad || pad.index !== padIndex) {
      padIndex = pad?.index
      blockedAxes.clear()
      blockedButtons.clear()
    }
    if (!blockedAxes.size && !blockedButtons.size) return pad
    const axes = [...pad.axes]
    const buttons = [...pad.buttons]
    for (const i of blockedAxes) {
      if (!axis(axes[i], 0.16)) blockedAxes.delete(i)
      axes[i] = 0
    }
    for (const i of blockedButtons) {
      if (!buttons[i]?.pressed) blockedButtons.delete(i)
      buttons[i] = null
    }
    return { axes, buttons }
  }

  // Poll once per browser frame. Consume commands once, then reuse the axes
  // for all motion steps. Positive means forward, right, right and up.
  function frame(rawPad = readPad(), dt = 0) {
    const pad = filterPad(rawPad)
    for (const [name, button] of bindings) {
      if (pad?.buttons[button]?.pressed) {
        pending.add(name)
        blockedButtons.add(button)
      }
    }
    const commands = [...pending]
    pending.clear()
    if (shaping)
      return { ...shaping.shape({ down: (code) => keys.has(code), pad, fingers: raw, dt }), commands }
    function channel(positive, negative, i, sign) {
      const digital = Number(keys.has(positive)) - Number(keys.has(negative))
      const analog = fingers[i] || axis(pad?.axes[i] || 0, 0.16)
      return digital || analog * sign || 0
    }
    return {
      pitch: channel('ArrowUp', 'ArrowDown', 3, -1),
      bank: channel('ArrowRight', 'ArrowLeft', 2, 1),
      yaw: channel('KeyD', 'KeyA', 0, 1),
      lift: channel('KeyW', 'KeyS', 1, -1),
      commands,
    }
  }

  function clearSticks() {
    for (const clear of sticks) clear()
  }
  function reset(pad = readPad()) {
    keys.clear()
    pending.clear()
    clearSticks()
    shaping?.clear()
    padIndex = pad?.index
    blockedAxes.clear()
    blockedButtons.clear()
    pad?.axes.forEach((x, i) => {
      if (axis(x, 0.16)) blockedAxes.add(i)
    })
    pad?.buttons.forEach((button, i) => {
      if (button?.pressed) blockedButtons.add(i)
    })
  }

  function mount(host, options, { map, names, pause }) {
    dispose()
    const events = new AbortController()
    const { signal } = events
    const row = document.createElement('div')
    row.className = 'grips flightGrips'
    row.classList.toggle('swapped', options.swap)
    row.style.setProperty('--scale', options.size)
    row.innerHTML = `
      <button class="stick" aria-label="Lift and yaw">
        <span>Lift</span><b>‹</b><i>Yaw</i><b>›</b><span>Lower</span>
      </button>
      <div><button>Cruise</button><button>Auto</button><button>Camera</button></div>
      <button class="stick" aria-label="Pitch and bank">
        <span>Forward</span><b>‹</b><i>Bank</i><b>›</b><span>Back</span>
      </button>`
    host.append(row)
    const [left, cruise, autopilot, camera, right] = row.querySelectorAll('button')
    auto = autopilot
    function stick(pad, i) {
      function move(x, y) {
        fingers[i] = axis(x)
        fingers[i + 1] = axis(y)
        raw[i] = x
        raw[i + 1] = y
      }
      return bindStick(pad, move, () => move(0, 0), signal)
    }
    sticks = [stick(left, 0), stick(right, 2)]
    for (const [name, button] of Object.entries({ cruise, autopilot, camera, map, names, pause }))
      button.addEventListener('click', () => pending.add(name), { signal })
    window.addEventListener('resize', clearSticks, { signal })
    window.addEventListener('orientationchange', clearSticks, { signal })
    window.addEventListener('blur', () => reset(), { signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) reset()
      },
      { signal },
    )
    unmount = () => {
      events.abort()
      row.remove()
      sticks = []
      auto = null
    }
  }
  // Auto stays tappable while unavailable, so the HUD can say why.
  function autopilotReady(ok) {
    auto?.setAttribute('aria-disabled', !ok)
  }
  function dispose(pad = readPad()) {
    reset(pad)
    unmount?.()
    unmount = null
  }
  const shape = (by) => (shaping = by ?? null)
  return { keydown, keyup, frame, filterPad, reset, mount, dispose, autopilotReady, shape }
}
