import { ReplayTape } from './replay.js'
import { ReplayView } from './replay-ui.js'
import { bindings, moves, landingWindow } from './freestyle.js'
import './style.css'
import { Graphics } from './graphics.js'
import { createMonitor } from './performance.js'
import { Controls, padState, readPad, nextFeature } from './controls.js'
import { createTouch } from './touch.js'
import { preferences, setup, mobile } from './settings.js'
import './performance.css'
import { relief } from './relief.js'
import { unpack } from './terrain.js'
import heightUrl from './assets/geo/glacier.bin?url'
import trailsUrl from './assets/geo/trails.json?url'
import {
  createIcons,
  Settings2,
  Crosshair,
  ChevronsRight,
  Gamepad2,
  Route,
  TrendingDown,
  ChevronRight,
  ChevronLeft,
  Trees,
  ZoomIn,
  ZoomOut,
  CloudSun,
  Wind,
  CloudSnow,
  CloudFog,
  Sun,
  FastForward,
  SkipForward,
  SlidersHorizontal,
  Play,
  Volume2,
  VolumeX,
  Maximize,
  Pause,
  Navigation2,
  Plus,
  Minus,
  LocateFixed,
  Footprints,
  X,
  Zap,
  MountainSnow,
  Target,
  PawPrint,
  Rotate3d,
  History,
  ListVideo,
  StepBack,
  StepForward,
  Repeat,
  SkipBack,
  Video,
  ChevronDown,
} from 'lucide'
import { Atlas } from './atlas.js'
import { Race, time } from './race.js'
import { Sound, tracks } from './audio.js'
import { forecasts } from './weather.js'
import { nextCourse, personalBest } from './course-identity.js'
import { clamp, makeCourse, lines } from './geo.js'

const icons = {
  Settings2,
  Crosshair,
  ChevronsRight,
  Gamepad2,
  Route,
  TrendingDown,
  ChevronRight,
  ChevronLeft,
  Trees,
  ZoomIn,
  ZoomOut,
  CloudSun,
  Wind,
  CloudSnow,
  CloudFog,
  Sun,
  FastForward,
  SkipForward,
  SlidersHorizontal,
  Play,
  Volume2,
  VolumeX,
  Maximize,
  Pause,
  Navigation2,
  Plus,
  Minus,
  LocateFixed,
  Footprints,
  X,
  Zap,
  MountainSnow,
  Target,
  PawPrint,
  Rotate3d,
  History,
  ListVideo,
  StepBack,
  StepForward,
  Repeat,
  SkipBack,
  Video,
  ChevronDown,
}
const refreshIcons = () => createIcons({ icons })
const $ = (id) => document.getElementById(id)
const show = (id, v = true) => ($(id).hidden = !v)
const set = (id, str) => {
  if ($(id).textContent !== str) $(id).textContent = str
}
const hideMenu = () => show('overlay', false)
refreshIcons()
const sound = new Sound(),
  keys = new Controls()
let tape, replay
let world,
  race,
  atlas,
  paused = false,
  guideIndex = null,
  animalView = null,
  weatherView = null,
  loading = false,
  frame = 0,
  clock = 0,
  noticeUntil = 0
const options = preferences()
const graphics = new Graphics(options.quality, options.adaptive)
const monitorRoot = $('performance')
const monitor = createMonitor(monitorRoot)
// Reserve the overlay's footprint for summit labels without reading layout on every frame.
function reserveMonitorSpace() {
  if (world) world.skyline.exclusion = monitorRoot.hidden ? null : monitorRoot.getBoundingClientRect()
}
new ResizeObserver(reserveMonitorSpace).observe(monitorRoot)
window.addEventListener('resize', reserveMonitorSpace)
$('timer').onclick = () => $('monitor').click()
const aim = { x: 0, y: 0, touch: false }
const touch = createTouch(keys, options, aim, {
  live: () => race && !paused && !loading,
  air: () => race?.air,
  jump: () => race.jump(),
  trick: (type) => race.trick(type),
  fire,
})
const settings = setup(options, touch, graphics, (detail) => world?.setQuality(detail))
function resetInput() {
  keys.clear()
  touch.clear()
}

const worldModule = import('./world.js')
const ready = Promise.all([
  fetch(heightUrl).then((r) =>
    new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
  ),
  fetch(trailsUrl).then((r) => r.json()),
])
  .then(([terrain, trails]) => {
    const grid = unpack(terrain)
    atlas = new Atlas(
      lines.map(({ id }) => makeCourse(grid, id)),
      trails,
      relief(grid),
      graphics,
    )
  })
  .catch((e) => {
    console.error(e)
    errorMenu('The local terrain files could not load. Reload to retry.')
  })
