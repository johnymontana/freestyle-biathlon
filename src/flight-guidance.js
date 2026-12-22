import { Vector3 } from 'three'
import { arrow, runNumber } from './carto/draw.js'
import { flightGuide, sites } from './flight-sites.js'
import { distance as ground, height as heightText, rateName, rateNumber, short } from './carto/units.js'
import { compass } from './compass.js'
import { clamp, lines } from './geo.js'
import { landingLimits } from './touchdown.js'
import { devHook, timing } from './flight-timing.js'

const lime = '#ddff31',
  cyan = '#7ceaff',
  amber = '#ffb663',
  navy = '#04182ee6'
// Place marks from the maps' symbol family (#286); lakes and glaciers go by their colour alone.
const marks = { peak: 'peak', pass: 'pass', point: 'place' }
const courses = new Map(lines.map((l) => [l.id, l]))
const drops = sites.filter((p) => p.role === 'drop')

const distance = (m) => (m < 10 ? short(m) : ground(m))

// Shown while engaged, for example "Autopilot → Hidden Lake Overlook · 1:05".
export function autopilotStatus({ site, eta }) {
  const t = Math.round(eta)
  return 'Autopilot → ' + site.name + ' · ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
}

// Why an autopilot press went nowhere, by Autopilot.availability reason, and the slow-flight
// hand-back of flight rules 2.
const refusals = {
  'no-objective': 'Pick a run on the map',
  'at-objective': 'Already here · Pick another run on the map',
  'keep-moving': 'Your aircraft · keep it moving',
  school: 'Fly this one by hand',
}

// Takeoff prompts on the pad, then a timed lesson after a first takeoff from
// base. `time` is null when no lesson runs.
export function flightLesson(contact, time, { touch, sticks, swap }) {
  if (contact.parked)
    return touch
      ? 'Push Lift up or tap Auto'
      : sticks
        ? 'Left stick up · Lift off · X · Autopilot'
        : 'Hold W to lift off · T · Autopilot'
  if (time === null) return
  const left = touch && swap ? 'Right' : 'Left'
  const right = left === 'Left' ? 'Right' : 'Left'
  if (time < 5) return sticks ? left + ' stick sideways · Turn' : 'A / D · Turn the nose'
  if (time < 10) return sticks ? right + ' stick forward · Speed up' : '↑ / ↓ · Speed up or brake'
  if (time < 15) return sticks ? right + ' stick sideways · Bank' : '← / → · Bank'
  if (time < 20) return sticks ? left + ' stick down · Descend' : 'S · Descend'
  if (time < 25) return touch ? 'Tap the map to pick a run' : sticks ? 'View · Map' : 'M · Map'
  if (time < 30 && !touch) return sticks ? 'Y · Change view' : 'C · Change view'
  if (contact.flight.canCruise) return touch ? 'Tap Cruise' : sticks ? 'B · Cruise' : 'Shift · Cruise'
}

function line(c, [x, y], [u, v], color, width = 2) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function gear(c, skids, centre, drift, speed, space) {
  for (const i of [0, 2]) {
    line(c, skids[i], skids[i + 1], navy, 5)
    line(c, skids[i], skids[i + 1], 'white')
  }
  if (speed > 0 && space >= 16) {
    const [x, y] = centre
    const length = Math.min(space - 6, 10 + speed * 5)
    const tip = [x + Math.sin(drift) * length, y - Math.cos(drift) * length]
    line(c, centre, tip, navy, 5)
    line(c, centre, tip, cyan)
    arrow(c, ...tip, drift, cyan, 6)
  }
}

