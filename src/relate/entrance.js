// The forks a rider can only get into by moving across before a jump, and who moves across for one.
// Plain JavaScript over what every rider can see: the public map and the riders in view. Whether a fork
// is worth it, and by how much, is for the rider's own graph (./trial.js). Since that says yes almost
// everywhere, a fixed rule for each fork gives nearly the same heats: the graph gives the reason.
import { passMargin } from '../heat.js'

// Metres a rider flies from the jump before a fork, as traced on four of them, and the approach within
// which the follower lines up for a fork by itself (src/rivals/follow.js). A rider that lands with less
// than that approach left has to be across before it takes off.
const FLIGHT = 90
const APPROACH = 40
// How far before the entrance a rider moves across, and how far across, in metres.
const AHEAD = 175
const ACROSS = 6.5

// The signed shortcuts of this heat's course that a rider must line up for before a jump, in the order
// of the course's glades. i: the fork. enter: where it begins. side: 1 or -1. A rider keeps at least
// `across` metres to that side from `from` to `enter`. takeoff: the jump.
export function doorsOf(heat) {
  if (!heat.ruleset.branches) return []
  const { run, glades } = heat.course
  const jumps = heat.riders[0].race.items.filter((it) => it.kind === 'jump' && !it.line)
  return glades
    .filter((g) => g.type === 'shortcut')
    .map(({ i, side, enter }) => {
      const takeoff = Math.max(...jumps.filter((j) => j.d < enter).map((j) => j.d))
      return { i, run, side, enter, from: Math.max(0, enter - AHEAD), across: ACROSS, takeoff }
    })
    .filter(({ enter, takeoff }) => enter - takeoff - FLIGHT < APPROACH)
}

// Whether a rider with a way ({ to, side }) moves across for it now: nobody in its view who has yet to
// pass the entrance is further to the fork's side, and somebody in its view is ahead by more than the
// margin of a pass, past the entrance or not. at: the rider's { d, lateral }. riders: those in its view
// at that moment, each { d, lateral }.
export const linesUp = ({ to, side }, at, riders) =>
  !riders.some((o) => o.d < to && o.lateral * side > at.lateral * side) &&
  riders.some((o) => o.d - at.d > passMargin)
