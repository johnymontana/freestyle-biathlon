import { ReplayTape } from './replay.js'
import { ReplayView } from './replay-ui.js'
import { bindings, moves, stompWindow } from './freestyle.js'
import { allMoves, signatureKey } from './economy.js'
import { ImpactFeel } from './impact-feel.js'
import './style.css'
import { nextTitleArt } from './title-art.js'
import { Graphics, profiles } from './graphics.js'
import { createMonitor, Phases, rendererCounts } from './performance.js'
import {
  Controls,
  padState,
  dialogControls,
  panelControls,
  readPad,
  nextFeature,
  mapKey,
  latches,
  menuKey,
  keyName,
  padFires,
  sightKeys,
  spareKeys,
  LEAVE_HOLD,
} from './controls.js'
import { assistAim, assistFor, inWindow, sight } from './marksmanship.js'
import { createTouch } from './touch.js'
import { preferences, setup, mobile } from './settings.js'
import './performance.css'
// Place cards (#297), in the loading, results and pause panels.
import './place-card.css'
// The run map (#299), on the results panel and in replay.
import './run-map.css'
import './flight-guidance.css'
import './guide-range.css'
import { unpack } from './terrain.js'
import heightUrl from './assets/geo/glacier.bin?url'
import parkUrl from './assets/geo/park.bin?url'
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
  Layers,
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
  Users,
} from 'lucide'
import { Scene } from 'three'
import { runNumber } from './carto/draw.js'
import { Tour } from './tour-records.js'
import { Profile, clearedClean } from './profile.js'
import { toast } from './toast.js'
import { flightGround } from './flight-ground.js'
import { flightAssets } from './scene-assets.js'
import { flightLandscape } from './flight-landscape.js'
import { Flight } from './flight-motion.js'
import { flownRules1, readFlight, writeFlight } from './flight-records.js'
import { flightModel, flightRulesFor } from './flight-rules.js'
import { Touchdown } from './touchdown.js'
import { Autopilot } from './autopilot.js'
import { dropFor, flightGuide } from './flight-sites.js'
import { helicopterViews } from './helicopter-views.js'
import { createFlightControls } from './flight-controls.js'
import { along as alongText, height as heightText, inUnits, short, speedNumber } from './carto/units.js'
import { Race, SUBSTEP, loopAt, rangeName, rulesetOf, time, wipeout } from './race.js'
import { STAGES, gradeOf } from './range-grades.js'
import { Sound, tracks } from './audio.js'
import { uiCue } from './audio/ui.js'
import { rangeCues, rangeTracker } from './audio/range-cues.js'
import { knockNotice } from './hud/knock.js'
import { surface } from './hud/surface.js'
import { forecasts } from './weather.js'
import { nextCourse, personalBest } from './course-identity.js'
import { clamp, makeCourse, lines } from './geo.js'
import { asked as relateAsked, enabled as relateOn } from './relate/engine.js'
import { relateWorld } from './relate/world.js'
import { relateFiles, saveOffline } from './relate/files.js'
import { quickness } from './relate/quick.js'
import { heatStart } from './relate/start.js'
import { Storyteller, caption, spoken } from './relate/stories.js'
import { careerSlot } from './relate/career-slot.js'
import { careerSettings } from './relate/career-settings.js'
import { loadLines } from './relate/lines.js'
import {
  PLAYER,
  heatRules,
  heatSeed,
  holdLeft,
  rivalCount,
  rulesFor,
  soloRules,
  startHeat,
} from './rivals/field.js'
import { fromSetting } from './rivals/director.js'
import { heatRun, soloRun } from './rivals/run.js'
import { position, standingsTable } from './rivals/standings.js'
import { fieldHud } from './hud/field-hud.js'
import { livePlaces } from './hud/field.js'
import { RaceCamera } from './race-camera.js'
import { finale } from './finish/finale.js'
import { PlaceTrace } from './finish/awards.js'
import {
  lineupHold,
  personaOf,
  riderSelect,
  savedAlone,
  savedRider,
  saveAlone,
  saveRider,
} from './prerace/prerace.js'
import { e2eOptions, installE2E, pilotPersona } from './e2e.js'
import { Circuit, difficultyOf, eventHeat, fieldSize } from './circuit.js'
import {
  TimeChallenge,
  challengeHtml,
  formatFromSearch,
  formatOf,
  challengePar,
  heatOptions,
  bestLabel,
  recordKey,
  rivalsFor,
} from './formats.js'
import { circuitBoard, lineupCard, outcomeText } from './circuit-view.js'
import { SessionLog, playtestCode } from './telemetry.js'
import {
  browserFamily,
  buildId,
  captureEnabled,
  captureFileName,
  captureHeat,
  captureText,
} from './heat-capture.js'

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
  Layers,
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
  Users,
}
const refreshIcons = () => createIcons({ icons })
const $ = (id) => document.getElementById(id)
const show = (id, v = true) => ($(id).hidden = !v)
const set = (id, str) => {
  if ($(id).textContent !== str) $(id).textContent = str
}
const hideMenu = () => show('overlay', false)
function showTitle() {
  const title = $('titleScene')
  title.dataset.art = nextTitleArt(title.dataset.art)
  title.hidden = false
}
showTitle()
refreshIcons()
const sound = new Sound(),
  keys = new Controls()
let tape, replay, relate
// The rider minds of a heat (#59), from src/relate/minds.js, or null.
let riderMinds = null
// What those rivals told the player at the start, on the screen (#455), or null.
let tips = null
let debug = null
const debugFlags = __RELATE__ && relateOn ? new URLSearchParams(location.search) : null
const debugMinds = debugFlags?.get('minds') === 'debug'
const debugGraphs = debugFlags?.get('graphs') === 'debug'
function showMind(inReplay = false) {
  debug?.view?.show({ panel, el: $('panel'), replay: inReplay, close: inReplay ? hideMenu : pause })
}
function freeMinds() {
  if (__RELATE__) {
    debug?.dispose()
    tips?.close()
    debug = tips = null
  }
  riderMinds?.close()
  riderMinds = null
}
// The storyteller of the heat in progress (#65), or null alone, in a Time Challenge or in flight.
let stories = null
// The HUD's view of the field for the current run (#184).
let hudField = null
// The finish flow after a heat (#186), and the places it reads for the comeback award.
let finish = null,
  placeTrace = null
// The pre-race flow (#185): the cast rider the player rides as in a Quick Run (null: their own
// kit), and the line-up card that holds the countdown.
let rider = personaOf(savedRider()),
  hold = null
// The rivals of a Quick Run Race (ADR 0063): the count the address asks for, or null, and whether the
// player rides alone, by the address first and else by their last choice.
const askedRivals = rivalCount(location.search)
let alone = askedRivals === null ? savedAlone() : askedRivals === 0
// The run being skied: solo, or a heat against rivals. race is run.race.
let run = null
// The practice range (#325): its setup { grade, stage, pulse, weather } while practising, else
// null. Its module and the range cards load lazily.
let practice = null,
  practiceSetup = null
const practiceKit = () => import('./practice.js')
const cardKit = () => import('./range-cards.js')
// Shooting statistics (#326), loaded with each run, for its results and range records.
const statsKit = () => import('./range-stats.js')
let rangeStats = null
let cards = null,
  rangeCard = null,
  cardLeft = 0
// End-to-end tests (#198): with ?e2e the frame loop draws but never steps the race; the hooks in
// ./e2e.js step it, and heatPilot is the policy that can drive the player in a heat.
const e2e = e2eOptions(location.search)
let heatPilot = null
let world,
  grid,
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
keys.options = options
// Playtest log (#196): only with ?playtest[=code], kept on this device until the player exports it.
const playtest = playtestCode(location.search)
const sessionLog = playtest === null ? null : new SessionLog({ player: playtest, storage: localStore() })
function localStore() {
  try {
    return localStorage
  } catch {
    return null
  }
}
// The menu entry that opens the log, or nothing when the page is not a playtest.
const playtestAction = (back) => (sessionLog ? [['Playtest log', () => openPlaytest(back)]] : [])
function openPlaytest(back) {
  const n = sessionLog.runs
  panel(
    'Playtest',
    'Session log',
    '<p>' +
      n +
      (n === 1 ? ' run' : ' runs') +
      ' logged' +
      (sessionLog.log.player ? ' for player ' + sessionLog.log.player : '') +
      '. The log stays on this device. Export it as a file and hand it to the observer.</p>',
    [
      ['Export file', exportPlaytest],
      ['Clear log', () => (sessionLog.clear(), openPlaytest(back))],
      ['Back', back],
    ],
    back,
  )
}
const exportPlaytest = () => saveFile(sessionLog.fileName(), sessionLog.text())
function saveFile(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
// Heat capture (#68): only with ?capture=1, in a heat. The file is built from the heat when the
// player saves it, never in the frame loop. The build id is asked of the service worker up front,
// so the save stays inside the click.
const capturing = captureEnabled(location.search)
let captureBuild = import.meta.env.DEV ? 'dev' : location.protocol === 'file:' ? 'offline' : 'web'
const readWorker = () => fetch('sw.js', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : null))
if (capturing)
  buildId(captureBuild, { read: captureBuild === 'web' ? readWorker : null }).then(
    (id) => (captureBuild = id),
  )
const captureAction = () => (capturing && run?.heat ? [['Save heat log', saveHeatLog]] : [])
function saveHeatLog() {
  const capture = captureHeat(run.heat, {
    build: captureBuild,
    profile: profiles[graphics.level]?.name ?? null,
    detail: graphics.detail.name ?? null,
    browser: browserFamily(navigator.userAgent),
    ...run.setup,
    settled: run.settled,
  })
  saveFile(captureFileName(capture), captureText(capture))
}
addEventListener('pagehide', () => race && race.phase !== 'done' && sessionLog?.quit(race, 'page'))
sound.voiceMode = options.voice
document.documentElement.classList.toggle('reduceMotion', options.reduceMotion)
// Marker colours and captions (#319) style the graded range's panel.
function senses() {
  const root = document.documentElement.dataset
  root.palette = options.palette
  root.captions = options.captionSize
  root.captionBackground = String(options.captionBackground)
}
senses()
const graphics = new Graphics(options.quality, options.adaptive)
const monitorRoot = $('performance')
const monitor = createMonitor(monitorRoot)
// ?perf=1 keeps the monitor on and adds draw counts and phase times (#173). The bench
// (?bench=<course>) measures the same phases on a seeded heat and reports JSON.
const query = new URLSearchParams(location.search)
const phases = query.get('perf') === '1' ? new Phases() : null
const benching = query.has('bench')
const flightRules = flightRulesFor(query)
// Reserve the overlay's footprint for summit labels without reading layout on every frame.
function reserveMonitorSpace() {
  if (world) world.skyline.exclusion = monitorRoot.hidden ? null : monitorRoot.getBoundingClientRect()
}
new ResizeObserver(reserveMonitorSpace).observe(monitorRoot)
window.addEventListener('resize', reserveMonitorSpace)
$('timer').onclick = () => $('monitor').click()
const aim = { x: 0, y: 0, touch: false }
// The graded range (#308, ADR 0050): Race owns the aim in target units, and the page is a view of
// it. sent is the pointer position last passed to Race, so a pointer that has not moved leaves the
// aim to keys and pad; padAim is the stick this frame.
const sent = { x: NaN, y: NaN }
const padAim = { x: 0, y: 0 }
function centreAim() {
  aim.x = sent.x = innerWidth / 2
  aim.y = sent.y = innerHeight / 2
}
const touch = createTouch(keys, options, aim, {
  live: () => race && !paused && !loading,
  air: () => race?.air,
  jump: () => race.jump(),
  trick: (type) => race.trick(type),
  fire,
  // The graded range (#320): a finger drags the aim from where it is, so it never covers a target.
  graded: () => !!race?.shooting && race.phase === 'range' && !replay,
  sightAt: () => world?.rangePoint(race.shooting.aim) ?? null,
})
const profile = new Profile({ onWarning: toast })
// Circuit mode (#192). circuitHeat is the line-up being raced while the run is a circuit heat,
// and null in every other mode; circuitOutcome is that heat's result once recorded.
const circuit = new Circuit(profile)
let circuitHeat = null,
  circuitOutcome = null
const settings = setup(
  options,
  touch,
  graphics,
  (detail) => world?.setQuality(detail),
  profile,
  (key, value) => {
    if (key === 'voice') sound.voiceMode = value
    if (key === 'reduceMotion') document.documentElement.classList.toggle('reduceMotion', value)
    if (key === 'bindings') keyHints()
    if (key === 'trickAssist' && race) race.assist = value
    if (key === 'palette' || key === 'captionSize' || key === 'captionBackground') senses()
    // The maps' settings and every reading's units (#300).
    atlas?.configure(options)
    // The flight pause menu opens these settings; Handling applies on resume.
    if (key === 'handling' && air?.flight) air.flight.handling = value
    if (key === 'reduceMotion' && air?.flight) air.flight.reduceMotion = value
  },
)
function resetInput() {
  keys.clear()
  touch.clear()
  pilot.reset()
}

const worldModule = import('./world.js')
// The maps (dialog, minimaps, relief and lettering) load beside the terrain, off the entry chunk.
const atlasModule = import('./atlas.js')
const ready = Promise.all([
  fetch(heightUrl).then((r) =>
    new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
  ),
  atlasModule.then(({ loadPark }) => loadPark(parkUrl)),
  atlasModule,
])
  .then(([terrain, park, { Atlas, atlasView, relief }]) => {
    grid = unpack(terrain)
    atlas = new Atlas(
      lines.map(({ id }) => makeCourse(grid, id)),
      atlasView(park),
      relief(grid, park),
      graphics,
    )
    atlas.configure(options)
    // The profile holds the wildlife sightings the map and the guides show (#296).
    atlas.records = profile
    // A small rifle on the course card for a course cleared ten for ten without assistance (#326).
    atlas.onPreview = (l) => {
      const clean = clearedClean(profile.data.range, l.id)
      $('course').classList.toggle('rifle', clean)
      $('courseName').title = clean ? 'Cleared ten for ten' : ''
    }
    atlas.onPreview(atlas.selected)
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
  const sliders = { music: 'Music', effects: 'Ski & effects', voice: 'Announcer', tones: 'Warning tones' }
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
      } else if (test === 'tones') sound.chime('lock', sound.bus.tones)
      else {
        sound.sample('cut', 0.56, { pan: -0.4 })
        sound.sample('spin', 0.47, { pan: 0.38, delay: 0.12 })
        sound.sample('land', 0.71, { delay: 0.74 })
      }
    }
  }
  musicUI()
}
$('mixer').onclick = openMixer

