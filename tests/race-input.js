import { BEAT, TARGETS, impact, sight, targetAt } from '../src/marksmanship.js'

export function shootNextTarget(race) {
  if (race.phase === 'range' && !race.cooldown) race.shoot(race.targets.indexOf(false))
}

// Whether a patient player holds the breath now (#310): until just before the grade's window
// closes, then breathing again until the strain has gone.
export function breathOf(race) {
  const s = race.shooting
  if (!s) return false
  return s.held ? s.heldFor < s.grade.breath - 0.1 : s.strain === 0
}

// The graded range's aim input (#308, ADR 0050) for Race.update: aim at the next standing target's
// centre, held off against the wind (#314) and the sight's clicks (#315), and fire once a shot is allowed and the sight sits well inside the stage's disc, as a
// patient player waits for it (#310, #313). breath says whether to hold the breath (breathOf):
// pass the breath key with it. null away from a range.
export function aimNextTarget(race) {
  if (race.phase !== 'range' || !race.shooting) return null
  const s = race.shooting
  const i = race.targets.indexOf(false)
  // Between heartbeats, with no kick now and none landing on the next step.
  const calm = s.since >= BEAT && s.pulse + s.bpm / 60 / 90 < 1
  const on = calm && targetAt(impact(s), race.setup.radius * 0.6) === i
  // How far a shot lands from the sight: the wind's drift and the clicks.
  const p = impact(s),
    at = sight(s)
  const to = { x: TARGETS[i].x - (p.x - at.x), y: TARGETS[i].y - (p.y - at.y) }
  return { to, fire: race.canFire && on, breath: breathOf(race) }
}
