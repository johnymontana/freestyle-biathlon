// Trick and boost economy v2 (#155, ADR 0040): what a landed trick earns in score and boost from
// its difficulty, hold, tweak and pre-wind, how repeats decay, the chain between jumps and the Rush
// tier. Pure tables and functions; Race applies them under the rules flags holds, chain and
// rushTier. The eight base moves and their scores stay in src/freestyle.js (moves).
import { moves } from './freestyle.js'

// Grabs can be held and tweaked; rotations can be pre-wound in the crouch (#156).
export const grabs = new Set(['grab', 'daffy', 'cross'])
export const isGrab = (type) => grabs.has(type)

// Start values (ADR 0040), tuned with scripts/relate/strategies.mjs and pnpm relate:quality.
// A grab held past its own duration grows to (1 + score) times its value and (1 + boost) times
// its boost after cap seconds of hold.
export const HOLD = { cap: 1, score: 1, boost: 0.5 }
// Tweaking for the whole hold adds this share of a held grab's value.
export const TWEAK = 0.25
// Crouching with a direction held winds up a rotation over time seconds. A full wind turns the
// first rotation in that share of its duration faster and worth that share more.
export const WIND = { time: 0.5, speed: 0.2, score: 0.2 }
// Boost per landed move: gain × the move's score over par, inside [min, max].
export const GAIN = { gain: 12, par: 350, min: 8, max: 20 }
// Each repeat of a move in a run pays step less, down to floor (#157).
export const DECAY = { step: 0.2, floor: 0.4 }
// The chain (#157): every landed trick jump raises its level up to max; the timer starts at time
// seconds and runs down on the snow. Gates and crystals add seconds, up to time. A fall or the
// timer running out ends it. Score and boost are multiplied by 1 + per × (level - 1).
export const CHAIN = { time: 6, max: 5, per: 0.25, gate: 1.5, gem: 2 }
// The Rush tier (#158): a full meter opens a window of window seconds. Each signature trick landed
// in it lights a step and grants free seconds of boost; all steps grant boost to the finish.
// The window reopens once the meter has fallen under rearm and filled again.
export const RUSH = { window: 20, steps: 4, free: 3.6, rearm: 50, minAir: 2.6 }
export const RUSH_LETTERS = ['R', 'U', 'S', 'H']

// Signature tricks: three shared, and one per rider (#163 assigns them; the player's default is
// aurora). They open only in a Rush window, need a kicker's air and take longer than any base move.
// pose names the base move whose shape the skier takes and turns how many times its rotation.
export const signatures = {
  misty: { name: 'Misty 720', duration: 1.45, score: 900, shared: true, pose: 'rodeo', turns: 2 },
  double: { name: 'Double cork 1080', duration: 1.7, score: 1100, shared: true, pose: 'cork', turns: 1.5 },
  bio: { name: 'Bio 720', duration: 1.25, score: 750, shared: true, pose: 'cork', turns: 1 },
  aurora: { name: 'Aurora flip', duration: 1.5, score: 1000, pose: 'flip', turns: 2 },
  cascade: { name: 'Cascade 1440', duration: 1.75, score: 1150, pose: 'spin', turns: 4 },
  ridge: { name: 'Ridge roll', duration: 1.4, score: 950, pose: 'front', turns: 2 },
  lone: { name: 'Lone pine', duration: 1.35, score: 900, pose: 'rodeo', turns: 1 },
}
export const sharedSignatures = Object.keys(signatures).filter((k) => signatures[k].shared)
export const riderSignatures = Object.keys(signatures).filter((k) => !signatures[k].shared)
export const defaultSignature = 'aurora'
// The key a player presses for the next signature trick; rebindable as the 'signature' action.
export const signatureKey = 'KeyT'
// Base moves and signatures in one table, for lookups by type.
export const allMoves = { ...moves, ...signatures }
export const isSignature = (type) => Object.hasOwn(signatures, type)
// A rider's four signatures in the order it throws them: its own, then the shared three.
export const signatureSet = (own = defaultSignature) => [
  riderSignatures.includes(own) ? own : defaultSignature,
  ...sharedSignatures,
]

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// Seconds a move was held past its own duration, and the share of that it was tweaked.
export const holdOf = (m) => m.hold ?? 0
export const tweakShare = (m) => (m.hold > 0 ? clamp((m.tweakTime ?? 0) / m.hold, 0, 1) : 0)

// How much more a move is worth for its hold, tweak and wind, in score and in boost.
export function moveFactor(m) {
  const h = Math.min(holdOf(m), HOLD.cap) / HOLD.cap
  const wind = m.wind ?? 0
  const tweak = 1 + TWEAK * tweakShare(m)
  return {
    score: (1 + HOLD.score * h) * tweak * (1 + WIND.score * wind),
    boost: (1 + HOLD.boost * h) * tweak * (1 + WIND.score * wind),
  }
}

// What the nth landing of a move in a run pays (n from 0), as a share.
export const decayFor = (n) => Math.max(DECAY.floor, 1 - DECAY.step * n)
// The boost a move earns before decay, chain and the landing.
export const gainOf = (type) =>
  clamp((GAIN.gain * allMoves[type].score) / GAIN.par, GAIN.min, isSignature(type) ? Infinity : GAIN.max)
// The chain multiplier at a level.
export const chainFactor = (level) => 1 + CHAIN.per * Math.max(0, level - 1)

// Score and boost for one landed air under economy v2. rot holds the landed moves; stomp the
// landing; counts the landings of each move earlier in the run (read, not changed); decay and
// chain say which parts apply. Variety and stomp multiply as comboScore does.
export function airValue(rot, stomp, { counts = new Map(), decay = false, level = 1 } = {}) {
  const seen = new Map()
  let score = 0
  let boost = 0
  for (const m of rot) {
    const n = (counts.get(m.type) ?? 0) + (seen.get(m.type) ?? 0)
    seen.set(m.type, (seen.get(m.type) ?? 0) + 1)
    const share = decay ? decayFor(n) : 1
    const f = moveFactor(m)
    score += allMoves[m.type].score * f.score * share
    boost += gainOf(m.type) * f.boost * share
  }
  const unique = new Set(rot.map((m) => m.type)).size
  const chain = chainFactor(level)
  return {
    score: Math.round(score * (1 + Math.max(0, unique - 1) * 0.5) * (stomp ? 1.5 : 1) * chain),
    boost: boost * (1 + Math.max(0, unique - 1) * 0.25) * chain,
  }
}

// Landing grades (#160): sketchy when the landing comes in hard (speed into the slope above
// speed m/s, a poor slope match) or a move ends within tight seconds of touchdown without a
// stomp; stomp when locked inside the stomp window; clean otherwise. Each grade scales the boost a
// landing earns.
export const GRADES = { speed: 24, tight: 0.12, boost: { stomp: 1.25, clean: 1, sketchy: 0.6 } }
export function gradeLanding(air, speed) {
  if (speed > GRADES.speed) return 'sketchy'
  if (air.stomp) return 'stomp'
  const last = air.rot.at(-1)
  return last && last.end > air.duration - GRADES.tight ? 'sketchy' : 'clean'
}