// A lost WebGL context freezes the picture. tick pauses any live run and resume() waits
// until the browser restores the context; the notice sits apart from the menus, so whatever
// panel is open keeps working.
function graphicsContext(lost) {
  let notice = $('contextNotice')
  if (lost) {
    if (replay?.playing) replay.toggle()
    if (!notice) {
      notice = document.createElement('div')
      notice.id = 'contextNotice'
      notice.setAttribute('role', 'alert')
      Object.assign(notice.style, {
        position: 'fixed',
        inset: 'calc(env(safe-area-inset-top) + 12px) 12px auto',
        zIndex: 1000,
        display: 'flex',
        gap: '12px',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '10px 14px',
        borderRadius: '10px',
        background: '#0c2240',
        color: '#fff',
        font: '600 15px system-ui, sans-serif',
      })
      notice.textContent = 'The graphics device stopped responding. The game waits until it recovers.'
      const reload = document.createElement('button')
      reload.textContent = 'Reload'
      reload.onclick = () => location.reload()
      notice.append(reload)
      document.body.append(notice)
    }
    return
  }
  notice?.remove()
  // three uploads the scene again on its next draw: draw once behind whatever panel is open.
  if (replay) replay.cut = true
  else if (race && world?.race) world.render(clock)
}

function errorMenu(msg) {
  panel('Glacier Rush', 'Unable to start', '<p>' + msg + '</p>', [['Reload', () => location.reload()]])
}
$('how').onclick = () => {
  const touch = mobile()
  const tips = [
    [
      'navigation-2',
      'Heli-Ski Tour',
      touch
        ? 'Lift and turn with one stick. Pitch and bank with the other. Tap the map to pick a run and Auto to fly there. Use Camera to look down and settle inside a ring. Practise first in Flight school, in the tour menu.'
        : 'W / S change lift, A / D turn, arrows pitch and bank. Use M to choose a run, Shift for cruise, T (pad X) for autopilot and C to change views. Settle inside a start ring to ski. Practise first in Flight school, in the tour menu.',
    ],
    [
      'users',
      'Race rivals or ride alone',
      'Quick Run puts rivals beside you, and the first across the line wins. ' +
        (touch
          ? 'Tap ‹ or › beside Boost to shove, and Jump to get up after a fall.'
          : 'Press , or . to shove, and Space to get up after a fall.') +
        ' For the course to yourself, choose Ride alone when you pick your rider.',
    ],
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
      'On runs 08–14, turn early on blue ice and keep speed through powder. Steer around the hollows at tree trunks. Pause and choose Weather for the mountain panorama.',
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
      'Watch for crossings and steer clear for 250 points' +
        (rulesetOf(rulesFor(location.search, false)).leaps ? ', or jump over an animal for 500' : '') +
        '. The skier yields if an animal blocks the line.',
    ],
    [
      'target',
      'Clear two ranges',
      (touch
        ? (options.aim === 'tap' ? 'Tap a target.' : 'Drag to aim and lift to shoot.') +
          ' Hold Breath to steady your aim.'
        : 'Aim and click, or use arrows and Space. Hold Shift to hold your breath and steady your aim.') +
        (rulesetOf(rulesFor(location.search, false)).range === 2
          ? ' Hit five targets, prone at the first range and standing at the second. Arrive with a calm pulse, squeeze between breaths and watch the wind. Range grades 1 to 10 give you spare rounds to fix a miss, and each target left standing costs a penalty loop. Bullseyes earn 200 extra points.'
          : ' Hit five targets in 16 seconds with eight shots, or five against rivals. Bullseyes earn 200 extra points.'),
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
      ['Heli-Ski Tour', tourMenu],
      ['Quick Run', chooseRider],
      // The practice range and every range card (#325).
      ['Range practice', () => openPractice(() => $('how').click())],
      ['Range cards', rangeCards],
      ['Game settings', settings.open],
      ...playtestAction(() => $('how').click()),
    ],
    hideMenu,
  )
  if (touch) $('quickPractice').onclick = settings.practice
}
async function rangeCards() {
  const kit = await cardKit()
  panel('How to play', 'Range cards', kit.allCards(), [['Back', () => $('how').click()]], hideMenu)
}
$('course').onclick = async () => {
  await ready
  atlas?.open()
}
// A named race call's caption shows in the event banner (#181).
sound.onCaption = (text) => notify(text)
// The last shove or knockdown notice (#147, rules 2): the wipeout it brings adds to it rather than
// replacing it (src/hud/knock.js).
let knock = null
// Hit-stop, flash and rumble for landings and knockdowns (#160). Never touches race state.
const impactFeel = new ImpactFeel(options, () => [...(navigator.getGamepads?.() ?? [])].find(Boolean) ?? null)
const impactFlash = Object.assign(document.createElement('div'), { id: 'impactFlash' })
impactFlash.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:#fff;opacity:0;z-index:2'
document.body.append(impactFlash)
function notify(msg, fx, kind) {
  const shake = race && impactFeel.hear(kind ?? fx, race)
  if (shake) world?.addTrauma(shake)
  if (fx) sound.fx(fx, race)
  if (!msg) return
  // Red for the player's own misfortunes, not for a knockdown the player landed.
  const own = !!run?.heat?.player && msg.startsWith(run.heat.player.name + ' ')
  ;({ msg, knock } = knockNotice(knock, kind, msg, clock, kind === 'knockdown' && !own))
  set('event', msg)
  noticeUntil = clock + (kind === 'fall' ? 1.6 : 1.1)
  $('event').classList.toggle('bad', fx === 'miss' || kind === 'fall' || (kind === 'knockdown' && !own))
}
// Interface sounds (#183): a pressed button selects or goes back, and keyboard or pad focus moves.
document.addEventListener('click', (e) => {
  const button = e.target.closest?.('button')
  if (button && !button.disabled) sound.ui(uiCue(button))
})
document.addEventListener('focusin', (e) => {
  if (e.target.matches?.('button:focus-visible')) sound.ui('move')
})
// Every rival event, heard from where it happened and kept beside the tape for replay (#178).
function hearRival(rider, event) {
  sound.story(event)
  // The player's own events sound through fx, except a shove, which has no HUD cue (#147). A bump
  // on the player sounds through fx too, from its jostle (#263), so it plays once.
  if (rider.id === PLAYER && event.kind !== 'shove') return
  // Taped either way, so replay still plays it.
  if (!(event.kind === 'bump' && event.other === PLAYER)) sound.other(race.course, event)
  if (race.phase !== 'done') tape?.sounds.push({ t: tape.duration, event })
}
let air
// The logbook (#355) of the tour's last flight, kept for the end of the tour. None under rules 1.
let log
const tour = new Tour()
tour.rules = flightRules
const pilot = createFlightControls()
const nav = document.querySelector('#game > nav')
function checkpoint() {
  return (
    '<p class="checkpoint">' +
    tour.completed.size +
    ' / ' +
    lines.length +
    ' runs · Continue tour returns to ' +
    tour.checkpoint.name +
    ', your last marked stop.' +
    (tour.sessionOnly ? ' Progress lasts until this tab closes.' : '') +
    '</p>'
  )
}
function tourMenu() {
  panel(
    'Glacier National Park',
    'Heli-Ski Tour',
    '<p>Fly from West Glacier to any of the 14 runs. Land inside a start ring to ski the line.</p>' +
      (tour.saved ? checkpoint() : ''),
    [
      ...(tour.saved ? [['Continue tour', board]] : []),
      ['New tour', newTour],
      ...(flightRules === 2
        ? [
            ['Flight school', () => openSchool(tourMenu)],
            ['Logbook', () => openLogbook(tourMenu)],
          ]
        : []),
    ],
    hideMenu,
  )
}
function newTour() {
  const begin = () => {
    // Flight place callouts (#297) start again with a new tour.
    atlas?.resetCallouts()
    loadScene('new')
  }
  // The first tour offers flight school (#354), once.
  if (!tour.saved && flightRules === 2 && !readFlight('school')) {
    writeFlight('school', ['offered'])
    return panel(
      'Heli-Ski Tour',
      'Practise first?',
      '<p>Flight school is five minutes of hover practice at the base. You can fly it any time.</p>',
      [
        ['Yes', () => openSchool(tourMenu)],
        ['Skip', begin],
      ],
      tourMenu,
    )
  }
  if (!tour.saved || tour.complete) return begin()
  panel(
    'Heli-Ski Tour',
    'Replace tour?',
    '<p>Starting over clears your unfinished tour. Your landing and skiing bests stay with you.</p>' +
      checkpoint(),
    [
      ['Continue tour', board],
      ['Replace tour', begin],
    ],
    tourMenu,
  )
}
// The logbook (#355), from the tour menu and the pause menu.
async function openLogbook(close) {
  const { model } = await flightModel(2, () => import('./flight-rules2.js'))
  if (!model) return toast('The logbook could not load. Check your connection.')
  panel('Heli-Ski Tour', 'Logbook', model.logbook.html(tour), [['Back', close]], close)
}
// Flight school's page (#354), from the tour menu, the pause menu and the end of a lesson.
async function openSchool(close, result) {
  const { model } = await flightModel(2, () => import('./flight-rules2.js'))
  if (!model) return toast('Flight school could not load. Check your connection.')
  const { html, drills } = model.schoolMenu(tour, result)
  const fly = tour.saved ? ['Continue tour', board] : ['New tour', newTour]
  panel(
    'Heli-Ski Tour',
    'Flight school',
    html,
    [...(result ? [fly] : []), ...drills.map(([name, id]) => [name, () => loadScene('school', id)])],
    close,
  )
}
$('tour').onclick = tourMenu
$('circuit').onclick = circuitMenu
const courseNames = Object.fromEntries(lines.map((l) => [l.id, l.name]))
function circuitMenu() {
  warmRelate(() => true)
  const event = circuit.event
  panel(
    'Glacier National Park',
    'Circuit',
    circuitBoard(circuit, courseNames),
    event ? [['Continue ' + courseNames[event.course], () => lineupPanel()]] : [],
    hideMenu,
  )
  for (const b of $('panel').querySelectorAll('[data-course]')) b.onclick = () => openEvent(b.dataset.course)
}
function openEvent(id) {
  const event = circuit.event
  if (event?.course === id) return lineupPanel()
  const begin = () => {
    circuit.begin(id, {
      difficulty: difficultyOf(options.difficulty),
      size: fieldSize(options.field, mobile()),
    })
    lineupPanel()
  }
  if (!event) return begin()
  panel(
    'Circuit',
    'Replace event?',
    '<p>Starting ' +
      courseNames[id] +
      ' drops your ' +
      courseNames[event.course] +
      ' event. Medals you have won stay.</p>',
    [
      ['Keep ' + courseNames[event.course], () => lineupPanel()],
      ['Start ' + courseNames[id], begin],
    ],
    circuitMenu,
  )
}
// Between heats (#192 step 5): who went through and the next line-up, or the medal.
function lineupPanel(outcome = null) {
  const lineup = circuit.lineup()
  if (!lineup)
    return panel(
      courseNames[outcome.course] + ' · Circuit',
      outcome.medal[0].toUpperCase() + outcome.medal.slice(1) + ' medal',
      '<p class="outcome">' + outcomeText(outcome) + '</p>',
      [
        ['Circuit', circuitMenu],
        ['Main menu', menu],
      ],
    )
  panel(
    courseNames[lineup.course] + ' · Circuit',
    lineup.stageName,
    lineupCard(lineup, outcome),
    [
      ['Race ' + lineup.stageName.toLowerCase(), raceHeat],
      ['Circuit', circuitMenu],
    ],
    race ? undefined : circuitMenu,
  )
}
async function raceHeat() {
  await ready
  const lineup = circuit.lineup()
  const course = atlas?.courses.find((c) => c.id === lineup?.course)
  if (!course) return
  circuitHeat = lineup
  circuitOutcome = null
  return loadScene('ski', course)
}
// Records the circuit heat once the field has finished, and only a heat on the event's course.
// A player who leaves before the field finishes has the heat back as a free retry.
function settleCircuit() {
  const due = circuitHeat?.course === race?.course.id && run?.heat && race.phase === 'done'
  if (circuitOutcome || !due || !run.settled) return circuitOutcome
  if (__RELATE__) riderMinds?.remember()
  circuitOutcome = circuit.record(run.results())
  return circuitOutcome
}
// Continue after a circuit heat: runs out the rest of the field a slice a frame, as
// finishField does, so the click never blocks, then shows who went through.
function continueCircuit() {
  // menu() or the next start has replaced the run meanwhile.
  if (!run || race?.phase !== 'done') return
  if (!run.settled) {
    run.finish(2)
    return requestAnimationFrame(continueCircuit)
  }
  lineupPanel(settleCircuit())
}
function titleAction() {
  if (new URLSearchParams(location.search).has('run')) chooseRider()
  else tourMenu()
}

function board() {
  return loadScene('resume')
}
// The event format (#193) of a Quick Run, from ?format= or the settings, and how many rivals it brings.
const quickFormat = () => formatFromSearch(location.search) ?? options.format
const quickRivals = (given) =>
  rivalsFor({
    format: quickFormat(),
    rivals: askedRivals,
    alone,
    size: fieldSize(options.field, mobile()),
    ...given,
  })
function quickRun() {
  circuitHeat = null
  return loadScene('ski')
}
// Quick Run from the title or menu opens the rider select first (#185); a test's ?e2e run goes
// straight to the start unless it asks for ?prerace.
function chooseRider() {
  if (e2e && !e2e.prerace) return quickRun()
  if (quickRivals()) warmRelate(quickRivals)
  riderSelect({
    panel,
    el: $('panel'),
    chosen: rider?.id ?? null,
    company:
      quickFormat() === 'race'
        ? {
            rivals: quickRivals({ alone: false }),
            alone,
            onChoose(value) {
              alone = value
              saveAlone(alone)
              // The race worker is for rivals only. It is ended even after its practice, since it holds
              // some 120 MB, and a player who takes the rivals back has another practice.
              if (quickRivals()) warmRelate(quickRivals)
              else quick?.leave()
            },
          }
        : null,
    onRide(id) {
      rider = personaOf(id)
      saveRider(rider?.id)
      quickRun()
    },
    onBack: hideMenu,
  })
}
function restart() {
  if (race.phase !== 'done' && !practice) sessionLog?.quit(race, 'restart')
  return loadScene('ski', race.course, practice)
}
function releaseFlight() {
  if (!air) return
  air.log?.close()
  pilot.dispose()
  air.hud?.dispose()
  air.views?.dispose()
  air.park?.dispose()
  air.scenery?.dispose()
  air = null
  show('flight', false)
  nav.hidden = false
}

