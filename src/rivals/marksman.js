import { DRIFT, MAT, TARGETS, targetAt } from '../marksmanship.js'
import { clamp } from '../terrain.js'
import { cos, exp, hypot, log, square } from '../portable-math.js'

// How a rival shoots the graded range (#323, ADR 0050), for rider policy v3. A rival moves no
// sight: each shot draws an error and tests it against the stage's hit radius with the same
// targetAt as the player's shot. The error grows with the stage, the grade, the rider's skill at
// the stage, its pulse, the pressure on it and the wind it failed to read. Pure functions of their
// arguments and the random source passed in: no three, DOM or audio, and no clock but race time.

// Start values, tuned in #328 and #329. Errors are in stage hit radii, so 1 is the edge of the
// target the rider aims at; that keeps the field's hit rates within the bands of #323 from grade
// 1 to 13, where the radius itself shrinks from 0.7 to 0.2 target units prone.
// - base: the error of an average rider (1.6 - skill = 1) at a calm pulse, per stage.
// - grade, from: how much each grade past grade `from` adds to the hold, as a share.
// - pulse: the share added per unit of pulse excess, (bpm - calm) / span, floored at 0 (#311).
// - pressure: the share added at full pressure for a rider with no composure.
// - read: how well a rider clicks for the wind, from its accuracy, and what a swirl takes off.
// - settle, first, gap, skill, missed: the cadence. The first shot comes MAT[stage] + settle +
//   first + (1 - accuracy) s after the rider reaches the mat; each later one the bolt + settle's
//   breath + gap + skill × (1 - accuracy) s after the last, and missed s more after a miss; past
//   hurry s into the range, with neither the breath nor the miss's extra.
export const MARKSMAN = Object.freeze({
  base: Object.freeze({ prone: 0.42, standing: 0.435 }),
  grade: 0.03,
  from: 4,
  calm: 120,
  span: 60,
  pulse: 1.2,
  pressure: 0.8,
  read: Object.freeze({ floor: 0.5, skill: 0.5, swirl: 0.3 }),
  // Pressure, from 0 to 1: shooting beside the leader, the last stage, a miss on this stage.
  weights: Object.freeze({ beside: 0.45, last: 0.15, missed: 0.4 }),
  settle: Object.freeze({ prone: 2.9, standing: 2.5 }),
  breathe: 0.4,
  first: 0.6,
  gap: 0.3,
  skill: 2,
  missed: 0.4,
  hurry: 15,
})
const M = MARKSMAN

// A rider's shooting traits (#323): accuracy, which sets its cadence and how well it reads the
// wind, its skill prone and standing, and its composure under pressure, each 0 to 1. A persona
// without the stage traits shoots both stages at its accuracy, with composure at its accuracy too.
export function shootingTraits(p) {
  const accuracy = p.accuracy ?? 0.5
  return {
    accuracy,
    prone: p.prone ?? accuracy,
    standing: p.standing ?? accuracy,
    composure: p.composure ?? accuracy,
  }
}

// How far the pulse is above calm, in spans, floored at 0: 0 at 120 bpm, 1 at 180.
export const pulseExcess = (bpm) => Math.max(0, (bpm - M.calm) / M.span)

// The motion of the hold at a grade: 1 up to grade M.from, then rising.
export const motionAt = (grade) => 1 + M.grade * Math.max(0, grade - M.from)

// Pressure from 0 to 1 from what the rider knows: beside, another rider at this range when one of
// the two leads; last, on the last stage; missed, a miss already on this stage.
export const pressureOf = ({ beside = false, last = false, missed = false }) =>
  clamp(M.weights.beside * beside + M.weights.last * last + M.weights.missed * missed, 0, 1)

// The standard deviation of a shot's error on each axis, in stage radii (#323):
// base(stage) × motion(grade) × (1.6 − skill) × (1 + 1.2 × pulseExcess) × (1 + 0.8 × pressure ×
// (1 − composure)). skill is the rider's trait for the stage.
export function sigmaOf({ stage, grade, skill, bpm, pressure = 0, composure = 0.5 }) {
  return (
    M.base[stage] *
    motionAt(grade) *
    (1.6 - skill) *
    (1 + M.pulse * pulseExcess(bpm)) *
    nervesOf(pressure, composure)
  )
}

// What pressure multiplies a shot's error by for a rider of this composure: 1 with none.
export const nervesOf = (pressure, composure) => 1 + M.pressure * pressure * (1 - composure)

// How well a rider reads the wind, from 0 to 1: 0.5 + 0.5 × accuracy, less 0.3 while it swirls.
export const readOf = (accuracy, swirling = false) =>
  clamp(M.read.floor + M.read.skill * accuracy - (swirling ? M.read.swirl : 0), 0, 1)

// How far the wind still moves the shot after the rider's read, in stage radii: DRIFT × wind ×
// (1 − read), the drift the player's clicks would take off, to the side the wind blows.
export const windShift = (wind, read) => DRIFT * wind * (1 - read)

// A standard normal draw from two uniform draws (Box-Muller, cosine branch).
function gauss(rnd) {
  const u = Math.max(rnd(), 1e-12)
  return Math.sqrt(-2 * log(u)) * cos(2 * Math.PI * rnd())
}

// One rival shot at target i (#323): an error of sigma on each axis plus the wind's shift, in stage
// radii, tested in target units against the stage radius with targetAt. Returns the target hit, or
// -1, and the offset from that target's centre in its radius, as Race.shoot takes it.
export function rivalShot(rnd, { i, sigma, shift = 0, radius }) {
  const ex = gauss(rnd) * sigma + shift
  const ey = gauss(rnd) * sigma
  const point = { x: TARGETS[i].x + ex * radius, y: TARGETS[i].y + ey * radius }
  const hit = targetAt(point, radius)
  if (hit < 0) return { i: -1, dx: ex, dy: ey }
  return { i: hit, dx: (point.x - TARGETS[hit].x) / radius, dy: (point.y - TARGETS[hit].y) / radius }
}

// The chance a shot hits, for an error sigma and shift in stage radii: by the Rayleigh law with no
// shift, and a numerical sum over the disc with one. For tests and tuning.
export function hitChance(sigma, shift = 0) {
  if (!shift) return 1 - exp(-1 / (2 * sigma * sigma))
  let p = 0
  const n = 120
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      const x = -1 + (2 * (a + 0.5)) / n
      const y = -1 + (2 * (b + 0.5)) / n
      if (hypot(x, y) >= 1) continue
      const dx = (x - shift) / sigma
      const dy = y / sigma
      p += exp(-(dx * dx + dy * dy) / 2)
    }
  return (p * square(2 / n)) / (2 * Math.PI * sigma * sigma)
}

// Seconds from reaching the mat to the first shot, mat time included.
export const firstShot = (stage, accuracy) => MAT[stage] + M.settle[stage] + M.first + (1 - accuracy)

// Seconds from one shot to the next: the bolt, a breath, and longer after a miss. A rider in a
// hurry, more than M.hurry seconds into its range, skips the breath and shakes off the miss.
export const nextShot = (bolt, accuracy, missed = false, hurry = false) =>
  bolt + M.gap + M.skill * (1 - accuracy) + (hurry ? 0 : M.breathe + (missed ? M.missed : 0))
