// Learn what a tactic earns for one rider, context and opponent (#203). Taking
// an intent just snapshots its outcome. The next turn writes it to the graph.
import { shove } from '../race.js'
import { isGroomed } from '../speed.js'
import { intent, passes } from './intent.js'
import { pick, TACTICS, viewOf } from './tactics.js'

// A rule decision gives us the actual target and tactic. A held move
// between decisions could refer to an opponent who has since dropped back.
export function track(state, rider, heat, view, choice, applied = false) {
  const trial = state.trial
  if (!trial) return
  const tactic = applied ? trial.it.tactic : choice
  const target = applied ? trial.it.target : heat.riders[view.ahead?.i]?.id
  // A pass can close inside the wake before the crossing. Losing the
  // option to start a new slingshot does not end one still in progress.
  if (trial.pass && trial.pass.tactic === tactic && trial.pass.target === target) return
  const choices = applied ? null : passes(view)
  const passing = applied
    ? trial.it.reason === 'payoff' && tactic !== 'settle'
    : choices.length > 1 && choices.includes(tactic)
  if (!passing && (trial.applied || (!applied && !trial.pass))) return
  // Start at the actual draw. A pass may begin several ticks after a
  // lane request, or take over from another move in the same mind turn.
  if (heat.clock > trial.t) {
    const report = record(state, rider, heat, null)
    if (report) state.reports.push(report)
    state.trial.it = trial.it
  }
  state.trial.pass = passing ? { tactic, target } : null
  state.trial.applied = applied && !passing
}

// Keep adjacent places and gaps in the same bucket during a close contest.
function context(race, place, gap) {
  return [
    race.phase,
    place <= 3 ? 'front' : 'pack',
    gap < 1 ? 'close' : 'open',
    isGroomed(race.course) ? 'groomed' : 'wild',
  ].join('/')
}

// A close race can be a choice of how to pass even when neither rider would
// shove. Match the rule's target and never propose a new contact.
export function contest(rider, heat, { near, situation }) {
  const r = rider.race
  if (r.down || r.air || r.balance <= TACTICS.shoveBalance) return null
  let rival, rule, choices
  if (heat.ruleset.slipstream && near.some((n) => n.tow && n.along < TACTICS.slingshotGap)) {
    const view = viewOf(rider, heat)
    rule = pick(view, rider.persona)
    choices = passes(view)
    if (choices.length > 1 && choices.includes(rule))
      rival = near.find((n) => n.id === heat.riders[view.ahead.i].id)
  }
  if (!rival && heat.ruleset.shoves && r.canShove && r.shoveWait <= 0.5 && rider.persona.aggression >= 0.5) {
    // Look one turn ahead of contact, even just before the cooldown ends.
    rival = near.find((n) => Math.abs(n.along) < 2 * shove.along && Math.abs(n.across) <= 2 * shove.across)
    rule = 'shove'
    choices = ['shove', 'settle']
  }
  if (!rival) return null
  return {
    target: rival.id,
    rule,
    choices,
    context: context(r, situation.place, Math.abs(rival.along) / Math.max(r.speed, 8)),
    d: r.d,
    x: r.lateral,
  }
}

// Compare every feasible tactic, including moves with no samples yet. Less
// tried moves earn an exploration bonus capped at 0.4 times the rider's risk.
// Offset the same private roll for each option so a ranking costs one draw.
export function learnedIntent(learned, persona, roll, clock) {
  if (!learned) return null
  const { rows, rule = 'shove', choices = ['shove', 'settle'] } = learned
  const samples = rows.filter((r) => choices.includes(r.tactic))
  // A held passing move now yields a single outcome. Count one full
  // observation of a feasible tactic, accounting for cross-heat decay.
  // A contact veto still needs independent corroboration.
  const n = samples.reduce((sum, r) => sum + r.n, 0)
  if (n < (rule === 'shove' ? 1.5 : 1)) return null
  const usual = samples.find((r) => r.tactic === rule)
  // Two small losses in one tussle need independent corroboration.
  if (
    rule === 'shove' &&
    (!usual || (!usual.past && (usual.n < 2 || (usual.n < 3 && usual.expected > -0.5))))
  )
    return null
  let best = -Infinity
  let tactic
  for (const [i, name] of choices.entries()) {
    const { n = 0, expected = 0, scars = 0 } = samples.find((r) => r.tactic === name) ?? {}
    const prior = name === rule ? 0.1 / (n + 1) : 0
    const noise = ((roll + i / choices.length) % 1) - 0.5
    const score = expected + prior + 0.2 * persona.risk * (1 / Math.sqrt(n + 0.25) + noise) - 0.5 * scars
    if (score > best || (score === best && name === rule)) {
      tactic = name
      best = score
    }
  }
  if (tactic === rule) return null
  return intent({
    tactic,
    reason: 'payoff',
    target: learned.target,
    expiry: clock + 0.5,
    watchCounter: rule === 'shove' && !usual.past,
  })
}

// The intent for a choice the graph made (choose in src/relate/learn.js). The rule needs none.
export function chosenIntent(chosen, clock) {
  if (!chosen || chosen.tactic === chosen.rule) return null
  return intent({
    tactic: chosen.tactic,
    reason: 'payoff',
    target: chosen.target,
    expiry: clock + 0.5,
    watchCounter: chosen.rule === 'shove' && !chosen.past,
  })
}

export function record(state, rider, heat, it, { keepPass = false } = {}) {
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
    const lane = last.it?.lane != null
    // Taking a new intent does not change held inputs. A pass can still
    // win the place after the next mind turn. track settles it at the draw
    // that replaces it, even if the next tactic is not a pass.
    if (
      keepPass &&
      last.pass &&
      !hit &&
      !scars.length &&
      r.phase === 'ski' &&
      heat.riders.some(
        ({ id, race }) =>
          id === last.pass.target &&
          race.phase === 'ski' &&
          !race.down &&
          race.line === r.line &&
          race.d > r.d,
      )
    ) {
      last.it = it
      return null
    }
    // Reissuing the same lane while still steering there only extends the
    // move. A crash, contact or a new passing move settles it immediately.
    if (
      lane &&
      last.steered &&
      !last.pass &&
      !hit &&
      !scars.length &&
      it?.lane === last.it.lane &&
      it.reason === reason &&
      heat.clock < last.it.expiry
    ) {
      last.it = it
      return null
    }
    // A lane request leaves the actual passing tactic to the rule. Charge
    // that pass to its opponent even while the rider follows a private route.
    const applied = last.applied ? last.it : (last.pass ?? (last.steered || last.veto ? last.it : null))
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
