// A mind's decision row (src/relate/mind.js decide) turned into one intent (#59, #201). Plain
// JavaScript and no randomness: the same row always gives the same intent. Null means the mind
// has nothing to add, and the policy v2 rule decides.
import { LANES } from './lattice.js'
import { decisionPath, recordCrashReason } from './reasons.js'
import { surprise } from './statements/reasons.js'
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
  // Includes the decision lag. Recheck the lane within a station at race speed.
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

// Divert if already on bad snow, or if both the current lane and the private plan
// run through danger ahead. Keep a safe diversion while it is reachable,
// and never jump more than one lane. Trees are piste cells keyed by station and lane.
function avoid(decision, persona, { station, lane, lateral, held }, trees, evidence) {
  const weight = 1 - clamp(persona.risk ?? 0.5, 0, 1)
  const bad = new Set()
  for (const b of decision.beliefs)
    if (HAZARDS.has(b.kind) && b.st >= station && b.st < station + THINK.stations)
      if (b.conf * weight >= THINK.hazard) {
        bad.add(b.st + ':' + b.lane)
        // A single, deterministic witness on the actual line, even when
        // several cells threaten the plan and COLLECT order changes.
        if (evidence && b.lane === lane) {
          const prior = evidence.belief
          if (!prior || b.st < prior.st || (b.st === prior.st && b.kind < prior.kind)) evidence.belief = b
        }
      }
  if (!bad.size) return null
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
  if (free(lane)) return null
  const planned = planAhead(decision, station)
  const threatened = planned.some((l, k) => l !== null && bad.has(station + k + ':' + l))
  if (!threatened && !bad.has(station + ':' + lane)) return null
  // Rejoin the rider's own shortest path if it skirts this patch. Coarse
  // steps may span two lanes, so approach them one clear lane at a time.
  const next = decision.route?.find((step) => step.st > station)
  if (next && next.st < station + THINK.stations && next.lane !== lane) {
    const l = lane + Math.sign(next.lane - lane)
    if (clear(l)) return { lane: LANES[l], reason: 'map' }
  }
  if (held != null && clear(held)) return { lane: LANES[held], reason: 'hazard' }
  // Start with the smaller lateral correction. Ties go left.
  const side = lateral > LANES[lane] ? 1 : -1
  for (const l of [lane + side, lane - side])
    if (l >= 0 && l < LANES.length && clear(l)) return { lane: LANES[l], reason: 'hazard' }
  return null
}

// The piste cells a tree stands on, as 'st:lane': those within the tree's radius,
// two metres of clearance (as for a rider) and half a lane more, since a rider holds a lane
// only to within half its width. Trees are scenery every rider can see, so a mind knows them
// without a belief.
export function treeCells(lattice) {
  const out = new Set()
  const cells = new Map(lattice.cells.filter((c) => c.line === -1).map((c) => [c.station + ':' + c.lane, c]))
  for (const t of lattice.trees ?? []) {
    if (t.line !== -1) continue
    const reach = t.radius + 2 + TREE_MARGIN
    const lo = Math.floor((t.d - reach) / STEP)
    const hi = Math.ceil((t.d + reach) / STEP)
    for (let st = lo; st <= hi; st++)
      for (let l = 0; l < LANES.length; l++) {
        const c = cells.get(st + ':' + l)
        if (c && Math.hypot(t.d - c.d, t.x - c.x) < reach) out.add(st + ':' + l)
      }
  }
  return out
}

// Feelings: the strongest feeling about a rider in reach that calls for a tactic, or null. A
// grudge blocks a rider close behind or shoves one in reach; respect follows one ahead in tow
// range. Ties go to the nearer rider, then the lower id.
function feel(decision, persona) {
  let best = null
  for (const n of decision.near) {
    if (Math.abs(n.along) > THINK.reach) continue
    let it = null
    if ((n.grudge ?? 0) >= THINK.grudge && Math.abs(n.across) <= shove.across) {
      if (n.along <= -shove.along && -n.along < TACTICS.blockGap && (n.closing ?? 0) >= 0)
        it = { tactic: 'block', weight: n.grudge }
      else if (Math.abs(n.along) < shove.along && n.across && (persona.aggression ?? 0) >= 0.5)
        it = { tactic: 'shove', weight: n.grudge }
      // Explicitly stand down for a teammate. Returning no intent would
      // allow the ordinary rule to make the very same hostile move.
      if (it && n.mate) it.tactic = 'settle'
    }
    // Only take an existing wake, with room ahead for the fixed decision lag.
    // Don't cross the field or follow a rider into a last-second slingshot.
    if (
      !it &&
      (n.respect ?? 0) >= THINK.respect &&
      n.tow !== false &&
      n.along >= TACTICS.slingshotGap &&
      n.along < slipstream.far + slipstream.fade
    )
      it = { tactic: 'draft', weight: n.respect }
    if (!it) continue
    const better =
      !best ||
      it.weight > best.weight ||
      (it.weight === best.weight && Math.abs(n.along) < Math.abs(best.along))
    if (better)
      best = {
        ...it,
        target: n.id,
        along: n.along,
        reason: n.mate || it.tactic === 'draft' ? 'respect' : 'grudge',
      }
  }
  return best
}

