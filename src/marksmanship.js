// Marksmanship (#308, ADR 0048): where a shot lands under the graded range, in target units, from
// the race state, its inputs and a seeded random source. No three, DOM, audio or window size: a
// test in Node can pin a shot, and a rival or a replay can use the same model.
//
// One target unit is the standing hit radius at grade 1, today's 0.69 m disc on the 10 m bank.
// x is to the right and y up, with the origin at the centre of the bank.

// Metres per target unit, and the height of the bank's centre above the mat, in metres.
export const TARGET_UNIT = 0.69
export const BANK_HEIGHT = 1.71
// Metres between target centres, and target i's centre across the bank in metres (0 to 4).
export const TARGET_SPACING = 1.72
export const targetX = (i) => (i - 2) * TARGET_SPACING
export const toTarget = (metres) => metres / TARGET_UNIT
export const toMetres = (units) => units * TARGET_UNIT
// The five targets in target units, as discs of today's radius: centre and r.
export const TARGETS = Object.freeze(
  Array.from({ length: 5 }, (_, i) => Object.freeze({ x: toTarget(targetX(i)), y: 0, r: 1 })),
)
// How far the aim may go from the centre: the bank's frame, 9.6 m by 1.98 m.
export const BANK = Object.freeze({ x: toTarget(4.8), y: toTarget(0.99) })
// Target units a second the aim moves at full rate (keys, stick). A start value.
export const AIM_RATE = 6
// Inside this share of the radius a hit is a centre hit, as today.
export const CENTRE = 0.19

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

// A range's state. grade: the setup from rangeSetup (src/range-grades.js); stage: 'prone' or
// 'standing'; random: the seeded source. Later issues add breath, recoil, wind and clicks.
export function createRange({ grade, stage, random }) {
  return {
    grade,
    stage,
    random,
    aim: { x: 0, y: 0 },
    hold: { x: 0, y: 0 },
    t: 0,
    bpm: 94,
    breath: false,
    // Where the hold's cycle starts, so no two ranges sway alike.
    phase: random() * 100,
  }
}

// Moves the aim to a point, clamped to the bank.
export function aimAt(state, { x, y }) {
  state.aim.x = clamp(x, -BANK.x, BANK.x)
  state.aim.y = clamp(y, -BANK.y, BANK.y)
}

// The hold: in this issue today's sway in target units, two sine terms whose size grows with the
// pulse, cut to 0.13 while the breath is held (#310 replaces it).
function holdOf(state) {
  const size = (state.bpm - 60) * 0.011 * (state.breath ? 0.13 : 1)
  const t = state.t + state.phase
  state.hold.x = size * Math.sin(t * 2.6)
  state.hold.y = -size * 0.58 * Math.sin(t * 3.42)
}

// Steps the range dt seconds. input: ax and ay, aim rates from -1 to 1, or to, a point to aim at
// (a pointer); breath, the breath held; bpm, the pulse. fire and click are read by Race and later
// issues.
export function stepRange(state, dt, input = {}) {
  state.t += dt
  if (input.to) aimAt(state, input.to)
  else if (input.ax || input.ay)
    aimAt(state, {
      x: state.aim.x + clamp(input.ax || 0, -1, 1) * AIM_RATE * dt,
      y: state.aim.y + clamp(input.ay || 0, -1, 1) * AIM_RATE * dt,
    })
  state.breath = !!input.breath
  if (input.bpm !== undefined) state.bpm = input.bpm
  holdOf(state)
  return state
}

// Where the sight is: the aim and the hold.
export const sight = (state) => ({ x: state.aim.x + state.hold.x, y: state.aim.y + state.hold.y })

// Where a shot fired now lands. In this issue, at the sight.
export const impact = (state) => sight(state)

// The index of the target a point hits, or -1. radius: the hit radius in target units.
export function targetAt(point, radius = 1) {
  return TARGETS.findIndex((t) => Math.hypot(point.x - t.x, point.y - t.y) < radius * t.r)
}

// A point's offset from target i's centre, in the target's radius, as Race.shoot takes it.
export const offsetFrom = (point, i) => ({ dx: point.x - TARGETS[i].x, dy: point.y - TARGETS[i].y })
