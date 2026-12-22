// Learn what a tactic earns for one rider, context and opponent (#203). Taking
// an intent just snapshots its outcome. The next turn writes it to the graph.
import { shove } from '../race.js'
import { isGroomed } from '../speed.js'
import { intent } from './intent.js'
import { TACTICS } from './tactics.js'

// Keep adjacent places and gaps in the same bucket during a close contest.
function context(race, place, gap) {
  return [
    race.phase,
    place <= 3 ? 'front' : 'pack',
    gap < 1 ? 'close' : 'open',
    isGroomed(race.course) ? 'groomed' : 'wild',
  ].join('/')
}

// Look one turn ahead of contact. The executor checks the exact reach again
// when this target's intent arrives. No new reading while the shove cools.
export function contest(rider, heat, { near, situation }) {
  const r = rider.race
  if (
    !heat.ruleset.shoves ||
    !r.canShove ||
    r.shoveWait > 0.5 ||
    r.balance <= TACTICS.shoveBalance ||
    rider.persona.aggression < 0.5
  )
    return null
  const rival = near.find(
    (n) => Math.abs(n.along) < 2 * shove.along && Math.abs(n.across) <= 2 * shove.across,
  )
  if (!rival) return null
  return {
    target: rival.id,
    context: context(r, situation.place, Math.abs(rival.along) / Math.max(r.speed, 8)),
    d: r.d,
    x: r.lateral,
  }
}

// Start with a small prior in favour of the rider's normal choice. Risk
// encourages less tried tactics. The noise comes from the private mind seed.
// Leave a winning shove to the rule, so a mind never creates a new collision.
export function learnedIntent(learned, persona, roll, clock) {
  // Don't change tactics on one unlucky contact. Two attempts still
  // count as repeated evidence after the between-heat discount.
  const shove = learned?.rows.find((r) => r.tactic === 'shove')
  if (!shove || shove.n < 1.5) return null
  // Two small losses in the same contest can stem from a single tussle.
  // Wait for a third attempt or half a place lost on average. A previous
  // heat gives us independent evidence against this opponent.
  if (!shove.past && shove.n < 3 && shove.expected > -0.5) return null
  const score = (name, prior) => {
    const { n = 0, expected = 0, scars = 0 } = learned.rows.find((r) => r.tactic === name) ?? {}
    return (prior + n * expected) / (n + 1) + (0.2 * persona.risk) / Math.sqrt(n + 1) - 0.5 * scars
  }
  if (score('shove', 0.4) + (roll - 0.5) * persona.risk * 0.2 >= score('settle', 0)) return null
  return intent({
    tactic: 'settle',
    reason: 'payoff',
    target: learned.target,
    expiry: clock + 0.5,
    watchCounter: !shove.past,
  })
}

export function record(state, rider, heat, it) {
  const r = rider.race
  let place = 1
  let gap = Infinity
  for (const other of heat.riders) {
    if (other === rider) continue
    const lead = other.race.d - r.d
    if (lead > 0) place++
    gap = Math.min(gap, Math.abs(lead))
  }
  let outcome = null
  const last = state.trial
  if (last) {
    const scars = []
    let hit
    let fell = false
    for (let i = last.seq; i < heat.events.length; i++) {
      const e = heat.events[i]
      if (e.kind === 'shove' && e.rider === rider.id) hit = e
      if (e.kind === 'fall' && e.rider === rider.id) fell = true
      else if (e.kind !== 'shove' || e.victim !== rider.id) continue
      scars.push({ d: e.d, x: e.ax })
    }
    // A shove event identifies the actual victim, even when v2 decided it.
    // Never credit an unexecuted shove to its intended target.
    // A move can lose its target or yield to a racing tactic during the lag.
    const reason = last.it?.reason
    const conditional = reason === 'payoff' || reason === 'respect' || reason === 'grudge'
    const applied = conditional && !last.applied ? null : last.it
    if (hit || scars.length || (applied && applied.tactic !== 'shove')) {
      const tactic = hit ? 'shove' : (applied?.tactic ?? rider.tactic ?? 'settle')
      const target = hit?.victim ?? applied?.target ?? null
      const places = last.place - place
      const seconds = (r.d - last.d) / last.speed - (heat.clock - last.t)
      const spent = Math.max(0, last.boost - r.boost)
      const gain = places + seconds - spent / 100 - (fell ? 2 : 0)
      // A shove that neither puts the rival down nor wins a place cost speed
      // and a cooldown. Settling and taking the tow remains an alternative.
      const cost = hit && !hit.fell && places <= 0 ? 0.3 : 0
      outcome = {
        key: [last.context, tactic, target].join('|'),
        context: last.context,
        target,
        tactic,
        places,
        seconds,
        spent,
        fell,
        scars,
        gain: gain - cost,
      }
    }
  }
  const speed = Math.max(8, r.speed)
  state.trial = {
    it,
    seq: heat.events.length,
    d: r.d,
    t: heat.clock,
    speed,
    boost: r.boost,
    place,
    context: context(r, place, gap / speed),
  }
  return outcome
}
