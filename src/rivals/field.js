import { Heat, gap, human, laneSpan } from '../heat.js'
import { lineup } from './personas.js'
import { exitHold } from '../race.js'

// A Quick Run heat against AI rivals (#53): the rider count from the URL, the field, the
// start line-up and the fast-forward after the player finishes. No DOM, three or audio.

export const MAX_RIVALS = 7
export const PLAYER = 'player'
// Seconds of race time the rest of the field may take once the player has finished.
export const FINISH_LIMIT = 120
// The live loop's finest substep, so a fast-forwarded rider moves as a drawn one does.
const FINISH_STEP = 1 / 90
// Lane offsets for AI riders under rules 1, in rider order; the player keeps the centre. Each
// rider starts and shoots in its lane; rules 2 gives every rider a seeded lane instead (#144,
// #149).
// Within laneSpan, as rules 2's lanes are, so no rider runs into a range on the slow edge.
const OFFSETS = [-7.5, -5, -2.5, 2.5, 5, 7.5, -laneSpan]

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

// n riders from the cast as heat entries, each in its lane. drive defaults to holding still.
export function castEntries(course, n, seed, { cast, drive = () => waiting } = {}) {
  return lineup(course, n, seed, cast).map((p, i) => ({
    id: p.id,
    name: p.name,
    persona: p,
    drive: drive(p),
    lane: OFFSETS[i % OFFSETS.length],
  }))
}

// The options every Quick Run heat races under: ADR 0036's win rule holds misses at the range
// exit, which Race applies itself (under rules 2 the rules already do).
export const heatRules = { penalties: true }

// The player and n riders from the cast. The player's race is heat.player.race.
// rules: the rules version (ADR 0036); the game races rules 1 until Race 1 ships.
export function startHeat(course, n, { seed, notify, cast, rules = '1' } = {}) {
  return new Heat(
    course,
    [{ id: PLAYER, name: 'You', drive: human }, ...castEntries(course, n, seed, { cast })],
    { seed, notify, rules, ...heatRules },
  )
}

// Gives every rival its policy on the course's baked lines. policy is rival from
// src/rivals/policy.js, which the game loads only when a heat starts.
export function armHeat(heat, lines, policy) {
  for (const r of rivals(heat)) r.drive = policy(r.persona, lines)
}

export const rivals = (heat) => heat.riders.filter((r) => r !== heat.player)

// Runs the rest of the field without drawing once the player has finished: at most `slice`
// seconds of race time a call, and FINISH_LIMIT in all. Returns true once there is nothing
// left to run, so the caller can spread the work over frames.
export function finishHeat(heat, slice = FINISH_LIMIT, limit = FINISH_LIMIT) {
  const none = new Set()
  heat.overtime ??= 0
  const end = Math.min(limit, heat.overtime + slice)
  while (heat.overtime < end && !heat.done) {
    heat.update(FINISH_STEP, none, 0)
    heat.overtime += FINISH_STEP
  }
  return heat.done || heat.overtime >= limit
}

// Seconds of miss penalty the rider has left at a range exit, or 0. Race holds every rider
// exitHold seconds as it leaves a range, and missPenalty more per miss in a heat.
export const holdLeft = (race) =>
  race.phase === 'leaving' && race.penalty ? Math.max(0, race.clock - exitHold) : 0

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
// time is the rider's own race time, holds included; behind is the gap to the winner.
export function results(heat) {
  const order = heat.standings()
  const winner = order[0] && heat.netTime(order[0])
  return order.map((r, i) => ({
    place: i + 1,
    id: r.id,
    name: r.name,
    colour: r.persona?.colour ?? null,
    player: r === heat.player,
    finished: r.finishedAt != null,
    time: heat.netTime(r),
    held: r.race.penalties,
    score: r.race.score,
    // On the clock for a mass or pursuit start, where the line decides; on net times for an
    // interval start, where riders race the clock.
    behind:
      r.finishedAt == null || winner == null
        ? null
        : heat.start.type === 'interval'
          ? heat.netTime(r) - winner
          : r.finishedAt - order[0].finishedAt,
  }))
}