function texture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 384
  const ctx = c.getContext('2d')
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 6600; i++) {
    ctx.globalAlpha = 0.15 + Math.random() * 0.75
    ctx.fillRect(
      Math.random() * 512,
      Math.random() * 384,
      Math.random() ** 6 * 2.6 + 0.6,
      Math.random() * 1.75,
    )
  }
  document.documentElement.style.setProperty('--grit', 'url(' + c.toDataURL() + ')')
}
texture()
const flakes = Array.from({ length: 115 }, () => [Math.random(), Math.random(), Math.random()])
function flurry() {
  const canvas = $('snow'),
    ctx = canvas.getContext('2d')
  if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
    canvas.width = innerWidth
    canvas.height = innerHeight
  }
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  ctx.fillStyle = 'white'
  for (const [x, y, f] of flakes) {
    ctx.globalAlpha = 0.17 + f * 0.54
    ctx.beginPath()
    ctx.arc(
      (x * innerWidth + clock * 21 * (1 + f)) % innerWidth,
      (y * innerHeight + clock * 26 * (0.5 + f)) % innerHeight,
      0.45 + f * f * 1.75,
      0,
      Math.PI * 2,
    )
    ctx.fill()
  }
}
function musicUI() {
  const active = !sound.muted && sound.playing && sound.levels.music > 0
  const [on, off] = $('sound').children
  on.style.display = sound.muted ? 'none' : 'block'
  off.removeAttribute('hidden')
  off.style.display = sound.muted ? 'block' : 'none'
  $('sound').setAttribute('aria-label', sound.muted ? 'Enable sound' : 'Mute sound')
  set('playing', active ? 'Now playing' : 'Soundtrack')
  set('track', sound.name)
  $('playSong').classList.toggle('active', active)
  document.querySelectorAll('[data-track]').forEach((button, index) => {
    const playing = index === sound.index && sound.playing && !sound.muted
    button.setAttribute('aria-pressed', playing)
    button.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + tracks[index].title)
  })
  if ($('mixMute')) {
    $('mixMute').setAttribute('aria-label', sound.muted ? 'Enable sound' : 'Mute sound')
    $('mixMute').setAttribute('aria-pressed', sound.muted)
  }
}
sound.onChange = musicUI
$('sound').onclick = () => {
  sound.mute()
  if (!sound.muted && !sound.playing) sound.play()
}
$('playSong').onclick = () => {
  if (sound.muted) {
    sound.mute()
    sound.play()
  } else sound.play(!sound.playing)
}
$('skip').onclick = () => {
  if (sound.muted) sound.mute()
  sound.skip()
}
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      if (mobile())
        try {
          await screen.orientation?.lock?.('landscape')
        } catch {
          /* Rotation stays manual. */
        }
    }
  } catch {
    show('fullscreen', false)
    show('expand', false)
  }
}
if (!document.fullscreenEnabled) show('fullscreen', false)
musicUI()

function panel(kicker, title, content, actions, close) {
  const el = $('panel')
  el.innerHTML = '<small class="eyebrow">' + kicker + '</small><h2>' + title + '</h2>' + content
  if (close) {
    const exit = document.createElement('button')
    exit.className = 'round close'
    exit.setAttribute('aria-label', 'Close')
    exit.innerHTML = '<i data-lucide="x"></i>'
    exit.onclick = close
    el.append(exit)
  }
  actions.forEach(([name, fn], i) => {
    const b = document.createElement('button')
    b.className = i ? 'secondary' : 'primary'
    b.innerHTML = '<span>' + name + (i ? '' : ' <i data-lucide="chevrons-right"></i>') + '</span>'
    b.onclick = fn
    el.append(b)
  })
  refreshIcons()
  show('overlay')
  el.scrollTop = 0
  el.querySelector('.primary')?.focus({ preventScroll: true })
}
function openMixer() {
  sound.init()
  sound.mix('mixer')
  const close = () => {
    if (paused) pause()
    else {
      sound.mix('menu')
      hideMenu()
      $('mixer').focus({ preventScroll: true })
    }
  }
  const sliders = { music: 'Music', effects: 'Ski & effects', voice: 'Announcer' }
  const controls = Object.entries(sliders)
    .map(
      ([key, name]) =>
        `<div class="channel">
      <label for="vol-${key}">${name}</label>
      <input type="range" min="0" max="100" id="vol-${key}" value="${sound.levels[key]}">
      <output id="read-${key}" for="vol-${key}">${sound.levels[key]}%</output>
      <button class="round" data-test="${key}" aria-label="Preview ${name}" title="Preview ${name}"><i data-lucide="play"></i></button>
    </div>`,
    )
    .join('')
  const songs = tracks
    .map(
      ({ title, style, bpm }, index) =>
        `<button data-track="${index}">
      <i data-lucide="play"></i><i data-lucide="pause"></i>
      <strong>${title}</strong><span>${style}</span><small>${bpm} BPM</small>
    </button>`,
    )
    .join('')
  panel(
    'Glacier Radio',
    'Sound mix',
    `<button id="mixMute" class="round"><i data-lucide="volume-2"></i><i data-lucide="volume-x"></i></button>
     ${controls}<div class="playlist">${songs}</div>`,
    [['Done', close]],
    close,
  )
  $('mixMute').onclick = () => sound.mute()
  for (const key in sliders) {
    $('vol-' + key).oninput = (e) => {
      const value = e.target.valueAsNumber
      sound.level(key, value)
      set('read-' + key, value + '%')
      musicUI()
    }
  }
  for (const button of document.querySelectorAll('[data-track],[data-test]')) {
    button.onclick = async () => {
      const wasMuted = sound.muted
      if (wasMuted) sound.mute()
      const { track, test } = button.dataset
      if (track !== undefined || test === 'music') {
        const index = Number(track ?? sound.index)
        sound.play(wasMuted || index !== sound.index || !sound.playing, index)
        return
      }
      await sound.ready
      if (sound.mode !== 'mixer' || sound.muted) return
      if (test === 'voice') {
        sound.stopVoice()
        sound.speak('check')
      } else {
        sound.sample('cut', 0.56, { pan: -0.4 })
        sound.sample('spin', 0.47, { pan: 0.38, delay: 0.12 })
        sound.sample('land', 0.71, { delay: 0.74 })
      }
    }
  }
  musicUI()
}
$('mixer').onclick = openMixer

