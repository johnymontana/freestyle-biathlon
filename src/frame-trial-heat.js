// The seeded heat behind the frame bench (#173), with no rendering, so Node tests and
// scripts/perf.mjs share it with src/frame-trial.js.
import { Heat } from './heat.js'
import { baseline } from './rivals/policy.js'
import { timedDrive } from './performance.js'

// The golden-heat field from scripts/relate/golden.mjs: skill, risk, aggression, accuracy, flair.
export const benchField = [
  [0.95, 0.2, 0.3, 0.9, 0.3],
  [0.85, 0.7, 0.6, 0.8, 0.8],
  [0.75, 0.5, 0.5, 0.7, 0.5],
  [0.65, 0.9, 0.8, 0.6, 0.9],
  [0.55, 0.3, 0.2, 0.5, 0.2],
  [0.9, 0.6, 0.9, 0.45, 0.6],
  [0.7, 0.1, 0.4, 0.95, 0.1],
  [0.5, 0.8, 0.7, 0.4, 0.7],
].map(([skill, risk, aggression, accuracy, flair]) => ({ skill, risk, aggression, accuracy, flair }))

export const MAX_RIVALS = 7
// Steps of 1/120 s, two a frame, as the game takes at 60 fps.
export const STEP = 1 / 120
export const FRAME = 2 * STEP

const number = (value, fallback, lo, hi, parse = Number.parseFloat) => {
  const n = parse(value, 10)
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback
}
const int = (value, fallback, lo, hi) => number(value, fallback, lo, hi, Number.parseInt)

// Reads the bench query. The course is an id or a permanent run number.
export function benchOptions(query, courses) {
  const name = query.get('bench')
  const course = courses.find((c) => c.id === name) ?? courses.find((c) => String(c.run) === name) ?? null
  if (!course) throw new Error('Unknown bench course ' + name)
  return {
    course,
    rivals: int(query.get('rivals'), 0, 0, MAX_RIVALS),
    seed: int(query.get('seed'), 1, 0, 2 ** 31 - 1),
    seconds: number(query.get('seconds'), 20, 0.1, 600),
    // Seconds of race after the start signal to skip before drawing.
    start: int(query.get('start'), 4, 0, 600),
    // Frames drawn before measuring, so shader compiles and first uploads stay out of the figures.
    warmup: int(query.get('warmup'), 30, 0, 600),
    // Heats drawn one after another in the page, each with the next seed: the soak test.
    heats: int(query.get('heats'), 1, 1, 50),
    quality: int(query.get('quality'), 1, 0, 2),
    // With views=full, ground=0 skips the terrain query for rivals and shadows=0 stops them
    // casting shadows.
    ground: query.get('ground') !== '0',
    shadows: query.get('shadows') !== '0',
    // views=full draws every rival as a full-detail clone instead of the game's levels (#172).
    views: query.get('views') === 'full' ? 'full' : 'tiers',
  }
}

// The first entry is the rider the camera follows. All follow the frozen baseline policy.
export function benchEntries(rivals) {
  return Array.from({ length: rivals + 1 }, (_, i) => {
    const persona = benchField[i % benchField.length]
    return { id: i ? 'b' + i : 'bench', name: i ? 'Rival ' + i : 'Bench', persona, drive: baseline(persona) }
  })
}

// Builds a heat whose policies charge their time to phases.minds.
export function benchHeat(course, rivals, seed, phases) {
  const entries = benchEntries(rivals).map((e) => ({ ...e, drive: timedDrive(e.drive, phases) }))
  return new Heat(course, entries, { seed })
}

// Steps a heat by one drawn frame and charges the work to simulate and minds.
const none = new Set()
export function stepHeat(heat, phases) {
  const minds = phases.ms.minds
  phases.begin()
  for (let i = 0; i < FRAME / STEP && !heat.done; i++) heat.update(STEP, none, 0)
  phases.lap('simulate')
  phases.ms.simulate -= phases.ms.minds - minds
}

// Runs the heat on without drawing until `seconds` after the start signal.
export function fastForward(heat, seconds) {
  for (let i = 0; i < 1e6 && heat.clock < seconds && !heat.done; i++) heat.update(STEP, none, 0)
}

// Fixed pure-JS work used to normalise CPU times for machine speed, here and in scripts/perf.mjs.
export function calibrate() {
  let seed = 1
  const values = Array.from({ length: 200_000 }, () => (seed = (seed * 16807) % 2147483647))
  values.sort((a, b) => a - b)
  let hash = 0
  for (let i = 0; i < 2_000_000; i++) hash = (hash * 31 + values[i % values.length]) | 0
  return hash
}