// North/east velocity can point anywhere relative to the nose. The direction
// in the prompt and on both sets of runners is always relative to heading.
function correction(contact, near, drift) {
  const { reading: r, flight, parked, first, progress, stage } = contact
  // Rules 2: a slope or toe-in landing in progress says what it needs (#347, #348).
  if (stage) return stage.cue
  if (parked) return r.site ? 'Parked · ' + (r.zone?.kind === 'toe-in' ? r.zone.cue : r.site.name) : 'Parked'
  if (first) return 'Settling · ' + Math.floor(progress * 100) + '%'
  if (flight.vy > 0 || (!near && r.skidGap > 40)) return
  if (r.unsafe === r.reasons.speed && r.unsafe) {
    const direction =
      Math.abs(Math.sin(drift)) > Math.abs(Math.cos(drift))
        ? Math.sin(drift) > 0
          ? 'right'
          : 'left'
        : Math.cos(drift) > 0
          ? 'forward'
          : 'back'
    return r.unsafe + ' · Drifting ' + direction
  }
  return near ? r.correction || r.zone?.cue : r.unsafe
}

function rate(name, value, limit, over) {
  const max = rateNumber(limit)
  const speed = rateNumber(value)
  return name + '  ' + (over && speed === max ? '>' : '') + speed + ' / ' + max + ' ' + rateName()
}

// View-independent landing instrument, including when the pad is under the
// cockpit. Keep both runners and the nearest ring on the same metre scale.
// Rules 2 sizes the ring by site and marks its zone (#346–#348).
function approach(c, contact, x, y, radius, color, drift) {
  const { reading: r, progress } = contact
  const { heading } = r.pose
  const scale = radius / Math.max(r.ring, r.distance + 2)
  function point(p) {
    const dx = (p.x - r.nearest.x) * scale,
      dz = (p.z - r.nearest.z) * scale
    return [
      x + dx * Math.cos(heading) + dz * Math.sin(heading),
      y + dz * Math.cos(heading) - dx * Math.sin(heading),
    ]
  }
  const ring = scale * r.ring
  // Rules 2 fades the plan in the snow cloud on Expert (#349).
  c.globalAlpha = contact.flight.model?.clarity(contact.flight) ?? 1
  // Rules 2 marks the wind at the ring (#356).
  contact.flight.model?.windMark(c, contact.flight, x, y, Math.min(ring, radius))
  if (!contact.flight.model?.instrument(c, contact, point, scale, x, y, radius, color)) {
    c.beginPath()
    c.arc(x, y, ring, 0, Math.PI * 2)
    c.lineWidth = 2
    c.strokeStyle = color
    c.stroke()
  }
  if (progress && ring > 3) {
    c.beginPath()
    c.arc(x, y, ring - 3, -Math.PI / 2, Math.PI * (2 * progress - 0.5))
    c.strokeStyle = lime
    c.lineWidth = 4
    c.stroke()
  }
  line(c, [x - 4, y], [x + 4, y], color, 1)
  line(c, [x, y - 4], [x, y + 4], color, 1)
  gear(c, r.skids.map(point), point(r.pose), drift, r.speed, radius - r.distance * scale)
  c.globalAlpha = 1
}