function errorMenu(msg) {
  panel('Glacier Rush', 'Unable to start', '<p>' + msg + '</p>', [['Reload', () => location.reload()]])
}
$('how').onclick = () => {
  const touch = mobile()
  const tips = [
    [
      'mountain-snow',
      'Carve through gates',
      touch
        ? 'Slide the stick sideways to carve, up to tuck or down to brake. Hold the bolt to boost. Blue forest arches lead to crystals.'
        : 'Steer with ← → or A / D. ↑ tucks, ↓ brakes and Shift boosts. Choose blue forest arches for crystals and bigger jumps.',
    ],
    [
      'rotate-3d',
      'Land tricks',
      touch
        ? 'Hold Jump on ramps. Swipe up to flip, left to spin or diagonally for a cork or rodeo. Tap Land in green for 1.5× points. Chain three different tricks for Rush.'
        : 'Hold Space on a ramp for extra height. Chain Q, E, R, F, Z, X, C or V in flight. Three different tricks trigger Rush. Tap Space again in the green zone for 1.5× points.',
    ],
    [
      'trees',
      'Read the snow',
      'On runs 08–13, turn early on blue ice and keep speed through powder. Steer around the hollows at tree trunks. Pause and choose Weather for the mountain panorama.',
    ],
    [
      'history',
      'Instant replay',
      (touch ? 'Tap the replay arrow' : 'Press I') +
        ' to rewind. Pick a highlight to loop a turn, trick or landing. Choose a camera or drag to orbit.',
    ],
    [
      'paw-print',
      'Give wildlife room',
      'Watch for crossings and steer clear for 250 points. The skier yields if an animal blocks the line.',
    ],
    [
      'target',
      'Clear two ranges',
      (touch
        ? (options.aim === 'tap' ? 'Tap a target.' : 'Drag to aim and lift to shoot.') +
          ' Hold Steady to settle your aim.'
        : 'Aim and click, or use arrows and Space. Hold Shift to steady your aim.') +
        ' Hit five targets in 16 seconds with eight shots. Bullseyes earn 200 extra points.',
    ],
  ]
  panel(
    'Freestyle biathlon',
    'How to play',
    (touch ? '<button id="quickPractice" class="secondary">Practice moves</button>' : '') +
      tips
        .map(
          ([i, title, p]) =>
            '<div class="tip"><i data-lucide="' + i + '"></i><div><b>' + title + '</b>' + p + '</div></div>',
        )
        .join(''),
    [
      ['Start run', start],

      ['Game settings', settings.open],
    ],
    hideMenu,
  )
  if (touch) $('quickPractice').onclick = settings.practice
}
$('course').onclick = async () => {
  await ready
  atlas?.open()
}
function notify(msg, fx) {
  if (fx) sound.fx(fx, race)
  if (!msg) return
  set('event', msg)
  noticeUntil = clock + 1.1
  $('event').classList.toggle('bad', fx === 'miss')
}
async function start() {
  if (loading) return
  loading = true
  resetInput()
  sound.mix('menu')
  sound.play()
  panel('Glacier National Park', 'Loading terrain', '', [])
  try {
    await ready
    if (!atlas) return
    const { World } = await worldModule
    await document.fonts.ready
    graphics.configure(options.quality, options.adaptive)
    if (!world) world = new World($('view'), atlas.places, graphics.detail)
    else world.setQuality(graphics.detail)
    race = new Race(atlas.selected, notify)
    tape = new ReplayTape(race)
    show('watchReplay', false)
    show('view')
    await world.load(race)
    sound.begin()
    set('routeName', race.course.name)
    document
      .querySelectorAll('#progress b')
      .forEach((b, i) => (b.style.left = (100 * race.course.ranges[i]) / race.course.length + '%'))
    set('best', 'Best ' + personalBest(race.course).toLocaleString('en-US'))
    set('event', '')
    set('notice', '')
    set('count', '3')
    paused = false
    show('titleScene', false)
    show('hud')
    show('pause')
    settings.layout()
    touch.calibrate()
    hideMenu()
    show('fullscreen', !mobile() && document.fullscreenEnabled)
    aim.x = innerWidth / 2
    aim.y = innerHeight / 2
    frame = 0
    hudDelta = 0
    last = performance.now()
  } catch (e) {
    console.error(e)
    race = null
    errorMenu(
      'Glacier Rush needs WebGL 2 and the bundled terrain and art. Check hardware acceleration and reload.',
    )
  } finally {
    loading = false
  }
}
$('start').onclick = start
function menu() {
  paused = false
  race = tape = null
  show('watchReplay', false)
  resetInput()
  world?.dispose()
  sound.mix('menu')
  show('view', false)
  show('hud', false)
  show('pause', false)
  show('fullscreen', document.fullscreenEnabled)
  show('titleScene')
  hideMenu()
}
function resume() {
  paused = false
  graphics.reset()
  hideMenu()
  resetInput()
  last = performance.now()
}
function openReplay() {
  if (replay || !race || loading || !tape?.duration) return
  const fromMenu = paused
  const finished = race.phase === 'done'
  tape.record(race, 0, world, true)
  paused = true
  resetInput()
  sound.mix('pause')
  hideMenu()
  show('hud', false)
  const nav = document.querySelector('#game > nav')
  nav.hidden = true
  monitor.hide()
  replayDelta = 0
  replay = new ReplayView(tape, finished, () => {
    monitor.hide()
    replay.close()
    replay = null
    nav.hidden = false
    show('hud')
    world.lastTime = clock
    world.render(clock)
    sound.mix('pause')
    if (fromMenu) {
      show('overlay')
      $('panel').querySelector('.primary')?.focus({ preventScroll: true })
    } else resume()
  })
  if (fromMenu && !finished) $('replayExit').firstElementChild.textContent = 'Paused menu'
}
$('watchReplay').onclick = openReplay

