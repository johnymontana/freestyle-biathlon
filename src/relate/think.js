// A mind's decision row (src/relate/mind.js decide) turned into one intent (#59, #201). Plain
// JavaScript and no randomness: the same row always gives the same intent. Null means the mind
// has nothing to add, and the policy v2 rule decides.
import { LANES } from './lattice.js'
import { HOLD, intent } from '../rivals/intent.js'
import { TACTICS } from '../rivals/tactics.js'
import { shove } from '../race.js'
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
  // Hazard beliefs this many stations ahead of the rider steer it.
  stations: 4,
}

// Metres beyond the lattice's tree hazard that a hazard lane keeps from a tree: half a lane.
export const TREE_MARGIN = (LANES[1] - LANES[0]) / 2

// The kinds of belief a rider steers around.
const HAZARDS = new Set(['ice', 'well'])

// The planned lane at each of the next stations, from the rider's plan steps, or null.
function planAhead(decision, station) {
  const plan = new Map(decision.steps.map((s) => [s.st, s.lane]))
  return Array.from({ length: THINK.stations }, (_, k) => plan.get(station + k) ?? null)
}

// Hazard: when a counted hazard lies over the next stations in the lane the rider rides or the
// lane its plan holds there, a lane with none and no tree over those stations, as an offset in
// metres: the hazard lane the rider already holds if it is still clear, so the choice does not
// flip as the rider moves across, else the rider's own, else the nearest to it. Null when
// those lanes are clear, or no lane is. trees: the piste cells a tree stands on, as 'st:lane'.
function avoid(decision, persona, station, lane, trees, held) {
  const weight = 1 - clamp(persona.risk ?? 0.5, 0, 1)
  const bad = new Set()
  for (const b of decision.beliefs)
    if (HAZARDS.has(b.kind) && b.st >= station && b.st < station + THINK.stations)
      if (b.conf * weight >= THINK.hazard) bad.add(b.st + ':' + b.lane)
  if (!bad.size) return null
  const ahead = Array.from({ length: THINK.stations }, (_, k) => station + k)
  const free = (l) => ahead.every((st) => !bad.has(st + ':' + l))
  // The lane, and every lane the rider crosses to reach it, clear of trees over those stations.
  const clear = (l) =>
    free(l) &&
    ahead.every((st) => {
      for (let k = Math.min(l, lane); k <= Math.max(l, lane); k++) if (trees.has(st + ':' + k)) return false
      return true
    })
  const planned = planAhead(decision, station)
  const threatened = !free(lane) || planned.some((l, k) => l !== null && bad.has(station + k + ':' + l))
  if (!threatened) return null
  if (held !== null && clear(held)) return LANES[held]
  if (clear(lane)) return LANES[lane]
  for (let off = 1; off < LANES.length; off++)
    for (const l of [lane - off, lane + off]) if (l >= 0 && l < LANES.length && clear(l)) return LANES[l]
  return null
}

// The piste cells a tree stands on, as 'st:lane': those within the tree's radius, the lattice's
// 1.5 m of a tree hazard (src/relate/lattice.js) and half a lane more, since a rider holds a lane
// only to within half its width. Trees are scenery every rider can see, so a mind knows them
// without a belief.
export function treeCells(lattice) {
  const out = new Set()
  const cells = new Map(lattice.cells.filter((c) => c.line === -1).map((c) => [c.station + ':' + c.lane, c]))
  for (const t of lattice.trees ?? []) {
    if (t.line !== -1) continue
    const reach = t.radius + 1.5 + TREE_MARGIN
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
    if ((n.grudge ?? 0) >= THINK.grudge) {
      if (n.along <= 0 && -n.along < TACTICS.blockGap) it = { tactic: 'block', weight: n.grudge }
      else if (Math.abs(n.along) < shove.along && n.across && (persona.aggression ?? 0) >= 0.5)
        it = { tactic: 'shove', weight: n.grudge }
    }
    if (!it && (n.respect ?? 0) >= THINK.respect && n.along > 0 && n.along < slipstream.far + slipstream.fade)
      it = { tactic: 'draft', weight: n.respect }
    if (!it) continue
    const better =
      !best ||
      it.weight > best.weight ||
      (it.weight === best.weight && Math.abs(n.along) < Math.abs(best.along))
    if (better)
      best = { ...it, target: n.id, along: n.along, reason: it.tactic === 'draft' ? 'respect' : 'grudge' }
  }
  return best
}

// -> an intent from intent() in src/rivals/intent.js, or null. `at` is the turn's snapshot:
// { clock, station, lane, down, balance, held } where lane is the lattice lane the rider rides and
// held the lattice lane of the hazard intent it holds, or null. trees:
// treeCells() of the course, which a hazard lane avoids.
export function intentFrom(decision, persona, at, trees = new Set()) {
  if (!decision) return null
  const expiry = at.clock + HOLD
  if (at.down || at.balance < TACTICS.recover) return intent({ tactic: 'recover', expiry, reason: 'recover' })
  const felt = feel(decision, persona)
  if (felt) return intent({ tactic: felt.tactic, target: felt.target, expiry, reason: felt.reason })
  const lane = avoid(decision, persona, at.station, at.lane, trees, at.held ?? null)
  if (lane !== null) return intent({ tactic: 'settle', lane, expiry, reason: 'hazard' })
  return null
}
