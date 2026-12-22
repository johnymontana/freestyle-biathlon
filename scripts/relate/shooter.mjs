// The reference shooter (#328): a scripted player for the graded range (src/marksmanship.js), so a
// test can ask what a person would hit at every grade. Tooling and tests only; the game never imports
// it. It plays through the inputs a player has, the aim, the breath, the sight clicks, Load and the
// trigger, on a real Race, and sees the sight late, by its reaction time.
import { randomFrom } from '../../src/botany.js'
import { clamp } from '../../src/terrain.js'
import { BEAT, CLICK, CLICKS, DRIFT, TARGETS, assistFor, driftOf } from '../../src/marksmanship.js'
import { exp, hypot } from '../../src/portable-math.js'
import { Race } from '../../src/race.js'
import { COURSE_GRADES, STAGES } from '../../src/range-grades.js'
import { normal } from '../../src/rivals/policy.js'
import { handCause } from './range-measures.mjs'

// The pulse a shooter arrives with: the median of the rivals who eased in and of the rest, over the
// field's heats (docs/balance.md).
export const ARRIVAL = Object.freeze({ eased: 130, pushed: 150 })
const mix = (lo, hi, skill) => lo + (hi - lo) * skill
// A shooter from its skill, 0 to 1. Its hands and eyes are a straight line in the skill; the habits
// come in one by one, as a player learns them:
// - reaction: seconds between what the sight and the wind do and what the shooter sees of them.
// - aim: the error of each swing onto a target, in target units on each axis.
// - swing: the time constant of the swing in seconds, and think the seconds from one shot to the next
//   swing, which the bolt covers for a quick shooter.
// - close: how near the target's centre the sight must look before it fires, in hit radii, and
//   patience the seconds on a target before it fires anyway.
// - breath: whether it shoots inside a held breath's window, breathing out between.
// - clicks: whether it clicks the sight on arrival for the wind it reads, misjudging the strength by a
//   share of up to read either way, and reads it again after a miss.
// - lulls: whether it also holds off for what the clicks leave, and waits up to lull seconds a range
//   for a strong gust to ease. arrival: the pulse it arrives with, as it eases in before a range or
//   does not. beats: whether it fires between heartbeats, as it hears them.
export const shooterOf = (skill) =>
  Object.freeze({
    skill,
    reaction: mix(0.4, 0.15, skill),
    aim: mix(0.3, 0.02, skill),
    swing: mix(0.22, 0.12, skill),
    think: mix(0.9, 0.4, skill),
    close: mix(1.1, 0.4, skill),
    patience: mix(1, 4, skill),
    breath: skill >= 0.3,
    clicks: skill >= 0.4,
    read: mix(0.4, 0.04, skill),
    arrival: skill >= 0.8 ? ARRIVAL.eased : ARRIVAL.pushed,
    lulls: skill >= 0.8,
    beats: skill >= 0.8,
    lull: 1.5,
  })
// A first-hour player, one who knows the range, and the best a person could hope to be.
export const PRESETS = Object.freeze({
  novice: shooterOf(0.15),
  club: shooterOf(0.55),
  elite: shooterOf(1),
})
const dt = 1 / 60