async function loadScene(mode, course, drill = null) {
  if (loading) return
  loading = true
  relateFetch?.pause()
  if (mode === 'ski') quick?.go()
  else quick?.leave()
  practice = mode === 'ski' ? drill : null
  closeCard()
  resetInput()
  sound.mix('menu')
  sound.play()
  releaseFlight()
  if (mode !== 'ski') circuitHeat = null
  freeMinds()
  run?.session?.close()
  race = tape = run = stories = null
  hudField = hudField?.dispose()
  finish = finish?.dispose() ?? null
  hold = null
  if (world) world.raceCamera = world.stage = null
  show('watchReplay', false)
  show('hud', false)
  show('pause', false)
  // The place card (#297) while the course loads, once the maps are in.
  const place = mode === 'ski' && atlas ? (course ?? atlas.selected) : null
  panel(
    'Glacier National Park',
    mode === 'ski' ? 'Loading terrain' : 'Boarding',
    place ? atlas.placeCardHtml(place) : '',
    [],
  )
  if (place) atlas.drawPlaceMap($('panel'), place)
  const signal = newSceneStart()
  try {
    await ready
    if (!atlas) return
    const { World } = await worldModule
    await document.fonts.ready
    signal.throwIfAborted()
    graphics.configure(options.quality, options.adaptive)
    // The course map's tiles make room for the scene's (#301).
    atlas.free()
    if (!world) world = new World($('view'), atlas.places, graphics.detail)
    else world.setQuality(graphics.detail)
    world.options = options
    world.onContext = graphicsContext
    world.phases = phases
    // With ?perf=1 the counts include the shadow pass, which three counts only when reset by hand.
    world.renderer.info.autoReset = !phases
    show('view')
    if (mode === 'ski') {
      await startSki(course ?? atlas.selected, signal)
    } else await startFlight(mode === 'new', { school: mode === 'school' && (course ?? 'basics') })
    show('titleScene', false)
    resume()
    if (mode === 'ski') holdLineup()
    // Only once the card, or a Circuit's first frame, is on the screen: what the page then does for the
    // minds of a visit's first heat would hold it back.
    const start = mode === 'ski' && relateIn
    if (start) requestAnimationFrame(() => setTimeout(() => signal.aborted || start.drawn()))
    if (air && tour.choices.length) offerRuns()
    else if (air && !air.school) briefing()
  } catch (e) {
    // menu() ran while the ski start loaded: it has already gone back to the title.
    if (signal.aborted) return
    console.error(e)
    menu()
    errorMenu(
      'Glacier Rush needs WebGL 2 and the bundled terrain and art. Check hardware acceleration and reload.',
    )
  } finally {
    loading = false
    relateFetch?.resume()
  }
}

async function startFlight(fresh, { rules = flightRules, handling = options.handling, school } = {}) {
  world.dispose()
  const scene = new Scene()
  air = { scene, camera: world.camera.clone(), names: true, elapsed: 0 }
  // Flight rules 2 (ADR 0049) loads its model and air with the scene, so rules 1 never fetches it.
  const [assets, { model: two, fallback }] = await Promise.all([
    flightAssets(rules === 2),
    flightModel(rules, () => import('./flight-rules2.js')),
  ])
  if (fallback) {
    console.warn(fallback)
    toast('Flight rules 2 could not load · flying rules 1')
  }
  // Rules 2 shapes each site's landing zone for the Handling the flight starts with (#346).
  // Flight school (#354) flies over its own practice ground, and leaves the tour as it was.
  if (two && school) {
    if (tour.active) tour.exit()
    air.school = new two.School(school)
  }
  const { school: lesson } = air
  const zones = lesson ? { handling: 'standard', school: lesson } : { handling }
  const ground = flightGround(grid, two?.landingZones(zones))
  air.park = flightLandscape(scene, ground, assets)
  const { land, ring } = ground
  air.views = helicopterViews(scene, assets.helicopter, { height: air.park.height, land, ring })
  air.hud = atlas.flightHud($('flight'), air.park)
  pilot.mount($('flight'), options, air.hud)
  pilot.shape(two?.rules2.shaper(options))
  two?.rules2.relabel($('flight'), options)
  const site = (lesson ?? tour)[fresh && !lesson ? 'start' : 'resume']()
  const { x, z } = site
  // Rules 2 flies in the air mass, which reads the Handling setting live from the Flight.
  const sky = lesson?.air(ground) ?? two?.createAir(ground, { handling: () => air.flight.handling }) ?? null
  air.flight = new Flight(
    ground,
    lesson?.start(ground) ?? {
      x,
      z,
      y: ground.height(x, z),
      heading: flightGuide(site, tour.objective).bearing,
    },
    { model: two?.rules2 ?? null, handling, air: sky },
  )
  air.flight.reduceMotion = options.reduceMotion
  // Landing bests follow the rules actually flown, rules 1 after a fallback (ADR 0049). The page
  // names them too, for the browser tests.
  tour.rules = air.flight.rules
  $('flight').dataset.rules = air.flight.rules
  air.scenery = two?.createScenery(scene, ground, sky, air.park, air.views, assets.figure)
  air.contact = new Touchdown(air.flight)
  air.flight.objective = destination()
  log = two?.logbook
  log?.begin(air.flight, tour, fresh)
  if (!lesson) air.log = log
  // The group waits outside at a pickup or a drop (#352).
  two?.rules2.wait(air.contact, site)
  air.autopilot = new Autopilot(air.flight)
  air.lesson = site.role === 'base' ? 0 : null
  nav.hidden = true
  show('flight')
  drawFlight()
}
$('setup').addEventListener('close', () => {
  if (!air?.hud) return
  pilot.mount($('flight'), options, air.hud)
  air.flight?.model?.relabel($('flight'), options)
})

// The run the tour is set to, or none in flight school.
const destination = () => (air.school ? null : tour.objective)

function lesson(dt) {
  const { contact, autopilot, school, flight } = air
  const time = school
    ? school.time
    : contact.parked || autopilot.isActive || air.lesson === null
      ? null
      : // Rules 2 counts the hints done (#354), and rules 1 the seconds.
        flight.model
        ? 5 * air.lesson
        : (air.lesson += dt)
  const touch = mobile()
  if (contact.stage?.skip) return touch ? 'Tap to skip' : readPad() ? 'A · Skip' : 'Enter · Skip'
  const taught = atlas.flightLesson(contact, time, { touch, sticks: touch || readPad(), swap: options.swap })
  const text = flight.model ? flight.model.hint(taught, options, touch) : taught
  // The school has nowhere for the autopilot to go.
  return school ? text?.replace(/ (· .|or tap) (· )?Auto.*/, '') : text
}

function drawFlight(event) {
  const { flight, contact, scene, views, park, hud, names, elapsed, drop, autopilot } = air
  const { camera } = air
  camera.aspect = world.camera.aspect
  park.update(flight, graphics.detail, destination(), elapsed, flight.model?.weather(flight))
  air.scenery?.update(flight, elapsed)
  hud.draw(camera, views, contact, {
    target: destination(),
    completed: tour.completed,
    names,
    event,
    dt: elapsed,
    lesson: lesson(elapsed),
    caption: air.school ? inUnits(air.school.text) : air.caption?.text,
    share: air.school?.progress,
    drop,
    autopilot,
    notice: air.notice,
    mapUp: options.mapUp,
    // The corner view's pixel ratio, or none: it costs a render, so not on Battery saver (#357).
    inset: options.flightInset && graphics.detail.scenery && world.renderer.getPixelRatio(),
  })
  air.notice = null
  pilot.autopilotReady(!autopilot.availability(dropFor(destination())))
  park.sky.position.copy(camera.position)
  world.renderer.render(scene, camera)
  flight.model?.drawInset(world.renderer, scene, views, flight)
  air.elapsed = 0
}

function updateFlight(ts, dt, delta) {
  const input = pilot.frame(undefined, dt)
  const { commands } = input
  // Leaving flight discards the autopilot with the rest of `air`.
  if (commands.includes('pause')) return pause()
  const { model } = air.flight
  if (model && air.lesson !== null)
    air.lesson = model.learn(air.lesson, air.contact, commands, air.autopilot.isActive)
  if (commands.includes('map') && !air.school) return openMap()
  if (commands.includes('camera')) air.views.cycle()
  if (commands.includes('names')) air.names = !air.names
  // The group aboard and the air between sites follow the objective's drop.
  air.flight.objective = destination()
  const { controls, notice } = air.autopilot.control(input, dropFor(destination()), dt)
  air.notice = (notice && air.school ? 'school' : notice) ?? air.notice
  const event = air.contact.update(dt, controls)
  const arrival = tour.contact(event)
  const type = event?.type
  const earned = air.log?.update(air.contact, event, arrival, dt, air.autopilot.isActive, tour)
  if (earned?.length) air.earned = earned
  if (!model && event) flownRules1()
  // Rules 2 ignores input through a strike and gives it back with none held (#351).
  const struck = type === 'impact' || type === 'recovered'
  if (type === 'grounded') air.flight.model.restart(air.contact, air.school ?? tour, event)
  if (struck) resetInput()
  if (struck || arrival) air.autopilot.disengage()
  // No group waits at flight school.
  if (type === 'recovered' && air.contact.parked && !air.school) model.wait(air.contact, tour.checkpoint)
  if (air.school?.update(air.contact, event, dt)) {
    freeze()
    announce(log.news(tour))
    return openSchool(menu, air.school.result)
  }
  // Rules 2's group steps out before the runs are offered (#352).
  if (arrival) air.landing = arrival
  const unloading = arrival && air.flight.model?.unload(air.contact, arrival)
  // A fresh press: A held since the touchdown does not skip.
  const confirm = !!readPad()?.buttons[0]?.pressed
  if (confirm && !air.confirm) skipStage()
  air.confirm = confirm
  air.caption = air.flight.model?.radio(air.contact, event, dt)
  // Rules 2's aircraft, contacts, warning tones and radio (#360).
  model?.hear(sound, air.contact, event, {
    view: air.views.view,
    camera: air.camera,
    caption: air.school ? null : air.caption,
  })
  model?.feel(air.contact, event, dt, { rumble, buzz: options.rumble && mobile() })
  air.elapsed += dt
  if (graphics.sample(delta)) world.setQuality(graphics.detail)
  if (type === 'unloaded' || (arrival && !unloading)) return offerRuns(air.landing)
  if (type === 'recovered' && tour.choices.length) return offerRuns(null, event.title)
  if (graphics.due(ts) || event) {
    const { rotor, power, speed } = air.flight
    if (!model) sound.flight({ rotor, power, speed, view: air.views.view })
    drawFlight(event)
  }
}

// Rules 2's card for the next leg (#353). The flight holds still under it, as under the map.
// `otherwise` runs when no card is due, as always under rules 1.
function briefing(force, otherwise = resume) {
  const objective = tour.objective
  const card = air.flight.model?.brief({
    flight: air.flight,
    objective,
    path: atlas.flight.route(air.flight, objective) ?? [],
    best: tour.best(dropFor(objective).id),
    force,
  })
  if (!card) return otherwise()
  freeze()
  const { title, html, go, mute } = card
  panel(
    'Leg briefing',
    title,
    html,
    [[go, resume], ...(mute ? [[mute[0], () => (mute[1](), resume())]] : [])],
    resume,
  )
}

// Confirm hurries the group out (#352): Enter or Space, A on a controller, or a tap clear of the
// controls.
function skipStage() {
  if (air && !paused) air.contact.stage?.skip?.()
}
$('flight').addEventListener('click', (e) => e.target === e.currentTarget && skipStage())

// Landing bests set under flight rules 1 stay apart (ADR 0049); show one for comparison.
function legacyBest() {
  const best = tour.rules === 1 ? null : tour.best(tour.checkpoint.id, 1)
  return best === null ? '' : ' · Flight rules 1 best ' + best
}

// Ratings just earned (#355).
function announce(ratings) {
  if (ratings?.length) toast('New rating · ' + ratings.join(', '))
}

function offerRuns(arrival, title = 'Tour resumed') {
  freeze()
  announce(air.earned)
  air.earned = null
  const { id } = tour.checkpoint
  const courses = atlas.courses
    .filter((l) => tour.choices.includes(l.id))
    .sort((a, b) => Number(b.id === tour.objective) - Number(a.id === tour.objective))
  const choices = courses.map((l) => {
    const level = l.level + (l.difficulty ? ' · ' + l.difficulty + '/6' : '')
    return [
      `Ski ${runNumber(l)} ${l.name}<small>${level} · ${heightText(l.drop)} ↓</small>`,
      () => loadScene('ski', l),
    ]
  })
  panel(
    arrival ? 'Landing · ' + arrival.grade + ' · ' + arrival.points + ' / 100' : title,
    tour.checkpoint.name,
    // Rules 2 breaks the score down (#350).
    air.flight.model?.debrief(arrival, {
      best: arrival ? arrival.previous : tour.best(id),
      handling: arrival ? arrival.previousHandling : tour.bestHandling(id),
      legacy: legacyBest(),
    }) ??
      '<div class="landing">' +
        (arrival
          ? '<b>' + arrival.tip + '</b> · Previous best ' + (arrival.previous ?? '—')
          : 'Landing best · ' + (tour.best(id) ?? '—')) +
        '</div>',
    [
      ...choices,
      [
        'Take off',
        () => {
          tour.takeOff()
          air.drop = null
          if (dropFor(tour.objective).id === id) resume()
          else briefing()
        },
      ],
    ],
  )
  air.views.view = 'chase'
  air.drop = courses[0]
  drawFlight()
}

// What a heat's Relate loads, fetched from the title once that is drawn and idle, and held back while
// a scene loads (ADR 0062). The build writes the list into the page; the dev server has none.
const relateFetch =
  __RELATE__ && relateOn
    ? relateFiles(document.querySelector('meta[name="relate"]')?.content.split(' ') ?? [], {
        onDone: () => saveOffline().catch(() => {}),
      })
    : null
const atRest = (fn) => (window.requestIdleCallback ?? setTimeout)(fn, { timeout: 5000 })
// Whether rivals are to come: in the next Quick Run, or in a Circuit event under way.
const toRace = () => quickRivals() || circuit.event
// A player may choose a rider faster than the practice takes, so it begins on the title. Where the address
// asks for minds it decides nothing and waits for the riders.
const restOnTitle = () => !quick.ready && toRace() && atRest(() => warmRelate())
if (relateFetch)
  Promise.all([ready, worldModule]).then(() =>
    atRest(async () => loading || ((await relateFetch.load()) && restOnTitle())),
  )
// Counts the visit once the title is up and idle (ADR 0067). Nothing waits for it, and a failure, such as
// an ad blocker's, never reaches the player.
if (__ANALYTICS__ && import.meta.env.PROD)
  ready
    .then(() => new Promise(atRest))
    .then(() => import('./analytics.js'))
    .then(({ countVisit }) => countVisit())
    .catch((error) => console.warn('Analytics unavailable', error))
