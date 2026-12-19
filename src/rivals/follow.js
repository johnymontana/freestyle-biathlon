import { STEP, clamp } from '../terrain.js'

// Turns a planned line (one target per lattice station, from line() in src/planner.js or a
// baked line from src/lines.js) into the analog steer Race.update takes. The follower only
// steers: tricks, boost, braking and shots stay in the policy.

// Race damps x to the centre inside this distance before a range.
const RANGE_RUN_IN = 28
// A rider takes a fork when x * side >= FORK_ENTRY as d crosses its enter mark.
const FORK_ENTRY = 4.7
// Hold the outside edge this far before a fork the line takes, and stay clear of the edge
// this far before one it avoids.
const FORK_APPROACH = 40
const FORK_EDGE = 8.5
const FORK_CLEAR = 3.2
// Keep aims inside the lateral limits Race applies on the piste (10) and in a fork (5.6).
const PISTE_AIM = 9
const FORK_AIM = 5
// Race's steady lateral speed at full steer on the piste and in a fork.
const CUT = { piste: 13, fork: 9 }
// The most steer may change in one 1/90 s step.
const SLEW = 0.45
// Pass this far inside a gate's edge when the line runs just outside it.
const GATE_INSIDE = 0.9
// Look for a gate this much further ahead than twice the lookahead, to start a long move in time.
const GATE_EARLY = 10
// Aim no closer than this, so the pursuit gain stays bounded next to a gate.
const NEAREST_AIM = 6

export const lookahead = (speed) => clamp(speed * 0.6, 8, 30)

// The line's absolute offset at d + lookahead, interpolated between stations.
export function targetAt(target, d, ahead = 0) {
  const { x } = target
  const s = clamp((d + ahead) / STEP, 0, x.length - 1)
  const i = Math.min(Math.floor(s), x.length - 2)
  const f = s - i
  return x[i] + (x[i + 1] - x[i]) * f
}

// The fork index the line uses at d, or -1 on the piste.
export function gladeAt(target, d) {
  const { glade } = target
  return glade[clamp(Math.round(d / STEP), 0, glade.length - 1)]
}

// True when the line enters fork g: its first station inside the fork is on that fork.
export const takesFork = (target, g) => gladeAt(target, Math.ceil(g.enter / STEP) * STEP) === g.i

// The next gate on the rider's own line between d and d + ahead, or null.
function gateAhead(race, ahead) {
  for (const it of race.items) {
    if (it.d - race.d > ahead) break
    if (it.kind === 'gate' && !it.done && it.d > race.d && (it.line ?? null) === race.line) return it
  }
  return null
}

// options: { gain, damping, gates }. gain scales how hard the rider closes on the aim point;
// damping weighs the lateral speed error, so personas can ride tighter or looser lines.
// gates (default true) bends the aim through a gate on the rider's line that the line
// passes just outside, as a person following a line still takes the gate.
export function follower(target, { gain = 1, damping = 0.35, gates = true } = {}) {
  let last = 0
  return function steer(race, dt) {
    const out = race.phase !== 'ski' || race.air ? 0 : aim(race)
    const limit = SLEW * dt * 90
    last = clamp(out, last - limit, last + limit)
    return last
  }

  // The steer that closes on the aim point, before slew limiting.
  function aim(race) {
    const { d, speed, line } = race
    const ahead = lookahead(speed)
    const at = d + ahead
    if (race.next < 2 && race.stop - d < RANGE_RUN_IN) return pursue(race, 0, ahead)
    let want
    if (line) {
      // Work in absolute offsets, then subtract the fork's own offset at the aim point.
      const rel = targetAt(target, d, ahead) - line.offset(clamp(at, line.enter, line.exit))
      want = clamp(rel, -FORK_AIM, FORK_AIM)
    } else {
      want = clamp(at >= race.stop ? 0 : targetAt(target, d, ahead), -PISTE_AIM, PISTE_AIM)
      const g = race.course.glades[race.next]
      const before = g ? g.enter - d : -1
      if (before > 0 && before < FORK_APPROACH) {
        if (takesFork(target, g)) want = g.side * FORK_EDGE
        else if (want * g.side > FORK_CLEAR) want = g.side * FORK_CLEAR
      }
    }
    let reach = ahead
    const gate = gates ? gateAhead(race, ahead * 2 + GATE_EARLY) : null
    if (gate) {
      // The line's own offset at the gate, in the rider's frame, pulled inside the gate.
      const there = targetAt(target, gate.d) - (line ? line.offset(clamp(gate.d, line.enter, line.exit)) : 0)
      const inner = Math.max(0, gate.width - GATE_INSIDE)
      const inside = clamp(there, gate.x - inner, gate.x + inner)
      // Keep to the line where it already passes the gate; otherwise aim through the gate.
      if (inside !== there) {
        want = inside
        reach = Math.max(gate.d - d, NEAREST_AIM)
      }
    }
    return pursue(race, want, reach)
  }

  // Pure pursuit on an aim point `reach` metres ahead: the lateral speed that reaches it.
  function pursue(race, want, reach) {
    const cut = race.line ? CUT.fork : CUT.piste
    const wanted = (Math.max(race.speed, 5) * (want - race.x)) / reach
    return clamp((gain * wanted - damping * (race.v - wanted)) / cut, -1, 1)
  }
}
