import { Playback } from './replay.js'
import { clamp } from './terrain.js'
import { allMoves as moves } from './economy.js'
import { time } from './race.js'
import { directed, tapeCues } from './replay/director.js'
import { gradedTape } from './replay/rivals.js'
import { RangeOverlay } from './replay-range.js'
import './replay.css'

const $ = (id) => document.getElementById(id)
const set = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text
}
const cameras = [
  { name: 'Side', angle: 1.41, pitch: 0.18, distance: 4.45 },
  { name: 'Chase', angle: -0.27, pitch: 0.19, distance: 5.8 },
  { name: 'Front', angle: 2.9, pitch: 0.21, distance: 4.95 },
  { name: 'Aerial', angle: 0.32, pitch: 0.92, distance: 10.5 },
  { name: 'Orbit', angle: 1.58, pitch: 0.24, distance: 5.2 },
  // At the graded range: the rider on the mat from the side, the targets inset (#327). Elsewhere
  // it is a lower side view.
  { name: 'Shooter', angle: 2.05, pitch: 0.46, distance: 4.3 },
]
const SHOOTER = cameras.length - 1
const angleButtons = cameras.map(({ name }, i) => {
  const button = document.createElement('button')
  button.textContent = name
  button.title = name + ' (' + (i + 1) + ') · Drag to orbit'
  $('replayAngles').append(button)
  $('replayCamera').add(new Option(name, i))
  return button
})

function caption(r) {
  // The graded range names the stage, its hits and the held breath or the wind from the tape (#327).
  if (r.impacts && r.rangePose) {
    const { stage } = r.rangePose
    const parts = [r.impacts.filter(Boolean).length + '/5 hits']
    if (r.scope?.held) parts.push(r.scope.strain ? 'Strained' : 'Breath held')
    else if (r.scope?.wind) parts.push('Wind ' + Math.round(100 * Math.abs(r.scope.wind)) + '%')
    return [stage, parts.join('  /  ')]
  }
  if (r.impacts) return ['Target range', r.hits + ' / 10 hits']
  let label = 'Downhill'
  let detail = ''
  if (r.air) {
    const trick = r.air.rot.at(-1)
    label = trick && trick.end >= r.air.t ? moves[trick.type].name : 'In flight'
    detail = r.lift.toFixed(1) + ' m air'
  } else if (r.impact) {
    label = r.impact.stomp ? 'Perfect landing' : 'Landing'
  } else if (r.ramp) label = 'Takeoff'
  else {
    const turn = r.weight.value
    const carving = Math.abs(turn) > 0.38
    if (carving) label = turn > 0 ? 'Right carve' : 'Left carve'
    else if (r.braking > 0.5) label = 'Braking'
    else if (r.tuck > 0.6) label = 'Tuck'
    if (r.contact?.moguls > 0.5) {
      if (carving) detail = 'Moguls'
      else label = 'Moguls'
    } else if (r.line) detail = r.line.name
  }
  return [label, Math.round((r.air?.forward ?? r.speed) * 3.6) + ' km/h' + (detail ? '  /  ' + detail : '')]
}

// The rider picker (#187): Auto cuts to riders on heat events, You follows the player, and each
// rival can be followed. Only a tape with rivals shows it.
function riderPicker(tape) {
  const select = $('replayRider')
  select.replaceChildren(new Option('Auto', 'auto'), new Option('You', ''))
  tape.rivals.forEach(({ id }) => select.add(new Option(tape.names[tape.riders.indexOf(id)] ?? id, id)))
  select.parentElement.hidden = false
  return select
}

