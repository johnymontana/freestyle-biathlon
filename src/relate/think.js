// A mind's decision row (src/relate/mind.js decide) turned into one intent (#59, #201). Plain
// JavaScript and no randomness: the same row always gives the same intent. Null means the mind
// has nothing to add, and the policy v2 rule decides.
import { hypot } from '../portable-math.js'
import { LANES, stationAt } from './lattice.js'
import { laneAt, sightOf } from './senses.js'
import { HOLD, intent } from '../rivals/intent.js'
import { learnedIntent } from '../rivals/learn.js'
import { TACTICS } from '../rivals/tactics.js'
import { shove, wipeout } from '../race.js'
import { slipstream } from '../speed.js'
import { STEP, clamp } from '../terrain.js'

// Start values, tuned with pnpm relate:quality.
export const THINK = {
  // Feelings act on a rider within this many metres along the course.
  reach: 40,
  // A grudge this high makes a rider block or shove; respect this high makes it follow.
  grudge: 0.6,
  respect: 0.7,
  // A hazard belief counts when conf × (1 - risk) reaches this.
  hazard: 0.3,
  // Maximum age on arrival for a route. An emergency diversion also
  // expires after this interval, including the decision lag.
  hold: 0.3,
  // Hazard beliefs this many stations ahead of the rider steer it.
  stations: 4,
}

// Allow half a lane of drift beyond the two-metre safety margin.
export const TREE_MARGIN = (LANES[1] - LANES[0]) / 2

// The kinds of belief a rider steers around.
const HAZARDS = new Set(['ice', 'well'])

// The planned lane at each of the next stations, from the rider's plan steps, or null.
function planAhead(decision, station) {
  const plan = new Map(decision.steps.map((s) => [s.st, s.lane]))
  return Array.from({ length: THINK.stations }, (_, k) => plan.get(station + k) ?? null)
}

// Follow the next step of the rider's shortest path, including a cheaper line
// on clear snow. A coarse step can span two lanes. Take one clear lane at a time.
function steer(decision, persona, { station, lane, lateral, held }, trees) {
  const next = decision.route?.find((step) => step.st > station)
  // A coarse map projects an in-between rider onto a neighbouring lane.
  // Staying on that path means holding the actual origin, not drifting
  // left every time two mapped lanes are equally close.
  const aim = next && next.lane === decision.route[0].lane ? (decision.routeOrigin ?? next.lane) : next?.lane
  // Keep a lane already held while the route still chooses it.
  const follow = next && next.st < station + THINK.stations && (aim !== lane || held === lane)
  const weight = 1 - clamp(persona.risk ?? 0.5, 0, 1)
  const bad = new Set()
  for (const b of decision.beliefs)
    if (HAZARDS.has(b.kind) && b.st >= station && b.st < station + THINK.stations)
      if (b.conf * weight >= THINK.hazard) bad.add(b.st + ':' + b.lane)
  if (!follow && !bad.size) return null
  const ahead = Array.from({ length: THINK.stations }, (_, k) => station + k)
  const free = (l) => ahead.every((st) => !bad.has(st + ':' + l))
  // The lane, and every lane the rider crosses to reach it, clear of trees over those stations.
  const clear = (l) =>
    Math.abs(l - lane) <= 1 &&
    free(l) &&
    ahead.every((st) => {
      for (let k = Math.min(l, lane); k <= Math.max(l, lane); k++) if (trees.has(st + ':' + k)) return false
      return true
    })
  if (follow) {
    const l = lane + Math.sign(aim - lane)
    if (clear(l)) return { lane: LANES[l], reason: 'map' }
  }
  // No usable move. Divert if already on bad snow, or if both the current
  // lane and the baked plan run through danger ahead.
  if (free(lane)) return null
  const planned = planAhead(decision, station)
  const threatened = planned.some((l, k) => l !== null && bad.has(station + k + ':' + l))
  if (!threatened && !bad.has(station + ':' + lane)) return null
  if (held != null && clear(held)) return { lane: LANES[held], reason: 'hazard' }
  // Start with the smaller lateral correction. Ties go left.
  const side = lateral > LANES[lane] ? 1 : -1
  for (const l of [lane + side, lane - side])
    if (l >= 0 && l < LANES.length && clear(l)) return { lane: LANES[l], reason: 'hazard' }
  return null
}

// Index each trunk by its own position. A rider must see it before its
// radius and the clearance needed for a crossing can veto a lane. The
// safety margin can reach inside the view while the tree is still hidden.
export function treeSight(lattice) {
  const byStation = []
  const cells = new Map(lattice.cells.filter((c) => c.line === -1).map((c) => [c.station + ':' + c.lane, c]))
  for (const t of lattice.trees ?? []) {
    if (t.line !== -1) continue
    const station = stationAt(t.d)
    const keys = []
    ;(byStation[station] ??= []).push({ lane: laneAt(t.x), keys })
    const reach = t.radius + 2 + TREE_MARGIN
    const lo = Math.floor((t.d - reach) / STEP)
    const hi = Math.ceil((t.d + reach) / STEP)
    for (let st = lo; st <= hi; st++)
      for (let l = 0; l < LANES.length; l++) {
        const c = cells.get(st + ':' + l)
        if (c && hypot(t.d - c.d, t.x - c.x) < reach) keys.push(st + ':' + l)
      }
  }
  return ({ station, lane }, persona) => {
    const { span, width } = sightOf(persona)
    const visible = new Set()
    for (let st = station; st < station + span; st++)
      for (const tree of byStation[st] ?? [])
        if (Math.abs(tree.lane - lane) <= width) for (const key of tree.keys) visible.add(key)
    return visible
  }
}

