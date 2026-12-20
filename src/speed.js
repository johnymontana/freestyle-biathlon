import { clamp } from './terrain.js'
import { exp, sin } from './portable-math.js'

// The rider's ground-speed model (m/s): a steady speed for the grade plus the
// forest-fork, tuck and boost bonuses.
const forkBonus = 2
const tuckBonus = 6
const boostBonus = 15
// The rate per second at which a rider's speed eases towards its target.
export const speedEase = 1.75
// A rider this far across (m) on the fork's side as it passes the fork's entry takes the fork.
export const forkTrigger = 4.7

// Speed a rider settles at on a grade before tuck, boost or fork bonuses.
export const steadySpeed = (grade) => 21 + clamp(grade, -0.25, 0.6) * 24

// Steady speed on a grade with no tuck or boost; fork is true on a forest fork.
export const cruiseSpeed = (grade, fork) => steadySpeed(grade) + (fork ? forkBonus : 0)

// Speed the rider is pulled towards; a boost replaces the tuck bonus.
export const targetSpeed = (grade, fork, { tuck, boosting }) =>
  cruiseSpeed(grade, fork) + (boosting ? boostBonus : tuck ? tuckBonus : 0)

// The racing line (#150, rules 2; ADR 0037). Start values, tuned with pnpm relate:quality.

// Course curvature at d in radians per metre, from the heading 4 m either side. Positive when the
// course bends towards +x, so a rider at +x is on the inside.
export function curvature(course, d) {
  const a = course.at(d - 4)
  const b = course.at(d + 4)
  return (a.dx * b.dz - a.dz * b.dx) / 8
}

// How much longer the path at offset x is than the course line: progress along d is the distance
// travelled divided by this. Clamped so a tight bend cannot stall or launch a rider.
export const lineStretch = (k, x) => clamp(1 - k * x, 0.85, 1.15)

// Runs 1 to 7 are groomed pistes (decision 5 of 2026-12-19): a fast corduroy corridor that wanders
// across the piste, slower snow beside it and chop well off it. Gates scrape the snow to low grip.
export const groomedRuns = 7
export const corduroy = { half: 2.5, bonus: 3, chop: 4, penalty: 4.5, reach: 4.5, wave: 230 }
export const isGroomed = (course) => !course.snow && course.run <= groomedRuns

// Where the corduroy runs across the piste at d: a slow wave whose phase and lean come from the
// course seed, so every course and every leg has its own fast side.
export function corridor(course, d) {
  const phase = course.seed * 2.39
  const lean = sin(course.seed * 1.7) * 3
  // Kept inside the fork trigger, so the fast line never pulls a rider into the woods.
  const most = forkTrigger - 0.5
  return clamp(lean + corduroy.reach * sin(d / corduroy.wave + phase), -most, most)
}

// Surface at (d, x) on a groomed piste, each part from 0 to 1. Off the groomed runs it is bare.
export function groomed(course, d, x) {
  if (!isGroomed(course)) return { corduroy: 0, chop: 0 }
  const u = Math.abs(x - corridor(course, d))
  return {
    corduroy: clamp((corduroy.half + 1 - u) / 2, 0, 1),
    chop: clamp((u - corduroy.chop) / 3, 0, 1),
  }
}

// Speed the surface adds to targetSpeed, in m/s: corduroy runs fast, chop slow.
export const surfaceSpeed = (s) => corduroy.bonus * s.corduroy - corduroy.penalty * s.chop

// Gates scrape the groomed snow within this many metres along the course; scraped snow keeps
// this share of the rider's edge grip.
export const scrape = { reach: 5, grip: 0.55 }

// The two racing-line terms at (d, x) on the main piste, shared by Race and the lattice:
// extra speed from the groomed surface, and how much longer the line is than the course.
export const lineSpeed = (course, d, x) => surfaceSpeed(groomed(course, d, x))
export const lineLength = (course, d, x) => lineStretch(curvature(course, d), x)

