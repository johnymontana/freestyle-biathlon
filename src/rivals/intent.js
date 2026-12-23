import { TACTICS, tactics } from './tactics.js'
import { shove } from '../race.js'
import { slipstream } from '../speed.js'
import { hold } from './holds.js'

// The intent contract (#201, ADR 0051): what a rider means to do, named in the shared tactic
// vocabulary of policy v2 (#152). A mind picks an intent; the executor below turns it into the
// inputs of src/rivals/tactics.js, or into nothing, when the policy v2 rule decides instead.
// Nothing here draws randomness or reads Relate.

// The nine tactics an intent can name, frozen. tests/intent.test.js holds this list to the keys of
// `tactics` and, once #207 lands, the mind ontology. A mind is seeded with these and the range tactics.
export const TACTIC_NAMES = Object.freeze([
  'settle',
  'draft',
  'slingshot',
  'undercut',
  'block',
  'shove',
  'send',
  'conserve',
  'recover',
])

// Why a rider holds an intent. 'rule' is the policy v2 rule, the fallback whenever a mind has
// no live intent; the others name what in the mind chose it. 'held' is an intent that names no tactic
// and only carries holds (./holds.js). Tapes from before it have 'map' there and replay the same.
export const REASONS = Object.freeze([
  'rule',
  'recover',
  'hazard',
  'grudge',
  'respect',
  'map',
  'payoff',
  'piste',
  'held',
])

// Seconds a mind's intent holds when the mind gives no expiry: about two of its turns at the
// slowest graphics profile's rate.
export const HOLD = 1

// tactic: one of TACTIC_NAMES. target: a rider id or null. lane: an offset across the piste in
// metres, or null to follow the line. expiry: the heat clock at which the intent lapses.
// reason: one of REASONS. holds: decisions that outlast the intent, each until the rider is past its
// place (./holds.js).
export function intent({
  tactic,
  target = null,
  lane = null,
  expiry,
  reason,
  watchCounter = false,
  holds = null,
}) {
  if (!TACTIC_NAMES.includes(tactic)) throw new Error(`unknown tactic ${tactic}`)
  if (!REASONS.includes(reason)) throw new Error(`unknown intent reason ${reason}`)
  if (!Number.isFinite(expiry)) throw new Error('an intent needs a finite expiry')
  if (lane !== null && !Number.isFinite(lane)) throw new Error('an intent lane is a number or null')
  const it = { tactic, target, lane, expiry, reason }
  // A provisional veto is conditional even when replayed without the mind.
  if (reason === 'payoff' && watchCounter) it.watchCounter = true
  if (holds?.length) it.holds = Object.freeze(holds.map(hold))
  return Object.freeze(it)
}

// Whether an intent only carries holds: it names no tactic, so the policy v2 rule decides as it
// does after a null.
export const onlyHolds = (it) =>
  !!it?.holds && it.tactic === 'settle' && it.target === null && it.lane === null

// Whether an intent still holds at heat clock t.
export const live = (it, t) => it != null && t < it.expiry

// The view entry for rider id `target` among those the view holds, or null.
const seenAs = (view, heat, target) => {
  if (target === null) return null
  const i = heat.riders.findIndex((r) => r.id === target)
  if (i < 0) return null
  return [view.ahead, view.behind].find((s) => s?.i === i) ?? null
}

// Whether each tactic can run on this view with this target in place of the one pick() would
// choose. A tactic aimed at a rider needs that rider where the tactic reaches it.
const feasible = {
  settle: () => true,
  send: () => true,
  conserve: () => true,
  recover: (v) => v.down || (v.balance ?? 0) < TACTICS.recover,
  undercut: (v) => v.inside !== 0,
  draft: (v) => !!v.ahead && !v.ahead.down && v.ahead.gap < slipstream.far + slipstream.fade,
  slingshot: (v) =>
    !!v.ahead &&
    !v.ahead.down &&
    v.ahead.gap < TACTICS.slingshotGap &&
    v.tow >= TACTICS.slingshotTow &&
    v.boost >= TACTICS.slingshotBoost,
  block: (v) => !!v.behind && v.behind.gap < TACTICS.blockGap,
  shove: (v) => v.canShove && v.beside.length > 0,
}

