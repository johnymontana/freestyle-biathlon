import { heldSteer, slewed } from './holds.js'
import { formed, rival } from './policy.js'

// The game loads this module in place of ./policy.js while Relate is on, so it serves both.
export { rival, v2, v3 } from './policy.js'

// The minded rider policy (#59, #201): policy v2 whose tactic a rider's mind may name. The mind
// lives in a relate of its own (src/relate/mind.js) and reaches the policy through a brain: until
// src/relate/minds.js binds one to the heat, and whenever the mind has nothing live to say, the
// rider races exactly as policy v2, draw for draw.

// A brain unbound to any mind: due() says no, and inputs(), lane() and holds() have none.
export function brain() {
  return {
    field: null,
    due(rider, heat) {
      return this.field?.due(rider, heat) ?? false
    },
    inputs(rider, view, heat, choice) {
      return this.field?.inputs(rider, view, heat, choice) ?? null
    },
    lane(rider, heat) {
      return this.field?.lane(rider, heat) ?? null
    },
    holds(rider, heat) {
      return this.field?.holds?.(rider, heat) ?? null
    },
  }
}

// policy(persona, lines) as startHeat takes it. drive.brain is the brain minds.js binds. graded
// shoots the graded range as policy v3 does (#323).
export function minded(persona, lines, mind = brain(), { graded = false } = {}) {
  const p = formed(persona)
  const drive = holding(rival(p, lines, { tactical: true, mind, graded }), p, mind)
  drive.brain = mind
  return drive
}

// The drive with the mind's holds (./holds.js) applied last, over the line, the tactic's aim and the
// follower's approach to a fork. Without a hold it leaves the policy's steer as it is.
function holding(ride, { skill }, mind) {
  // The follower's settings in src/rivals/policy.js.
  const follower = { gain: 0.6 + 0.6 * skill, damping: 0.2 + 0.3 * skill, margin: 0.2 + 0.9 * skill }
  // Whether the steer still differs from the policy's because of a hold.
  let held = false
  // The side the rider took round its last trunk, as heldSteer keeps it. A drive races one heat, so this
  // starts empty, also when the heat is raced again from its tape.
  const kept = {}
  return function drive(rider, heat, dt) {
    const before = rider.input.steer
    ride(rider, heat, dt)
    const holds = mind.holds?.(rider, heat)
    if (!holds && !held) return
    const own = rider.input.steer
    const asked = holds ? heldSteer(rider.race, own, holds, follower, kept) : null
    if (asked === null && !held) return
    rider.input.steer = slewed(asked ?? own, before, dt)
    held = asked !== null || rider.input.steer !== own
  }
}

// A startHeat policy that races minded riders and records each one's brain by rider id in
// `brains`: the heat director wraps every drive, which hides drive.brain from brainsOf.
export const mindedField =
  (brains, { graded = false } = {}) =>
  (persona, lines) => {
    const drive = minded(persona, lines, brain(), { graded })
    brains.set(persona.id, drive.brain)
    return drive
  }
