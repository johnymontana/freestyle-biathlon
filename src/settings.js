import {
  arrows,
  swipes,
  swipe,
  position,
  readPad,
  actions,
  defaultBindings,
  rebindKey,
  rebindPad,
  keyName,
  padNames,
  readControls,
  writeControls,
  handlingFor,
} from './controls.js'
import { moves, stompWindow } from './freestyle.js'
import { BREATH } from './marksmanship.js'
import { GRADES } from './range-grades.js'
import { profiles } from './graphics.js'
import { offlineSetup } from './install.js'
import './touch.css'

const $ = (id) => document.getElementById(id)
// Touch controls and prompts follow the pointer. Width only shapes the layout (#128).
export const mobile = () => matchMedia('(pointer:coarse)').matches
const tablet = () => mobile() && Math.min(innerWidth, innerHeight) >= 680
const defaults = {
  monitor: false,
  swap: false,
  size: 1,
  aim: 'release',
  scope: true,
  assist: true,
  steerX: 0.06,
  steerY: 0.08,
  jumpX: 0.06,
  jumpY: 0.08,
}

export function preferences() {
  let store = null
  try {
    store = localStorage
  } catch {
    /* Private browsing can disable storage. */
  }
  // v2 holds these and the #189 settings; a v1 record is migrated and left in place.
  // One-press tricks are the default on touch (#156); keyboard and pad players hold grabs.
  const touch = mobile()
  const p = readControls(store, {
    ...defaults,
    quality: touch && !tablet() ? 1 : 2,
    adaptive: touch,
    handling: handlingFor(touch),
    trickAssist: touch,
  })
  for (const key of ['jumpX', 'jumpY', 'steerX', 'steerY']) p[key] = Math.max(0, Math.min(1, p[key]))
  if (![0, 1, 2].includes(p.quality)) p.quality = 1
  if (![0.88, 1, 1.16].includes(p.size)) p.size = 1
  if (p.aim !== 'tap') p.aim = 'release'
  return { ...p, tilt: false }
}