export class ReplayView extends Playback {
  constructor(tape, finished, exit) {
    super(tape, finished)
    // The Shooter camera and the recorded sight need the graded range.
    this.graded = gradedTape(tape)
    this.cameras = this.graded ? cameras.length : SHOOTER
    angleButtons[SHOOTER].hidden = !this.graded
    const option = $('replayCamera').options[SHOOTER]
    option.hidden = option.disabled = !this.graded
    $('replay').classList.toggle('graded', this.graded)
    this.range = this.graded ? new RangeOverlay($('replay')) : null
    this.cues = tape.rivals.length ? tapeCues(tape) : []
    this.picker = tape.rivals.length ? riderPicker(tape) : null
    if (this.picker)
      this.picker.onchange = (e) => {
        this.cut = true
        this.frozen = false
        e.target.blur()
      }
    $('replay').hidden = false
    $('replayExit').firstElementChild.textContent = finished ? 'Results' : 'Back to run'
    $('replayExit').onclick = exit
    set('replayCourse', tape.course.name)
    set('replayEnd', time(this.duration))
    this.list(false)
    this.buildList()
    this.choose(0)
    this.resize()
    angleButtons.forEach((button, i) => (button.onclick = () => this.choose(i)))
    $('replayCamera').onchange = (e) => {
      this.choose(+e.target.value)
      e.target.blur()
    }
    $('skipRange').onclick = () => {
      this.loop = null
      this.seek(this.nextLeg.at)
      this.playing = true
    }
    $('replaySeek').max = this.duration
    $('replaySeek').oninput = (e) => {
      this.playing = false
      this.seek(e.target.valueAsNumber)
    }
    $('replayStart').onclick = () => {
      this.loop = null
      this.seek(0)
      this.playing = true
    }
    $('replayPlay').onclick = () => this.toggle()
    $('replayBack').onclick = () => this.step(-1)
    $('replayNext').onclick = () => this.step(1)
    $('replayLoop').onclick = () => this.toggleLoop()
    $('replayMoments').onclick = () => this.list($('replayList').hidden)
    $('hideMoments').onclick = () => this.list(false)
    $('replayRate').value = this.rate
    $('replayRate').onchange = (e) => {
      this.rate = +e.target.value
      e.target.blur()
    }
    const orbit = $('replayOrbit')
    orbit.onpointerdown = (e) => {
      this.list(false)
      if (this.state?.impacts && !this.shooter) return
      orbit.setPointerCapture(e.pointerId)
      this.drag = { x: e.clientX, y: e.clientY }
    }
    orbit.onpointermove = (e) => {
      if (!orbit.hasPointerCapture(e.pointerId)) return
      const dx = e.clientX - this.drag.x,
        dy = e.clientY - this.drag.y
      this.frozen = false
      this.azimuth -= dx * 0.008
      this.pitch = clamp(this.pitch + dy * 0.006, -0.22, 1.31)
      this.drag = { x: e.clientX, y: e.clientY }
    }
    orbit.onwheel = (e) => {
      e.preventDefault()
      this.frozen = false
      this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.001), 0.54, 1.65)
    }
    $('replayPlay').focus({ preventScroll: true })
  }
  // Starts on the automatic cuts, or on the player when cinematic cameras are off.
  autoCuts(on) {
    if (this.picker) this.picker.value = on ? 'auto' : ''
  }
  // The rival id the camera follows at the playhead, or null for the player. The player's own
  // camera holds while the player is at a range or the rival is out of reach.
  get following() {
    const choice = this.picker?.value
    const r = this.state
    if (!choice || !r) return null
    // The Shooter camera may stand by a chosen rival's mat while the player shoots too.
    if ((r.phase === 'range' || r.phase === 'leaving') && !(this.shooter && choice !== 'auto')) return null
    const id = choice === 'auto' ? directed(this.cues, this.position, this.pair) : choice
    const s = id && r.rivals?.[this.tape.rivals.findIndex((t) => t.id === id)]
    return s && !s.far ? id : null
  }
  // Whether the camera is the Shooter: at a graded range it shows the rider in place of the targets.
  get shooter() {
    return this.graded && this.camera === SHOOTER
  }
  cycle() {
    this.choose((this.camera + 1) % this.cameras)
  }
  close() {
    this.range?.remove()
    $('riderPick').hidden = true
    $('replay').hidden = true
    $('momentRows').replaceChildren()
    this.tape = this.state = null
  }
  resize() {
    this.frozen = false
    const footer =
      innerWidth <= 660 && innerHeight > 540 ? document.querySelector('.replayCaption') : $('replayDock')
    this.bottom = innerHeight - footer.getBoundingClientRect().top + 8
    this.top = Math.min(84, innerHeight * 0.12)
  }
  choose(i) {
    this.frozen = false
    this.camera = i
    const preset = cameras[i]
    this.azimuth = preset.angle
    this.pitch = preset.pitch
    this.distance = preset.distance
    this.zoom = 1
    angleButtons.forEach((button, j) => button.setAttribute('aria-pressed', i === j))
    $('replayCamera').value = i
  }
  // The automatic director keeps the player and the selected rival in frame together
  // throughout a pass or fall. The rider picker can still override that shot.
  highlight(moment) {
    super.highlight(moment)
    if (this.pair) this.choose(0)
  }
  get angle() {
    return this.azimuth + (this.camera === 4 ? this.position * 0.91 : 0)
  }
  list(open) {
    $('replayList').hidden = !open
    $('replayMoments').setAttribute('aria-expanded', open)
    if (open) this.filter(this.kind)
  }
  filter(kind) {
    this.kind = kind
    for (const button of $('momentKinds').children)
      button.setAttribute('aria-pressed', button.dataset.type === kind)
    const rows = $('momentRows')
    let active
    this.tape.moments.forEach((m, i) => {
      const row = rows.children[i]
      row.hidden = kind !== 'all' && kind !== m.type
      if (!row.hidden && m.at <= this.position) active = row
    })
    rows.scrollTop = active ? active.offsetTop - rows.offsetTop - 44 : 0
  }
  buildList() {
    const rows = $('momentRows'),
      cues = $('replayCues')
    rows.replaceChildren()
    cues.replaceChildren()
    this.kind = 'all'
    const kinds = $('momentKinds')
    kinds.replaceChildren()
    const labels = {
      all: 'All',
      carve: 'Turns',
      moguls: 'Moguls',
      trick: 'Tricks',
      landing: 'Landings',
      pass: 'Passes',
      fall: 'Falls',
      knockdown: 'Knockdowns',
    }
    for (const [kind, label] of Object.entries(labels)) {
      if (kind !== 'all' && !this.tape.moments.some((m) => m.type === kind)) continue
      const button = document.createElement('button')
      button.textContent = label
      button.dataset.type = kind
      button.onclick = () => this.filter(kind)
      kinds.append(button)
    }
    kinds.hidden = kinds.children.length < 2
    for (const moment of this.tape.moments) {
      const { at, title, type } = moment
      const row = document.createElement('button')
      // Titles name riders, and a tape read from a file carries its own: never parse them as HTML.
      const label = document.createElement('span')
      label.textContent = title
      const clock = document.createElement('time')
      clock.textContent = time(at)
      row.append(document.createElement('i'), label, clock)
      row.dataset.kind = type
      row.title = 'Loop ' + title
      row.onclick = () => {
        this.highlight(moment)
        this.list(false)
        $('replayPlay').focus({ preventScroll: true })
      }
      rows.append(row)
      const cue = document.createElement('i')
      cue.style.left = (100 * at) / this.duration + '%'
      cue.dataset.kind = type
      cues.append(cue)
    }
  }
  key(e) {
    if (e.altKey || e.metaKey || e.ctrlKey || e.code === 'Tab' || e.code === 'Enter') return
    if (
      e.target.tagName === 'SELECT' &&
      ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.code)
    )
      return
    e.preventDefault()
    const dir = e.code === 'ArrowLeft' || e.code === 'ArrowDown' ? -1 : 1
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      if (e.shiftKey) this.seek(this.position + dir)
      else this.step(dir)
    } else if (e.repeat) return
    else if (e.code === 'Escape' && !$('replayList').hidden) this.list(false)
    else if (e.code === 'Escape' || e.code === 'KeyI') $('replayExit').click()
    else if (e.code === 'Space') this.toggle()
    else if (e.code === 'KeyL') this.toggleLoop()
    else if (e.code === 'KeyH') $('replayMoments').click()
    else if (e.code === 'Home') $('replayStart').click()
    else if (e.code === 'End') {
      this.playing = false
      this.seek(this.duration)
    } else if (e.code === 'KeyC') this.cycle()
    else if (e.code === 'KeyV' && this.picker) {
      const p = this.picker
      p.selectedIndex = (p.selectedIndex + 1) % p.length
      p.onchange({ target: p })
    } else if (/^Digit[1-6]$/.test(e.code)) {
      const camera = +e.code.slice(-1) - 1
      if (camera < this.cameras) this.choose(camera)
    } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      const rate = $('replayRate')
      rate.selectedIndex = clamp(rate.selectedIndex + dir, 0, rate.length - 1)
      this.rate = +rate.value
    }
  }
  draw(dt, world, sound) {
    // Leave the WebGL canvas untouched on a held frame until the
    // playhead, viewport, or camera actually changes.
    if (!this.playing && this.frozen && !this.cut && this.shownLoop === this.loop) return
    this.state = this.advance(dt)
    this.frozen = !this.playing
    this.shownLoop = this.loop
    const r = this.state
    // A followed rival's caption: its name and speed, and whether it is in the air or down, or its
    // hits while it shoots.
    const followedState =
      this.following && r.rivals?.[this.tape.rivals.findIndex((t) => t.id === this.following)]
    const [label, stats] = followedState
      ? [
          this.tape.names[this.tape.riders.indexOf(this.following)] ?? this.following,
          followedState.phase === 'range' && followedState.rangePose
            ? followedState.targets.filter(Boolean).length + '/5 hits'
            : Math.round(followedState.speed * 3.6) +
              ' km/h' +
              (followedState.down ? '  /  Down' : followedState.air ? '  /  In flight' : ''),
        ]
      : caption(r)
    set('replayMove', label)
    set('replayStats', stats)
    this.nextLeg = r.impacts && this.tape.moments.find((m) => m.type === 'start' && m.at > this.position)
    $('skipRange').hidden = !this.nextLeg
    set('replayTime', time(this.position))
    const seek = $('replaySeek')
    seek.value = this.position
    seek.style.setProperty('--played', (100 * this.position) / this.duration + '%')
    const play = $('replayPlay')
    play.setAttribute('aria-label', this.playing ? 'Pause replay' : 'Play replay')
    play.children[0].toggleAttribute('hidden', this.playing)
    play.children[1].toggleAttribute('hidden', !this.playing)
    $('replayLoop').setAttribute('aria-pressed', !!this.loop)
    const span = $('replayWindow')
    span.hidden = !this.loop
    if (this.loop) {
      span.style.left = (100 * this.loop.start) / this.duration + '%'
      span.style.width = (100 * (this.loop.end - this.loop.start)) / this.duration + '%'
    }
    // The old range has one view. At the graded range the Shooter shows the rider and any other
    // angle the targets.
    const fixed = !!r.impacts && !this.graded
    for (const b of angleButtons) b.disabled = fixed
    $('replayCamera').disabled = fixed
    // A change of rider is a cut: the world drops its smoothing, as on a seek.
    const following = this.following
    if (following !== this.followed) this.cut = true
    this.followed = following
    world.render(this.position, this)
    if (this.range) {
      const k = following ? this.tape.rivals.findIndex((track) => track.id === following) : -1
      const header = document.querySelector('.replayHeader').getBoundingClientRect()
      this.range.draw(
        {
          tape: this.tape,
          t: this.position,
          state: r,
          rider: k < 0 ? r : r.rivals[k],
          track: k < 0 ? null : this.tape.rivals[k],
          inset: this.shooter,
          edge: header.left,
          top: (innerWidth > 760 ? header : $('replayMini').getBoundingClientRect()).bottom + 14,
        },
        world,
      )
    }
    this.cut = false
    sound.mix(this.playing && !r.impacts ? 'replay' : 'pause', r, world.conditions.gusts)
  }
}
