import { REASONS } from '../../src/rivals/intent.js'
import { laneAt } from '../../src/relate/senses.js'

// Observe only the headless brains. Count each logged turn at most once, even if a
// held intent supplies the same input over many ticks. Between policy decisions
// the alternative is the last rule choice, with no new mistake roll.
export function watchMoves(brains) {
  const tactics = new Set()
  const lanes = new Set()
  for (const brain of brains.values()) {
    const { due, inputs, lane } = brain
    let entry, rule
    brain.due = function (rider, heat) {
      const changed = due.call(this, rider, heat)
      if (changed) entry = heat.intents.at(-1)
      return changed
    }
    brain.inputs = function (rider, view, heat, choice) {
      if (choice) rule = choice
      const own = inputs.call(this, rider, view, heat, choice)
      if (entry && own && rule && own.name !== rule) tactics.add(entry)
      return own
    }
    brain.lane = function (rider, heat) {
      const offset = lane.call(this, rider, heat)
      if (entry && offset !== null && laneAt(offset) !== laneAt(rider.race.lateral)) lanes.add(entry)
      return offset
    }
  }
  return (heat, stats) => {
    const reasons = Object.fromEntries(REASONS.map((r) => [r, 0]))
    for (const it of heat.intents) reasons[it.reason]++
    const changed = Object.groupBy(tactics, (entry) => entry.reason)
    const moves = new Set([...tactics, ...lanes])
    const recalled = heat.intents.filter((it) => it.reason === 'recall' && moves.has(it))
    const { turns, late, skipped, errors } = stats
    return {
      turns,
      late,
      skipped,
      errors,
      intents: heat.intents.length,
      reasons,
      tacticChanges: tactics.size,
      laneChanges: lanes.size,
      // Attribute only moves the executor made. A masked route or a learned
      // tactic that agrees with the rule belongs in the reason counts alone.
      mapLaneChanges: [...lanes].filter((entry) => entry.reason === 'map').length,
      pisteTacticChanges: changed.piste?.length ?? 0,
      payoffTacticChanges: changed.payoff?.length ?? 0,
      grudgeTacticChanges: changed.grudge?.length ?? 0,
      respectTacticChanges: changed.respect?.length ?? 0,
      recallChanges: recalled.length,
      recallExample: recalled[0] ?? null,
      shadowLaneChanges: [...lanes].filter((entry) => entry.reason === 'shadow').length,
      moves: moves.size,
    }
  }
}

// Pooled counts and fractions of all turns started (including silent turns).
export function moveSummary(heats) {
  const sum = (read) => (heats ? heats.reduce((s, h) => s + read(h), 0) : null)
  const turns = sum((h) => h.turns)
  const rate = (n, d) => (d ? Math.round((n / d) * 1e6) / 1e6 : null)
  const out = {
    turns,
    turnsPerHeat: rate(turns, heats?.length),
    intentsPerHeat: rate(
      sum((h) => h.intents),
      heats?.length,
    ),
  }
  for (const reason of REASONS) {
    const key = 'intent.' + reason
    out[key] = sum((h) => h.reasons[reason])
    out[key + 'Share'] = rate(out[key], turns)
  }
  for (const key of [
    'tacticChanges',
    'laneChanges',
    'mapLaneChanges',
    'recallChanges',
    'shadowLaneChanges',
    'payoffTacticChanges',
    'pisteTacticChanges',
    'grudgeTacticChanges',
    'respectTacticChanges',
    'moves',
    'late',
    'skipped',
    'errors',
  ]) {
    out[key] = sum((h) => h[key])
    if (!['skipped', 'errors'].includes(key)) out[key + 'Share'] = rate(out[key], turns)
  }
  return out
}