export function setup(options, touch, graphics, onQuality, profile, onSetting = () => {}) {
  const dialog = $('setup')
  const preview = $('previewGrips')
  const grips = [$('touch'), preview]
  const tabs = [...dialog.querySelectorAll('[data-page]')]
  function tab(id) {
    for (const b of tabs) {
      const selected = b.dataset.page === id
      b.setAttribute('aria-pressed', String(selected))
      $(b.dataset.page).hidden = !selected
    }
    $('setupPages').scrollTop = 0
  }
  tabs.forEach((b) => (b.onclick = () => tab(b.dataset.page)))
  function show(id) {
    for (const page of ['preferences', 'editor', 'lesson']) $(page).hidden = id !== page
    dialog.classList.toggle('editing', id === 'editor')
  }
  function open() {
    show('preferences')
    tab(mobile() ? 'thumbs' : 'display')
    dialog.showModal()
    $('padStatus').textContent = readPad() ? 'Controller connected' : 'Press a button to connect'
  }
  $('settings').onclick = open
  $('setupClose').onclick = () => dialog.close()
  dialog.oncancel = (e) => {
    if (!$('preferences').hidden) return
    e.preventDefault()
    show('preferences')
  }
  window.addEventListener('gamepadconnected', () => {
    $('padStatus').textContent = readPad() ? 'Controller connected' : 'Standard mapping required'
  })
  window.addEventListener('gamepaddisconnected', () => {
    $('padStatus').textContent = readPad() ? 'Controller connected' : 'Controller disconnected'
  })
  $('expand').hidden = !document.fullscreenEnabled
  $('expand').onclick = () => $('fullscreen').click()
  function fullLabel() {
    $('expand').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'
  }
  document.addEventListener('fullscreenchange', fullLabel)
  fullLabel()
  offlineSetup()
  if (profile) profileSetup(profile)

  function save() {
    try {
      writeControls(localStorage, options)
    } catch {
      /* Session only. */
    }
  }
  for (const [i, p] of profiles.entries()) $('quality').add(new Option(p.name, i))
  // Settings from #189 that apply as they change. The rest are read where they are used.
  const plain = [
    'difficulty',
    'field',
    'format',
    'trickAssist',
    'autoZero',
    'rangeHelp',
    'toggleTuck',
    'toggleBrake',
    'toggleBoost',
    'autoLoad',
    'reduceMotion',
    'cinematic',
    'rumble',
    'palette',
    'captionSize',
    'captionBackground',
    'voice',
    'handling',
    'cyclic',
    'stickCurve',
    'padLift',
    'invertPitch',
    'invertLift',
    'flightInset',
    'minimap',
    'mapUp',
    'units',
    'coordinates',
  ]
  for (const key of plain) {
    const el = $(key)
    el.onchange = () => {
      options[key] = el.type === 'checkbox' ? el.checked : el.value
      onSetting(key, options[key])
      save()
    }
  }
  bindingsSetup(options, () => {
    save()
    onSetting('bindings', options.bindings)
  })
  function apply() {
    for (const key of plain) {
      const el = $(key)
      if (el.type === 'checkbox') el.checked = options[key]
      else el.value = String(options[key])
    }
    for (const key of ['swap', 'size', 'tilt', 'aim', 'scope', 'assist', 'quality', 'adaptive', 'monitor']) {
      const el = $(key === 'scope' ? 'scopeEnabled' : key)
      if (el.type === 'checkbox') el.checked = options[key]
      else el.value = String(options[key])
    }
    $('timer').setAttribute('aria-pressed', String(options.monitor))
    $('scopeEnabled').disabled = options.aim === 'tap'
    $('calibrate').hidden = !options.tilt
    $('hold').classList.toggle('lefty', options.swap)
    // The graded range's touch column follows the jump group (#320).
    $('sightClicks').classList.toggle('lefty', options.swap)
    const p = profiles[options.quality]
    $('budget').textContent =
      (graphics.fpsCap ? graphics.fpsCap + ' FPS target' : 'Display rate') +
      ' · ' +
      p.shadows +
      ' px shadows · ' +
      ['Light', 'Medium', 'Full'][options.quality] +
      ' cloud detail'
    layout()
  }
  for (const key of ['swap', 'size', 'aim', 'scope', 'assist', 'quality', 'adaptive', 'monitor']) {
    const el = $(key === 'scope' ? 'scopeEnabled' : key)
    el.onchange = () => {
      options[key] =
        el.type === 'checkbox' ? el.checked : typeof options[key] === 'number' ? Number(el.value) : el.value
      if (key === 'quality' || key === 'adaptive') {
        graphics.configure(options.quality, options.adaptive)
        onQuality(graphics.detail)
      }
      apply()
      save()
    }
  }
  $('tilt').onchange = async (e) => {
    const enabled = e.target.checked
    options.tilt = await touch.enableTilt(enabled)
    $('tiltInfo').textContent = options.tilt
      ? 'Hold level, then center tilt. The stick always takes priority.'
      : enabled
        ? 'Motion unavailable. Use the stick or allow motion on HTTPS.'
        : ''
    apply()
    if (options.tilt)
      setTimeout(() => {
        if (options.tilt && !touch.reading)
          $('tiltInfo').textContent = 'Waiting for a motion sensor. The stick is still active.'
      }, 1800)
  }
  $('calibrate').onclick = () => {
    touch.calibrate()
    $('tiltInfo').textContent = 'Hold your playing position to set the center.'
  }
  $('moves').innerHTML = swipes
    .map((m, i) => '<span><b>' + arrows[i] + '</b>' + moves[m].name + '</span>')
    .join('')
  for (const child of $('touch').children) {
    const clone = child.cloneNode(true)
    for (const element of clone.querySelectorAll('[id]')) element.removeAttribute('id')
    for (const b of clone.querySelectorAll('button')) b.tabIndex = -1
    preview.append(clone)
  }
  function layout() {
    // The graded range's touch column follows the jump group (#320).
    $('range').style.setProperty('--grip-x', String(options.jumpX))
    $('range').style.setProperty('--grip-y', String(options.jumpY))
    for (const el of grips) {
      el.classList.toggle('swapped', options.swap)
      el.style.setProperty('--scale', options.size)
      if (!el.offsetWidth) continue
      for (const [i, group] of [...el.children].entries()) {
        const key = i ? 'jump' : 'steer',
          left = !!i === options.swap
        const x = position(options[key + 'X'], el.clientWidth, group.offsetWidth)
        const y = options[key + 'Y'] * Math.max(0, el.clientHeight - group.offsetHeight)
        group.style.left = left ? x + 'px' : 'auto'
        group.style.right = left ? 'auto' : x + 'px'
        group.style.bottom = y + 'px'
      }
    }
  }
  const observer = new ResizeObserver(layout)
  for (const el of grips) observer.observe(el)
  window.addEventListener('resize', layout)
  $('adjust').onclick = () => {
    show('editor')
    layout()
  }
  $('resetGrips').onclick = () => {
    for (const key of ['steerX', 'steerY', 'jumpX', 'jumpY']) options[key] = defaults[key]
    layout()
    save()
  }
  $('finishGrips').onclick = () => show('preferences')
  for (const [i, group] of [...preview.children].entries()) {
    const key = i ? 'jump' : 'steer'
    group.onpointerdown = (e) => {
      e.preventDefault()
      group.setPointerCapture(e.pointerId)
      const x = options[key + 'X'],
        y = options[key + 'Y']
      group.onpointermove = (p) => {
        if (!group.hasPointerCapture(p.pointerId)) return
        const step = (delta, extent) => delta / Math.max(1, extent)
        const clamp = (u) => Math.max(0, Math.min(1, u))
        options[key + 'X'] = clamp(
          x +
            (!!i === options.swap ? 1 : -1) *
              step(p.clientX - e.clientX, preview.clientWidth / 2 - group.offsetWidth),
        )
        options[key + 'Y'] = clamp(y - step(p.clientY - e.clientY, preview.clientHeight - group.offsetHeight))
        layout()
      }
    }
    group.onlostpointercapture = () => {
      group.onpointermove = null
      save()
    }
  }
  apply()
  const practice = lesson(show, options)
  $('practice').onclick = practice
  return {
    open,
    practice: () => {
      open()
      practice()
    },
    layout,
  }
}

