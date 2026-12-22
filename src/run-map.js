// The run map (#299): the player's track drawn on the course map on the results screen, with a
// speed key, the rivals' lines on request and "Save map image"; and the same map as a replay
// panel that follows the playhead, where a tap on the track seeks there. Built from the tape's
// frames by src/replay/track.js; seeking goes through Playback.seek, so race state, scoring and
// wildlife are never touched. Loaded with the maps (src/atlas.js), off the entry chunk.
import { compose, presets } from './carto/compose.js'
import { along } from './carto/draw.js'
import { nearestPoint, trackView } from './carto/layers/track.js'
import { runTrack as style } from './carto/style.js'
import { perSpeed, speedName } from './carto/units.js'
import { buildTrack, ghostStretches, rivalLines, speedSteps } from './replay/track.js'

// The short credit line the course map carries (index.html), for the saved image.
export const CREDIT =
  'USGS 3DEP · NPS · ESA WorldCover 2021 · USGS glacier margins 2015 · Fictional races · For gameplay only'

const canvasOf = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

// The key's five steps as text: "< 30", "30–45", … "≥ 75" km/h or mph.
export function stepLabels(limits) {
  return ['< ' + limits[0], ...limits.slice(1).map((l, i) => limits[i] + '–' + l), '≥ ' + limits.at(-1)]
}

export class RunMap {
  // atlas: the Atlas (relief, park). tape: the run's replay tape. ghost: the stored best ghost
  // (ADR 0042) or null. colours: the rivals' crew colours in tape order.
  constructor(atlas, tape, { ghost = null, colours = [] } = {}) {
    this.atlas = atlas
    this.tape = tape
    this.course = tape.course
    this.track = buildTrack(tape)
    this.stretches = ghostStretches(this.track, ghost)
    this.colours = colours
    this.showRivals = false
    this.bases = new Map()
    this.shown = new Map()
  }
  // Speed steps in the player's units, round in them (#300).
  get limits() {
    if (this.units !== speedName()) {
      this.units = speedName()
      this.steps = speedSteps(this.track.points, perSpeed())
      this.bases.clear()
    }
    return this.steps
  }
  // Width over height for a map of the course, between 4:5 and 16:9.
  get aspect() {
    const xs = this.course.pts.map((p) => p.x),
      zs = this.course.pts.map((p) => p.z)
    const w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...zs) - Math.min(...zs)
    return Math.min(16 / 9, Math.max(0.8, (w + 400) / (h + 400)))
  }
  get rivals() {
    if (!this.showRivals || !this.tape.rivals.length) return []
    this.rivalPoints ??= rivalLines(this.tape)
    return this.rivalPoints.map((r, i) => ({ ...r, colour: this.colours[i] ?? style.raceLine }))
  }
  // The map without a playhead, at w by h CSS pixels and `ratio`, drawn once per size.
  base(w, h, ratio) {
    const key = w + 'x' + h + '@' + ratio + (this.showRivals ? 'r' : '')
    if (this.bases.has(key)) return this.bases.get(key)
    const canvas = canvasOf(Math.round(w * ratio), Math.round(h * ratio))
    const view = trackView(this.course, w, h, canvas.width, canvas.height)
    // A small map (the replay panel) keeps the course band's relief and contours, as the
    // results map has, rather than the valley band's.
    if (view.band === 'valley') view.band = 'course'
    const t0 = performance.now()
    compose(
      canvas.getContext('2d'),
      view,
      {
        relief: this.atlas.relief,
        repaint: () => this.repaint(),
        park: this.atlas.park,
        line: this.course,
        run: {
          track: this.track,
          limits: this.limits,
          per: perSpeed(),
          stretches: this.stretches,
          rivals: this.rivals,
        },
      },
      presets.runMap,
    )
    this.drawTime = performance.now() - t0
    const out = { canvas, view }
    this.bases.set(key, out)
    return out
  }
  // Relief tiles arrive after the first draw: draw the shown maps again, once a frame at most.
  // Busier maps (the minimap in replay) can keep the painter on their own tiles, so the map
  // also asks again every half second for its first ten seconds on screen.
  repaint(fresh = false) {
    this.bases.clear()
    if (fresh || this.retries == null) this.retries = 20
    clearTimeout(this.retry)
    if (this.retries-- > 0) this.retry = setTimeout(() => this.repaint(), 500)
    if (this.pending) return
    this.pending = requestAnimationFrame(() => {
      this.pending = 0
      for (const [canvas, playhead] of this.shown) if (canvas.isConnected) this.draw(canvas, playhead)
    })
  }
  // Draws the map on `canvas` at its CSS size, with the playhead at { x, z } when given.
  draw(canvas, playhead = null) {
    if (!this.shown.has(canvas)) setTimeout(() => this.repaint(true))
    this.shown.set(canvas, playhead)
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return null
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const { canvas: base, view } = this.base(w, h, ratio)
    if (canvas.width !== base.width) canvas.width = base.width
    if (canvas.height !== base.height) canvas.height = base.height
    const c = canvas.getContext('2d')
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(base, 0, 0)
    if (playhead) {
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      const [u, v] = view.xy(playhead.x, playhead.z)
      c.beginPath()
      c.arc(u, v, style.playhead.radius, 0, 2 * Math.PI)
      c.fillStyle = style.playhead.fill
      c.fill()
      c.strokeStyle = style.playhead.edge
      c.lineWidth = 2
      c.stroke()
    }
    canvas.view = view
    return view
  }
  // The track point under a pointer event on `canvas`, or null.
  hit(canvas, e) {
    const view = canvas.view
    if (!view) return null
    const r = canvas.getBoundingClientRect()
    return nearestPoint(this.track, view, e.clientX - r.left, e.clientY - r.top)
  }
  keyHtml() {
    const steps =
      '<span class="steps">' +
      stepLabels(this.limits)
        .map((label, i) => '<span><i style="background:' + style.speed[i] + '"></i>' + label + '</span>')
        .join('') +
      '</span>'
    const shades = this.stretches.length
      ? '<span><i style="background:' +
        style.gain +
        '"></i>Gained</span><span><i style="background:' +
        style.loss +
        '"></i>Lost on best</span>'
      : ''
    return '<b>' + speedName() + '</b>' + steps + shades
  }
  // The results screen's map: canvas, speed key, rivals toggle and "Save map image".
  mount(el, { title, time }) {
    el.innerHTML =
      '<canvas role="img" aria-label="Map of your run: your line coloured by speed"></canvas>' +
      '<div class="runKey">' +
      this.keyHtml() +
      '<span class="spacer"></span>' +
      (this.tape.rivals.length
        ? '<button class="secondary" data-act="rivals" aria-pressed="false">Rivals</button>'
        : '') +
      '<button class="secondary" data-act="save">Save map image</button></div>'
    const canvas = el.querySelector('canvas')
    canvas.style.aspectRatio = String(this.aspect)
    this.draw(canvas)
    el.querySelector('[data-act="rivals"]')?.addEventListener('click', (e) => {
      this.showRivals = !this.showRivals
      e.currentTarget.setAttribute('aria-pressed', String(this.showRivals))
      this.draw(canvas)
    })
    el.querySelector('[data-act="save"]').addEventListener('click', () => this.save(title, time))
  }
  // A PNG of the map with the course name, the time, the date and the credit line.
  async save(title, time) {
    const W = 1200,
      H = 800,
      top = 72,
      foot = 40
    const out = canvasOf(W, top + H + foot)
    const c = out.getContext('2d')
    c.fillStyle = style.casing
    c.fillRect(0, 0, out.width, out.height)
    // Relief tiles at this size may still be painting: draw again until they settle.
    let base
    for (let i = 0; i < 6; i++) {
      this.bases.clear()
      base = this.base(W, H, 1).canvas
      await new Promise((resolve) => setTimeout(resolve, 300))
    }
    c.drawImage(base, 0, top)
    c.fillStyle = style.raceLine
    c.textBaseline = 'middle'
    c.font = '700 34px "Barlow Condensed", Barlow, sans-serif'
    c.fillText(title, 24, top / 2)
    const date = new Date().toISOString().slice(0, 10)
    c.textAlign = 'right'
    c.font = '600 24px "Barlow Condensed", Barlow, sans-serif'
    c.fillText(time + '  ·  ' + date, W - 24, top / 2)
    c.textAlign = 'left'
    c.font = '500 15px Barlow, sans-serif'
    c.fillText(CREDIT, 24, top + H + foot / 2)
    // The speed key, right-aligned in the footer.
    c.textAlign = 'right'
    let x = W - 24
    stepLabels(this.limits)
      .map((label, i) => [label, style.speed[i]])
      .reverse()
      .forEach(([label, colour]) => {
        c.fillStyle = style.raceLine
        c.fillText(label, x, top + H + foot / 2)
        x -= c.measureText(label).width + 6
        c.fillStyle = colour
        c.fillRect(x - 16, top + H + foot / 2 - 4, 16, 8)
        x -= 28
      })
    c.fillStyle = style.raceLine
    c.fillText(speedName(), x, top + H + foot / 2)
    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'))
    if (!blob) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'glacier-rush-' + this.course.id + '-' + date + '.png'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    return out
  }
}

