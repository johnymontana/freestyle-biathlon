import { Heat, gap, human } from '../heat.js'
import { lineup } from './personas.js'
import { missPenalty } from '../race.js'

// A Quick Run heat against AI rivals (#53): the rider count from the URL, the field, the
// start line-up and the fast-forward after the player finishes. No DOM, three or audio.

export const MAX_RIVALS = 7
export const PLAYER = 'player'
// Seconds of race time the rest of the field may take once the player has finished.
export const FINISH_LIMIT = 120
// The live loop's finest substep, so a fast-forwarded rider moves as a drawn one does.
const FINISH_STEP = 1 / 90
// Lateral start offsets for AI riders, in rider order; the player keeps the centre.
// #144 replaces these with a seeded start grid and #149 with range lanes.
const OFFSETS = [-7.5, -5, -2.5, 2.5, 5, 7.5, -10]

// ?rivals=N, clamped to 0..7. Absent, empty or not a number gives 0.
export function rivalCount(search) {
  const n = Number.parseInt(new URLSearchParams(search).get('rivals') ?? '', 10)
  return Number.isFinite(n) ? Math.max(0, Math.min(MAX_RIVALS, n)) : 0
}

export function heatSeed(crypto = globalThis.crypto) {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

// Holds a rival still until armHeat gives it a policy.
function waiting(rider) {
  rider.input.keys.clear()
  rider.input.steer = 0
}

// The player and n riders from the cast. The player's race is heat.player.race.
// rules: the rules version (ADR 0036); the game races rules 1 until Race 1 ships.
export function startHeat(course, n, { seed, notify, cast, rules = '1' } = {}) {
  const field = lineup(course, n, seed, cast)
  const heat = new Heat(
    course,
    [
      { id: PLAYER, name: 'You', drive: human },
      ...field.map((p) => ({ id: p.id, name: p.name, persona: p, drive: waiting })),
    ],
    { seed, notify, rules },
  )
  for (const r of rivals(heat)) lineUp(heat, r)
  return heat
}

// Gives every rival its policy on the course's baked lines. policy is rival from
// src/rivals/policy.js, which the game loads only when a heat starts.
export function armHeat(heat, lines, policy) {
  for (const r of rivals(heat)) r.drive = policy(r.persona, lines)
}

export const rivals = (heat) => heat.riders.filter((r) => r !== heat.player)

// The one place a rider's lateral start offset is set: before the Go and as it leaves a range.
export function lineUp(heat, rider) {
  const i = rivals(heat).indexOf(rider)
  if (i >= 0) rider.race.x = OFFSETS[i % OFFSETS.length]
}

// Heat.update, plus each rival's offset again as it leaves a range, since Race.enterRange
// puts every rider on the centre.
export function updateHeat(heat, dt, keys, steer) {
  heat.update(dt, keys, steer)
  for (const r of heat.riders) {
    const { phase } = r.race
    if (phase === 'leaving' && r.lastPhase !== 'leaving') {
      holdAtExit(heat, r)
      if (r !== heat.player) lineUp(heat, r)
    }
    r.lastPhase = phase
  }
}

// Runs the rest of the field without drawing once the player has finished: at most `slice`
// seconds of race time a call, and FINISH_LIMIT in all. Returns true once there is nothing
// left to run, so the caller can spread the work over frames.
export function finishHeat(heat, slice = FINISH_LIMIT, limit = FINISH_LIMIT) {
  const none = new Set()
  heat.overtime ??= 0
  const end = Math.min(limit, heat.overtime + slice)
  while (heat.overtime < end && !heat.done) {
    updateHeat(heat, FINISH_STEP, none, 0)
    heat.overtime += FINISH_STEP
  }
  return heat.done || heat.overtime >= limit
}

// Finish order wins a Race, and each miss holds the rider for missPenalty seconds at the range
// exit (ADR 0036). Rules 2 Races hold riders themselves; the game stays on rules 1 until Race 1
// ships (ADR 0036), so a heat adds the same hold there. A solo Race is unchanged.
export const HOLD_PER_MISS = missPenalty

// Adds a rider's hold as it leaves a range, and tells the player about its own.
function holdAtExit(heat, rider) {
  const race = rider.race
  const misses = race.targets.filter((hit) => !hit).length
  if (!misses || race.ruleset.penalties) return
  const hold = misses * HOLD_PER_MISS
  race.clock += hold
  rider.held = (rider.held ?? 0) + hold
  // The range readout counts the hold down; the banner keeps the range result.
  rider.holdUntil = heat.clock + hold
  heat.log(rider, 'hold', 'Hold +' + hold.toFixed(1) + ' s', { hold })
}

// Seconds of hold the rider has left at a range exit, or 0.
export const holdLeft = (heat, rider = heat.player) => Math.max(0, (rider.holdUntil ?? 0) - heat.clock)

const ORDINAL = ['th', 'st', 'nd', 'rd']
export function ordinal(n) {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return n + (teen ? 'th' : (ORDINAL[n % 10] ?? 'th'))
}

// The player's place, the field size and the gaps in seconds to the riders just ahead and
// behind, from the standings and the 50 m splits. A gap is null before a common mark.
export function position(heat, rider = heat.player) {
  const order = heat.standings()
  const i = order.indexOf(rider)
  const ahead = order[i - 1],
    behind = order[i + 1]
  return {
    place: i + 1,
    of: order.length,
    // Just after a pass the last common mark still has the old order; show no gap until the
    // next mark agrees with the place.
    ahead: ahead ? positive(gap(rider, ahead)) : null,
    behind: behind ? positive(gap(behind, rider)) : null,
  }
}

const positive = (t) => (t != null && t > 0 ? t : null)

// What the banner says when a place changes, or null.
export function placeCall(before, now) {
  if (!before || before === now) return null
  return (now < before ? 'Up to ' : 'Down to ') + ordinal(now)
}

// The finishing table in win-rule order: finished riders by finish time, the rest by distance.
// time is heat seconds from the Go, holds included; behind is the gap to the winner.
export function results(heat) {
  const order = heat.standings()
  const winner = order[0]?.finishedAt
  return order.map((r, i) => ({
    place: i + 1,
    id: r.id,
    name: r.name,
    colour: r.persona?.colour ?? null,
    player: r === heat.player,
    finished: r.finishedAt != null,
    time: r.finishedAt,
    held: r.held ?? 0,
    score: r.race.score,
    behind: r.finishedAt != null && winner != null ? r.finishedAt - winner : null,
  }))
}