// The tutorial's breath (#325): the grade 1 window a held breath stays steady, and whether a shot
// lifted after `held` seconds is too early (the hold still easing in), inside the window or late.
const BREATH_WINDOW = GRADES[0].breath
export const breathShot = (held) => (held < BREATH.ease ? 'early' : held <= BREATH_WINDOW ? 'hit' : 'late')

// A short interactive drill with no live race, sound or score side effects.
function lesson(show, options) {
  const drill = $('drill'),
    marker = $('marker'),
    title = $('lessonTitle'),
    tip = $('lessonTip')
  let step, start, time
  const cues = [
    ['01 · Carve', 'Drag the dot sideways to turn. Slide up to tuck or down to brake.'],
    ['02 · Take off', 'Tap Jump. On a ramp, hold it to load a bigger jump.'],
    ['03 · Backflip', 'Swipe up across the snow. Try a diagonal for a different trick.'],
    ['04 · Land', 'Tap Land as the ring turns lime. Missed it? Try the next pass.'],
    [
      '05 · Range',
      'The sight bobs with your breath. Hold the target to hold your breath, then lift inside the ring.',
    ],
    ['Ready to ride', 'Link three different tricks for Rush. Follow the blue arches for bigger air.'],
  ]
  function set(n) {
    step = n
    title.textContent = cues[n][0]
    tip.textContent = cues[n][1]
    marker.textContent = ['‹   ›', 'Jump', '↑', 'Land', '', '✓'][n]
    marker.style.transform = ''
    drill.dataset.step = n
    $('lessonDone').hidden = n !== 5
    document.querySelector('.lessonTrack i').style.width = 20 * Math.min(n + 1, 5) + '%'
    // 05 · Range (#325): the target bobs like a breathing sight until held; a hold steadies it
    // for the grade 1 window, and a lift inside it fires.
    marker.classList.toggle('bob', n === 4)
    if (n === 3) {
      time = performance.now()
      const ring = (now) => {
        if (step !== 3 || $('lesson').hidden || !$('setup').open) return
        const t = (now - time) % 1800
        const wait = 1800 - 1000 * stompWindow
        marker.style.setProperty('--progress', Math.min(1, t / wait) * 360 + 'deg')
        marker.classList.toggle('go', t >= wait)
        requestAnimationFrame(ring)
      }
      requestAnimationFrame(ring)
    } else marker.classList.remove('go')
  }
  drill.onpointerdown = (e) => {
    drill.setPointerCapture(e.pointerId)
    start = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      on: e.target === marker,
      ready: marker.classList.contains('go'),
      t: performance.now(),
    }
    if (step === 4 && start.on) {
      marker.classList.remove('bob')
      const ring = (now) => {
        if (step !== 4 || !start?.on) return marker.style.setProperty('--progress', '0deg')
        const held = (now - start.t) / 1000
        marker.style.setProperty('--progress', Math.min(1, held / BREATH_WINDOW) * 360 + 'deg')
        marker.classList.toggle('strain', held > BREATH_WINDOW)
        requestAnimationFrame(ring)
      }
      requestAnimationFrame(ring)
    }
  }
  drill.onpointermove = (e) => {
    if (start?.id !== e.pointerId) return
    if (step === 0)
      marker.style.transform = 'translateX(' + Math.max(-86, Math.min(86, e.clientX - start.x)) + 'px)'
  }
  drill.onpointerup = (e) => {
    if (start?.id !== e.pointerId) return
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y
    const m = swipe(dx, dy)
    const r = marker.getBoundingClientRect()
    const hit = (x, y) => Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) < r.width / 2
    if (
      (step === 0 && Math.abs(dx) > 30) ||
      (step === 1 && start.on) ||
      (step === 2 && m === 'flip') ||
      (step === 3 && start.on && start.ready) ||
      (step === 4 && start.on && breathShot((performance.now() - start.t) / 1000) === 'hit')
    )
      set(step + 1)
    else if (step === 2 && m) tip.textContent = moves[m].name + '! Now swipe straight up for a backflip.'
    else if (step === 3) tip.textContent = 'Wait for lime, then tap Land. The window lasts 0.4 seconds.'
    else if (step === 4)
      tip.textContent = {
        early: 'Too soon: the sight was still settling. Hold a moment, then lift.',
        late: 'Too long: past the ring the hold shakes. Lift before the ring closes.',
        off: 'Hold the target itself to hold your breath.',
      }[start.on ? breathShot((performance.now() - start.t) / 1000) : 'off']
    start = null
    marker.style.transform = ''
    marker.classList.remove('strain')
    marker.classList.toggle('bob', step === 4)
  }
  $('endPractice').onclick = $('lessonDone').onclick = () => show('preferences')
  return () => {
    show('lesson')
    set(0)
  }
}