// One worker for the race graphs, which is asked before it has started. A browser that cannot run it
// races without minds: compiled on the page, the engine would freeze a slow phone for a second or more.
// A failed engine in mid-heat falls back to v2.
// Which heats get minds hangs on how quick the device is (src/relate/quick.js). An address that asks for
// Relate, or for a view of the minds, gets them on any.
const quick =
  __RELATE__ && relateOn
    ? quickness({
        open: () =>
          import('./relate/race-client.js')
            .then(({ raceEngine }) => raceEngine())
            .catch((error) => (console.warn('Relate unavailable', error), null)),
        async practise(engine, signal) {
          const course = atlas.selected
          const [{ practise }, lines] = await Promise.all([import('./relate/minds.js'), loadLines(course)])
          return practise(engine, course, lines, signal)
        },
        always: relateAsked || debugMinds || debugGraphs,
        limit: e2e?.quickMs,
      })
    : null
// Has the race worker practise while the player looks at the title, the riders, the Circuit or the results,
// if rivals are still `wanted` once its files are in. They come first, with the lines of the course: one that
// is slow or missing says nothing about the device.
async function warmRelate(wanted = toRace) {
  if (!quick || quick.known || !(await relateFetch.load()) || !atlas) return
  if (!(await loadLines(atlas.selected).catch(() => null)) || !wanted()) return
  if (!loading && !air && !document.hidden && (!run || race.phase === 'done')) quick.rest()
}
// A page nobody looks at may be held for any length of time, which says nothing about the device.
if (quick)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) quick.go()
    else restOnTitle()
  })
// The Relate of the heat that starts or runs (src/relate/start.js), or null in a run without rivals.
let relateIn = null
const relateWorlds = __RELATE__
  ? relateWorld(
      () => import('./relate/pack.js'),
      () => relateIn.engine,
    )
  : null
// Opens a mind for each rival of a heat (#59). Best effort: if they are not open when the first rider
// leaves the start, or if they fail, the rivals race as policy v2. Compiles away with Relate, as
// relateWorlds does. `start` is the heat's relateIn, `scene` the signal of its load.
const openFieldMinds =
  __RELATE__ && relateOn
    ? async (heat, lines, brains, { engine: opening, asked, signal }, scene, difficulty) => {
        const opened = quick.used
        const engine = await opening
        if (!engine) return
        let showTips
        let whoKnew
        const field = await Promise.all([
          import('./relate/minds.js'),
          import('./relate/scheduler.js'),
          import('./relate/gate-tips.js'),
          import('./relate/knew-card.js'),
        ])
          .then(([{ openMinds }, { FRAME_CALL_MS, breather, rateFor }, { gateTips }, knewCard]) => {
            showTips = gateTips
            whoKnew = knewCard.whoKnew
            const field = openMinds(engine, heat, {
              lines,
              event: circuitHeat ? circuit.event : null,
              difficulty,
              world: () => relateWorlds.current,
              rate: rateFor(graphics.level),
              callMs: FRAME_CALL_MS,
              signal,
              // A first heat's are asked for while the player looks at the card, which must stay lively.
              between: opened ? null : breather(),
              brains,
            })
            asked()
            return field
          })
          .catch((error) => {
            console.warn('Rider minds unavailable', error)
            return null
          })
        if (signal.aborted || run?.heat !== heat) return field?.close()
        riderMinds = run.minds = field
        if (field) {
          quick.opened()
          tips = showTips({ field, heat, hud: $('hud'), panel: $('panel') })
          run.askWhoKnew = () => whoKnew({ field, heat, tape })
        }
        if (__RELATE__ && field && (debugMinds || debugGraphs)) {
          try {
            const { raceDebug } = await import('./relate/debug.js')
            const tools = await raceDebug({
              minds: debugMinds,
              graphs: debugGraphs,
              run,
              career,
              field,
              world,
              signal: scene,
              engine,
              course: () => relateWorlds.current,
              inspect: showMind,
            })
            if (scene.aborted || run?.heat !== heat) tools?.dispose()
            else debug = tools
          } catch (error) {
            console.warn('Graph tools unavailable', error)
          }
        }
        if (phases) window.glacierMindStats = field?.stats
      }
    : null
// The career store (#70), opened at the first heat's results; compiled away like the packs.
const career =
  __RELATE__ && relateOn
    ? careerSlot(() => import('./relate/career.js'), {
        profile,
        onLine: (text) => careerPanel?.line(text),
        onNotice: (text) => toast(text, 12),
      })
    : null
// Its settings entries (#73) are made here, not in index.html, so the offline file keeps its size.
const careerPanel = career ? careerSettings(career, $('profileStatus')) : null

// The heat event graph behind the stories and the results story (#65, #66).
// Its chunk loads once the heat is built; the run keeps it as run.session until the results read
// it, the run is replaced or the menu opens.
const relateHeats = __RELATE__ ? () => import('./relate/heat-session.js') : null
async function openHeatSession(r, signal) {
  const engine = await relateIn.engine
  if (!engine || signal.aborted || r !== run) return
  const session = await (await relateHeats()).openHeatSession(engine, r.heat)
  if (signal.aborted || r !== run) return session?.close()
  r.session = session
  if (session) stories?.attach(session.ask)
}
// The heat graph takes the frame's new events, then at most one story is told: none while the
// player is not skiing, so no caption covers a range's scope.
let storyMark = 0
function tellStory() {
  // Respect the engine's own work budget without consuming the page monitor's counter.
  if (__RELATE__) {
    const now = relate?.elapsed() ?? 0
    run.session?.flush(now - storyMark, !!stories.ask)
    storyMark = now
  }
  const story = stories.tick(race.phase !== 'ski')
  if (!story) return
  notify(caption(story, run.heat))
  if (spoken(story, run.heat)) sound.speak(story.kind, race, stories.rnd)
}
// The results story (#66): read once the field has finished, then the graph is freed. The rows
// stay on the run, so reopening the panel after a replay reads nothing again.
async function readStory(r) {
  const session = r.session
  const tools = __RELATE__ && debug
  r.session = null
  const finish = r.results().find((row) => row.id === r.heat.player.id)?.place ?? null
  r.story = await session
    .results(finish, tools ? (handle) => tools.snapshot(true, handle) : null)
    .catch(() => null)
  if (tools) tools.snapshot(true)
  if (r === run) showStory()
}
function showStory() {
  const el = document.getElementById('heatStory')
  if (!el || !run.story) return
  el.innerHTML = run.story.html
  for (const b of el.querySelectorAll('button[data-moment]'))
    b.onclick = () => watchMoment(run.story.moments[b.dataset.moment])
}
// Opens replay looping a key moment, framing the other rider in it.
function watchMoment(m) {
  const at = tape.tapeTime(m.t)
  const rider = m.riders.find((id) => id !== run.heat.player.id) ?? null
  openReplay({ type: 'story', title: m.text, at, start: Math.max(0, at - 3), end: at + 2, rider })
}

// Runs the rest of the field after the player finishes, a few seconds of race time a frame,
// until it is done or the run is replaced.
function finishField(r) {
  if (r !== run) return
  const done = r.finish(2)
  drawStandings(r, done)
  if (done) fieldDone(r)
  else requestAnimationFrame(() => finishField(r))
}
// Once per finished heat, from finishField or the finale: records a circuit heat, plays the
// podium sound (#183), writes the heat to the career (#71) and reads the results story (#66),
// which waits for the whole field so its lead changes and places are final.
function fieldDone(r) {
  if (__RELATE__ && debug && !r.session) debug.snapshot(true)
  settleCircuit()
  const me = r.results().find((row) => row.player)
  if (me) sound.podium(me.place, r.heat.riders.length)
  const story =
    __RELATE__ && r.session && !r.story
      ? readStory(r).catch((error) => console.warn('Results story failed', error))
      : null
  // The career (#71) records the heat once every place is final, with the tour stop it ran from.
  // A failure is logged and never reaches play.
  // It waits a second for the story, whose moments it keeps, and no longer.
  if (__RELATE__ && career)
    try {
      const site = tour.active ? (dropFor(r.race.course.id)?.id ?? null) : null
      const capture = captureHeat(r.heat)
      Promise.race([story, story && new Promise((resolve) => setTimeout(resolve, 1000))])
        .then(() => career.recordHeat(capture, { site, story: r.story }))
        .catch((error) => console.warn('Career write failed', error))
    } catch (error) {
      console.warn('Career capture failed', error)
    }
}
// The player's bests alone and against rivals on the course of a Race, for its line-up card.
function raceBests() {
  if (eventFormat !== 'race') return null
  const best = (rules) => personalBest(recordKey({ course: race.course, rules, assisted: !!race.assisted }))
  return { alone: best(soloRules(eventRules)), rivals: best(eventRules) }
}
// The course and line-up card before a Quick Run heat with rivals (#185): the countdown waits for
// Start. A Circuit heat has shown its own line-up, and the tour and a Time Challenge have none.
function holdLineup() {
  if (!run?.heat || !run.rivals.length || circuitHeat || tour.active || (e2e && !e2e.prerace)) return
  hold = lineupHold({
    panel,
    heat: run.heat,
    rider: run.rider,
    par: run.par,
    event: formatOf(eventFormat).name,
    time,
    bests: raceBests(),
    onStart() {
      hold = null
      hideMenu()
      resetInput()
    },
  })
}
function startFinale() {
  // Who knew of the ice and wells the player skied over (#456), for the results at the end of the flow.
  if (__RELATE__) run.knew = run.askWhoKnew?.()
  show('hud', false)
  // Replay waits for the results, which show the button again.
  show('watchReplay', false)
  finish = finale({
    run,
    world,
    hud: $('hud'),
    panel,
    hidePanel: hideMenu,
    time,
    trace: placeTrace,
    // The flow runs the field home itself, or finds it home already, and calls this once; its
    // results wait for the field, so finishField never runs after it.
    onSettled: () => fieldDone(run),
    onResults: () => {
      if (tape?.duration > 0) show('watchReplay')
      results()
    },
    onLeave() {
      keepRun()
      menu()
    },
  })
}
// The heat's finishing table in the results panel, refreshed as the rest of the field finishes.
function drawStandings(r, settled) {
  const el = document.getElementById('standings')
  if (el) el.innerHTML = standingsTable(r.results(), settled, time)
}

// The run's event format (#193) and, in a Time Challenge, its ghost.
let eventFormat = 'race',
  // The rules the run races (ADR 0036), which keys its best: '3' in a heat with rivals.
  eventRules = '1',
  challenge = null

// Place and gaps in a heat, twice a second; hidden alone and in a range. A Time Challenge shows
// the gap to its ghost at the last 50 m mark instead.
function drawPlace(r, range) {
  const on = !!run.heat && !range && r.phase !== 'count'
  show('place', on)
  if (on && challenge) {
    set('placeNum', challenge.label)
    set('gapAhead', challenge.gapText(run.heat.player))
    set('gapBehind', '')
    return
  }
  if (on) placeTrace?.sample(run.heat)
  const now = on && run.place(clock, r.elapsed)
  if (!now) return
  sound.standing(now.place, now.of)
  set('placeNum', now.place + ' / ' + now.of)
  set('gapAhead', now.ahead == null ? '' : '▲ ' + now.ahead.toFixed(1) + ' s')
  set('gapBehind', now.behind == null ? '' : '▼ ' + now.behind.toFixed(1) + ' s')
  // In a heat the storyteller says when the player passes or is passed (#65).
  if (now.call && !stories) notify(now.call)
}

// The scene load in progress, ski or flight. menu() and the next load abort it; loadScene,
// startSki and the Relate world all check this one signal.
let sceneStart = new AbortController()
function newSceneStart() {
  sceneStart.abort()
  sceneStart = new AbortController()
  return sceneStart.signal
}