function overlay(c, camera, view, contact, guide, display) {
  const { flight, reading: r } = contact
  const { target, completed, impact, park, places, map, pause, bottom, model } = display
  let { names } = display
  const { site, bearing } = guide
  const { clientWidth: w, clientHeight: h } = c.canvas
  const left = map.left,
    right = pause.right,
    top = map.top
  const narrow = right - left < 455 && h > w
  const font = clamp(Math.min(w, h) / 35, 14, 19)
  const row = font + 4
  const side = Math.min((right - left - 8) / 2, 10 * font)
  const turn = bearing - flight.heading,
    drift = flight.track - flight.heading
  const near = r.distance < 160 && flight.height < 160
  const approachColor = r.nearest.id === site?.id ? lime : r.nearest.role === 'pickup' ? cyan : 'white'
  const run = (id) => runNumber(courses.get(id))
  const done = (ids) => ids.some((id) => completed?.has(id))
  // A drawn symbol before a label, and a tick after it for a completed run.
  const draw = display.symbol ?? (() => {})
  function marked(id, label, x, y, width, color, size = font, tick = false) {
    c.font = '700 ' + size + 'px "Barlow Condensed", sans-serif'
    const s = size * 0.95
    const tw = Math.min(c.measureText(label).width, width - 14 - (id ? s + 4 : 0) - (tick ? s : 0))
    const total = tw + (id ? s + 4 : 0) + (tick ? s + 2 : 0)
    let at = x - total / 2
    if (id) {
      draw(c, id, at + s / 2, y, s)
      at += s + 4
    }
    c.textAlign = 'left'
    c.fillStyle = color
    c.fillText(label, at, y, tw)
    c.textAlign = 'center'
    if (tick) draw(c, 'check', at + tw + 2 + s / 2, y, s)
  }
  const occupied = [map, pause]
  // Rules 2 keeps the scene's labels off the cockpit panel (#356).
  if (model && view === 'cockpit') occupied.push(model.panelBox(camera, display.instrument, w, h))
  function panel(x, y, width, height) {
    const box = { left: x - width / 2, right: x + width / 2, top: y, bottom: y + height }
    occupied.push(box)
    c.fillStyle = navy
    c.beginPath()
    c.roundRect(box.left, y, width, height, 7)
    c.fill()
  }
  function text(label, x, y, width, color = 'white', size = font) {
    c.font = '700 ' + size + 'px "Barlow Condensed", sans-serif'
    c.fillStyle = color
    c.fillText(label, x, y, width - 10)
  }
  function project(point) {
    const v = new Vector3().copy(point).project(camera)
    if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) <= 1)
      return [(w * (1 + v.x)) / 2, (h * (1 - v.y)) / 2]
  }
  const free = (x, y, width, height) =>
    x - width / 2 >= left &&
    x + width / 2 <= right &&
    y >= top &&
    y + height <= bottom &&
    !occupied.some(
      (p) =>
        x + width / 2 > p.left - 4 &&
        x - width / 2 < p.right + 4 &&
        y + height > p.top - 4 &&
        y < p.bottom + 4,
    )

  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineCap = 'round'
  let navEnd = pause.left
  const actions = display.actions
  if (actions?.width && actions.top < pause.bottom) {
    occupied.push(actions)
    navEnd = actions.left
  }
  const navWidth = Math.min(16 * font, navEnd - map.right - 12)
  const middle = clamp(w / 2, map.right + navWidth / 2 + 6, navEnd - navWidth / 2 - 6)
  // The cockpit panel of rules 2 has the distance, bearing, nose and track, so the bar only names
  // the target there (#356).
  const nav = model && view === 'cockpit' ? 1 : 3
  if (site) {
    panel(middle, top, navWidth, row * nav + 6)
    marked(
      'pad-target',
      // Rules 2 names the pad too where several runs share it (#353).
      run(target) +
        ' ' +
        courses.get(target).name +
        (model && site.courses.length > 1 ? ' · ' + site.name : ''),
      middle,
      top + row * 0.5 + 3,
      navWidth,
      lime,
      font + 3,
      done([target]),
    )
  }
  if (site && nav > 1) {
    arrow(c, middle - navWidth / 2 + 15, top + row * 1.5 + 3, turn, lime, 9)
    text(
      distance(guide.distance) + '  ·  Bearing ' + compass(bearing, 3),
      middle + 11,
      top + row * 1.5 + 3,
      navWidth - 25,
    )
  }
  if (nav > 1)
    text(
      'Nose ' + compass(flight.heading, 3) + '  ·  Track ' + (r.speed ? compass(flight.track, 3) : '—'),
      middle,
      top + row * 2.5 + 3,
      navWidth,
      cyan,
    )

  const cue = impact || correction(contact, near, drift)
  const cruise = flight.slowing
    ? 'Slowing for approach'
    : flight.cruising
      ? 'Fast cruise'
      : flight.canCruise
        ? 'Fast cruise ready'
        : ''
  // Rules 2 adds its own (#344).
  const warnings = [
    flight.terrainWarning && 'Terrain ahead',
    flight.edgeWarning && 'Map edge',
    ...(model?.warnings(flight) ?? []),
  ].filter(Boolean)
  const status = [...warnings, cruise].filter(Boolean).join(' · ')
  const space = narrow ? right - left : right - left - 2 * side - 12
  let y = top + nav * row + 11
  // `share`, in flight school (#354), draws how far the step has come as an arc, then a tick.
  function banner({ label, color, share }) {
    const mark = share === undefined ? 0 : row + 6
    const width = Math.min(space, Math.max(8 * font, label.length * 0.58 * font + 20) + 2 * mark)
    // Rules 2's longer lines go under the mini-map where they would run behind it (#353).
    if (model && w / 2 - width / 2 < map.right) y = Math.max(y, map.bottom + 6)
    // Under the touch buttons too, now the bar above can be one line.
    if (model && w / 2 + width / 2 > navEnd - 4) y = Math.max(y, pause.bottom + 6)
    panel(w / 2, y, width, row + 5)
    const middle = y + (row + 5) / 2
    text(label.toUpperCase(), w / 2, middle, width - 2 * mark, color, font + 2)
    if (mark) {
      const x = w / 2 - width / 2 + row / 2 + 6
      for (const [end, shade] of [
        [1, 'gray'],
        [share, lime],
      ]) {
        c.beginPath()
        c.arc(x, middle, row / 2 - 3, -Math.PI / 2, Math.PI * (2 * end - 0.5))
        c.strokeStyle = shade
        c.lineWidth = 4
        c.stroke()
      }
      if (share >= 1) draw(c, 'check', x + width - row - 12, middle, font + 4)
    }
    y += row + 9
  }
  // In the order drawn. `kind` lets rules 2 pick the two that matter most (#356).
  const banners = [
    {
      kind: impact ? 'impact' : contact.parked ? 'parked' : 'cue',
      label: cue,
      color: impact || (!contact.parked && r.correction) ? amber : lime,
    },
    { kind: warnings.length ? 'warning' : 'cruise', label: status, color: warnings.length ? amber : cyan },
    { kind: 'autopilot', ...display.autopilot },
  ]
  if (!impact && !warnings.length) {
    // The guide on the radio (#353) takes the lesson's line, but not a landing stage's.
    const { caption, share } = display
    banners.push({ kind: share === undefined ? 'caption' : 'step', label: caption, color: 'white', share })
    if (share !== undefined || ((!cue || contact.parked) && (!caption || contact.stage)))
      banners.push({ kind: 'lesson', label: display.lesson, color: 'white' })
    // A place callout (#297) under every other banner, so it never covers a warning.
    banners.push({ kind: 'callout', label: display.callout, color: 'white' })
  }
  const shown = banners.filter(({ label }) => label)
  for (const item of model?.fewest(shown) ?? shown) banner(item)

  const x = left + side / 2
  const sy = Math.max(map.bottom + 7, narrow ? y : 0)
  if (model) {
    // Rules 2's own column, with the power, the wind and the radar height (#356).
    const box = { x, y: sy, left, side, font, row, bottom, near, narrow }
    model.column({ c, text, panel }, contact, box)
    if (view === 'chase') model.horizon(c, contact, camera, near, project)
    // Close in and low there is no room to spare for place names.
    if (guide.distance < 300 && flight.height < 60) names = false
  } else {
    panel(x, sy, side, row * 4 + 8)
    text('Height  ' + short(flight.height), x, sy + row * 0.5 + 4, side, 'white', font + 2)
    if (r.speed) arrow(c, left + 12, sy + row * 1.5 + 4, drift, cyan, 7)
    text(
      rate('Drift', r.speed, landingLimits.speed, r.reasons.speed),
      x + 8,
      sy + row * 1.5 + 4,
      side - 16,
      near && r.reasons.speed ? amber : cyan,
    )
    text(
      rate('Descent', r.descent, landingLimits.descent, r.reasons.descent),
      x,
      sy + row * 2.5 + 4,
      side,
      near && r.reasons.descent ? amber : 'white',
    )
    text('Altitude  ' + heightText(flight.altitude), x, sy + row * 3.5 + 4, side, cyan)
  }

  if (near) {
    const rx = right - side / 2
    const beyondNav = middle + navWidth / 2 + 6 > right - side
    const ry = narrow ? y : Math.max(pause.bottom + 6, beyondNav ? top + nav * row + 11 : 0)
    const floor = narrow ? Math.min(bottom, h / 2 - 30) : bottom
    const radius = clamp((floor - ry - 4 * row - 12) / 2, 12, font * 2.6)
    panel(rx, ry, side, radius * 2 + row * 4 + 12)
    const pad = r.nearest
    const number = pad.courses.length ? pad.courses.map(run).join('/') + ' · ' : ''
    text(number + pad.name, rx, ry + row / 2 + 2, side, approachColor)
    approach(c, contact, rx, ry + row + radius + 6, radius, approachColor, drift)
    const base = ry + row + radius * 2 + 9
    text('Centre ' + distance(r.distance), rx, base + row * 0.5, side)
    text('Edge ' + short(r.edge), rx, base + row * 1.5, side, r.site ? lime : amber)
    const angle = (a) => Math.round((a * 180) / Math.PI) + '°'
    text(
      'Pitch ' + angle(r.pitch) + '  ·  Bank ' + angle(r.bank),
      rx,
      base + row * 2.5,
      side,
      r.reasons.pitch || r.reasons.bank ? amber : cyan,
    )
  }
  if (model) {
    // The downward view in a corner (#357), under the landing instrument on a phone held upright.
    const under = near ? occupied.at(-1).bottom : 0
    const room = { w, h, bottom, grip: display.grip, under, occupied, ratio: display.inset }
    flight.inset = near && view !== 'downward' && display.inset ? model.insetBox(room) : null
    if (flight.inset) {
      const { left: x, top: y, size } = flight.inset
      model.frameInset(c, flight.inset)
      occupied.push({ left: x, right: x + size, top: y, bottom: y + size })
    }
  }
  if (view === 'downward') {
    const skids = r.skids.map(project)
    if (skids.every(Boolean)) {
      const size = Math.min(44, bottom - h / 2 - 4, h / 2 - y)
      if (size > 12) {
        occupied.push({ left: w / 2 - size, top: h / 2 - size, right: w / 2 + size, bottom: h / 2 + size })
        gear(c, skids, [w / 2, h / 2], drift, r.speed, size)
      }
    }
  }

  // Keep a single anchor at the shared pad. Labels can move above or below
  // the anchor, but never into a warning, another label or a pilot's hands.
  function tag(place, label, color, id = null, tick = false) {
    const point = park.anchor(place)
    if (!point) return
    const screen = project(point)
    if (!screen) return
    const [a, b] = screen
    if (!free(a, b - 4, 8, 8) || !park.visible(camera.position, point)) return
    if (place.type === 'peak') label += ' · ' + heightText(place.elev ?? point.y)
    c.font = '700 ' + font + 'px "Barlow Condensed", sans-serif'
    const extra = (id ? font + 4 : 0) + (tick ? font + 2 : 0)
    const width = Math.min(right - left, c.measureText(label).width + 18 + extra)
    const tx = clamp(a, left + width / 2, right - width / 2)
    const height = row + 4
    for (const ty of [b - height - 16, b + 16]) {
      if (!free(tx, ty, width, height)) continue
      line(c, screen, [tx, ty + height / 2], navy, 4)
      line(c, screen, [tx, ty + height / 2], color, 1)
      panel(tx, ty, width, height)
      marked(id, label, tx, ty + height / 2, width, color, font, tick)
      occupied.push({ left: a - 4, right: a + 4, top: b - 4, bottom: b + 4 })
      return true
    }
  }

  function marker(p) {
    const active = site === p
    const number = p.courses.map(run).join(' / ')
    const label = number + (names ? '  ' + p.name : '')
    const id = active ? 'pad-target' : 'pad-drop'
    return tag({ type: 'drop', xy: [p.x, p.z] }, label, active ? lime : 'white', id, done(p.courses))
  }
  if (site && !marker(site) && guide.distance > landingLimits.radius) {
    // Outside the frustum, behind a ridge or hidden by instruments. An aft
    // bearing keeps pointing aft even when the projected point is mirrored.
    const sign = Math.sin(turn) < 0 ? -1 : 1
    const edge = sign < 0 ? left + 14 : right - 14
    const ey = clamp(h / 2 - Math.cos(turn) * h * 0.24, top + 14, bottom - 14)
    for (const at of [ey, bottom - 14]) {
      if (!free(edge, at - 14, 28, 28)) continue
      panel(edge, at - 14, 28, 28)
      arrow(c, edge, at, turn, lime, 11)
      break
    }
  }
  for (const p of drops) if (p !== site) marker(p)
  if (!names) return
  let count = 0
  // Places come from the gazetteer, peaks first, then lakes, passes and glaciers (#294).
  // Creeks are named in the scout alone.
  for (const place of places) {
    if (place.type === 'creek') continue
    const [x, z] = place.xy
    if (Math.hypot(x - flight.x, z - flight.z) > 16500) continue
    const peak = place.type === 'peak'
    if (tag(place, place.name, peak ? 'white' : cyan, marks[place.type]) && ++count === (narrow ? 2 : 4))
      break
  }
}