// Only take on one nearby rider at a time. Over the full hold the gap
// should change by no more than one shove's reach. A block tracks the
// other rider's line and a draft rides off their hip, so allow room on
// both sides of our lane for as long as we could be following them.
function feel(decision, persona, at, trees) {
  if (at.contact === false || at.balance <= TACTICS.shoveBalance) return null
  let rival
  let nearby = 0
  for (const n of decision.near) {
    if (Math.abs(n.along) > THINK.reach) continue
    nearby++
    if (!rival || Math.abs(n.along) < Math.abs(rival.along)) rival = n
  }
  if (!rival || Math.abs(rival.closing ?? 0) * HOLD > shove.along) return null
  const { id: target, along, across, grudge, respect, mate, tow, closing = 0 } = rival
  let tactic
  if (grudge >= THINK.grudge && Math.abs(across) <= shove.across) {
    if (along <= -shove.along && -along < TACTICS.blockGap && closing >= 0) tactic = 'block'
    else if (Math.abs(along) < shove.along && across && persona.aggression >= 0.5) tactic = 'shove'
    // An explicit veto stops the rule attacking the same teammate.
    if (tactic && mate) tactic = 'settle'
  }
  if (
    !tactic &&
    respect >= THINK.respect &&
    tow !== false &&
    along >= TACTICS.slingshotGap &&
    along < slipstream.far + slipstream.fade
  )
    tactic = 'draft'
  if (!tactic) return null
  // In traffic we can still stand down for the closest teammate.
  if (nearby > 1 && tactic !== 'settle') return null
  if (decision.beliefs.some((b) => Math.abs(b.lane - at.lane) <= 1 && HAZARDS.has(b.kind))) return null
  for (let st = at.station; st < at.station + THINK.stations; st++)
    for (let lane = at.lane - 1; lane <= at.lane + 1; lane++) if (trees.has(st + ':' + lane)) return null
  return { tactic, target, reason: mate || tactic === 'draft' ? 'respect' : 'grudge' }
}

// -> an intent from intent() in src/rivals/intent.js, or null. `at` is the turn's snapshot:
// { clock, station, lane, lateral, down, fallenFor, balance, held } where lane is the lattice lane the rider rides and
// held the lattice lane of the previous intent, or null. trees:
// the current view of the piste, which a lane change avoids. hazards, feelings and recover, each on
// unless false, are the comparison's switches (openMinds). A turn whose intent comes from another
// source, or that has none, gives the same with a switch off. In place of a hazard lane or a feeling
// the next source in order decides, as when routes or payoffs are off, and in place of a recover
// the rule does.
export function intentFrom(
  decision,
  persona,
  at,
  trees = new Set(),
  { hazards = true, feelings = true, recover = true } = {},
) {
  if (!decision) return null
  const expiry = at.clock + HOLD
  // The rule already recovers an unsteady rider. Intervene between its decisions
  // for poor snow on our lane or if we are still down when a reset is possible.
  if (at.down || at.balance < TACTICS.recover) {
    if (
      (!at.down || at.fallenFor < wipeout.reset) &&
      !decision.beliefs.some((b) => b.lane === at.lane && HAZARDS.has(b.kind))
    )
      return null
    return recover ? intent({ tactic: 'recover', expiry, reason: 'recover' }) : null
  }
  if (decision.piste) return intent({ tactic: 'conserve', reason: 'piste', expiry })
  const felt = feel(decision, persona, at, trees)
  // A learned veto still takes priority over a new challenge.
  if (felt && felt.tactic !== 'settle') {
    const learned = learnedIntent(decision.learn, persona, at.roll, at.clock)
    if (learned) return learned
  }
  if (felt && feelings) return intent({ ...felt, expiry })
  const diversion = steer(decision, persona, at, trees)
  if (!diversion) return learnedIntent(decision.learn, persona, at.roll, at.clock)
  const { lane, reason } = diversion
  // Stay in a tow. Otherwise leave two metres along the crossing, including
  // the target. On certain ice or a well underfoot, a rider falling behind
  // outside shove range can no longer cut across the diversion.
  const urgent = decision.beliefs.some(
    (b) => b.st === at.station && b.lane === at.lane && b.conf === 1 && HAZARDS.has(b.kind),
  )
  const delta = lane - (at.lateral ?? LANES[at.lane])
  if (
    decision.near.some(
      (n) =>
        n.tow ||
        (Math.abs(n.along) < (urgent && n.along < 0 && n.closing < 0 ? shove.along : STEP) &&
          n.across >= Math.min(0, delta) - 2 &&
          n.across <= Math.max(0, delta) + 2),
    )
  ) {
    // The crossing is blocked. On clear snow the rider may still have
    // learned how to pass this rival in the current contest.
    if (reason === 'map' && !decision.beliefs.some((b) => b.lane === at.lane && HAZARDS.has(b.kind)))
      return learnedIntent(decision.learn, persona, at.roll, at.clock)
    return null
  }
  if (reason === 'hazard' && !hazards) return learnedIntent(decision.learn, persona, at.roll, at.clock)
  return intent({ tactic: 'settle', lane, expiry: at.clock + THINK.hold, reason })
}
