// Range feel (#161, rules flag exertion): how hard a rider skied into the range sets how much its
// sight sways, and Steady becomes a held breath. Pure; Race keeps the state and the rival policy
// reads it for its shots. Start values, tuned with pnpm relate:quality.

// Exertion follows load over about window seconds on the snow and recovers over recover seconds
// at the range. Load is boost plus speed above easy m/s, up to hard m/s.
// Below rested, about the exertion a rider carries into a range on an ordinary line (#161 review), the sight sways as it always has.
export const EXERTION = { window: 10, recover: 12, boost: 0.6, easy: 20, hard: 40, rested: 0.3 }
// Sway at full exertion is (1 + sway) times a rested rider's. A rival's shot spread grows to
// (1 + rival) times as wide at full exertion.
export const SWAY = { sway: 1.2, rival: 0.9 }
// A held breath steadies the sight to steady times its sway for window seconds, then the rider
// runs short: Steady ends and the sight sways gasp times as much for short seconds. A breath
// spends the lungs in proportion to how long it was held, and they refill over recover seconds;
// a breath taken on part-empty lungs steadies less and runs short sooner.
export const BREATH = { steady: 0.13, window: 2.5, gasp: 1.6, short: 1, recover: 1.5 }

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// The load of one tick on the snow, from 0 to 1. tow is the slipstream share (0 to 1, #146): a
// rider in another's wake is carried, so its speed counts for that much less effort.
export const load = (speed, boosting, tow = 0) =>
  clamp(
    EXERTION.boost * Number(boosting) +
      (1 - EXERTION.boost) * (1 - tow) * ((speed - EXERTION.easy) / (EXERTION.hard - EXERTION.easy)),
    0,
    1,
  )
// Exertion after dt seconds at this load on the snow, or resting at the range.
export const exert = (exertion, dt, value) =>
  exertion + (value - exertion) * Math.min(1, dt / EXERTION.window)
// A linear step per tick rather than Math.exp, so every engine gives the same answer.
export const rest = (exertion, dt) => exertion * Math.max(0, 1 - dt / EXERTION.recover)

// The sway factor of a held breath: held is seconds into it, lungs from 0 (empty) to 1 (full).
export function breathFactor(held, lungs = 1) {
  if (held <= 0) return 1
  const window = BREATH.window * lungs
  return held <= window ? BREATH.steady + (1 - BREATH.steady) * (1 - lungs) : BREATH.gasp
}
// Exertion past the rested level, from 0 to 1.
export const strain = (exertion) => Math.max(0, exertion - EXERTION.rested) / (1 - EXERTION.rested)
// How much the sight sways, as a multiple of today's unsteadied sway.
export const swayFactor = (exertion, held, lungs) =>
  (1 + SWAY.sway * strain(exertion)) * breathFactor(held, lungs)