// A pad can sit well to the side of the ski gate. Look past the cabin to
// the actual line and project its first section on the visible snow.
function previewDrop(c, camera, park, flight, course) {
  const { clientWidth: w, clientHeight: h } = c.canvas
  const { x, y, z } = flight
  const start = course.at(60)
  const yaw = Math.atan2(start.x - x, z - start.z)
  camera.position.set(x - 22 * Math.sin(yaw), y + 32, z + 22 * Math.cos(yaw))
  const slope = Math.atan2(y + 32 - start.y, 22 + Math.hypot(start.x - x, start.z - z))
  camera.rotation.set(-0.47 - slope / 2, -yaw, 0, 'YXZ')
  // Centre the shot in the visible area beside or above the menu.
  const side = w > h ? Math.min(w * 0.23, 228) : 0
  // From above the shelf a longer near plane keeps the paint clear of the snow.
  camera.near = 5
  if (!side) camera.fov = 88
  camera.setViewOffset(w, h, -side, side ? 0 : h * 0.25, w, h)
  camera.updateMatrixWorld()
  c.beginPath()
  let first
  for (let d = 0; d <= 360; d += 4) {
    const { x, z } = course.at(d)
    const v = new Vector3(x, park.height(x, z), z).project(camera)
    if (v.z > 1) break
    const a = ((1 + v.x) * w) / 2,
      b = ((1 - v.y) * h) / 2
    if (!first && a > side * 2 + 24 && a < w - 20 && b > 20 && b < (side ? h : h / 2) - 20) first = [a, b]
    c.lineTo(a, b)
  }
  for (const [color, width] of [
    [navy, 6],
    [lime, 3],
  ]) {
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  if (first) {
    const [a, b] = first
    c.beginPath()
    c.arc(a, b, 15, 0, 2 * Math.PI)
    c.fillStyle = navy
    c.fill()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = lime
    c.font = '700 18px "Barlow Condensed", sans-serif'
    c.fillText(runNumber(course), a, b)
  }
}

// Mount beside the pilot controls in a full-viewport flight layer.
export function flightGuidance(host, atlas, park) {
  atlas.flight?.prepare?.()
  const canvas = document.createElement('canvas')
  canvas.className = 'flightOverlay'
  const c = canvas.getContext('2d')
  function button(className, label) {
    const el = document.createElement('button')
    el.className = className
    el.setAttribute('aria-label', label)
    return el
  }
  const map = button('flightMap', 'Open flight map')
  // A square terrain awareness display (#291), sized to its button.
  const mini = document.createElement('canvas')
  mini.width = mini.height = 360
  map.append(mini)
  const pause = button('flightPause', 'Pause flight')
  host.append(canvas, map, pause)
  let impact,
    refusal,
    refusing = 0,
    remaining = 0,
    refresh = 0,
    previous
  return {
    map,
    pause,
    names: document.getElementById('mapNames'),
    draw(
      camera,
      views,
      contact,
      {
        target,
        completed,
        names = true,
        event,
        dt = 1 / 60,
        lesson,
        caption,
        share,
        drop,
        autopilot,
        notice,
        mapUp = 'auto',
        inset = 0,
      },
    ) {
      devHook('frame', { camera, views, contact, target, atlas })
      const flight = contact.flight
      const guide = flightGuide(flight, target)
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      const grips = host.querySelector('.flightGrips')?.getBoundingClientRect()
      const bottom = grips?.height ? grips.top - 8 : h - 8
      const path = autopilot?.isActive ? autopilot.route.points : null
      // The cockpit panel's moving map (#293), drawn by the atlas when the panel asks.
      const cockpitMap = (panelCanvas, elapsed) => {
        const t0 = performance.now()
        atlas.cockpitMap(panelCanvas, flight, target, completed, path, {
          dt: elapsed,
          parked: contact.parked,
        })
        timing('cockpitMap', performance.now() - t0)
      }
      const panel = views.frame(camera, flight, guide.bearing, grips?.height && w <= h ? bottom / h : 1, {
        map: atlas.cockpitMap ? cockpitMap : null,
        distance: guide.site ? guide.distance : null,
        contact,
      })
      if (!w || !h) return panel
      const scale = Math.min(2, window.devicePixelRatio || 1)
      if (canvas.width !== Math.round(w * scale)) canvas.width = Math.round(w * scale)
      if (canvas.height !== Math.round(h * scale)) canvas.height = Math.round(h * scale)
      c.setTransform(scale, 0, 0, scale, 0, 0)
      c.clearRect(0, 0, w, h)
      if (drop) {
        previewDrop(c, camera, park, flight, drop)
        return panel
      }
      // Rules 2 words its own banners for hard landings and strikes (#351).
      if (event?.banner || event?.type === 'impact') {
        impact = event.banner ?? 'Impact · ' + event.reason
        remaining = 3
      }
      remaining -= dt
      if (remaining <= 0) impact = null
      // An autopilot press with nowhere to go says why for a few seconds.
      if (notice) {
        refusal = refusals[notice]
        refusing = 3
      }
      refusing -= dt
      if (refusing <= 0) refusal = null
      const active = autopilot?.isActive
      // Place callouts (#297): quiet near a landing site, while slowing, parked or warned.
      const r = contact.reading
      const quiet =
        contact.parked ||
        flight.slowing ||
        !!impact ||
        (r.distance < 400 && flight.height < 300) ||
        !!(flight.terrainWarning || flight.edgeWarning || flight.settling || flight.overTorque)
      const callout = atlas.placeCallout?.(flight.x, flight.z, dt, { quiet, names })
      refresh -= dt
      if (refresh <= 0 || target !== previous) {
        const width = mini.clientWidth || 180
        // The phone set at 76 px draws at its own size; larger maps keep 180 CSS units.
        const side = Math.round((width < 120 ? width : 180) * Math.min(2, window.devicePixelRatio || 1))
        if (mini.width !== side) mini.width = mini.height = side
        const t0 = performance.now()
        atlas.followFlight(mini, flight, target, completed, path, {
          up: mapUp,
          parked: contact.parked,
          width,
          dt: Math.max(0.1, -refresh + 0.1),
        })
        timing('mini', performance.now() - t0)
        refresh = 0.1
        previous = target
      }
      // On a phone the map gives way to the landing instrument (#356).
      if (flight.model && map.style)
        map.style.opacity =
          Math.min(w, h) < 500 && r.distance < 160 && flight.height < 160 && !contact.parked ? 0.45 : ''
      overlay(c, camera, views.view, contact, guide, {
        model: flight.model,
        instrument: views.instrument,
        inset,
        grip: grips?.height ?? 0,
        target,
        completed,
        names,
        impact,
        lesson,
        caption,
        share,
        callout,
        autopilot: active
          ? { label: autopilotStatus(autopilot), color: lime }
          : { label: refusal, color: amber },
        park,
        places: atlas.places,
        symbol: atlas.flight?.symbol,
        map: map.getBoundingClientRect(),
        pause: pause.getBoundingClientRect(),
        actions: host.querySelector('.flightGrips > div')?.getBoundingClientRect(),
        bottom,
      })
      return panel
    },
    dispose() {
      canvas.remove()
      map.remove()
      pause.remove()
    },
  }
}
