import { moves } from './freestyle.js'

const clamp = (x, a, b) => Math.max(a, Math.min(x, b))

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
export function padState(pad, range, menu = false) {
  const held = new Set()
  const down = (i) => !!pad.buttons[i]?.pressed
  const add = (index, key) => {
    if (down(index)) held.add(key)
  }
  add(9, 'KeyP')
  add(8, 'KeyI')
  add(0, 'Space')
  if (menu) {
    if (down(12) || pad.axes[1] < -0.65) held.add('MenuUp')
    if (down(13) || pad.axes[1] > 0.65) held.add('MenuDown')
  } else if (range) {
    add(7, 'Space')
    add(6, 'ShiftLeft')
  } else {
    add(1, 'ShiftLeft')
    add(6, 'ArrowDown')
    add(7, 'ArrowUp')
    // West and north buttons, bumpers, then the D-pad clockwise.
    ;[2, 3, 5, 4, 12, 15, 13, 14].forEach((button, i) => add(button, moves[padTricks[i]].key))
  }
  return {
    held,
    steer: axis(pad.axes[0] || 0, 0.16),
    x: axis(pad.axes[2] || 0, 0.16),
    y: axis(pad.axes[3] || 0, 0.16),
  }
}

export function panelControls(panel, pressed) {
  const step = Number(pressed('MenuDown')) - Number(pressed('MenuUp'))
  if (!step && !pressed('Space')) return
  const buttons = [...panel.querySelectorAll(':scope > button:not(:disabled)')]
  if (!buttons.length) return
  let current = buttons.indexOf(panel.ownerDocument.activeElement)
  if (current < 0) current = Math.max(0, buttons.indexOf(panel.querySelector('.primary')))
  const button = buttons[(current + step + buttons.length) % buttons.length]
  if (step) button.focus()
  if (pressed('Space')) button.click()
}

export function readPad() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected && p.mapping === 'standard')
  } catch {
    return null
  }
}

// Distinct owners keep a lost touch from releasing a physical key.
export class Controls {
  keyboard = new Set()
  fingers = new Set()
  buttons = new Set()
  has(key) {
    return this.keyboard.has(key) || this.fingers.has(key) || this.buttons.has(key)
  }
  clear() {
    this.keyboard.clear()
    this.fingers.clear()
    this.buttons.clear()
  }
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