function pause() {
  if (!race || race.phase === 'done' || loading) return
  paused = true
  resetInput()
  sound.mix('pause')
  panel(
    race.course.name,
    'Paused',
    '',
    [
      ['Resume', resume],
      ...(tape?.duration ? [['Instant replay', openReplay]] : []),
      ['Game settings', settings.open],
      ['Course map', openMap],
      ['Weather', openWeather],
      ['Wildlife guide', () => browseGuide(0, true)],
      ['Forest guide', () => browseGuide(0)],
      ['Sound mix', openMixer],
      ['Restart run', start],
      ['Main menu', menu],
    ],
    resume,
  )
}
// The lookout runs the weather clock while race physics and scoring
// remain paused. A new run always starts with changing conditions.
function chooseWeather(mode) {
  world.mode = mode
  set('weatherName', forecasts[mode])
  Array.from($('forecasts').children).forEach((b, i) => b.setAttribute('aria-pressed', String(mode === i)))
}
for (const [index, name] of forecasts.entries()) {
  const b = document.createElement('button')
  const icon = ['cloud-sun', 'sun', 'cloud-snow', 'cloud-fog'][index]
  b.innerHTML = '<i data-lucide="' + icon + '"></i>' + name
  b.onclick = () => chooseWeather(index)
  $('forecasts').append(b)
}
refreshIcons()
function openWeather() {
  weatherView = { angle: 0, pitch: 0.165, fast: false }
  hideMenu()
  show('hud', false)
  document.querySelector('#game > nav').hidden = true
  show('weatherView')
  set(
    'weatherPlace',
    race.course.name + '  ·  ' + Math.round(race.course.at(race.d).y).toLocaleString('en-US') + ' m',
  )
  $('timeLapse').setAttribute('aria-pressed', 'false')
  chooseWeather(world.mode)
  $('forecasts').children[world.mode].focus({ preventScroll: true })
}
function exitWeather() {
  weatherView = null
  document.querySelector('#game > nav').hidden = false
  show('weatherView', false)
  show('hud')
  world.render(clock)
  pause()
}
$('weatherExit').onclick = exitWeather
$('peakToggle').onclick = () => {
  world.skyline.enabled = !world.skyline.enabled
  $('peakToggle').setAttribute('aria-pressed', String(world.skyline.enabled))
}
$('timeLapse').onclick = () => {
  weatherView.fast = !weatherView.fast
  $('timeLapse').setAttribute('aria-pressed', String(weatherView.fast))
}
const pan = $('weatherPan')
pan.onpointerdown = (e) => {
  pan.setPointerCapture(e.pointerId)
  weatherView.x = e.clientX
  weatherView.y = e.clientY
}
pan.onpointermove = (e) => {
  if (!weatherView || !pan.hasPointerCapture(e.pointerId)) return
  weatherView.angle -= (e.clientX - weatherView.x) * 0.005
  weatherView.pitch = clamp(weatherView.pitch + (e.clientY - weatherView.y) * 0.004, -0.43, 1.44)
  weatherView.x = e.clientX
  weatherView.y = e.clientY
}
function guideZoom(active) {
  $('guideZoom').setAttribute('aria-pressed', String(active))
  const [plus, minus] = $('guideZoom').children
  plus.toggleAttribute('hidden', active)
  minus.toggleAttribute('hidden', !active)
}
$('guideZoom').onclick = () => guideZoom($('guideZoom').getAttribute('aria-pressed') !== 'true')
function behaviorButton() {
  show('behavior', !!animalView?.watch)
  if (!animalView?.watch) return
  const active = !!animalView.playing
  const [play, stop] = $('behavior').children
  play.toggleAttribute('hidden', active)
  stop.toggleAttribute('hidden', !active)
  $('behavior').setAttribute('aria-pressed', String(active))
  set('behaviorLabel', active ? 'End preview' : animalView.watch)
}
function toggleBehavior() {
  const active = !animalView.playing
  Object.assign(animalView, {
    playing: active,
    start: clock,
    angle: active ? (animalView.name === 'Mountain goat' ? 0.045 : 0.38) : 0.65,
    pitch: active ? 0.17 : 0.036,
  })
  guideZoom(false)
  behaviorButton()
}
$('behavior').onclick = toggleBehavior
const orbit = $('guideOrbit')
orbit.onpointerdown = (e) => {
  orbit.setPointerCapture(e.pointerId)
  animalView.x = e.clientX
  animalView.y = e.clientY
}
orbit.onpointermove = (e) => {
  if (!animalView || !orbit.hasPointerCapture(e.pointerId)) return
  animalView.angle -= (e.clientX - animalView.x) * 0.009
  animalView.pitch = clamp(animalView.pitch + (e.clientY - animalView.y) * 0.005, -0.19, 1.34)
  animalView.x = e.clientX
  animalView.y = e.clientY
}
function browseGuide(step, wild = !!animalView) {
  const stops = wild ? world.wildlifeGuide : world.woodland.guide
  if (guideIndex === null) {
    show('treeTitle', !wild)
    show('animalTitle', wild)
    show('guideOrbit', wild)
    $('forestGuide').setAttribute('aria-label', wild ? 'Wildlife guide' : 'Forest guide')
    $('guideZoom').setAttribute('aria-label', wild ? 'Animal close-up' : 'Branch close-up')
    $('nextTree').setAttribute('aria-label', wild ? 'Next animal' : 'Next tree')
    $('previousTree').setAttribute('aria-label', wild ? 'Previous animal' : 'Previous tree')
    hideMenu()
    show('hud', false)
    document.querySelector('#game > nav').hidden = true
    show('forestGuide')
    $('nextTree').focus({ preventScroll: true })
    guideIndex = 0
    guideZoom(false)
  }
  guideIndex = (guideIndex + step + stops.length) % stops.length
  const stop = stops[guideIndex]
  if (wild)
    animalView = { ...stop, start: clock, angle: stop.bird ? 1.15 : 0.65, pitch: stop.bird ? 0.13 : 0.036 }
  behaviorButton()
  set(
    'guidePlace',
    wild
      ? 'Drag to orbit  ·  Race paused'
      : race.course.name + '  ·  ' + stop.altitude.toLocaleString('en-US') + ' m',
  )
  set('guideName', stop.name)
  set('guideIndex', guideIndex + 1 + ' / ' + stops.length)
}
function exitGuide() {
  if (animalView) world.clearAnimal()
  animalView = null
  guideIndex = null
  document.querySelector('#game > nav').hidden = false
  show('forestGuide', false)
  show('hud')
  world.render(clock)
  pause()
}
$('previousTree').onclick = () => browseGuide(-1)
$('nextTree').onclick = () => browseGuide(1)
$('guideExit').onclick = exitGuide
function openMap() {
  if (!race || !$('atlas').hidden) return
  const was = paused
  paused = true
  resetInput()
  sound.mix('pause')
  atlas.open(race.d, was ? pause : resume, race.lateral)
}
$('pause').onclick = pause
$('navmap').onclick = openMap
function results() {
  paused = true
  resetInput()
  sound.mix('results')
  const prev = personalBest(race.course, race.score)
  sound.speak(race.score > prev ? 'best' : 'finish')
  const items = [
    ['Score', race.score.toLocaleString('en-US')],
    ['Run time', time(race.elapsed)],
    ['Targets', race.hits + ' / 10'],
    ['Bullseyes', race.bulls],
    ['Gates', race.gates + ' / 15'],
    ['Tricks landed', race.tricks],
    ['Best combo', race.bestCombo.toLocaleString('en-US')],
    ['Perfect landings', race.stomps],
    ['Forest routes', race.woods + ' / 3'],
    ['Ice crystals', race.gems + ' / 9'],
    ['Clear passes', race.passes + ' / ' + race.items.filter((i) => i.kind === 'animal').length],
    ...(race.contact ? [['Tree strikes', race.treeHits]] : []),
    ['Time bonus', '+' + race.bonus],
  ]
  panel(
    race.course.name + ' · ' + race.course.km + ' km',
    race.score > prev ? 'New best!' : 'Run complete',
    '<div class="result">' +
      items.map(([label, n]) => '<div><small>' + label + '</small><b>' + n + '</b></div>').join('') +
      '</div>',
    [
      ['Watch replay', openReplay],
      ['Run again', start],
      [
        'Next course',
        () => {
          atlas.selected = nextCourse(atlas.courses, race.course)
          atlas.preview()
          start()
        },
      ],
      ['Main menu', menu],
    ],
  )
}
function point() {
  const scale = world.discs[0].r * (race.bpm - 60) * 0.011 * (race.steady ? 0.13 : 1)
  const x = aim.x + scale * Math.sin(clock * 2.6),
    y = aim.y + scale * 0.58 * Math.sin(clock * 3.42)
  const p = touch.point({ x, y }, world, race)
  $('cross').style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'
  return p
}
function fire() {
  if (paused || race?.phase !== 'range' || race.cooldown > 0 || !world.discs) return
  const { x, y } = point()
  const i = world.discs.findIndex((d) => Math.hypot(d.x - x, d.y - y) < d.r * (mobile() ? 1.3 : 1))
  if (i === -1 || race.targets[i]) sound.fx('shot')
  const d = world.discs[i]
  if (d) race.shoot(i, (x - d.x) / d.r, (d.y - y) / d.r)
  else race.shoot(-1)
}
function press(code) {
  if (paused || !race || loading) return
  keys.keyboard.add(code)
  if (code === 'Space') {
    if (race.phase === 'range') fire()
    else race.jump()
  }
  if (bindings[code]) race.trick(bindings[code])
}
window.addEventListener('keydown', (e) => {
  if ($('setup').open) return
  if (
    e.code === 'KeyG' &&
    !e.repeat &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    (replay || (race && !paused && !loading))
  ) {
    $('monitor').click()
    return
  }
  if (replay) {
    replay.key(e)
    return
  }
  if (
    e.code === 'KeyI' &&
    race &&
    !e.repeat &&
    !weatherView &&
    guideIndex === null &&
    $('atlas').hidden &&
    !$('mixMute')
  ) {
    openReplay()
    return
  }
  if (e.code === 'KeyN' && !e.repeat && race && world && (!paused || weatherView)) {
    $('peakToggle').click()
    return
  }
  if (weatherView) {
    if (e.code === 'Escape') exitWeather()
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
      e.preventDefault()
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight')
        weatherView.angle += e.code === 'ArrowLeft' ? 0.072 : -0.072
      else weatherView.pitch = clamp(weatherView.pitch + (e.code === 'ArrowUp' ? 0.051 : -0.051), -0.43, 1.44)
    }
    return
  }
  if (guideIndex !== null) {
    if (e.code === 'Escape') exitGuide()
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      browseGuide(e.code === 'ArrowLeft' ? -1 : 1)
    }
    return
  }
  if (e.code === 'Escape') {
    if (!$('atlas').hidden) atlas.close()
    else if (!$('overlay').hidden && $('mixMute')) $('panel').querySelector('.close').click()
    else if (race && race.phase !== 'done') {
      if (paused) resume()
      else pause()
    } else if (!race && !loading && atlas) hideMenu()
    return
  }
  if (loading || !$('atlas').hidden || paused) return
  if (!race) {
    if (e.code === 'Enter' && $('overlay').hidden && document.activeElement === document.body) start()
    return
  }
  if (['Space', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.code)) e.preventDefault()
  if (e.repeat) return
  if (e.code === 'KeyM') openMap()
  else if (e.code === 'KeyP') pause()
  else press(e.code)
})
window.addEventListener('keyup', (e) => keys.keyboard.delete(e.code))
window.addEventListener('blur', () => {
  resetInput()
  if (replay) replay.playing = false
  if (!paused) pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    monitor.hide()
    if (replay) replay.playing = false
    if (!paused) pause()
    sound.ctx?.suspend()
  } else sound.ctx?.resume()
})
for (const [type, move] of Object.entries(moves)) {
  const key = document.createElement('kbd')
  key.textContent = move.key.slice(-1)
  key.id = 'key-' + type
  $('trickKeys').append(key, move.name)
}
window.addEventListener('resize', () => {
  touch.clear()
  touch.calibrate()
  world?.resize()
  if (replay) return replay.resize()
  if (race && !loading && guideIndex === null && !weatherView) {
    world.render(clock)
    aim.x = innerWidth * 0.5
    aim.y = innerHeight * 0.5
  }
})
const groundKeys = document.querySelector('.keys')
const landingZone = document.querySelector('#landingBar i')
const landingCursor = document.querySelector('#landingBar b')
function styleHUD(r) {
  const a = r.air
  const flight = !!a
  const s = r.contact
  show('surface', !!s && !flight)
  if (s && !flight && (frame % 5 === 0 || s.shock > 0.92 || !$('surface').textContent)) {
    const text =
      s.shock > 0.1
        ? 'Recovering'
        : s.well > 0.2
          ? 'Tree well'
          : s.ice > 0.42
            ? 'Ice · low grip'
            : s.moguls > 0.49
              ? 'Moguls'
              : s.powder < 0.1
                ? 'Packed snow'
                : 'Powder · ' + Math.round(s.powder * 20) * 5 + ' cm'
    set('surface', text)
    $('surface').classList.toggle('caution', s.shock > 0.1 || s.well > 0.2 || s.ice > 0.42)
  }
  show('combo', flight)
  show('trickKeys', flight)
  show('flick', flight)
  show('airHint', flight)
  groundKeys.hidden = flight
  $('wind').style.opacity = r.boostFlash * 0.8
  const rush = r.rush > 0
  $('charge').classList.toggle('rush', rush)
  $('charge').firstChild.style.width = (rush ? (r.rush / 3.6) * 100 : r.boost) + '%'
  set('boostLabel', rush ? 'Rush  ' + r.rush.toFixed(1) + 's' : 'Boost')
  set('routeName', r.line ? r.line.name + ' · ' + r.gems + ' ◆' : r.course.name)
  set('leap', flight ? 'Land' : 'Jump')
  if (!flight) $('leap').classList.remove('ready', 'inFlight', 'early')
  const fork = r.warning.includes('Forest fork')
  $('notice').classList.toggle('forest', fork)
  const jumpKey = mobile() ? 'Jump' : 'Space'
  set(
    'notice',
    fork
      ? r.warning
      : flight
        ? ''
        : r.approach
          ? r.launchReady
            ? 'Loaded!'
            : 'Hold ' + jumpKey + ' for big air'
          : r.warning,
  )
  if (!flight) return
  const last = a.rot.at(-1)
  const remain = a.duration - a.t,
    timing = remain <= landingWindow
  if (mobile()) {
    $('leap').classList.add('inFlight')
    $('leap').classList.toggle('early', !!a.attempt && !a.stomp)
    $('leap').style.setProperty('--progress', Math.min(1, a.t / (a.duration - landingWindow)) * 360 + 'deg')
  }
  set(
    'airHint',
    a.attempt
      ? a.stomp
        ? 'Perfect ×1.5'
        : 'Early'
      : timing && last
        ? 'Tap Land now'
        : last
          ? 'Swipe to chain'
          : '↑ Flip   ·   ← Spin   ·   ↗ Cork',
  )
  const queued = a.queue.map((k) => moves[k].name).join(' + ')
  const title = last ? moves[last.type].name : a.large ? 'XL air' : a.ramp ? 'Big air' : 'Freestyle'
  set('airStats', (a.preload ? 'Loaded  /  ' : '') + r.lift.toFixed(1) + ' m  ·  ' + remain.toFixed(1) + 's')
  set('trickName', title)
  set(
    'tally',
    last
      ? a.rot.length +
          (a.rot.length === 1 ? ' move  /  ' : ' moves  /  ') +
          r.airScore.toLocaleString('en-US') +
          ' pts' +
          (queued ? '   ›  ' + queued : '')
      : mobile()
        ? 'Swipe to trick'
        : 'Try Q + E + R',
  )
  landingZone.style.width = (100 * landingWindow) / a.duration + '%'
  landingCursor.style.left = (100 * a.t) / a.duration + '%'
  const cue = mobile() ? 'Tap Land' : 'Space'
  set(
    'pressLand',
    a.stomp
      ? 'Perfect  ×1.5'
      : a.attempt
        ? 'Early'
        : timing && last
          ? cue + ' now!'
          : last
            ? cue + ' in green'
            : 'Chain tricks',
  )
  $('combo').classList.toggle('ready', a.stomp || (!a.attempt && timing && !!last))
  $('leap').classList.toggle('ready', a.stomp || (!a.attempt && timing && !!last))
  for (const k in moves) $('key-' + k).classList.toggle('on', last?.type === k)
}
function drawHUD(dt) {
  const r = race,
    range = r.phase === 'range' || r.phase === 'leaving'
  show('range', range)
  show('ski', !range)
  set('timer', time(r.elapsed))
  set('points', r.score.toLocaleString('en-US'))
  $('fill').style.width = (100 * r.d) / r.course.length + '%'
  set('count', r.phase === 'count' ? String(Math.ceil(r.count)) : '')
  if (noticeUntil < clock) set('event', '')
  if (range) {
    const dx =
      Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'))
    const dy =
      Number(keys.has('ArrowDown') || keys.has('KeyS')) - Number(keys.has('ArrowUp') || keys.has('KeyW'))
    aim.x = clamp(aim.x + dx * innerWidth * 0.48 * dt, 0, innerWidth)
    aim.y = clamp(aim.y + dy * innerHeight * 0.55 * dt, 0, innerHeight)
    if (dx || dy) aim.touch = false
    touch.scope(point(), world.renderer.domElement)
    set('rangeNum', 'Range 0' + (r.next + Number(r.phase === 'range')) + ' · ' + Math.round(r.bpm) + ' bpm')
    set('rangeTime', r.phase === 'range' ? r.clock.toFixed(1) + 's' : '')
    set('hits', r.targets.filter(Boolean).length + ' / 5 targets')
    set('rounds', '▮ '.repeat(r.ammo) + '· '.repeat(8 - r.ammo))
    document.querySelector('.steady b').style.width = clamp(r.focus * 20, 0, 100) + '%'
    set(
      'fireHint',
      mobile()
        ? options.aim === 'tap'
          ? 'Tap to shoot'
          : 'Lift to fire'
        : 'Click or Space to fire · Hold Shift to steady',
    )
  } else {
    set('speed', String(Math.round((r.air?.forward ?? r.speed) * 3.6)))
    styleHUD(r)
    if (frame % 6 === 0) {
      atlas.follow(r.d, r.lateral, r.grade)
      if (mobile()) set('nextFeature', nextFeature(r))
    }
  }
  if (frame % 2 === 0) sound.mix(r.phase, r, world.conditions.gusts)
}
let padTurn = 0,
  previous = new Set()
