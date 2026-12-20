import { stompWindow } from './freestyle.js'
import { shoveKeys } from './race.js'
import { assist, bank, axis, stick, swipe } from './controls.js'

const $ = (id) => document.getElementById(id)
const center = (el) => {
  const b = el.getBoundingClientRect()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }
}

// Each stick owns one pointer. Its capture can outlive a resize or a change of mode.
export function bindStick(pad, move, release, signal) {
  const knob = pad.querySelector('i')
  let origin
  function clear() {
    const id = origin?.id
    origin = null
    if (id != null && pad.hasPointerCapture(id)) pad.releasePointerCapture(id)
    knob.style.transform = ''
    release()
  }
  function update(e) {
    if (origin?.id !== e.pointerId) return
    const x = (e.clientX - origin.x) / (origin.r * 0.77),
      y = (e.clientY - origin.y) / (origin.r * 0.77)
    const scale = (origin.r * 0.61) / Math.max(1, Math.hypot(x, y))
    knob.style.transform = 'translate(' + x * scale + 'px,' + y * scale + 'px)'
    move(x, y)
  }
  function start(e) {
    if (origin) return
    e.preventDefault()
    pad.setPointerCapture(e.pointerId)
    origin = { id: e.pointerId, ...center(pad) }
    update(e)
  }
  function end(e) {
    if (origin?.id === e.pointerId) clear()
  }
  pad.addEventListener('pointerdown', start, { signal })
  pad.addEventListener('pointermove', update, { signal })
  for (const type of ['lostpointercapture', 'pointercancel', 'pointerup'])
    pad.addEventListener(type, end, { signal })
  return clear
}