// Export and import the player profile as a file (#191). An import reloads so every screen reads it.
function profileSetup(profile) {
  const status = $('profileStatus')
  status.textContent = profile.warning ?? ''
  $('exportProfile').onclick = () => {
    const url = URL.createObjectURL(new Blob([profile.export()], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: 'glacier-rush-profile.json',
    })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    status.textContent = 'Profile exported.'
  }
  $('importProfile').onclick = () => $('profileFile').click()
  $('profileFile').onchange = async (e) => {
    const [file] = e.target.files
    e.target.value = ''
    if (!file) return
    try {
      profile.import(await file.text())
      status.textContent = profile.memoryOnly ? profile.warning : 'Profile imported. Reloading to apply it.'
      // Reload at once so a running tour or race cannot write over the imported records.
      if (!profile.memoryOnly) location.reload()
    } catch (error) {
      status.textContent = error.message
    }
  }
}

// Key and button rebinding (#189). A slot waits for the next key or button; a conflict names the
// action that already uses it and changes nothing.
function bindingsSetup(options, save) {
  const table = $('bindings')
  const status = $('bindStatus')
  const name = (id) => actions.find((a) => a.id === id).label
  let waiting = null
  function render() {
    const { keys, pad } = options.bindings
    table.innerHTML =
      '<thead><tr><th scope="col">Action</th><th scope="col">Key</th><th scope="col">2nd key</th>' +
      '<th scope="col">Pad</th></tr></thead><tbody>' +
      actions
        .map((a) => {
          const slot = (i) => {
            const code = keys[a.id][i]
            const text = code ? keyName(code) : '—'
            const label = a.label + ', ' + (i ? 'second key' : 'key') + ': ' + (code ? keyName(code) : 'none')
            return `<td><button data-id="${a.id}" data-slot="${i}" aria-label="${label}">${text}</button></td>`
          }
          // The range's own actions sit on fixed pad buttons (#320).
          const button =
            a.button == null
              ? `<td>${a.fixed ?? 'Stick'}</td>`
              : `<td><button data-id="${a.id}" data-pad aria-label="${a.label}, controller: ${padNames[pad[a.id]] ?? 'none'}">${padNames[pad[a.id]] ?? '—'}</button></td>`
          return `<tr><th scope="row">${a.label}</th>${slot(0)}${slot(1)}${button}</tr>`
        })
        .join('') +
      '</tbody>'
  }
  function result(outcome, id) {
    if (outcome.bindings) {
      options.bindings = outcome.bindings
      save()
      status.textContent = name(id) + ' updated.'
    } else if (outcome.conflict)
      status.textContent = 'Already used by ' + name(outcome.conflict) + '. Nothing changed.'
    else if (outcome.empty) status.textContent = name(id) + ' needs at least one key.'
    else status.textContent = 'That key is kept for menus.'
    render()
    table.querySelector(`[data-id="${id}"]${outcome.pad ? '[data-pad]' : ''}`)?.focus()
  }
  function stop() {
    waiting?.cancel?.()
    waiting = null
  }
  table.onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    stop()
    const { id } = b.dataset
    if ('pad' in b.dataset) {
      if (!readPad()) {
        status.textContent = 'Connect a controller, then press a button on it.'
        return
      }
      b.textContent = 'Press a button…'
      status.textContent = 'Press a controller button for ' + name(id) + '.'
      let frame,
        armed = false
      const poll = () => {
        const pad = readPad()
        const index = pad?.buttons.findIndex((x) => x.pressed) ?? -1
        if (index < 0) armed = true
        else if (armed) {
          waiting = null
          return result({ ...rebindPad(options.bindings, id, index), pad: true }, id)
        }
        frame = requestAnimationFrame(poll)
      }
      poll()
      waiting = { cancel: () => cancelAnimationFrame(frame) }
      return
    }
    const slot = Number(b.dataset.slot)
    b.textContent = 'Press a key…'
    status.textContent = 'Press a key for ' + name(id) + '. Escape cancels.'
    const listen = (k) => {
      k.preventDefault()
      k.stopPropagation()
      removeEventListener('keydown', listen, true)
      waiting = null
      if (k.code === 'Escape') {
        status.textContent = 'Nothing changed.'
        render()
        table.querySelector(`[data-id="${id}"][data-slot="${slot}"]`)?.focus()
      } else
        result(rebindKey(options.bindings, id, slot, /^(Backspace|Delete)$/.test(k.code) ? null : k.code), id)
    }
    addEventListener('keydown', listen, true)
    waiting = { cancel: () => removeEventListener('keydown', listen, true) }
  }
  $('setup').addEventListener('close', stop)
  $('resetBindings').onclick = () => {
    stop()
    options.bindings = defaultBindings()
    save()
    render()
    status.textContent = 'Keys and buttons reset.'
  }
  render()
}