// The replay panel: the run map at the upper left with the playhead, a tap seeks there, and a
// tool button shows or hides it. replay: the ReplayView (a Playback).
export function replayTrack(runMap, replay) {
  const host = document.getElementById('replay')
  let canvas = document.getElementById('replayTrack')
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.id = 'replayTrack'
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', 'Map of your run. Tap the line to jump there.')
    host.append(canvas)
  }
  let toggle = document.getElementById('replayTrackToggle')
  if (!toggle) {
    toggle = document.createElement('button')
    toggle.id = 'replayTrackToggle'
    toggle.title = 'Run map'
    toggle.setAttribute('aria-label', 'Run map')
    toggle.innerHTML = '<span>Map</span>'
    document.getElementById('replayMoments').before(toggle)
  }
  // Shown at first where it leaves room for the scene.
  let shown = innerWidth > 660
  const show = (on) => {
    shown = on
    canvas.hidden = !on
    toggle.setAttribute('aria-pressed', String(on))
    last = null
  }
  let last = null
  toggle.onclick = () => show(!shown)
  canvas.onpointerdown = (e) => {
    const p = runMap.hit(canvas, e)
    if (!p) return
    e.preventDefault()
    replay.playing = false
    replay.loop = null
    replay.seek(p.t)
  }
  show(shown)
  return {
    // state: the tape's state at the playhead.
    draw(state) {
      if (!shown || !state) return
      const lateral = (state.x ?? 0) + (state.line?.offset?.(state.d) ?? 0)
      const key = Math.round(state.d * 2) + ':' + Math.round(lateral * 2) + ':' + canvas.clientWidth
      if (key === last) return
      last = key
      runMap.draw(canvas, along(runMap.course, state.d, lateral))
    },
    close() {
      canvas.remove()
      toggle.remove()
    },
  }
}
