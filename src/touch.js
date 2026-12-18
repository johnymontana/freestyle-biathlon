import { landingWindow } from './freestyle.js'
import { assist, bank, axis, stick, swipe } from './controls.js'

const $ = (id) => document.getElementById(id)
const center = (el) => {
  const b = el.getBoundingClientRect()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }
}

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
  const knob = $('stickKnob'),
    stickPad = $('carve'),
    jump = $('leap'),
    lens = $('scope')
  const clearStick = () => {
    steering = null
    knob.style.transform = ''
    stickPad.removeAttribute('data-speed')
    keys.fingers.delete('ArrowUp')
    keys.fingers.delete('ArrowDown')
  }
  function moveStick(e) {
    if (steering?.id !== e.pointerId) return
    const x = (e.clientX - steering.x) / (steering.r * 0.77),
      y = (e.clientY - steering.y) / (steering.r * 0.77)
    const s = stick(x, y)
    steering.value = s.steer
    const scale = (steering.r * 0.61) / Math.max(1, Math.hypot(x, y))
    knob.style.transform = 'translate(' + x * scale + 'px,' + y * scale + 'px)'
    stickPad.dataset.speed = s.tuck ? 'tuck' : s.brake ? 'brake' : ''
    for (const [code, on] of [
      ['ArrowUp', s.tuck],
      ['ArrowDown', s.brake],
    ]) {
      if (on) keys.fingers.add(code)
      else keys.fingers.delete(code)
    }
  }
  stickPad.onpointerdown = (e) => {
    if (steering) return
    e.preventDefault()
    stickPad.setPointerCapture(e.pointerId)
    steering = { id: e.pointerId, ...center(stickPad) }
    moveStick(e)
  }
  stickPad.onpointermove = moveStick
  stickPad.onlostpointercapture =
    stickPad.onpointercancel =
    stickPad.onpointerup =
      (e) => {
        if (steering?.id === e.pointerId) clearStick()
      }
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
      if (air && leap.button && air.rot.length && air.duration - air.t <= landingWindow) {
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
    aim.x = e.clientX
    aim.y = e.clientY
    aim.touch = !!shot
  }
  area.onpointerup = (e) => {
    if (shot?.id !== e.pointerId) return
    area.onpointermove(e)
    cancelShot()
    if (actions.live()) actions.fire()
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
      return steering?.value ?? (options.tilt ? tilt : 0)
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
      cancelShot()
    },
  }
}