// Throws signal.reason when menu() or another start aborts `signal` while the terrain loads.
async function startSki(course, signal) {
  // The range cards (#325), ready before the first range so its card can pause the run at once.
  cardKit().then(
    (m) => (cards = m),
    () => (cards = null),
  )
  statsKit().then(
    (m) => (rangeStats = m),
    () => (rangeStats = null),
  )
  // The practice range (#325): the graded range alone, with no ski leg and no field.
  const drill = practice && (await practiceKit())
  signal.throwIfAborted()
  // The heli-ski tour runs alone until the career milestone. A circuit heat races its line-up.
  const lineup = !tour.active && circuitHeat?.course === course.id ? circuitHeat : null
  // The event format (#193): a circuit heat's own, else Quick Run's.
  const format = tour.active || drill ? 'race' : (lineup?.format ?? quickFormat())
  const solo = format === 'time' && !drill
  // Every format but a Time Challenge brings a field, a Race unless the player rides alone.
  const field = drill ? null : quickRivals({ format, lineup, tour: tour.active })
  eventFormat = format
  // The graded range by default (ADR 0050): a heat with rivals races rules 3, a run alone 1b, and
  // ?rules=1 keeps a heat on 1b. ?range=1 keeps the old range: 2 in a heat, 1 alone.
  const rules = rulesFor(location.search, field)
  challenge = null
  // A Quick Run rider (#185) leaves the field and lends the player their palette.
  const riding = lineup || tour.active ? null : rider
  // A heat needs the rival policy and the course's baked lines, small lazy chunks that load
  // before the heat is built. Either failing leaves the player racing alone. With Relate the
  // field races the minded policy (#59): policy v2 with a mind for each rival. A heat that starts before
  // the device has shown itself quick has none of it (ADR 0062).
  const thinking = !!(openFieldMinds && field && quick.ready && relateFetch.done)
  // Rules 3 and the graded range race policy v3 (#323).
  const graded = rulesetOf(rules).range === 2
  const brains = thinking ? new Map() : null
  const [lines, policy] =
    field || solo
      ? await Promise.allSettled([
          loadLines(course),
          thinking ? import('./rivals/minded.js') : import('./rivals/policy.js'),
        ])
      : []
  signal.throwIfAborted()
  const ready = lines?.status === 'fulfilled' && lines.value && policy.status === 'fulfilled'
  const baked = ready ? lines.value : null
  // The par of the rules this run races: a heat's own, or the solo rules' for a run alone.
  const par = challengePar(baked, rules)
  // A Time Challenge races the player's best on this course, or the par time until there is one.
  if (solo && par) challenge = new TimeChallenge(par, localStorage, course.id, rules)
  if ((field || solo) && !ready)
    console.warn(
      'Racing without rivals on %s:',
      course.id,
      lines.status === 'rejected'
        ? lines.reason
        : policy.status === 'rejected'
          ? policy.reason
          : 'no baked lines',
    )
  // A Quick Run Race keeps startHeat's own heat options.
  const heatSetup = lineup
    ? eventHeat(lineup, baked, rules)
    : format === 'race'
      ? undefined
      : heatOptions(format, { lines: baked, rules })
  // The player's own, by which some rivals start with a grudge (#457). A Circuit's stage may race another band.
  const difficulty = lineup?.difficulty ?? fromSetting[options.difficulty] ?? 'normal'
  const pace = lineup?.pace ?? difficulty
  run?.session?.close()
  run = drill
    ? drill.practiceRun(
        drill.practiceRace(
          {
            ...practice,
            course,
            autoZero: options.autoZero,
            steadier: options.rangeHelp === 'steadier',
          },
          notify,
        ),
        practice,
      )
    : ready
      ? heatRun(
          startHeat(course, field, {
            seed: lineup ? lineup.seed : (e2e?.seed ?? heatSeed()),
            cast: lineup?.rivals,
            notify,
            rules,
            hear: hearRival,
            // Policy v2 under the heat director (#153): at a circuit stage's band, else at the
            // difficulty setting, and v3 on the graded range (#323). With Relate, v2 or v3 with
            // a mind for each rival (#59), whose brains the director's wrapper would hide.
            policy: thinking
              ? policy.value.mindedField(brains, { graded })
              : graded
                ? policy.value.v3
                : policy.value.v2,
            difficulty: pace,
            lines: lines.value,
            heat: heatSetup,
            without: riding?.id,
            // Zero the sight for me (#315), for the player's own sight.
            range: { autoZero: options.autoZero, steadier: options.rangeHelp === 'steadier' },
          }),
        )
      : soloRun(
          new Race(course, notify, Math.random, {
            rules: soloRules(rules),
            autoZero: options.autoZero,
            // Range help Steadier (#320).
            steadier: options.rangeHelp === 'steadier',
            // A Show Off or an Individual raced alone holds no miss (#317).
            ...(formatOf(format).misses !== true && { penalties: false }),
          }),
        )
  eventRules = run.heat?.rules ?? run.race.rules
  // Touch shove buttons (#147) only where shoves are in the rules.
  document.querySelector('.grips .shoves').hidden = !run.heat?.ruleset.shoves
  // What a heat capture (#68) names besides the heat: the rivals' policy and difficulty, the event
  // format, the circuit difficulty and the penalties the heat was started with.
  if (run.heat)
    run.setup = {
      // Quick Run and Circuit heats race policy v2 under the director at this difficulty (#153),
      // v3 on the graded range (#323); a heat with no rivals, such as a Time Challenge, names no
      // policy.
      policy: field ? (graded ? 'v3' : 'v2') : null,
      difficulty: pace,
      event: format,
      circuitDifficulty: lineup?.difficulty ?? null,
      penalties: (heatSetup ?? heatRules).penalties ?? null,
    }
  // The line-up card (#185) shows the course's field par and the rider the player rides as.
  run.par = par?.field.at(-1) ?? null
  run.rider = riding
  race = run.race
  // One-press tricks (#156): only rules with held grabs (rules 4) read it.
  race.assist = options.trickAssist
  if (run.heat) sound.hearRivals(run.heat)
  heatPilot = e2e && ready ? policy.value.rival(pilotPersona, lines.value) : null
  // Without minds nothing reads a graph, so nothing of Relate starts.
  relateIn =
    __RELATE__ && run.heat && thinking ? heatStart({ load: quick.load, signal, early: quick.used }) : null
  relate = null
  // Stories read places from the order riders reach each mark, so only formats ranked by finish
  // order with riders on the road together tell them: a Race and a Pursuit.
  stories = run.heat && (format === 'race' || format === 'pursuit') ? new Storyteller(run.heat) : null
  // A lead change or pass already said by a named call (#181) is told once, by the call.
  if (stories) stories.covered = (story) => sound.covers(story)
  if (relateIn && stories) openHeatSession(run, signal).catch((error) => console.warn('No heat graph', error))
  if (tour.active && !tour.ski(race)) throw new Error('No landing for this descent')
  // Best effort, beside the terrain load and not awaited: the world's open time and source go
  // to the performance monitor's Relate line unless this start is aborted first.
  if (__RELATE__ && relateIn)
    relateIn.engine
      .then(async (engine) => {
        // An engine that is broken gets no pack, so none is downloaded.
        if (!(await engine?.started) || signal.aborted) return
        relate = engine
        // The practice minds' work belongs to no frame of this heat.
        engine.spent()
        return relateWorlds.open(course, signal)
      })
      .then((opened) => opened && !signal.aborted && monitor.noteRelate(opened))
  // The minds of a visit's first heat open once the course is on the screen (loadScene), behind the line-up
  // card and during the countdown (stepRace). Later ones are asked for before the terrain takes the page.
  const minds = relateIn && openFieldMinds(run.heat, lines.value, brains, relateIn, signal, difficulty)
  await relateIn?.send(minds)
  signal.throwIfAborted()
  await world.load(race)
  signal.throwIfAborted()
  // Practice shoots in the forecast it was given (#325).
  if (drill) chooseWeather(practice.weather ?? 0)
  // What was asked of the engine beside the course is not part of the first countdown draw.
  if (__RELATE__ && phases) relate?.spent()
  world.setRivals(run.rivals, run.heat?.player, run.heat && livePlaces(run.heat))
  world.setLivery(riding?.palette)
  hudField?.dispose()
  hudField = fieldHud($('hud'), run)
  world.raceCamera = new RaceCamera(
    options,
    run.heat,
    run.rivals.map((r) => r.race),
  )
  finish = finish?.dispose() ?? null
  world.stage = null
  placeTrace = run.heat ? new PlaceTrace() : null
  // With a heat the tape records the field beside the player (#56).
  tape = new ReplayTape(race, run.heat)
  // Rival sound events in tape time, for replay. They are not written to tape files.
  tape.sounds = []
  if (!drill)
    sessionLog?.start(race, {
      options,
      touch: mobile(),
      pad: Array.from(navigator.getGamepads?.() ?? []).some(Boolean),
      tour: tour.active,
    })
  sound.begin(race.course)
  set('routeName', race.course.name)
  document
    .querySelectorAll('#progress b')
    .forEach((b, i) => (b.style.left = (100 * race.course.ranges[i]) / race.course.length + '%'))
  const record = recordKey({
    course: race.course,
    format: eventFormat,
    rules: eventRules,
    assisted: !!race.assisted,
  })
  // Practice keeps no best (#325).
  set('best', drill ? 'Practice' : bestLabel(eventRules) + ' ' + personalBest(record).toLocaleString('en-US'))
  set('event', '')
  set('notice', '')
  set('count', '3')
  show('hud')
  show('pause')
  settings.layout()
  touch.calibrate()
  show('fullscreen', !mobile() && document.fullscreenEnabled)
  centreAim()
  frame = 0
  hudDelta = 0
}
$('start').onclick = chooseRider

// The bench page: no menus, one seeded heat drawn at a fixed step, then a JSON report.
async function benchPage() {
  await ready
  if (!atlas) throw new Error('The terrain did not load')
  const [{ World }, { benchOptions, runBench }] = await Promise.all([worldModule, import('./frame-trial.js')])
  await document.fonts.ready
  const bench = benchOptions(query, atlas.courses)
  graphics.configure(bench.quality, false)
  loading = true
  world = new World($('view'), atlas.places, graphics.detail)
  show('view')
  show('titleScene', false)
  nav.hidden = true
  hideMenu()
  const overlay = phases && ((ts, times, counts) => monitor.frame(ts, graphics, world, times, counts))
  const report = await runBench(world, bench, { overlay })
  window.benchReport = report
  const out = document.createElement('pre')
  out.id = 'benchReport'
  out.hidden = true
  out.textContent = JSON.stringify(report)
  document.body.append(out)
  console.info('bench', JSON.stringify(report))
}
if (benching)
  benchPage().catch((e) => {
    console.error(e)
    window.benchReport = { error: String(e?.message ?? e) }
  })
function menu() {
  if (race && race.phase !== 'done') sessionLog?.quit(race, 'menu')
  settleCircuit()
  circuitHeat = null
  sceneStart.abort()
  freeMinds()
  relateWorlds?.free()
  releaseFlight()
  if (tour.active) tour.exit()
  paused = false
  practice = null
  closeCard()
  run?.session?.close()
  race = tape = run = stories = null
  clearImpact()
  hudField = hudField?.dispose()
  finish = finish?.dispose() ?? null
  hold = null
  if (world) world.raceCamera = world.stage = null
  show('watchReplay', false)
  resetInput()
  world?.dispose()
  sound.mix('menu')
  show('view', false)
  show('hud', false)
  show('pause', false)
  show('fullscreen', document.fullscreenEnabled)
  // The run may have earned the course card's rifle badge (#326).
  atlas?.onPreview(atlas.selected)
  showTitle()
  hideMenu()
  if (relateFetch) restOnTitle()
}
function clearImpact() {
  impactFeel.clear()
  impactFlash.style.opacity = '0'
}
function freeze() {
  clearImpact()
  // A range card (#325) lies over every panel, so a pause, the map or replay dismisses it.
  closeCard()
  paused = true
  resetInput()
  world?.speedLines?.set(0)
  sound.mix('pause')
}

