// Marksmanship (#308, ADR 0050): where a shot lands under the graded range, in target units, from
// the race state, its inputs and a seeded random source. No three, DOM, audio or window size: a
// test in Node can pin a shot, and a rival or a replay can use the same model.
//
// One target unit is the standing hit radius at grade 1, today's 0.69 m disc on the 10 m bank.
// x is to the right and y up, with the origin at the centre of the bank. The graded range draws
// its bank 50 m away at its own scale (UNIT in src/range-bank.js, #318); hits stay in target units.

import { cos, exp, hypot, log, pow, sin } from './portable-math.js'

// Metres per target unit, and the height of the bank's centre above the mat, in metres.
export const TARGET_UNIT = 0.69
export const BANK_HEIGHT = 1.71
// Metres between target centres, and target i's centre across the bank in metres (0 to 4).
export const TARGET_SPACING = 1.72
export const targetX = (i) => (i - 2) * TARGET_SPACING
export const toTarget = (metres) => metres / TARGET_UNIT
export const toMetres = (units) => units * TARGET_UNIT
// Target units between the graded range's target centres (#318): closer than the 10 m bank's
// 2.49, so all five fit across a phone held upright with grade 13's prone disc still 14 px wide,
// and still clear of each other at grade 1 standing, whose discs are 2 units across.
export const SPACING = 2.2
// The graded range's five targets in target units, as discs of radius 1: centre and r.
export const TARGETS = Object.freeze(
  Array.from({ length: 5 }, (_, i) => Object.freeze({ x: (i - 2) * SPACING, y: 0, r: 1 })),
)
// How far the aim may go from the centre: the bank's frame, 9.6 m by 1.98 m.
export const BANK = Object.freeze({ x: toTarget(4.8), y: toTarget(0.99) })
// Target units a second the aim moves at full rate (keys, stick). A start value.
export const AIM_RATE = 6
// Inside this share of the radius a hit is a centre hit, as today.
export const CENTRE = 0.19
// Under the graded range a centre hit is inside this share of the stage's radius (#313).
export const RING = 0.3
// Seconds on the mat getting into position before the first shot (#313), for each stage. The
// sight settles meanwhile: its hold starts SETTLE times larger and shrinks to normal. Start values.
export const MAT = Object.freeze({ prone: 1.4, standing: 0.8 })
export const SETTLE = 1.5

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// A seeded random source for one rider's range (stage 0 or 1), from its range seed.
export function rangeRandom(seed, stage = 0) {
  let s = (Math.imul(seed >>> 0, 2654435761) ^ Math.imul(stage + 1, 0x9e3779b9)) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// The hold (#310): breath, heartbeat and tremor, each in target units at a pulse of 160 and grade
// motion 1, for each stage. Breath is a vertical sine whose low point is the aim, so the sight
// sits on the aim at the end of an exhale. Heartbeat is a kick up and to the right on each beat.
// Tremor is mean-reverting noise of this standard deviation on each axis. Start values.
export const HOLD = Object.freeze({
  prone: Object.freeze({ breath: 0.6, heart: 0.45, tremor: 0.2 }),
  standing: Object.freeze({ breath: 0.48, heart: 0.1, tremor: 0.66 }),
})
// Breaths a second at a pulse: 0.25 Hz at 60 bpm, faster as the pulse rises.
export const breathRate = (bpm) => 0.25 + (bpm - 60) / 170
// How the hold grows with the pulse: 0 at 60 bpm, 1 at 160. Breath, heartbeat and tremor all
// scale by it.
export const pulseScale = (bpm) => Math.max(0, (bpm - 60) / 100)
// A held breath: seconds to ease to the low point; the tremor's share inside the grade's window;
// how much of their base tremor and heartbeat grow each second past it; how many times faster
// strain recovers once the breath is let go than it built; seconds before a new hold may start;
// and the most strain builds, in seconds past the window.
export const BREATH = Object.freeze({
  ease: 0.3,
  steady: 0.6,
  tremor: 0.7,
  heart: 0.3,
  recover: 2,
  lock: 0.5,
  most: 3,
})
// Seconds a heartbeat's kick takes to die away, the kick's direction, and the tremor's time
// constant.
export const BEAT = 0.15
export const KICK = Object.freeze({ x: 0.6, y: 0.8 })
export const TREMOR = 0.35

// The shot cycle (#312). A shot kicks the hold up y and right x target units, prone times prone,
// easing back over ease seconds. Start values.
export const RECOIL = Object.freeze({ x: 0.15, y: 0.5, ease: 0.35, prone: 0.5 })
// A pulled shot: above SNATCH target units a second of aim travel over the last span seconds, a
// shot gains an error of rate times the speed past SNATCH, at most most, along the travel. Off below
// grade from. Start values.
export const SNATCH = 1.5
export const PULL = Object.freeze({ span: 0.25, rate: 0.12, most: 0.6, from: 3 })
// The rhythm bonus: five first shots that all hit, whose four gaps differ by under spread of their
// mean, earn points. Score only.
export const RHYTHM = Object.freeze({ spread: 0.25, points: 500 })

// Wind (#314). A shot drifts DRIFT target units sideways in a full crosswind, and a strong one
// adds a quarter of that downward, from 0.4 to all of it at 0.8. Start values.
export const DRIFT = 0.9
export const SAG = Object.freeze({ share: 0.25, from: 0.4, full: 0.8 })
// Standing only: the wind pushes the hold push times the wind, rocked by slow noise of this time
// constant in seconds and share.
export const PUSH = Object.freeze({ push: 0.25, tau: 1.5, rock: 1.5 })
// A swirling wind may change side at most once every seconds, easing through calm over ease
// seconds; in each such slot it flips with chance times the grade's swirl.
export const SWIRL = Object.freeze({ every: 4, ease: 1.5, chance: 0.5 })
// The way the weather's wind blows across the map, in the map's x (east) and z (south), as the
// blowing snow in src/spindrift.js drifts, so the flags, the snow and a shot agree on the side.
export const BLOWS = Object.freeze({ x: 0.857, z: 0.515 })

// Loading a spare round by hand (#316): it takes time seconds, during which the sight drops drop
// target units off the target and comes back. Start values.
export const LOAD = Object.freeze({ time: 1.2, drop: 1.6 })

// Sight clicks (#315): each moves every impact CLICK target units sideways, positive to the right,
// up to CLICKS either way, and takes CLICK_TIME seconds. Start values.
export const CLICK = 0.12
export const CLICKS = 8
export const CLICK_TIME = 0.15
// The clicks that zero the sight for a steady wind w: a centred shot then lands within half a
// click of centre.
export const zeroFor = (w) => clamp(-Math.round((DRIFT * w) / CLICK), -CLICKS, CLICKS) || 0

// The pulse on the range falls toward rest bpm with this time constant in seconds.
export const RANGE_PULSE = Object.freeze({ rest: 100, tau: 9 })
export const recoverPulse = (bpm, dt) =>
  RANGE_PULSE.rest + (bpm - RANGE_PULSE.rest) * exp(-dt / RANGE_PULSE.tau)

const TAU = Math.PI * 2
const smooth = (t) => t * t * (3 - 2 * t)

// A range's state. grade: the setup from rangeSetup (src/range-grades.js); stage: 'prone' or
// 'standing', which picks the hold's column and the mat time; random: the seeded source the hold
// draws from every step; shots: a second seeded source for draws a shot makes, such as a pulled
// shot's error (#312), so a shot never shifts the hold's draws. Later issues add wind and clicks.
// For the HUD and audio: breath is the breath's phase from -1 (the low point) to 1, held whether a
// breath is held now, strain from 0 to 1 how far past the window it went, and beat true on a step
// a heartbeat lands.
export function createRange({ grade, stage, random, shots = random }) {
  return {
    grade,
    stage,
    random,
    shots,
    aim: { x: 0, y: 0 },
    hold: { x: 0, y: 0 },
    t: 0,
    bpm: 94,
    // The breath: its angle (0 is the low point), its phase from -1 to 1, a hold and its seconds,
    // where the hold eases from and to, the seconds before a new hold, and the seconds of strain.
    angle: random() * TAU,
    breath: -1,
    held: false,
    heldFor: 0,
    from: 0,
    to: 0,
    lock: 0,
    over: 0,
    strain: 0,
    // The heartbeat: the share of the beat gone, the seconds since the last, and whether one
    // landed this step.
    pulse: random(),
    since: 1,
    beat: false,
    // Seconds left on the mat before the first shot is allowed, and the whole mat time.
    mat: MAT[stage] ?? 0,
    matFor: MAT[stage] ?? 0,
    // The heartbeat's kick now, in target units along KICK.
    kick: 0,
    // The tremor's unit noise on each axis, and its share of the hold in target units.
    noise: { x: 0, y: 0 },
    tremor: { x: 0, y: 0 },
    // The last shot's recoil, from 1 as it fires to 0 once eased back (#312).
    recoil: 0,
    // The aim at each step over the last PULL.span seconds and a little more, as [t, x, y], for
    // the aim's speed (#312).
    trail: [],
    // The crosswind now, from -1 (from the right) to 1 (to the right), which Race sets each step
    // (#314), and the slow noise that rocks a standing shooter in it.
    wind: 0,
    rock: 0,
    // The sight's clicks, which Race keeps across ranges and sets each step (#315).
    clicks: 0,
    // A spare being loaded by hand (#316): the seconds left and the whole loading time.
    load: 0,
    loadFor: 0,
  }
}

// Moves the aim to a point, clamped to the bank.
export function aimAt(state, { x, y }) {
  state.aim.x = clamp(x, -BANK.x, BANK.x)
  state.aim.y = clamp(y, -BANK.y, BANK.y)
}

// Whether a held breath is inside its window, where the hold is steadiest.
export const inWindow = (state) => state.held && state.heldFor <= state.grade.breath

// Steps the breath dt seconds: free breathing, or a hold easing to the nearest low point.
function breathe(state, dt, want) {
  state.lock = Math.max(0, state.lock - dt)
  if (want && !state.held && state.lock <= 0) {
    state.held = true
    state.heldFor = 0
    state.from = state.angle
    state.to = Math.round(state.angle / TAU) * TAU
  } else if (!want && state.held) {
    state.held = false
    state.lock = BREATH.lock
  }
  if (state.held) {
    state.heldFor += dt
    state.angle = state.from + (state.to - state.from) * smooth(Math.min(1, state.heldFor / BREATH.ease))
    if (state.heldFor > state.grade.breath) state.over = Math.min(BREATH.most, state.over + dt)
  } else {
    state.angle += TAU * breathRate(state.bpm) * dt
    state.over = Math.max(0, state.over - BREATH.recover * dt)
  }
  state.strain = state.over / BREATH.most
  state.breath = -cos(state.angle)
}

// One standard normal pair from two draws of the seeded source.
function normals(random) {
  const r = Math.sqrt(-2 * log(1 - random()))
  const a = TAU * random()
  return [r * cos(a), r * sin(a)]
}

// The hold for this step: breath, heartbeat and tremor, scaled by the stage, the grade's motion
// and the pulse.
function holdOf(state, dt) {
  const base = HOLD[state.stage] ?? HOLD.standing
  const settle = state.matFor ? 1 + (SETTLE * state.mat) / state.matFor : 1
  const size = state.grade.motion * pulseScale(state.bpm) * settle
  // The heartbeat.
  state.pulse += (dt * state.bpm) / 60
  state.beat = state.pulse >= 1
  if (state.beat) {
    state.pulse -= Math.floor(state.pulse)
    state.since = 0
  } else state.since += dt
  const kick = base.heart * size * (1 + BREATH.heart * state.over) * Math.max(0, 1 - state.since / BEAT)
  state.kick = kick
  // The tremor: mean-reverting unit noise, exact for any step.
  const keep = exp(-dt / TREMOR)
  const spread = Math.sqrt(1 - keep * keep)
  const [nx, ny] = normals(state.random)
  state.noise.x = state.noise.x * keep + spread * nx
  state.noise.y = state.noise.y * keep + spread * ny
  const tremor = base.tremor * size * (inWindow(state) ? BREATH.steady : 1) * (1 + BREATH.tremor * state.over)
  state.tremor.x = tremor * state.noise.x
  state.tremor.y = tremor * state.noise.y
  // The last shot's recoil, easing back.
  const recoil = state.recoil * (state.stage === 'prone' ? RECOIL.prone : 1)
  // Standing, the wind pushes the shooter, rocked by the tremor's noise slowed down (#314).
  const slow = exp(-dt / PUSH.tau)
  state.rock = state.rock * slow + (1 - slow) * state.noise.x
  const push = state.stage === 'standing' ? PUSH.push * state.wind * (1 + PUSH.rock * state.rock) : 0
  state.hold.x = KICK.x * kick + state.tremor.x + RECOIL.x * recoil + push
  // Loading a spare takes the rifle off the target and back (#316).
  const loading = state.load > 0 ? LOAD.drop * sin(Math.PI * (1 - state.load / state.loadFor)) : 0
  state.hold.y =
    base.breath * size * (state.breath + 1) + KICK.y * kick + state.tremor.y + RECOIL.y * recoil - loading
}

// Starts loading a spare by hand (#316), which takes seconds.
export function startLoad(state, seconds = LOAD.time) {
  state.load = state.loadFor = seconds
}

// Keeps the aim's trail to the latest sample at least PULL.span seconds old.
function track(state) {
  const { trail } = state
  trail.push([state.t, state.aim.x, state.aim.y])
  while (trail.length > 2 && trail[1][0] <= state.t - PULL.span + 1e-9) trail.shift()
}

// How fast the aim travelled over the last PULL.span seconds of steps, in target units a second,
// and its direction as a unit vector: the player's swing onto a target, not the hold (#312). A
// point given with the shot itself, as a tap or a lifted finger gives it, is not a swing.
export function aimSpeed(state) {
  const { trail } = state
  if (trail.length < 2) return { speed: 0, x: 0, y: 0 }
  const from = trail[0],
    to = trail.at(-1)
  const dx = to[1] - from[1],
    dy = to[2] - from[2]
  const d = hypot(dx, dy)
  if (d < 1e-9) return { speed: 0, x: 0, y: 0 }
  return { speed: d / Math.max(PULL.span, to[0] - from[0]), x: dx / d, y: dy / d }
}

// Kicks the hold as a shot fires (#312).
export function recoil(state) {
  state.recoil = 1
}

// Steps the range dt seconds. input: ax and ay, aim rates from -1 to 1, or to, a point to aim at
// (a pointer); breath, the breath button held; bpm, the pulse. fire and click are read by Race and
// later issues.
export function stepRange(state, dt, input = {}) {
  state.t += dt
  // The player's aim assist (#320), { pull, within, radius, hits }: a pointer's point is pulled
  // at once; a key or stick aim is pulled over ASSIST_TAU while it moves.
  const help = input.assist
  if (input.to) aimAt(state, help ? assistAim(input.to, help, help.radius, help.hits) : input.to)
  else if (input.ax || input.ay) {
    aimAt(state, {
      x: state.aim.x + clamp(input.ax || 0, -1, 1) * AIM_RATE * dt,
      y: state.aim.y + clamp(input.ay || 0, -1, 1) * AIM_RATE * dt,
    })
    if (help) {
      const share = 1 - pow(1 - help.pull, dt / ASSIST_TAU)
      aimAt(state, assistAim(state.aim, help, help.radius, help.hits, share))
    }
  }
  if (input.bpm !== undefined) state.bpm = input.bpm
  track(state)
  state.mat = Math.max(0, state.mat - dt)
  state.recoil = Math.max(0, state.recoil - dt / RECOIL.ease)
  state.load = Math.max(0, state.load - dt)
  breathe(state, dt, !!input.breath)
  holdOf(state, dt)
  return state
}

// Where the sight is: the aim and the hold.
export const sight = (state) => ({ x: state.aim.x + state.hold.x, y: state.aim.y + state.hold.y })

// How far the wind moves a shot fired now, in target units (#314): sideways with the wind, and
// down in a strong one.
export function driftOf(state) {
  const w = Math.abs(state.wind)
  const sag = SAG.share * DRIFT * w * clamp((w - SAG.from) / (SAG.full - SAG.from), 0, 1)
  return { x: DRIFT * state.wind, y: -sag }
}

// Where a shot fired now lands, with no pull: the sight, moved by the wind and the clicks.
export function impact(state) {
  const at = sight(state)
  const drift = driftOf(state)
  return { x: at.x + drift.x + CLICK * state.clicks, y: at.y + drift.y }
}

// The pull on a shot fired now (#312): along the aim's travel when it moves faster than SNATCH,
// from half to all of rate times the excess, at most PULL.most, drawn from the shots source. None
// below grade PULL.from or from a still aim.
export function pullOf(state) {
  if (state.grade.grade < PULL.from) return { x: 0, y: 0 }
  const travel = aimSpeed(state)
  if (travel.speed <= SNATCH) return { x: 0, y: 0 }
  const size = Math.min(PULL.most, PULL.rate * (travel.speed - SNATCH) * (0.5 + 0.5 * state.shots()))
  return { x: travel.x * size, y: travel.y * size }
}

// Where a shot fired now lands: the impact and its pull.
export function shotPoint(state) {
  const p = impact(state)
  const pull = pullOf(state)
  return { x: p.x + pull.x, y: p.y + pull.y }
}

// Whether five shot times keep a rhythm: their four gaps differ by under RHYTHM.spread of their mean.
export function inRhythm(times) {
  if (times.length < 5) return false
  const gaps = times.slice(1, 5).map((t, i) => t - times[i])
  const mean = gaps.reduce((a, g) => a + g, 0) / gaps.length
  return mean > 0 && Math.max(...gaps) - Math.min(...gaps) < RHYTHM.spread * mean
}

// One draw from 0 to 1 for slot k of a seed, the same every time it is asked.
function draw(seed, k) {
  return rangeRandom(seed, k)()
}
// A seed for one range of a course from the wind's seed (#314).
export const windSeed = (seed, rangeIndex) => (Math.imul(seed >>> 0, 0x85ebca6b) ^ (rangeIndex + 1)) >>> 0
// A text's seed, such as a course id's.
export function seedOf(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

// The side the weather's wind crosses a range from, as the shooter sees it: 1 when it blows to
// the right. The range faces down the course (dx, dz), so its right is (-dz, dx) on the map.
export function windSide(course, rangeIndex) {
  const p = course.at?.(course.ranges[rangeIndex])
  if (!p) return 1
  return -p.dz * BLOWS.x + p.dx * BLOWS.z < 0 ? -1 : 1
}

// One range's wind (#314): the grade's { mean, gust, swirl }, the side it starts from and the
// seed its swirl draws from. Every rider at the range reads the same wind at the same moment.
export function createWind({ wind, side = 1, seed = 0 }) {
  return { wind, seed, sides: [side < 0 ? -1 : 1] }
}

// The weather's gusts (0.13 in a calm Bluebird to 1 in a Snow squall) as a share from 0 to 1.
export const gustTerm = (gusts) => clamp((gusts - 0.13) / 0.87, 0, 1)

// The wind's side at a moment, from -1 to 1: fixed without swirl, else flipping at most once a
// slot and easing through calm.
export function sideAt(w, seconds) {
  const { every, ease, chance } = SWIRL
  const k = Math.max(0, Math.floor(seconds / every))
  const swirl = w.wind.swirl
  for (let j = w.sides.length; j <= k; j++)
    w.sides[j] = swirl > 0 && draw(w.seed, j) < swirl * chance ? -w.sides[j - 1] : w.sides[j - 1]
  const now = w.sides[k]
  if (k === 0 || now === w.sides[k - 1]) return now
  return -now + 2 * now * smooth(clamp((seconds - k * every) / ease, 0, 1))
}

// The crosswind at a range at a moment, from -1 to 1 (#314): the grade's mean strength and its
// gusts, which the weather's gusts (from src/conditions.js, passed in) bring and take away, on
// the range's side.
export function rangeWind(w, seconds, gusts = 0) {
  const { mean, gust } = w.wind
  if (!mean && !gust) return 0
  return Math.min(1, mean + gust * gustTerm(gusts)) * sideAt(w, seconds)
}

// The index of the target a point hits, or -1. radius: the hit radius in target units.
export function targetAt(point, radius = 1) {
  return TARGETS.findIndex((t) => hypot(point.x - t.x, point.y - t.y) < radius * t.r)
}

// Aim assist by grade (#320): a pull toward the centre of a standing target the aim is within
// `within` hit radii of, as a share of the way there. 'full' pulls 19% inside 1.55 radii on any
// device; 'half' 10% inside 1.2 radii; 'touch' gives touch 'half' and other devices none; 'off'
// none. The Aim assist setting off turns it off at every grade.
export const ASSIST = Object.freeze({
  full: Object.freeze({ pull: 0.19, within: 1.55 }),
  half: Object.freeze({ pull: 0.1, within: 1.2 }),
})
// Seconds over which a key or stick aim moving near a target is pulled by the level's share: a
// rate aim is pulled while it moves, never while it rests (#320).
export const ASSIST_TAU = 0.25
// The assist for a grade's level and a device ('touch', 'mouse', 'keys' or 'pad'), with the
// setting: { pull, within } or null.
export function assistFor(level, device, setting = true) {
  if (!setting) return null
  const use = level === 'touch' ? (device === 'touch' ? 'half' : 'off') : level
  return ASSIST[use] ?? null
}
// Pulls a point toward the nearest standing target within the assist's reach, by share (the
// assist's pull when absent). radius: the stage's hit radius in target units; hits: the five
// targets' hit flags. A point is never pulled onto a target already hit: if the pull would land
// within a hit target's radius the point stays where it was.
export function assistAim(point, assist, radius, hits, share = assist?.pull) {
  if (!assist || !share) return point
  let best = -1,
    near = Infinity
  TARGETS.forEach((t, i) => {
    const d = hypot(point.x - t.x, point.y - t.y)
    if (!hits[i] && d < assist.within * radius * t.r && d < near) {
      best = i
      near = d
    }
  })
  if (best < 0) return point
  const t = TARGETS[best]
  const to = { x: point.x + (t.x - point.x) * share, y: point.y + (t.y - point.y) * share }
  const onHit = TARGETS.some((u, i) => hits[i] && hypot(to.x - u.x, to.y - u.y) < radius * u.r)
  return onHit ? point : to
}
// Range help Steadier (#320): the hold's motion is scaled by this, 30% less, and the run is
// marked assisted.
export const STEADIER = 0.7

// A point's offset from target i's centre, in the target's radius, as Race.shoot takes it.
export const offsetFrom = (point, i) => ({ dx: point.x - TARGETS[i].x, dy: point.y - TARGETS[i].y })