// Learn passing moves in a stable wake. Use the same test after the decision
// lag so a target that pulled away, fell or came alongside cancels the move.
export function passes(view) {
  const { ahead } = view
  if (
    !view.tows ||
    view.air ||
    view.down ||
    view.balance <= TACTICS.shoveBalance ||
    !ahead ||
    ahead.air ||
    ahead.down ||
    ahead.gap < slipstream.near ||
    ahead.gap >= TACTICS.slingshotGap ||
    Math.abs(ahead.across) >= slipstream.across
  )
    return []
  return ['draft', 'slingshot', 'undercut'].filter((name) => feasible[name](view))
}

// The view a tactic aimed at `target` reads: the target as the rider ahead (draft, slingshot),
// behind (block, as the rider held off) or the only one in reach (shove). Null when the target
// is not where the tactic needs it.
function aimed(it, view, heat) {
  if (it.target === null) return view
  if (it.tactic === 'shove') {
    const i = heat.riders.findIndex((r) => r.id === it.target)
    const beside = view.beside.filter((b) => b.i === i)
    return beside.length ? { ...view, beside } : null
  }
  const seen = seenAs(view, heat, it.target)
  if (!seen) return null
  if (it.tactic === 'draft' || it.tactic === 'slingshot') return view.ahead === seen ? view : null
  if (it.tactic === 'block') return view.behind === seen ? { ...view, hold: seen } : null
  return view
}

// The executor: the inputs of `it` on this view, as tactics[name](view) gives them, or null when
// the intent cannot run here and the policy v2 rule should decide. A lane-only settle intent defers
// the tactic to the rule: it only steers, through laneOf. Any other intent with a lane rides that
// offset when its tactic sets no aim of its own.
// choice is the ordinary tactic the policy selected or already holds.
export function execute(it, view, heat, choice) {
  if (!it) return null
  // Down or unsteady, any rider recovers first, as pick() rules.
  if ((view.down || view.balance < TACTICS.recover) && it.tactic !== 'recover') return null
  // The private shortcut trial priced the piste lower (#206). Decline
  // the fork without altering the skier's tuck, brake or boost.
  if (it.reason === 'piste' && it.tactic === 'conserve') return { forks: false }
  if (it.tactic === 'settle') {
    // Both vetoes are target-specific. After the decision lag the rule
    // may choose another opponent, or no longer want to attack at all.
    const crew = it.reason === 'respect'
    if (it.target === null || (!crew && it.reason !== 'payoff')) return null
    let target
    if (crew && choice === 'block') target = view.hold ?? view.behind
    else if (
      (choice === 'shove' || (!crew && choice === undefined)) &&
      feasible.shove(view) &&
      view.balance > TACTICS.shoveBalance
    )
      target = view.beside.find((b) => b.knockable) ?? view.beside[0]
    const rival = target && heat.riders[target.i]
    if (!rival || rival.id !== it.target) return null
    // Holding back leaves the other rider in reach. Until we know them
    // across heats, keep the normal move if they can strike back.
    if (it.watchCounter && rival.race.canShove && rival.race.shoveWait <= 0.5) return null
    return tactics.settle(view)
  }
  const v = aimed(it, view, heat)
  if (!v || !feasible[it.tactic](v)) return null
  if (it.reason === 'payoff') {
    const choices = passes(v)
    if (
      choice === it.tactic ||
      view.beside.length > 0 ||
      !choices.includes(choice) ||
      !choices.includes(it.tactic) ||
      heat.riders[v.ahead.i].id !== it.target
    )
      return null
  }
  // A personal contest can fill an idle moment. After the decision lag
  // preserve a racing move already in progress, including a slingshot.
  if (it.reason === 'grudge' || it.reason === 'respect') {
    if ((choice && choice !== 'settle') || v.air || v.balance <= TACTICS.shoveBalance) return null
    if (it.tactic === 'shove' && view.beside.length !== 1) return null
    if (
      it.tactic === 'block' &&
      (v.behind.air ||
        v.behind.down ||
        v.behind.gap < shove.along ||
        Math.abs(v.behind.across) > shove.across)
    )
      return null
    if (
      it.reason === 'respect' &&
      it.tactic === 'draft' &&
      (v.ahead.air || v.ahead.gap < TACTICS.slingshotGap || Math.abs(v.ahead.across) >= slipstream.across)
    )
      return null
  }
  const inputs = tactics[it.tactic](v)
  return it.lane !== null && !inputs.aim ? { ...inputs, aim: { at: it.lane } } : inputs
}

// The offset a live intent steers to when the rider's tactic sets no aim, or null.
export const laneOf = (it, t) => (live(it, t) ? it.lane : null)