function blocked(decision, at, lane, urgent = false) {
  const delta = lane - (at.lateral ?? LANES[at.lane])
  return decision.near.some(
    (n) =>
      n.tow ||
      (Math.abs(n.along) < (urgent && n.along < 0 && n.closing < 0 ? shove.along : STEP) &&
        n.across >= Math.min(0, delta) - 2 &&
        n.across <= Math.max(0, delta) + 2),
  )
}

// Private examples and a known player's habits are last in the decision.
// Defend one lane at a time. Leave every crossing to the rule if it would
// cut a tow, pass close to another rider, or approach a tree or known hazard.
function experience(decision, at, trees) {
  const { recall, defend } = decision
  if (!defend && !(recall?.n >= 5 && recall.expected > 0)) return null
  const action = defend ? null : recall.action
  const expiry = at.clock + THINK.hold
  const reason = defend ? 'shadow' : 'recall'
  let step = 0
  let tactic = 'settle'
  if (defend) {
    if (LANES[at.lane] * defend > 0) return null
    step = defend
  } else if (action === 'carveL' || action === 'carveR') step = action === 'carveL' ? -1 : 1
  else if (action === 'jump') {
    if (recall.feature !== 'jump' || !Number.isFinite(recall.jumpX)) return null
    // Approach the ramp on its line. Policy v2 handles the takeoff and air.
    const gap = recall.jumpX - LANES[at.lane]
    if (Math.abs(gap) > TREE_MARGIN) step = Math.sign(gap)
  } else if (action === 'fork') {
    if (recall.feature !== 'fork') return null
    tactic = 'send'
  } else if (action === 'brake') tactic = 'conserve'
  else if (action !== 'tuck') return null

  const target = at.lane + step
  const lane = LANES[target]
  if (lane == null) return null
  if (
    decision.beliefs.some(
      (b) =>
        HAZARDS.has(b.kind) &&
        b.conf > 0.2 &&
        b.st >= at.station &&
        b.st < at.station + THINK.stations &&
        (b.lane === target || b.lane === at.lane),
    )
  )
    return null
  if (step) {
    for (let st = at.station; st < at.station + THINK.stations; st++)
      if (trees.has(st + ':' + target) || trees.has(st + ':' + at.lane)) return null
    if (blocked(decision, at, lane)) return null
  }
  return intent({ tactic, lane: step ? lane : null, expiry, reason, action })
}

// -> an intent from intent() in src/rivals/intent.js, or null. `at` is the turn's snapshot:
// { clock, station, lane, lateral, down, fallenFor, balance, held } where lane is the lattice lane the rider rides and
// held the lattice lane of the hazard intent it holds, or null. trees:
// treeCells() of the course, which a hazard lane avoids.
export function intentFrom(decision, persona, at, trees = new Set(), mind) {
  const evidence = mind ? {} : null
  const it = choose(decision, persona, at, trees, evidence)
  if (!it || !evidence) return it
  const because = decisionPath(it, decision, evidence.belief)
  return because ? intent({ ...it, because }) : it
}

function choose(decision, persona, at, trees, evidence) {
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
    return intent({ tactic: 'recover', expiry, reason: 'recover' })
  }
  if (decision.piste) return intent({ tactic: 'conserve', reason: 'piste', expiry })
  // Keep avoidance and a learned veto on a failed shove ahead of a feud.
  const felt =
    at.contact !== false &&
    !decision.beliefs.some((b) => b.lane === at.lane && HAZARDS.has(b.kind)) &&
    feel(decision, persona)
  if (felt?.tactic === 'shove' && decision.learn?.target === felt.target) {
    const learned = learnedIntent(decision.learn, persona, at.roll, at.clock)
    if (learned) return learned
  }
  if (felt) return intent({ tactic: felt.tactic, target: felt.target, expiry, reason: felt.reason })
  const diversion = avoid(decision, persona, at, trees, evidence)
  if (!diversion)
    return learnedIntent(decision.learn, persona, at.roll, at.clock) ?? experience(decision, at, trees)
  const { lane, reason } = diversion
  // Stay in a tow. Otherwise leave two metres along the crossing, including
  // the target. On certain ice or a well underfoot, a rider falling behind
  // outside shove range can no longer cut across the diversion.
  const urgent = decision.beliefs.some(
    (b) => b.st === at.station && b.lane === at.lane && b.conf === 1 && HAZARDS.has(b.kind),
  )
  if (blocked(decision, at, lane, urgent)) return null
  return intent({ tactic: 'settle', lane, expiry: at.clock + THINK.hold, reason })
}

// Only a new, witnessed crash is a surprise. The write precedes this read.
export async function recordSurprise(engine, mind, heat, rider, hit) {
  if (!mind || mind.closed || mind.history === false) return null
  const params = { key: hit.kind + '@' + hit.spot, event: hit.event, t: hit.t, rider: rider.id }
  const [row] = (await engine.call(mind.handle, surprise, params)) ?? []
  return recordCrashReason(heat, rider, hit, row)
}