// The aim input of one shooter for one range: call it once a step with the Race, and pass what it
// returns to Race.update, holding the breath key when breath is set. target is the target it is on.
export function shooter(s, random) {
  let t = 0
  const past = []
  let target = -1
  let error = { x: 0, y: 0 }
  let ready = 0
  let settled = 0
  let resting = 0
  let zeroed = null
  let hits = 0
  let fired = 0
  let waited = 0
  let aim = { x: 0, y: 0 }
  return function step(race) {
    const state = race.shooting
    t += dt
    past.push({ t, x: state.aim.x + state.hold.x, y: state.aim.y + state.hold.y, wind: state.wind })
    while (past.length > 1 && past[1].t <= t - s.reaction) past.shift()
    const seen = past[0]
    const out = { breath: false, to: aim, target }
    const device = assistFor(race.setup.assist, 'mouse')
    if (device) out.assist = { ...device, radius: race.setup.radius, hits: race.targets }
    // Zero the sight for the wind on arrival, and again after a miss, one click a step into the queue.
    if (race.fired > fired) {
      if (fired && race.hits === hits) zeroed = null
      ;({ fired, hits } = race)
    }
    if (s.clicks && race.zero === 'manual' && t > s.reaction) {
      zeroed ||= { wind: seen.wind * (1 + s.read * (2 * random() - 1)) }
      const want = clamp(-Math.round((DRIFT * zeroed.wind) / CLICK), -CLICKS, CLICKS)
      out.click = Math.sign(want - race.clicks - race.clickQueue)
    }
    if (race.chamber === 'empty') out.load = t >= ready
    // The next target, once the last shot has been thought about.
    const next = race.targets.indexOf(false)
    if (t < ready) return out
    if (next !== target) {
      target = out.target = next
      error = { x: s.aim * normal(random), y: s.aim * normal(random) }
      settled = 0
    }
    // Swing onto it, holding off for the wind the clicks leave where the shooter knows to.
    const off = s.lulls
      ? { x: DRIFT * seen.wind + CLICK * race.clicks, y: driftOf({ wind: seen.wind }).y }
      : { x: 0, y: 0 }
    const goal = { x: TARGETS[target].x + error.x - off.x, y: TARGETS[target].y + error.y - off.y }
    const share = 1 - exp(-dt / s.swing)
    aim = { x: aim.x + (goal.x - aim.x) * share, y: aim.y + (goal.y - aim.y) * share }
    out.to = aim
    const { radius } = race.setup
    const on = hypot(aim.x - goal.x, aim.y - goal.y) < 0.2 * radius
    // Hold the breath once on the target and let it go before the window closes.
    if (s.breath) {
      resting = Math.max(0, resting - dt)
      if (state.held && state.heldFor > race.setup.breath - 0.15) resting = 0.9
      out.breath = !resting && !(state.mat > 0) && (state.held || on)
    }
    if (!on || !race.canFire) return out
    settled += dt
    if (s.breath && !(state.held && state.heldFor > 0.3 + s.reaction)) return out
    // A strong gust: wait for it to ease, for so long.
    const { mean, gust } = race.setup.wind
    if (s.lulls && gust && Math.abs(seen.wind) > mean + 0.5 * gust && waited < s.lull) {
      waited += dt
      return out
    }
    // Between two heartbeats, clear of the kick of the last and the next.
    if (s.beats && (state.since < BEAT || (1 - state.pulse) * 60 < 0.05 * state.bpm)) return out
    const looks = hypot(seen.x + off.x - TARGETS[target].x, seen.y + off.y - TARGETS[target].y)
    if (looks < s.close * radius || settled > s.patience) {
      out.fire = true
      ready = t + s.think
      settled = 0
      error = { x: s.aim * normal(random), y: s.aim * normal(random) }
    }
    return out
  }
}

// One range of a run alone, from the stop to leaving: a course's stage (0 prone, 1 standing) shot by
// a preset, its name or a shooterOf, from a seed. Returns the Race's own range log, with the causes
// of its misses.
export function shootRange(course, stage, preset, seed, { rules = '1b' } = {}) {
  const s = typeof preset === 'string' ? PRESETS[preset] : preset
  const random = randomFrom(Math.imul(seed, 7919) + stage)
  const race = new Race(course, () => {}, random, {
    rules,
    heat: rules === '3',
    windSeed: seed,
    rangeSeed: seed,
  })
  Object.assign(race, { phase: 'ski', next: stage, d: course.ranges[stage] })
  // Somewhere in the weather's first few minutes, so the wind differs from seed to seed.
  race.windClock = 40 + 120 * random()
  race.enterRange()
  race.bpm = s.arrival
  const drive = shooter(s, random)
  const causes = {}
  const none = new Set()
  const breath = new Set(['ShiftLeft'])
  while (race.phase === 'range') {
    const input = drive(race)
    const { fired, hits } = race
    race.lastShot = null
    race.update(dt, input.breath ? breath : none, 0, input)
    if (race.fired > fired && race.hits === hits) {
      const cause = handCause(race, race.lastShot, input.target)
      causes[cause] = (causes[cause] ?? 0) + 1
    }
  }
  return { ...race.rangeLog.at(-1), causes }
}

// Every course's ranges shot by each preset over the seeds: one group of logs per grade, stage and
// preset. courses: a Map or object from a course id to its built course.
export function referenceLogs(
  courseOf,
  { seeds = 60, presets = Object.keys(PRESETS), ids = Object.keys(COURSE_GRADES) } = {},
) {
  return ids.flatMap((id) => {
    const course = courseOf(id)
    return presets.flatMap((level) =>
      STAGES.map((stage, k) => ({
        grade: COURSE_GRADES[id],
        course: id,
        level,
        stage,
        logs: Array.from({ length: seeds }, (_, i) => shootRange(course, k, level, i + 1)),
      })),
    )
  })
}
