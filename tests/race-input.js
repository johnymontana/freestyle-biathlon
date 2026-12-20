import { TARGETS } from '../src/marksmanship.js'

export function shootNextTarget(race) {
  if (race.phase === 'range' && !race.cooldown) race.shoot(race.targets.indexOf(false))
}

// The graded range's aim input (#308, ADR 0048) for Race.update: aim at the next standing target's
// centre, and fire once the bolt allows. null away from a range.
export function aimNextTarget(race) {
  if (race.phase !== 'range' || !race.shooting) return null
  return { to: TARGETS[race.targets.indexOf(false)], fire: !race.cooldown }
}