function resume() {
  if (world?.contextLost) return
  paused = false
  graphics.reset()
  phases?.reset()
  hideMenu()
  resetInput()
  last = performance.now()
}
// moment: a key moment of the results story to loop (#66); a click passes an event instead.
function openReplay(moment) {
  if (replay || !race || loading || !tape?.duration) return
  const fromMenu = paused
  const finished = race.phase === 'done'
  tape.record(race, 0, world, true)
  freeze()
  hideMenu()
  show('hud', false)
  nav.hidden = true
  monitor.hide()
  replayDelta = 0
  replay = new ReplayView(tape, finished, () => {
    monitor.hide()
    atlas.closeReplayTrack()
    replay.close()
    replay = null
    if (__RELATE__) debug?.replay(false)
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
  // With cinematic cameras off, replay starts on the player rather than automatic cuts (#187).
  if (__RELATE__) debug?.replay(true)
  replay.autoCuts(options.cinematic !== false)
  // The run map panel (#299): follows the playhead; a tap on the track seeks there.
  atlas.replayTrack(
    replay,
    tape,
    hudField?.others().map((o) => o.colour),
  )
  if (fromMenu && !finished) $('replayExit').firstElementChild.textContent = 'Paused menu'
  if (moment?.type === 'story') replay.highlight(moment)
}
$('watchReplay').onclick = openReplay

// The practice range's picker (#325). back: where Back returns to.
async function openPractice(back) {
  await ready
  const [kit, ui] = await Promise.all([practiceKit(), import('./practice-ui.js')])
  const grades = kit.openGrades(profile.records().bests)
  const here = race && atlas?.courses.find((c) => c.id === race.course.id)
  const start = practiceSetup ?? (here && { grade: gradeOf(here).grade })
  ui.practicePicker({
    panel,
    el: $('panel'),
    grades,
    setup: start ?? {},
    names: courseNames,
    forecasts,
    onStart(setup) {
      practiceSetup = setup
      const course = atlas.courses.find((c) => c.id === kit.courseOfGrade(setup.grade))
      if (race && race.phase !== 'done' && !practice) sessionLog?.quit(race, 'menu')
      loadScene('ski', course, setup)
    },
    onBack: back,
  })
}
$('practiceRange').onclick = () => openPractice(hideMenu)
function pause() {
  if (loading || hold || (!race && !air) || race?.phase === 'done') return
  freeze()
  const { nearest, distance } = air?.contact.reading ?? {}
  const atBase = air?.flight.model && nearest.role === 'base' && distance < 300
  if (air)
    return panel(
      'Heli-Ski Tour',
      'Paused',
      whereAmI(air.flight.x, air.flight.z, air.flight.y) + checkpoint(),
      [
        ['Resume', resume],
        ...(air.school ? [] : [['Flight map', openMap]]),
        ...(air.flight.model && !air.school ? [['Leg briefing', () => briefing(true)]] : []),
        ...(air.log ? [['Logbook', () => openLogbook(pause)]] : []),
        ...(atBase || air.school ? [['Flight school', () => openSchool(pause)]] : []),
        ['Game settings', settings.open],
        ['Sound mix', openMixer],
        ['Main menu', menu],
      ],
      resume,
    )
  // Practice (#325) has no run to restart, replay or map.
  if (practice)
    return panel(
      'Range practice · ' + race.course.name,
      'Paused',
      '',
      [
        ['Resume', resume],
        ['Change range', () => openPractice(pause)],
        ['Game settings', settings.open],
        ['Sound mix', openMixer],
        ['Main menu', menu],
      ],
      resume,
    )
  panel(
    race.course.name,
    'Paused',
    whereAmI(...whereSkier()) + (tour.active ? checkpoint() : ''),
    [
      ['Resume', resume],
      ...(tape?.duration ? [['Instant replay', openReplay]] : []),
      ...(__RELATE__ && debug?.view ? [['Rider minds', () => showMind()]] : []),
      ['Game settings', settings.open],
      ['Course map', openMap],
      ['Weather', openWeather],
      ['Wildlife guide', () => browseGuide(0, true)],
      ['Forest guide', () => browseGuide(0)],
      // The practice range (#325), on this course's grade, away from the tour and the circuit.
      ...(tour.active || circuitHeat ? [] : [['Range practice', () => openPractice(pause)]]),
      ['Sound mix', openMixer],
      ['Restart run', restart],
      ...captureAction(),
      ...playtestAction(pause),
      ['Main menu', menu],
    ],
    resume,
  )
}
// The pause menu's "Where am I" line (#297): district, valley, height and side of the Divide.
function whereAmI(x, z, height) {
  return '<p class="whereAmI">' + atlas.whereAmI(x, z, height) + '</p>'
}
function whereSkier() {
  const p = race.course.at(race.d)
  return [p.x, p.z, p.y]
}
// The lookout runs the weather clock while race physics and scoring
// remain paused. A new run always starts with changing conditions.
function chooseWeather(mode) {
  world.mode = mode
  // The range wind follows the forecast's gusts (#314), for every rider of a heat alike.
  for (const r of run?.heat ? run.heat.riders.map((x) => x.race) : [race]) if (r?.winds) r.weather = mode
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
  set('weatherPlace', race.course.name + '  ·  ' + heightText(race.course.at(race.d).y))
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
    wild ? 'Drag to orbit  ·  Race paused' : race.course.name + '  ·  ' + heightText(stop.altitude),
  )
  set('guideName', stop.name)
  atlas.guide(stop.name, race.course, wild)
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
  if ((!race && !air) || air?.school || !$('atlas').hidden) return
  const onClose = paused ? pause : resume
  freeze()
  let picked
  if (air)
    atlas.openFlight({
      flight: air.flight,
      target: tour.objective,
      completed: tour.completed,
      onGuide: (id) => (picked = tour.target(id)),
      onClose: () => (picked ? briefing(false, onClose) : onClose()),
      names: air.names,
      onNames: (value) => (air.names = value),
      path: air.autopilot.isActive ? air.autopilot.route.points : null,
    })
  else atlas.open({ course: race.course, distance: race.d, lateral: race.lateral, onClose })
}
$('pause').onclick = pause
$('navmap').onclick = openMap
// Stores what the player's own run set and returns the best before it.
function keepRun() {
  // A test's piloted run (?e2e) reads the best and sets one only with ?best.
  const record = recordKey({
    course: race.course,
    format: eventFormat,
    rules: eventRules,
    assisted: !!race.assisted,
  })
  const prev = personalBest(record, e2e && !e2e.best ? 0 : race.score)
  // The range records (#326): best clean stages and clean runs per course and rules version, an
  // assisted run apart. A test's piloted run keeps none.
  if (!e2e && race.rangeLog && rangeStats) {
    profile.data.range = rangeStats.addRanges(profile.data.range, {
      course: race.course,
      rules: eventRules,
      assisted: !!race.assisted,
      rangeLog: race.rangeLog,
    })
    profile.save()
  }
  return prev
}
function results() {
  clearImpact()
  paused = true
  resetInput()
  sound.mix('results')
  const prev = keepRun()
  sound.speak(race.score > prev ? 'best' : 'finish')
  resultsPanel(prev)
  if (__RELATE__ && run?.heat) {
    career?.afterHeat()
    quick?.again()
    warmRelate()
  }
}
// The results panel alone, so the playtest log can return to it without saving or speaking again.
function resultsPanel(prev) {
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
    ...(race.ruleset.leaps ? [['Animals jumped', race.leaps]] : []),
    ...(race.contact ? [['Tree strikes', race.treeHits]] : []),
    ['Time bonus', '+' + race.bonus],
  ]
  function nextRun() {
    atlas.selected = nextCourse(atlas.courses, race.course)
    atlas.preview()
    quickRun()
  }
  const complete = tour.active && tour.complete
  const summary = complete
    ? '<div class="tourSummary">' +
      lines
        .map((l) => {
          const { points, grade } = tour.completed.get(l.id)
          return '<div>' + runNumber(l) + ' ' + l.name + '<b>' + grade + ' · ' + points + '</b></div>'
        })
        .join('') +
      (log?.summary(tour) ?? '') +
      '</div>'
    : ''
  panel(
    race.course.name + ' · ' + alongText(race.course.km * 1000),
    complete
      ? 'Tour complete'
      : race.score > prev
        ? 'New ' + bestLabel(eventRules).toLowerCase() + '!'
        : 'Run complete',
    (challenge && run.heat
      ? challengeHtml(challenge.finish(run.heat.player), time)
      : run.heat
        ? '<div class="standings" id="standings">' +
          standingsTable(run.results(), run.settled, time) +
          '</div><div class="heatStory" id="heatStory"></div>'
        : '') +
      '<div class="result">' +
      items.map(([label, n]) => '<div><small>' + label + '</small><b>' + n + '</b></div>').join('') +
      '</div>' +
      (tape?.duration ? '<div class="runMap" id="runMap"></div>' : '') +
      atlas.placeCardHtml(race.course, { map: tape?.duration ? null : 'placeMap' }) +
      // The graded range's shooting (#326): a line per stage, then the summary.
      (rangeStats?.shootingHtml(race.rangeLog, { timed: !!race.timed, assisted: !!race.assisted }) ?? '') +
      (tour.active ? checkpoint() : '') +
      summary,
    circuitHeat && run.heat
      ? [
          ['Continue', continueCircuit],
          ['Watch replay', openReplay],
          ...captureAction(),
          ...playtestAction(() => resultsPanel(prev)),
          ['Main menu', menu],
        ]
      : [
          ['Watch replay', openReplay],
          ['Run again', restart],
          ...(complete
            ? [
                ['Keep flying', board],
                ['New tour', newTour],
              ]
            : tour.active
              ? [['Fly to next run', board]]
              : [['Next course', nextRun]]),
          ...captureAction(),
          ...playtestAction(() => resultsPanel(prev)),
          ['Main menu', menu],
        ],
  )
  if (__RELATE__) run?.knew?.show($('standings'))
  atlas.drawPlaceMap($('panel'), race.course)
  if ($('runMap'))
    atlas.runMap($('runMap'), tape, {
      // The stored best ghost (ADR 0042) as the run started, so a new best is still compared.
      ghost: challenge?.ghost?.source === 'best' ? challenge.ghost : null,
      rules: eventRules,
      colours: hudField?.others().map((o) => o.colour),
      title: race.course.name,
      time: time(race.elapsed),
    })
  showStory()
}
// Under the graded range: where the pointer points on the bank in target units, once it has moved
// since the last call, or null. The mouse sets the aim directly, with no pointer lock (#320).
function pointerAim() {
  if (aim.x === sent.x && aim.y === sent.y) return null
  const to = world.rangeAim(aim)
  if (!to) return null
  sent.x = aim.x
  sent.y = aim.y
  aimDevice = aim.touch ? 'touch' : 'mouse'
  return to
}
// Controller rumble (#320), with the setting on: [milliseconds, strong, weak] for a heartbeat
// while the breath is held and for a shot.
const RUMBLE = { beat: [45, 0.12, 0.3], shot: [90, 0.65, 0.4] }
function rumble([duration, strongMagnitude, weakMagnitude]) {
  if (!options.rumble || replay) return
  try {
    readPad()
      ?.vibrationActuator?.playEffect?.('dual-rumble', { duration, strongMagnitude, weakMagnitude })
      ?.catch?.(() => {})
  } catch {
    /* No rumble on this pad. */
  }
}
// The device that last moved the aim at a graded range, for the grade's assist (#320).
let aimDevice = 'mouse'
// The player's aim assist for this grade and device, with the Aim assist setting (#320), as
// stepRange takes it, or null. Pure target units: no window size or DOM decides a hit.
function aimHelp() {
  const s = race.shooting
  const a = assistFor(s.grade.assist, aimDevice, options.assist)
  return a && { ...a, radius: s.grade.radius, hits: race.targets }
}
// Alt held slows keys and stick to a quarter of the rate, for a fine correction (#320).
const FINE = 0.25
// Under the graded range: Race's aim input from the pointer, or the keys and pad as rates.
function rangeInput() {
  if (!race.shooting || race.phase !== 'range') return null
  const to = pointerAim()
  if (to) return { to, assist: aimHelp() }
  const kx =
    Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'))
  const ky =
    Number(keys.has('ArrowUp') || keys.has('KeyW')) - Number(keys.has('ArrowDown') || keys.has('KeyS'))
  const ax = kx + padAim.x
  const ay = ky - padAim.y
  if (ax || ay) {
    aim.touch = false
    aimDevice = kx || ky ? 'keys' : 'pad'
  }
  const rate = keys.has('AltLeft') || keys.has('AltRight') ? FINE : 1
  return { ax: clamp(ax, -1, 1) * rate, ay: clamp(ay, -1, 1) * rate, assist: aimHelp() }
}
// The breath bar: under range 1 the five seconds of Steady left; under the graded range (#310)
// the held breath's window draining, then its strain in red, and full while breathing freely.
function breathBar(r) {
  const bar = document.querySelector('.steady')
  const s = r.shooting
  let width = clamp(r.focus * 20, 0, 100)
  if (s) {
    const left = clamp(1 - s.heldFor / s.grade.breath, 0, 1)
    width = s.strain > 0 ? 100 * s.strain : s.held ? 100 * left : s.lock ? 0 : 100
  }
  bar.classList.toggle('strain', !!s && s.strain > 0)
  bar.firstChild.style.width = width + '%'
}
// The graded range's wind as plain text, on grades with wind (#314), until #319 redesigns the
// HUD: its strength in metres a second and the way it blows.
const WIND_SPEED = 6
function rangeReadout(r) {
  const s = r.shooting
  if (!s || r.phase !== 'range' || !(s.grade.wind.mean || s.grade.wind.gust)) return ''
  const w = s.wind
  const wind =
    inUnits('Wind ' + (Math.abs(w) * WIND_SPEED).toFixed(1) + ' m/s ') +
    (Math.abs(w) < 0.05 ? '·' : w > 0 ? '→' : '←')
  // The sight (#315): zeroed by the game, or the player's clicks, right positive.
  const clicks = r.clicks + (r.clickQueue ?? 0)
  const sight =
    r.zero === 'auto'
      ? 'Sight zeroed'
      : 'Sight ' + (clicks ? Math.abs(clicks) + (clicks > 0 ? ' R' : ' L') : '0') + ' · ' + clickHint()
  return wind + ' · ' + sight
}
// The graded range's panel (#319): the stage and what is new for two seconds; the pulse with a
// trace of the breath and a bar that fills to the end of a held breath's window, then turns to
// strain; the magazine's five rounds and the spares; the five targets; the wind and the sight's
// clicks from grade 4; and the clock's last eight seconds alone, or the gap to the rider ahead in a
// heat. The penalty loop has a line of its own, clear of the middle of the view.
const TRACE = 48
const trace = []
let tracedAt = -1,
  rangeKey = null,
  rangesSeen = 0,
  gapAt = -Infinity,
  gapText = ''
// Hints go after the player's third range of a session.
const HINT_RANGES = 3
function drawGraded(r, loopLine) {
  const s = r.shooting
  const ranging = r.phase === 'range'
  show('gradedHud', ranging)
  set('gLoop', ranging ? '' : loopLine)
  show('gLoop', !ranging && !!loopLine)
  if (!ranging) return
  // A new range this session: the first frame of each counts once.
  if (rangeKey?.race !== r || rangeKey.count !== r.rangeLog.length) {
    rangeKey = { race: r, count: r.rangeLog.length }
    if (!replay) rangesSeen++
    trace.length = 0
  }
  const index = r.next
  const fresh = s.t < 2
  show('gHead', fresh)
  if (fresh) {
    set('gName', rangeName({ next: index, stage: STAGES[index] }))
    set('gIntro', r.setup.intro ?? '')
  }
  // The pulse, and a beat on each step of the heart.
  set('gBpm', String(Math.round(r.bpm)))
  $('gBpm').classList.toggle('beat', !!s.beat)
  if (s.t - tracedAt >= 3 / TRACE || s.t < tracedAt) {
    tracedAt = s.t
    trace.push(s.breath)
    if (trace.length > TRACE) trace.shift()
  }
  $('gTrace').firstElementChild.setAttribute(
    'points',
    trace.map((b, i) => i + (TRACE - trace.length) + ',' + (8 - b * 6).toFixed(1)).join(' '),
  )
  const window = s.grade.breath
  const bar = $('gBreath')
  const over = s.held && s.heldFor > window
  bar.classList.toggle('strain', over || s.strain > 0)
  bar.classList.toggle('window', inWindow(s))
  bar.firstChild.style.width =
    (s.held ? 100 * clamp(s.heldFor / window, 0, 1) : s.strain > 0 ? 100 * s.strain : 0) + '%'
  // The magazine: five rounds, a gap, then the spares, the one being loaded pulsing.
  const spares = (r.rounds ?? 5) - 5
  const mag = $('gMag')
  if (mag.childElementCount !== 5 + spares + (spares ? 1 : 0)) {
    mag.replaceChildren()
    for (let i = 0; i < 5; i++) mag.append(document.createElement('i'))
    if (spares) {
      mag.append(document.createElement('span'))
      for (let i = 0; i < spares; i++)
        mag.append(Object.assign(document.createElement('i'), { className: 'spare' }))
    }
  }
  const fired = 5 - r.magazine
  const sparesFired = spares - r.spares
  ;[...mag.querySelectorAll('i')].forEach((el, i) => {
    const spent = i < 5 ? i < fired : i - 5 < sparesFired
    el.classList.toggle('spent', spent)
    el.classList.toggle('loading', i === 5 + sparesFired && r.chamber === 'loading')
  })
  mag.setAttribute(
    'aria-label',
    r.magazine + ' rounds in the magazine' + (spares ? ', ' + r.spares + ' of ' + spares + ' spares' : ''),
  )
  // The targets: black while standing, white with a tick once hit.
  const hits = r.targets.filter(Boolean).length
  ;[...$('gTargets').children].forEach((el, i) => {
    el.classList.toggle('hit', r.targets[i])
    el.textContent = r.targets[i] ? '✓' : ''
  })
  $('gTargets').setAttribute('aria-label', hits + ' of 5 targets hit')
  // The wind from grade 4, with its side and strength, and the sight's clicks or zeroed.
  const windy = s.grade.grade > 3 && !!(s.grade.wind.mean || s.grade.wind.gust)
  show('gWind', windy)
  if (windy) {
    const w = s.wind
    const half = Math.abs(w) < 0.05 ? 0 : 5 + 15 * Math.min(1, Math.abs(w))
    const d = Math.sign(w)
    $('gArrow').firstElementChild.setAttribute(
      'd',
      half
        ? `M${-d * half} 0H${d * half}M${d * (half - 5)} -4L${d * half} 0L${d * (half - 5)} 4`
        : 'M-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0',
    )
    $('gWind').setAttribute(
      'aria-label',
      inUnits('Wind ' + (Math.abs(w) * WIND_SPEED).toFixed(1) + ' m/s ') +
        (half ? (w > 0 ? 'to the right' : 'to the left') : ''),
    )
    const clicks = r.clicks + (r.clickQueue ?? 0)
    set(
      'gClicks',
      r.zero === 'auto' ? 'zeroed' : clicks < 0 ? '◄ ' + -clicks : clicks > 0 ? '► ' + clicks : '0',
    )
    $('gClicks').title = r.zero === 'auto' ? 'Sight zeroed for the wind' : 'Sight clicks · ' + clickHint()
  }
  // The clock alone in its last eight seconds; in a heat, the gap to the rider ahead.
  const clockEl = $('gClock')
  if (r.heatClock) {
    if (run?.heat && !challenge && clock - gapAt >= 0.5) {
      gapAt = clock
      const ahead = position(run.heat).ahead
      gapText = ahead == null ? '' : '▲ ' + ahead.toFixed(1) + ' s'
    }
    set('gClock', challenge ? '' : gapText)
    clockEl.classList.remove('low')
  } else {
    set('gClock', r.clock <= 8 ? r.clock.toFixed(1) + ' s' : '')
    clockEl.classList.toggle('low', r.clock <= 8)
  }
  show('gClock', !!clockEl.textContent)
  // One short hint at a time, and none after the third range of a session; loading and leaving
  // always say how.
  const choose = !!s && r.magazine === 0 && !r.targets.every(Boolean)
  const touchy = mobile()
  let hint = ''
  if (choose && r.chamber === 'empty') hint = touchy ? 'Load a spare, or leave' : 'R load · Enter leave'
  else if (choose && r.chamber === 'loading') hint = 'Loading'
  else if (rangesSeen <= HINT_RANGES)
    hint =
      !r.shotTimes.length && !s.held && s.t < 6
        ? touchy
          ? 'Hold Breath to steady'
          : 'Hold Shift to hold your breath'
        : touchy
          ? options.aim === 'tap'
            ? 'Tap to shoot'
            : 'Lift to fire'
          : 'Click or Space to fire'
  set('gHint', hint)
  show('gHint', !!hint)
  // Practice (#325): the set, the hit rate and the average group.
  const drill = run?.practice ? run.line() : ''
  set('gPractice', drill)
  show('gPractice', !!drill)
}
// How to click the sight on this device (#315).
function clickHint() {
  if (mobile()) return '◀ ▶'
  const { clickLeft, clickRight } = options.bindings.keys
  return keyName(clickLeft[0] ?? 'BracketLeft') + ' ' + keyName(clickRight[0] ?? 'BracketRight')
}
// Load and Leave (#316), by touch or mouse, only while the magazine is empty.
$('loadSpare').onpointerdown = (e) => {
  e.preventDefault()
  if (!paused && race?.phase === 'range') race.load()
}
$('leaveRange').onpointerdown = (e) => {
  e.preventDefault()
  if (!paused && race?.phase === 'range') race.leave()
}
// The touch sight buttons (#315): a press clicks once and never moves the aim.
for (const [id, dir] of [
  ['clickLeft', -1],
  ['clickRight', 1],
])
  $(id).onpointerdown = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!paused && race?.phase === 'range') race.click(dir)
  }
