import { STEP, clamp } from '../terrain.js'
import { SUBSTEP, rangeRunIn } from '../race.js'

// Turns a planned line (one target per lattice station, from line() in src/planner.js or a
// baked line from src/lines.js) into the analog steer Race.update takes. The follower only
// steers: tricks, boost, braking and shots stay in the policy.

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

// options:
// - gain scales how hard the rider closes on the aim point, and damping weighs the lateral
//   speed error, so personas can ride tighter or looser lines.
// - gates (default false) bends the aim through a gate on the rider's own line that the line
//   passes just outside, as a person following a line still takes the gate. Pass true, or a
//   function (item) => boolean that says which gates the rider has noticed and goes for.
//   With gates on, the rider leaves the line, so the tracking bounds in tests/follow.test.js
//   hold for the default only.
// - forks: (glade) => boolean, whether to take a fork. Defaults to the line's own choice.
// - bias: () => metres, an offset added to the aim, for a rider's lateral error. It still
//   applies on the way through a gate.
// - margin: metres inside a gate's edge to aim for, default GATE_INSIDE.
// - side: metres, a fixed offset from the line, so riders on one line spread across the
//   piste. Gates override it.
// - toward: (race) => metres or null, an offset from the piste centre to ride at instead of the
//   line on the main piste, as a tactic asks (#152). bias still applies; fork approaches and gates
//   still override it. On a fork the rider keeps to the line.
// A follower keeps its last steer for slew limiting: build one per rider per race.
export function follower(
  target,
  { gain = 1, damping = 0.35, gates = false, forks, bias, side = 0, margin = GATE_INSIDE, toward, scratch } = {},
) {
  let last = 0
  const noticed = gates === true ? () => true : gates || null
  const takes = forks ?? ((g) => takesFork(target, g))
  return function steer(race, dt) {
    let out = race.phase !== 'ski' || race.air ? 0 : aim(race)
    // SCRATCH: a trunk ahead is steered round even in the air.
    if (scratch && race.air && race.phase === 'ski' && !race.line) {
      const v = scratch.avoid?.(race, race.lateral, lookahead(race.speed))
      if (v) out = pursue(race, v[0], v[1])
    }
    const limit = (SLEW * dt) / SUBSTEP
    last = clamp(out, last - limit, last + limit)
    return last
  }

  // The steer that closes on the aim point, before slew limiting.
  function aim(race) {
    const { d, speed, line } = race
    const ahead = lookahead(speed)
    const at = d + ahead
    // Inside the run-in Race steers into the rider's range lane: aim where it does.
    if (race.next < 2 && race.stop - d < rangeRunIn) return pursue(race, race.rangeLane, ahead)
    const shift = bias ? bias() : 0
    const lined = shift + side
    const over = line ? null : (toward?.(race) ?? null)
    let want
    if (line) {
      // Work in absolute offsets, then subtract the fork's own offset at the aim point. In a
      // fork the line does not use, ride its centre.
      const rel =
        gladeAt(target, at) === line.i
          ? targetAt(target, d, ahead) - line.offset(clamp(at, line.enter, line.exit))
          : 0
      want = clamp(rel + lined, -FORK_AIM, FORK_AIM)
    } else {
      // SCRATCH: a rider on the piste whose line runs down a fork it did not take rides the centre.
      const lost = scratch?.centre?.() && gladeAt(target, at) >= 0
      const base = over !== null ? over + shift : (at >= race.stop || lost ? 0 : targetAt(target, d, ahead)) + lined
      want = clamp(base, -PISTE_AIM, PISTE_AIM)
      const g = race.course.glades[race.next]
      const before = g ? g.enter - d : -1
      if (before > 0 && before < FORK_APPROACH) {
        if (takes(g)) want = g.side * FORK_EDGE
        else if (want * g.side > FORK_CLEAR) want = g.side * FORK_CLEAR
      }
    }
    let reach = ahead
    const gate = noticed ? gateAhead(race, ahead * 2 + GATE_EARLY) : null
    if (gate && noticed(gate)) {
      // Where the rider would pass the gate, in its own frame, pulled inside the gate.
      // A tactic's aim is judged where it is, not where the line would be.
      const there = line || over !== null ? want : targetAt(target, gate.d) + lined
      const inner = Math.max(0, gate.width - margin)
      const inside = clamp(there, gate.x - inner, gate.x + inner)
      // Keep to the line where it already passes the gate; otherwise aim through the gate.
      if (inside !== there) {
        // The rider's own lateral error still applies on the way through.
        want = inside + shift
        reach = Math.max(gate.d - d, NEAREST_AIM)
      }
    }
    // SCRATCH: the last word on the aim, after line, tactic, fork approach and gate.
    if (scratch && !line) {
      const v = scratch.avoid?.(race, want, reach)
      if (v) [want, reach] = v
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
