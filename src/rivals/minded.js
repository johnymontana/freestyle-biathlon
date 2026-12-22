import { formed, rival } from './policy.js'

// The game loads this module in place of ./policy.js under ?relate=1, so it serves both.
export { rival, v2, v3 } from './policy.js'

// The minded rider policy (#59, #201): policy v2 whose tactic a rider's mind may name. The mind
// lives in a relate of its own (src/relate/mind.js) and reaches the policy through a brain: until
// src/relate/minds.js binds one to the heat, and whenever the mind has nothing live to say, the
// rider races exactly as policy v2, draw for draw.

// A brain unbound to any mind: due() says no, and inputs() and lane() have none.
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
  }
}

// policy(persona, lines) as startHeat takes it. drive.brain is the brain minds.js binds. graded
// shoots the graded range as policy v3 does (#323).
export function minded(persona, lines, mind = brain(), { graded = false } = {}) {
  const drive = rival(formed(persona), lines, { tactical: true, mind, graded })
  drive.brain = mind
  return drive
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