// The graded range's sight (#318): the front ring is this many times the stage's hit radius, so
// an aimed target sits inside it; the rear aperture is a wide ring around it, and the view outside
// it is darkened.
const FRONT_RING = 1.6
let sightSize = null
function drawSight(p, s) {
  const front = Math.max(7, world.rangeScale(FRONT_RING * s.grade.radius))
  const short = Math.min(innerWidth, innerHeight)
  const rear = clamp(4 * front, 0.17 * short, 0.42 * short)
  const size = Math.round(front) + ':' + Math.round(rear)
  const el = $('sight')
  if (size !== sightSize) {
    sightSize = size
    el.style.setProperty('--front', Math.round(front) + 'px')
    el.style.setProperty('--rear', Math.round(rear) + 'px')
  }
  el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'
}
function point() {
  if (race.shooting) {
    // The sight from Race, projected through the bank. With reduce motion the rings hold still on
    // the aim and the view moves by the hold instead (world.sightHold).
    const s = race.shooting
    const p = world.rangePoint(options.reduceMotion ? s.aim : sight(s)) ?? { x: aim.x, y: aim.y }
    drawSight(p, s)
    return world.rangePoint(sight(s)) ?? p
  }
  // aimSway (#161): Steady's 0.13 under rules 1 and 2; effort and a held breath under rules 4.
  const scale = world.discs[0].r * (race.bpm - 60) * 0.011 * race.aimSway
  const x = aim.x + scale * Math.sin(clock * 2.6),
    y = aim.y + scale * 0.58 * Math.sin(clock * 3.42)
  const p = touch.point({ x, y }, world, race)
  $('cross').style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'
  return p
}
function fire() {
  if (rangeCard) return closeCard()
  if (paused || race?.phase !== 'range') return
  if (race.shooting) {
    // Race decides the hit in target units at the stage's own radius on every device (#320): a
    // pointer's point takes the grade's assist first. A press while the bolt cycles, or the rifle
    // is not ready, is a dry click and spends nothing (#312).
    const to = pointerAim()
    const help = to && aimHelp()
    const i = race.fire({ to: help ? assistAim(to, help, help.radius, help.hits) : to })
    // The crack, plink and thud come from the range's cues (#322) as the step takes the shot.
    if (i === null) sound.fx('dry')
    else rumble(RUMBLE.shot)
    return
  }
  if (race.cooldown > 0) return
  if (!world.discs) return
  const { x, y } = point()
  const i = world.discs.findIndex((d) => Math.hypot(d.x - x, d.y - y) < d.r * (mobile() ? 1.3 : 1))
  if (i === -1 || race.targets[i]) sound.fx('shot')
  const d = world.discs[i]
  if (d) race.shoot(i, (x - d.x) / d.r, (d.y - y) / d.r)
  else race.shoot(-1)
}
// The graded range's own actions by key or button code (#315): sight clicks.
// Loading a spare and leaving (#316) too.
function rangeAction(code) {
  if (race?.phase !== 'range' || !race.shooting) return false
  if (spareKeys.load.includes(code)) race.load()
  else if (spareKeys.leave.includes(code)) race.leave()
  else return clickSight(code)
  return true
}
function clickSight(code) {
  const dir = sightKeys.left.includes(code) ? -1 : sightKeys.right.includes(code) ? 1 : 0
  if (dir) race.click(dir)
  return !!dir
}
function press(code, key = code) {
  if (paused || !race || loading) return
  // A range card (#325) waits for fire.
  if (rangeCard) return code === 'Space' && closeCard()
  if (latches(options, code) && race.phase !== 'range') keys.toggle(code)
  else keys.keyboard.add(key)
  if (rangeAction(code)) return
  if (code === 'Space') {
    if (race.phase === 'range') fire()
    else race.jump()
  }
  if (bindings[code]) race.trick(bindings[code])
  // The next signature trick in a Rush window (#158).
  if (code === signatureKey) race.trick(race.nextSignature?.())
}
window.addEventListener('keydown', (e) => {
  if ($('setup').open || loading) return
  if (finish?.active && !replay && !e.repeat && finish.key(e.code)) return e.preventDefault()
  if (hold && !e.repeat && hold.key(e.code)) return e.preventDefault()
  if (!$('overlay').hidden && menuKey($('panel'), e.code)) return e.preventDefault()
  // The finish flow (#186) takes no other keys: the map, pause or a trick would close its board.
  if ((finish?.active || hold) && !replay) return
  if (air) {
    if (!paused) {
      pilot.keydown(e)
      if (e.code === 'Enter' || e.code === 'Space') skipStage()
    } else if (!e.repeat && !$('atlas').hidden) {
      if (e.code === 'Escape' || e.code === 'KeyM') atlas.close()
      else if (e.code === 'KeyN') $('mapNames').click()
    } else if (!e.repeat && !air.drop && (e.code === 'Escape' || e.code === 'KeyP')) {
      if ($('mixMute')) pause()
      else resume()
    }
    return
  }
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
  if (__RELATE__ && debug && replay && !$('overlay').hidden && e.code === 'Escape') {
    debug.view?.hide()
    return e.preventDefault()
  }
  if (__RELATE__ && debug && !e.repeat && $('overlay').hidden && debug.key(e.code)) return e.preventDefault()
  if (replay) {
    replay.key(e)
    return
  }
  // Rebound keys (#189) reach the race as the codes it reads. Escape and menu keys pass through.
  // At a graded range its own actions take their keys (#320): Load shares R with the cork, the
  // clicks Z and C with the front flip and rodeo.
  const code = mapKey(options.bindings, e.code, race?.shooting && race.phase === 'range' ? 'range' : 'snow')
  if (
    code === 'KeyI' &&
    race &&
    !finish?.active &&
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
    // The panel it opens focuses its first button, which must not take this Enter too.
    if (e.code === 'Enter' && $('overlay').hidden && document.activeElement === document.body) {
      e.preventDefault()
      titleAction()
    }
    return
  }
  if (code === null) return
  if (['Space', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(code)) e.preventDefault()
  // Alt slows the aim at a range (#320), and must not open the browser's menu.
  if (race.phase === 'range' && (e.code === 'AltLeft' || e.code === 'AltRight')) e.preventDefault()
  if (e.repeat) return
  if (code === 'KeyM') openMap()
  else if (code === 'KeyP') pause()
  else press(code, e.code)
})
window.addEventListener('keyup', (e) => (air ? pilot.keyup(e) : keys.keyboard.delete(e.code)))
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
  key.id = 'key-' + type
  $('trickKeys').append(key, move.name)
}
// Hints name the player's own keys (#189).
const keyHint = (id) => keyName(options.bindings.keys[id][0])
function keyHints() {
  for (const type of Object.keys(moves)) $('key-' + type).textContent = keyHint(type)
}
keyHints()
window.addEventListener('resize', () => {
  touch.clear()
  touch.calibrate()
  world?.resize()
  if (air?.drop) drawFlight()
  if (replay) return replay.resize()
  if (race && !loading && guideIndex === null && !weatherView) {
    world.render(clock)
    centreAim()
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
    const { text, caution } = surface(s)
    set('surface', inUnits(text))
    $('surface').classList.toggle('caution', caution)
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
  const fork = r.warningKind === 'fork'
  $('notice').classList.toggle('forest', fork)
  const jumpKey = mobile() ? 'Jump' : keyHint('jump')
  set(
    'notice',
    fork
      ? inUnits(r.warning)
      : flight
        ? ''
        : r.approach
          ? r.launchReady
            ? 'Loaded!'
            : 'Hold ' + jumpKey + ' for big air'
          : inUnits(r.warning),
  )
  if (!flight) return
  const last = a.rot.at(-1)
  const remain = a.duration - a.t,
    timing = remain <= stompWindow
  if (mobile()) {
    $('leap').classList.add('inFlight')
    $('leap').classList.toggle('early', !!a.attempt && !a.stomp)
    $('leap').style.setProperty('--progress', Math.min(1, a.t / (a.duration - stompWindow)) * 360 + 'deg')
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
  const queued = a.queue.map((k) => allMoves[k].name).join(' + ')
  const title = last ? allMoves[last.type].name : a.large ? 'XL air' : a.ramp ? 'Big air' : 'Freestyle'
  set('airStats', (a.preload ? 'Loaded  /  ' : '') + short(r.lift) + '  ·  ' + remain.toFixed(1) + 's')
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
        : 'Try ' + ['spin', 'flip', 'cork'].map(keyHint).join(' + '),
  )
  landingZone.style.width = (100 * stompWindow) / a.duration + '%'
  landingCursor.style.left = (100 * a.t) / a.duration + '%'
  const cue = mobile() ? 'Tap Land' : keyHint('jump')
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
  // Under rules 2 a move that cannot finish before landing ends in a wipeout (#263).
  $('combo').classList.toggle('overrun', r.overrunning)
  $('leap').classList.toggle('ready', a.stomp || (!a.attempt && timing && !!last))
  for (const k in moves) $('key-' + k).classList.toggle('on', last?.type === k)
}
// The last jostle the player felt (#263), and a short shake of the skiing HUD for it.
let jostled = null
// The class comes off when the shake ends, or a later show of the hidden HUD would replay it.
function flinch() {
  const hud = $('ski')
  hud.classList.remove('flinch')
  void hud.offsetWidth
  hud.classList.add('flinch')
  hud.addEventListener('animationend', () => hud.classList.remove('flinch'), { once: true })
}
function drawHUD(dt) {
  const r = race,
    range = r.phase === 'range' || r.phase === 'leaving'
  show('range', range)
  show('ski', !range)
  drawPlace(r, range)
  hudField?.draw(r, clock, range)
  set('timer', time(r.elapsed))
  set('points', r.score.toLocaleString('en-US'))
  $('fill').style.width = (100 * r.d) / r.course.length + '%'
  set('count', r.phase === 'count' ? String(Math.ceil(r.count)) : '')
  if (noticeUntil < clock) set('event', '')
  // Down after a wipeout (#148, rules 2): once a reset is allowed, say how to get up early.
  // It takes over from the fall's own notice: a plain fall's recovery outlasts the notice only just.
  if (r.down && r.down.t >= wipeout.reset) {
    set('event', 'Down · ' + (mobile() ? 'tap Jump' : 'press ' + keyHint('jump')) + ' to get up')
    noticeUntil = clock + 0.1
    $('event').classList.add('bad')
  }
  if (range) {
    // Under the graded range Race moves the aim (rangeInput); otherwise it is screen pixels here.
    if (!r.shooting) {
      const dx =
        Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'))
      const dy =
        Number(keys.has('ArrowDown') || keys.has('KeyS')) - Number(keys.has('ArrowUp') || keys.has('KeyW'))
      aim.x = clamp(aim.x + dx * innerWidth * 0.48 * dt, 0, innerWidth)
      aim.y = clamp(aim.y + dy * innerHeight * 0.55 * dt, 0, innerHeight)
      if (dx || dy) aim.touch = false
    }
    touch.scope(point(), world.renderer.domElement)
    // On the penalty loop (#317) the view follows the rider, so the sight is put away. The graded
    // range draws its rings (#318) in place of the cross.
    const onLoop = !!r.shooting && !!loopAt(r, r.penalty)
    $('cross').style.visibility = onLoop ? 'hidden' : ''
    show('cross', !r.shooting)
    show('sight', !!r.shooting && !onLoop)
    const next = r.next + Number(r.phase === 'range')
    // The graded range names the stage (#313), from the range's index so a replay names it too.
    const label = race.shooting ? rangeName({ next: next - 1, stage: STAGES[next - 1] }) : 'Range 0' + next
    set('rangeNum', label + ' · ' + Math.round(r.bpm) + ' bpm')
    const held = holdLeft(r)
    // Under the graded range the hold is the penalty loop (#317), with the laps still to skate.
    const laps = r.shooting && held && Math.ceil(held / r.missPenalty - 1e-6)
    set(
      'rangeTime',
      r.phase === 'range'
        ? r.clock.toFixed(1) + 's'
        : !held
          ? ''
          : laps
            ? 'Penalty loop · ' + laps + (laps > 1 ? ' laps · ' : ' lap · ') + held.toFixed(1) + 's'
            : 'Hold ' + held.toFixed(1) + 's',
    )
    // The loop's longer line fits a phone's width.
    $('rangeTime').classList.toggle('loop', !!laps && r.phase === 'leaving')
    set('hits', r.targets.filter(Boolean).length + ' / 5 targets')
    // Rounds left and spent, out of the rules' magazine: eight alone, five in a heat (ADR 0036),
    // or under the graded range five and the grade's spares (#309).
    set('rounds', '▮ '.repeat(r.ammo) + '· '.repeat((r.rounds ?? r.ruleset.ammo) - r.ammo))
    set('rangeWind', rangeReadout(r))
    // The sight's touch buttons (#315), only where the player clicks the sight. Each click sounds
    // from the range's cues (#322).
    show('sightClicks', r.phase === 'range' && r.zero === 'manual')
    breathBar(r)
    set(
      'fireHint',
      mobile()
        ? options.aim === 'tap'
          ? 'Tap to shoot'
          : 'Lift to fire'
        : 'Click or Space to fire · Hold Shift to hold your breath',
    )
    // A spare to load or the range to leave (#316): the buttons and a hint, only then.
    const choose = r.phase === 'range' && !!r.shooting && r.magazine === 0 && !r.targets.every(Boolean)
    show('loadSpare', choose && r.chamber === 'empty')
    show('leaveRange', choose)
    if (choose && r.chamber === 'empty')
      set('fireHint', mobile() ? 'Load a spare, or leave' : 'R to load a spare · Enter to leave')
    else if (choose && r.chamber === 'loading') set('fireHint', 'Loading')
    // The graded range has its own panel (#319); the spare buttons move into it.
    $('range').classList.toggle('graded', !!r.shooting)
    $('range').classList.toggle('loop', !!r.shooting && r.phase !== 'range')
    const spareBox = document.querySelector('.spareActions')
    const home = r.shooting ? $('gradedHud') : document.querySelector('.ammo')
    if (spareBox.parentNode !== home) home.append(spareBox)
    if (r.shooting) drawGraded(r, r.phase === 'range' ? '' : $('rangeTime').textContent)
    else {
      show('gradedHud', false)
      show('gLoop', false)
    }
  } else {
    set('speed', String(speedNumber(r.air?.forward ?? r.speed)))
    styleHUD(r)
    // The track-up minimap turns, so it draws every other frame (under 1 degree a step at
    // 60 fps); the whole-course map and the height strip every sixth (#290).
    const readout = frame % 6 === 0
    if (readout || (atlas.miniMode === 'track' && frame % 2 === 0)) {
      atlas.follow(r.course, r.d, r.lateral, r.grade, hudField?.others(), readout)
    }
    if (readout && mobile()) set('nextFeature', inUnits(nextFeature(r)))
  }
  if (frame % 2 === 0) sound.mix(r.phase, r, world.conditions.gusts)
}
let padTurn = 0,
  leaveHeld = 0,
  previous = new Set()
function controller(dt) {
  padTurn = 0
  padAim.x = padAim.y = 0
  const pad = pilot.filterPad()
  if (!pad) {
    keys.buttons.clear()
    previous.clear()
    return
  }
  const range = !replay && race?.phase === 'range'
  const setupOpen = $('setup').open
  const menuOpen = setupOpen || !$('overlay').hidden
  // Flight keeps its own buttons (#189 rebinds skiing only).
  const state = padState(
    pad,
    range && race?.shooting ? 'graded' : range,
    menuOpen,
    air ? undefined : options.bindings.pad,
  )
  const old = previous
  previous = state.held
  const pressed = (code) => state.held.has(code) && !old.has(code)
  if (loading || document.hidden || weatherView || guideIndex !== null) return
  if (setupOpen) return dialogControls($('setup'), pressed)
  if (!$('atlas').hidden) {
    if (air && pressed('KeyI')) atlas.close()
    return
  }
  if (__RELATE__ && debug) {
    if (menuOpen && replay) return panelControls($('panel'), pressed)
    const action = !menuOpen && debug.pad(pad)
    if (action) {
      keys.buttons.clear()
      if (action === 'replay') {
        if (replay) $('replayExit').click()
        else openReplay()
      }
      return
    }
  }
  if (replay) {
    if (pressed('KeyI') || pressed('ShiftLeft')) $('replayExit').click()
    else if (pressed('Space')) replay.toggle()
    else if (pressed('KeyE')) replay.cycle()
    else if (pressed('KeyR')) replay.step(1)
    else if (pressed('KeyF')) replay.step(-1)
    return
  }
  if (hold) return panelControls($('panel'), pressed)
  if (finish?.active) {
    if (menuOpen) panelControls($('panel'), pressed)
    else finish.pad(pressed)
    return
  }
  if (pressed('KeyP') && (race ? race.phase !== 'done' : air && !air.drop)) {
    if (paused) resume()
    else pause()
    return
  }
  if (race && pressed('KeyI')) {
    openReplay()
    return
  }
  if (menuOpen) return panelControls($('panel'), pressed)
  if (!race) {
    if (pressed('Space')) titleAction()
    return
  }
  if (paused) return
  if (range && race.shooting) {
    padAim.x = state.x
    padAim.y = state.y
  } else if (range && (state.x || state.y)) {
    aim.touch = false
    aim.x = clamp(aim.x + state.x * innerWidth * dt * 0.64, 0, innerWidth)
    aim.y = clamp(aim.y + state.y * innerHeight * dt * 0.64, 0, innerHeight)
  }
  if (range && race.shooting) {
    for (const code of ['BracketLeft', 'BracketRight', ...spareKeys.load])
      if (pressed(code)) rangeAction(code)
    // Leave takes B held a moment (#316), so a stray press never ends the range.
    leaveHeld = state.held.has('Enter') ? leaveHeld + dt : 0
    if (leaveHeld >= LEAVE_HOLD && leaveHeld - dt < LEAVE_HOLD) race.leave()
  } else leaveHeld = 0
  if (range) {
    // A trigger held for tuck across the range boundary must not spend a round.
    if (padFires(state.held, old)) fire()
    else if (pressed('Space') && old.has('ArrowUp')) return
  } else if (pressed('Space')) race.jump()
  for (const [code, type] of Object.entries(bindings)) if (pressed(code)) race.trick(type)
  padTurn = state.steer
  const latch = (code) => !range && latches(options, code)
  for (const code of state.held) if (latch(code) && pressed(code)) keys.toggle(code)
  keys.buttons = new Set([...state.held].filter((code) => !bindings[code] && !latch(code)))
}
let hudDelta = 0,
  replayDelta = 0
let last = performance.now()
function measureFrame(ts) {
  if (!phases) return monitor.frame(ts, graphics, world, { relate: relate?.spent(), map: atlas?.spent() })
  const counts = rendererCounts(world.renderer)
  world.renderer.info.reset()
  const times = phases.snapshot()
  const spent = relate?.spent()
  // Tests read the latest frame here, and the Relate time of every frame of the race (#63).
  window.glacierPerf = { counts, phases: times }
  const counting = race?.phase === 'count'
  // Frames behind a range card (#325) step no race, so they would only dilute the samples.
  if (!counting && !rangeCard) (window.glacierRelate ??= []).push(spent ?? 0)
  if (__RELATE__ && counting && riderMinds && run?.heat?.ticks === 0)
    riderMinds.stats.countdownMs.push(spent ?? 0)
  monitor.frame(ts, graphics, world, { relate: spent, ...times, map: atlas?.spent() }, counts)
}

// The graded range's sound cues (#322), tracked from one step of the player's race to the next.
const rangeTrack = rangeTracker()
const cues = []
// Steps the race dt seconds in SUBSTEP slices with these keys and steer, records the tape, and
// says whether the phase changed. The frame loop calls it, or the e2e hooks in fixed slices.
function stepRace(dt, input, steer) {
  const phase = race.phase
  hudDelta += dt
  world.raceCamera?.update(race, keys.has('KeyB'), dt)
  // Simulate adds up over ticks the frame cap skips, until the next drawn frame is measured.
  const minds = phases?.ms.minds
  phases?.begin()
  // The paddock gets its usual turn before the countdown advances.
  if (__RELATE__ && phase === 'count') riderMinds?.frame()
  const n = Math.ceil(dt / SUBSTEP)
  const shooting = rangeInput()
  for (let i = 0; i < n && race.phase !== 'done'; i++) {
    run.update(dt / n, input, steer, shooting)
    // Practice (#325) keeps no replay.
    if (!practice) tape.record(race, dt / n, world)
    // A short pulse on each heartbeat while the breath is held (#320).
    if (race.shooting?.beat && race.shooting.held && race.phase === 'range') rumble(RUMBLE.beat)
    // The graded range by ear (#322): heartbeat, shot, plink or thud, bolt, clicks, a spare and
    // the wind, which the event banner names as it rises or eases.
    for (const cue of rangeCues(rangeTrack, race, cues)) {
      sound.rangeCue(cue, world.conditions.gusts)
      if (cue.kind === 'wind') notify(cue.rising ? 'Wind rising' : 'Wind easing')
    }
  }
  // Minds that are not open as the first rider leaves the start stay out of this heat (ADR 0062).
  if (relateIn && run.heat.riders.some((r) => r.race.phase !== 'count')) relateIn.end()
  // Sample the position we are about to draw. Starting a worker read
  // before the loop spends up to eleven of its twelve ticks before a
  // reply can run, even if the worker answers immediately.
  if (__RELATE__) {
    // From the line on, the riders take their turns as the run brings the field home (#440).
    if (phase !== 'count' && race.phase !== 'done') riderMinds?.frame()
    debug?.frame()
  }
  // Wildlife in sight goes in the profile's log (#296); the replay never steps here.
  atlas.sight(race)
  // A bump (#145, rules 2): the player hears it and the HUD flinches, once per jostle (#263).
  // A shove that did not knock the player down jostles too; the field already plays the shove.
  if (race.jostle && race.jostle !== jostled) {
    jostled = race.jostle
    if (race.jostle.cause !== 'shove') {
      sound.fx('bump', race)
      flinch()
    }
  }
  if (phases) {
    phases.lap('simulate')
    phases.ms.simulate -= phases.ms.minds - minds
  }
  if (stories) tellStory()
  if ($('watchReplay').hidden && tape.duration > 0) show('watchReplay')
  if (phase === race.phase) return false
  if (phase !== 'count') resetInput()
  if (race.phase === 'range') {
    // The last gate's popup must not cover the range countdown (#125); the graded range names
    // the stage there (#313).
    set('event', race.shooting ? rangeName(race) : '')
    aim.touch = false
    centreAim()
    // The range card (#325) on the first range of a course whose grade is new to the profile.
    const grade = !(e2e && !query.has('cards')) && cards?.cardDue(race, profile.data.onboarding)
    if (grade) openCard(grade)
  } else closeCard()
  return true
}
// Pauses for a grade's range card (#325) until fire dismisses it or its time is up, and marks it
// seen.
function openCard(grade) {
  rangeCard = grade
  cardLeft = cards.CARD_SECONDS
  cards
    .showCard(grade, mobile() ? 'Tap to shoot on' : 'Click, Space or RT to shoot on')
    .addEventListener('pointerdown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      closeCard()
    })
  profile.data.onboarding[cards.cardKey(grade)] = true
  profile.save()
}
function closeCard() {
  if (!rangeCard) return
  rangeCard = null
  cards?.hideCard()
  resetInput()
  last = performance.now()
}
if (e2e)
  installE2E({
    run: () => (tape && !loading ? run : null),
    world: () => world,
    step: stepRace,
    live: () => [keys, padTurn || touch.turn],
    pilot: () => heatPilot,
    minds: () => riderMinds,
    tips: () => riderMinds?.tips() ?? null,
    knew: () => run?.knew ?? null,
    waited: () => relateIn?.waited ?? 0,
    fetched: () => !!relateFetch?.done,
    quick: () => (quick?.ready ? true : quick?.known ? false : null),
  })

function tick(ts) {
  const delta = (ts - last) * 0.001
  const dt = clamp(delta, 0, 0.12)
  last = ts
  if (!air || paused) controller(dt)
  if (world?.contextLost && !paused && !loading && !replay) pause()
  const measuring =
    (options.monitor || phases) && !document.hidden && (replay ? replay.playing : race && !paused && !loading)
  if (!measuring && !benching) monitor.hide()
  if (replay) {
    replayDelta += dt
    if (graphics.due(ts)) {
      if (phases) world.renderer.info.reset()
      replay.draw(replayDelta, world, sound)
      const { state } = replay
      atlas.followReplay(
        $('replayMini'),
        tape.course,
        state,
        hudField?.others().map((o) => o.colour),
      )
      atlas.drawReplayTrack(state)
      sound.replayField(
        world.camera,
        tape.course,
        state?.rivals,
        state,
        tape.sounds,
        replay.position,
        replay.playing,
      )
      if (measuring) measureFrame(ts)
      phases?.reset()
      replayDelta = 0
    }
    requestAnimationFrame(tick)
    return
  }
  clock += dt
  if (air) {
    if (!paused && !loading) updateFlight(ts, dt, delta)
  } else if (!race) {
    if (!benching && graphics.due(ts)) flurry()
  } else if (weatherView) world.showWeather(clock, weatherView)
  else if (animalView) {
    if (animalView.playing && clock - animalView.start > 6.6) toggleBehavior()
    world.showAnimal(animalView, clock, $('guideZoom').getAttribute('aria-pressed') === 'true')
  } else if (guideIndex !== null)
    world.showTree(guideIndex, clock, $('guideZoom').getAttribute('aria-pressed') === 'true')
  else if (!paused && !loading) {
    if (race.phase === 'ski' && graphics.sample(delta)) world.setQuality(graphics.detail)
    // An unattended card dismisses itself. A long gap, as in a hidden tab, counts as one second.
    if (rangeCard && (cardLeft -= clamp(delta, 0, 1)) <= 0) closeCard()
    if (__RELATE__) tips?.frame(!!hold, race.phase, dt)
    const changed = e2e || hold || rangeCard ? false : stepRace(dt, keys, padTurn || touch.turn)
    // A hit-stop holds the picture for a few frames; the race above has already stepped.
    const impact = impactFeel.frame(dt)
    const flash = (impact.flash * 0.35).toFixed(3)
    if (impactFlash.style.opacity !== flash) impactFlash.style.opacity = flash
    // The finish draws nothing while it races the field home (#454).
    if ((graphics.due(ts) || changed) && impact.draw && !finish?.hurried) {
      if (phases) world.renderer.info.reset()
      // Reduce motion holds the graded range's rings still and moves the view by the hold (#318).
      world.sightHold =
        options.reduceMotion && race.shooting && race.phase === 'range' ? race.shooting.hold : null
      world.render(clock)
      drawHUD(hudDelta)
      sound.hearField(world.camera, race.course, world.rivals?.live, race)
      if (measuring) measureFrame(ts)
      phases?.reset()
      hudDelta = 0
      frame++
    }
    if (finish) finish.frame(dt)
    else if (race.phase === 'done') {
      sessionLog?.finish(race)
      if (tour.active) tour.finish(race)
      // A heat with rivals ends with the finish flow (#186), which shows the results panel last.
      // A solo run, a Time Challenge, the tour and a test's piloted run (unless ?finale) go
      // straight to it.
      if (run.heat && run.rivals.length && !challenge && !tour.active && (!e2e || e2e.finale)) startFinale()
      else {
        if (run.heat) finishField(run)
        results()
      }
    }
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