// At a graded range (#320): the share of a finger's travel the aim moves, and the most a finger
// may travel, in pixels, for a press to count as a tap in tap mode.
export const TOUCH_GAIN = 0.6
const TAP_SLOP = 12
export function createTouch(keys, options, aim, actions) {
  let steering,
    leap,
    shot,
    boost,
    steady,
    tilt = 0,
    neutral,
    angle,
    reading = false
  const stickPad = $('carve'),
    jump = $('leap'),
    lens = $('scope')
  const clearStick = bindStick(
    stickPad,
    (x, y) => {
      const s = stick(x, y)
      steering = s.steer
      stickPad.dataset.speed = s.tuck ? 'tuck' : s.brake ? 'brake' : ''
      for (const [code, on] of [
        ['ArrowUp', s.tuck],
        ['ArrowDown', s.brake],
      ]) {
        if (on) keys.fingers.add(code)
        else keys.fingers.delete(code)
      }
    },
    () => {
      steering = null
      stickPad.removeAttribute('data-speed')
      keys.fingers.delete('ArrowUp')
      keys.fingers.delete('ArrowDown')
    },
  )
  function hold(button, role) {
    button.onpointerdown = (e) => {
      e.preventDefault()
      if (boost != null || steady != null) return
      button.setPointerCapture(e.pointerId)
      if (role === 'boost') boost = e.pointerId
      else steady = e.pointerId
      keys.fingers.add('ShiftLeft')
      button.classList.add('held')
    }
    button.onpointerup =
      button.onlostpointercapture =
      button.onpointercancel =
        (e) => {
          if (boost !== e.pointerId && steady !== e.pointerId) return
          boost = steady = null
          keys.fingers.delete('ShiftLeft')
          button.classList.remove('held')
        }
  }
  hold($('boost'), 'boost')
  hold($('hold'), 'steady')
  // Shoves (#147, rules 2): held like their keys, on the codes race.js's shoveKeys read. clear()
  // lets go of both.
  const shoves = []
  for (const [id, code] of [
    ['shoveLeft', shoveKeys.left],
    ['shoveRight', shoveKeys.right],
  ]) {
    const button = $(id)
    let finger = null
    shoves.push(() => {
      finger = null
      button.classList.remove('held')
    })
    button.onpointerdown = (e) => {
      e.preventDefault()
      if (finger != null || !actions.live()) return
      button.setPointerCapture(e.pointerId)
      finger = e.pointerId
      keys.fingers.add(code)
      button.classList.add('held')
    }
    button.onpointerup =
      button.onlostpointercapture =
      button.onpointercancel =
        (e) => {
          if (finger !== e.pointerId) return
          finger = null
          keys.fingers.delete(code)
          button.classList.remove('held')
        }
  }

  // Swipes can start on Jump itself or on open snow. A finger held
  // through takeoff must never count as a new attempt at landing.
  for (const surface of [jump, $('flick')]) {
    surface.onpointerdown = (e) => {
      if (leap || !actions.live()) return
      e.preventDefault()
      surface.setPointerCapture(e.pointerId)
      const air = actions.air()
      leap = { id: e.pointerId, x: e.clientX, y: e.clientY, air, button: surface === jump }
      // Nothing else can fit once the landing window opens. Accept the
      // press immediately so a long tap doesn't miss the end of the flight.
      if (air && leap.button && air.rot.length && air.duration - air.t <= stompWindow) {
        actions.jump()
        leap.landed = true
      }
      if (!air && leap.button) {
        keys.fingers.add('Space')
        actions.jump()
      }
    }
    surface.onpointerup = (e) => {
      if (leap?.id !== e.pointerId) return
      const { x, y, air, button, landed } = leap
      endLeap(e)
      if (landed || !actions.live()) return
      const trick = swipe(e.clientX - x, e.clientY - y)
      if (trick) actions.trick(trick)
      else if (button && air && air === actions.air()) actions.jump()
    }
    surface.onlostpointercapture = surface.onpointercancel = endLeap
  }
  function endLeap(e) {
    if (leap?.id !== e.pointerId) return
    keys.fingers.delete('Space')
    leap = null
  }
  const area = $('aimArea')
  area.onpointerdown = (e) => {
    if (shot || !actions.live()) return
    e.preventDefault()
    // At a graded range a finger moves the aim by its own travel times TOUCH_GAIN from where the
    // sight is, so it never covers the target (#320). A tap fires in tap mode, a lift in drag mode.
    if (e.pointerType !== 'mouse' && actions.graded?.()) {
      const from = actions.sightAt() ?? { x: aim.x, y: aim.y }
      area.setPointerCapture(e.pointerId)
      shot = { id: e.pointerId, x: e.clientX, y: e.clientY, from, moved: 0, relative: true }
      aim.touch = true
      return
    }
    aim.x = e.clientX
    aim.y = e.clientY
    aim.touch = e.pointerType !== 'mouse'
    if (!aim.touch || options.aim === 'tap') {
      actions.fire()
      return
    }
    area.setPointerCapture(e.pointerId)
    shot = { id: e.pointerId }
  }
  area.onpointermove = (e) => {
    if (shot ? shot.id !== e.pointerId : e.pointerType !== 'mouse') return
    if (shot?.relative) {
      const dx = e.clientX - shot.x,
        dy = e.clientY - shot.y
      shot.moved = Math.max(shot.moved, Math.hypot(dx, dy))
      aim.x = Math.max(0, Math.min(innerWidth, shot.from.x + dx * TOUCH_GAIN))
      aim.y = Math.max(0, Math.min(innerHeight, shot.from.y + dy * TOUCH_GAIN))
      aim.touch = true
      return
    }
    aim.x = e.clientX
    aim.y = e.clientY
    aim.touch = !!shot
  }
  area.onpointerup = (e) => {
    if (shot?.id !== e.pointerId) return
    area.onpointermove(e)
    const tapped = !shot.relative || options.aim !== 'tap' || shot.moved < TAP_SLOP
    cancelShot()
    if (actions.live() && tapped) actions.fire()
  }
  area.onpointercancel = area.onlostpointercapture = (e) => {
    if (shot?.id === e.pointerId) cancelShot()
  }
  function cancelShot() {
    shot = null
    lens.hidden = true
  }
  function scope(p, canvas) {
    if (!shot || !options.scope || !canvas) return
    // Called immediately after rendering, before WebGL releases the buffer.
    const w = canvas.width / innerWidth,
      h = canvas.height / innerHeight
    const size = lens.width
    const ctx = lens.getContext('2d')
    ctx.clearRect(0, 0, size, size)
    ctx.drawImage(canvas, (p.x - 28) * w, (p.y - 28) * h, 56 * w, 56 * h, 0, 0, size, size)
    ctx.lineWidth = 3
    ctx.strokeStyle = '#091d32'
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, 14, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#ddff31'
    ctx.fillRect(size / 2 - 4, size / 2 - 4, 8, 8)
    lens.hidden = false
    // Shift the lens off the timer on short landscape screens.
    const offset =
      innerHeight < 520 && Math.abs(aim.x - innerWidth / 2) < 130 ? (aim.x > innerWidth / 2 ? 130 : -130) : 0
    const x = Math.max(62, Math.min(innerWidth - 62, aim.x + offset))
    const y = aim.y > 160 ? aim.y - 98 : aim.y + 96
    lens.style.transform = 'translate(' + x + 'px,' + y + 'px)'
  }
  function orient(e) {
    if (e.beta == null || e.gamma == null) return
    const rotation = screen.orientation?.angle ?? window.orientation ?? 0
    const v = bank(e.beta, e.gamma, rotation)
    if (neutral == null || angle !== rotation) {
      neutral = v
      angle = rotation
      tilt = 0
    }
    tilt += (axis((v - neutral) / 0.38, 0.09) - tilt) * 0.38
    reading = true
  }
  return {
    scope,
    point(p, world, race) {
      return aim.touch && options.assist ? assist(p, world.discs, race.targets) : p
    },
    get turn() {
      return steering ?? (options.tilt ? tilt : 0)
    },
    get reading() {
      return reading
    },
    calibrate() {
      neutral = undefined
      tilt = 0
    },
    async enableTilt(on) {
      window.removeEventListener('deviceorientation', orient)
      reading = false
      this.calibrate()
      if (!on) return false
      try {
        const api = window.DeviceOrientationEvent
        if (!api || (api.requestPermission && (await api.requestPermission()) !== 'granted')) return false
        window.addEventListener('deviceorientation', orient)
        return true
      } catch {
        return false
      }
    },
    clear() {
      clearStick()
      leap = boost = steady = null
      keys.fingers.clear()
      for (const id of ['boost', 'hold']) $(id).classList.remove('held')
      for (const release of shoves) release()
      cancelShot()
    },
  }
}