// Fork branches (#151, rules 2; ADR 0038). A shortcut is a tighter line through the trees and an
// air branch takes the fork's big kicker; both keep the fork speed bonus and cut the distance,
// and a fall in the deep snow there takes recovery seconds to get up. A safe branch is the scenic
// fork: no bonus, no cut, the usual recovery. narrow is the half width of a shortcut's line: past
// it balance drains at drain per metre per second. Start values.
export const branch = {
  shortcut: { length: 0.8, bonus: true, narrow: 2.2, drain: 0.5, recovery: 4.5 },
  air: { length: 0.85, bonus: true, narrow: Infinity, drain: 0, recovery: 4.5 },
  safe: { length: 1, bonus: false, narrow: Infinity, drain: 0, recovery: null },
}
export const branchTypes = Object.keys(branch)
// What the fork warning calls each branch type (#263).
export const branchNames = { shortcut: 'Shortcut', air: 'Air line', safe: 'Scenic' }
// A fork with no known type rides as safe.
export const branchOf = (type) => branch[type] ?? branch.safe
export const branchLength = (type) => branchOf(type).length
// A risky branch keeps the fork bonus and carries the risk of a long fall; the safe one does not.
export const risky = (type) => branchOf(type).bonus
// Speed on a fork under rules 2: the bonus only where the branch keeps it.
export const branchSpeed = (grade, type) => cruiseSpeed(grade, branchOf(type).bonus)

// The slipstream (#146, rules 2; ADR 0030). A rider on the same snow from near to far metres behind
// a rider ahead and within across metres of it across the piste is in its wake, with a share of 1;
// the share fades to 0 over fade metres past far. The tow eases towards that share over ease
// seconds and adds accel m/s² times the tow to the rider's speed. Start values; accel is the
// prototype's. Tuned with pnpm relate:quality.
export const slipstream = { near: 2, far: 16, fade: 4, across: 1.6, ease: 0.5, accel: 3 }

// The wake share, 0 to 1, for a rider gap metres behind and dx metres across from a rider ahead.
export function towShare(gap, dx) {
  const s = slipstream
  if (gap < s.near || gap >= s.far + s.fade || Math.abs(dx) >= s.across) return 0
  return gap <= s.far ? 1 : 1 - (gap - s.far) / s.fade
}

// The acceleration a tow adds to the rider's speed, in m/s².
export const towAccel = (tow) => slipstream.accel * tow

// How far above its target speed a fully towed rider settles, in m/s, once the ease towards the
// target balances the tow: for the lattice and the lint. It holds for the groomed runs' speedEase
// model only; on snow courses (ski-contact.js) drag balances the tow higher, about 3.3 m/s on
// Rising Wolf. Neither the lattice nor the lint reads it yet.
export const towSpeed = slipstream.accel / speedEase

// Seconds a fall costs a rider cruising at v: down for recovery seconds while speed decays at
// decay per second, then standing at stand m/s and easing back at ease per second.
export function fallLoss(v, { recovery, decay, stand, ease = speedEase }) {
  const slid = (v * (1 - exp(-decay * recovery))) / decay
  return recovery - slid / v + Math.max(0, v - stand) / (ease * v)
}

// Exertion (#311, ADR 0050): how hard a rider skied over the last ten seconds, from 0 to 1, which
// sets the pulse it arrives at a range with under the graded range. Effort each step is
// 0.55 × boosting + 0.25 × tucked + 0.2 × speed / 30 m/s, plus bonus for bonusFor seconds after a
// wipeout's stand-up or a landed trick. The mean runs over `window` seconds in `bin`-second bins.
// The rival policy can read it from the Race. Start values.
export const exertion = { window: 10, bin: 0.5, bonus: 0.15, bonusFor: 3 }
// The pulse a rider skis at, and arrives at a range with, for an exertion.
export const pulseOf = (exerted) => 110 + 70 * exerted
export const effortOf = ({ boosting, tuck, speed, bonus = 0 }) =>
  0.55 * Number(boosting) +
  0.25 * clamp(tuck, 0, 1) +
  0.2 * clamp(speed / 30, 0, 1) +
  (bonus > 0 ? exertion.bonus : 0)
// A fresh running mean: whole bins of effort × seconds and their seconds, and the bin being filled.
export const createExertion = () => ({ bins: [], sum: 0, time: 0, value: 0 })
// Adds dt seconds of effort and returns the mean over the last window seconds, clamped to 0..1.
export function stepExertion(e, dt, effort) {
  e.sum += effort * dt
  e.time += dt
  if (e.time >= exertion.bin) {
    e.bins.push([e.sum, e.time])
    e.sum = e.time = 0
    if (e.bins.length > exertion.window / exertion.bin - 1) e.bins.shift()
  }
  let sum = e.sum,
    time = e.time
  for (const [s, t] of e.bins) {
    sum += s
    time += t
  }
  e.value = time > 0 ? clamp(sum / time, 0, 1) : 0
  return e.value
}