function controller(dt) {
  padTurn = 0
  const pad = readPad()
  if (!pad) {
    keys.buttons.clear()
    previous.clear()
    return
  }
  const range = !replay && race?.phase === 'range'
  const state = padState(pad, range)
  const old = previous
  previous = state.held
  const pressed = (code) => state.held.has(code) && !old.has(code)
  if (
    loading ||
    document.hidden ||
    $('setup').open ||
    !$('atlas').hidden ||
    weatherView ||
    guideIndex !== null
  )
    return
  if (replay) {
    if (pressed('KeyI') || pressed('ShiftLeft')) $('replayExit').click()
    else if (pressed('Space')) replay.toggle()
    else if (pressed('KeyE')) replay.choose((replay.camera + 1) % 5)
    else if (pressed('KeyR')) replay.step(1)
    else if (pressed('KeyF')) replay.step(-1)
    return
  }
  if (!race) {
    if (pressed('Space') && $('overlay').hidden) start()
    return
  }
  if (pressed('KeyP') && race.phase !== 'done') {
    if (paused) resume()
    else pause()
    return
  }
  if (pressed('KeyI')) {
    openReplay()
    return
  }
  if (paused) {
    if (pressed('Space')) $('panel').querySelector('.primary')?.click()
    return
  }
  if (range && (state.x || state.y)) {
    aim.touch = false
    aim.x = clamp(aim.x + state.x * innerWidth * dt * 0.64, 0, innerWidth)
    aim.y = clamp(aim.y + state.y * innerHeight * dt * 0.64, 0, innerHeight)
  }
  if (pressed('Space')) {
    // A trigger held for tuck across the range boundary must not spend a round.
    if (range && old.has('ArrowUp')) return
    if (range) fire()
    else race.jump()
  }
  for (const [code, type] of Object.entries(bindings)) if (pressed(code)) race.trick(type)
  padTurn = state.steer
  keys.buttons = new Set([...state.held].filter((code) => !bindings[code]))
}
let hudDelta = 0,
  replayDelta = 0
