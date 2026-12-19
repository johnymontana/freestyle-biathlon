import { Heat } from '../heat.js'
import { lineup } from './personas.js'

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
export function startHeat(course, n, { seed, notify, cast } = {}) {
  const field = lineup(course, n, seed, cast)
  const heat = new Heat(
    course,
    [
      { id: PLAYER, name: 'You', drive: null },
      ...field.map((p) => ({ id: p.id, name: p.name, persona: p, drive: waiting })),
    ],
    { seed, notify },
  )
  heat.seed = seed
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
    if (r !== heat.player && phase === 'leaving' && r.lastPhase !== 'leaving') lineUp(heat, r)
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