let last = performance.now()
function tick(ts) {
  const delta = (ts - last) * 0.001
  const dt = clamp(delta, 0, 0.12)
  last = ts
  controller(dt)
  const measuring =
    options.monitor && !document.hidden && (replay ? replay.playing : race && !paused && !loading)
  if (!measuring) monitor.hide()
  if (replay) {
    replayDelta += dt
    if (graphics.due(ts)) {
      replay.draw(replayDelta, world, sound)
      if (measuring) monitor.frame(ts, graphics, world)
      replayDelta = 0
    }
    requestAnimationFrame(tick)
    return
  }
  clock += dt
  if (!race) {
    if (graphics.due(ts)) flurry()
  } else if (weatherView) world.showWeather(clock, weatherView)
  else if (animalView) {
    if (animalView.playing && clock - animalView.start > 6.6) toggleBehavior()
    world.showAnimal(animalView, clock, $('guideZoom').getAttribute('aria-pressed') === 'true')
  } else if (guideIndex !== null)
    world.showTree(guideIndex, clock, $('guideZoom').getAttribute('aria-pressed') === 'true')
  else if (!paused && !loading) {
    if (race.phase === 'ski' && graphics.sample(delta)) world.setQuality(graphics.detail)
    const phase = race.phase
    hudDelta += dt
    const n = Math.ceil(dt * 90)
    for (let i = 0; i < n && race.phase !== 'done'; i++) {
      race.update(dt / n, keys, padTurn || touch.turn)
      tape.record(race, dt / n, world)
    }
    if ($('watchReplay').hidden && tape.duration > 0) show('watchReplay')
    if (phase !== race.phase) {
      if (phase !== 'count') resetInput()
      if (race.phase === 'range') {
        aim.touch = false
        aim.x = innerWidth / 2
        aim.y = innerHeight / 2
      }
    }
    if (graphics.due(ts) || phase !== race.phase) {
      world.render(clock)
      drawHUD(hudDelta)
      if (measuring) monitor.frame(ts, graphics, world)
      hudDelta = 0
      frame++
    }
    if (race.phase === 'done') results()
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
