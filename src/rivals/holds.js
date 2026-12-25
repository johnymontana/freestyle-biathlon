import { clamp } from '../terrain.js'
import { SUBSTEP } from '../race.js'
import { lookahead } from './follow.js'

// Holds: decisions that last until a place on the course and not for a time. A mind's intent may
// carry some (src/rivals/intent.js), src/relate/minds.js keeps each rider's until it is past the
// place, and src/rivals/minded.js applies them to the steer the frozen policy returns. Everything
// here is a plain function of the rider's Race and the hold, so a tape replays it without Relate.
//
//   avoid: { kind, line, d, x, side? }        a trunk at distance d and offset x to pass on a side:
//                                             side 1 or -1, or absent to choose on the way. The way
//                                             round it also keeps clear of the trees beside it
//   band:  { kind, line, from, to, lo, hi }   the offsets to keep to between two distances; null
//                                             leaves an end open
// line is the fork whose snow the offsets are measured on, or -1 on the piste. cause: { kind, rider?,
// t? } says what taught it: 'trunk' with who struck it and when on the heat clock, or 'entry'.
// drop: true names a hold to let go of.
export const HOLDS = Object.freeze({
  // Metres before a trunk at which the rider starts to steer round it, and past it to stop.
  before: 60,
  past: 5,
  // A pass nearer to the trunk than this is steered out to `aim` from it.
  clear: 1.7,
  aim: 2.2,
  // No aim lies further out than this on the piste or in a fork.
  edge: { piste: 9.3, fork: 5 },
})

const CAUSES = ['trunk', 'entry']
const finite = Number.isFinite
const open = (v) => v === null || finite(v)
const need = (ok, what) => {
  if (!ok) throw new Error('a hold needs ' + what)
}

export function hold({ kind, line = -1, d, x, side, from, to, lo = null, hi = null, cause, drop }) {
  need(Number.isInteger(line), 'a line')
  let it
  if (kind === 'avoid') {
    need(finite(d) && finite(x), 'the place of its trunk')
    need(side === undefined || side === 1 || side === -1, 'a side of 1 or -1')
    it = { kind, line, d, x, ...(side && { side }) }
  } else if (kind === 'band') {
    need(finite(from) && finite(to) && from < to, 'a stretch of the course')
    need(open(lo) && open(hi) && (lo === null || hi === null || lo <= hi), 'offsets in order')
    it = { kind, line, from, to, lo, hi }
  } else throw new Error(`unknown hold ${kind}`)
  if (cause) {
    need(CAUSES.includes(cause.kind), 'a known cause')
    it.cause = Object.freeze({ ...cause })
  }
  if (drop) it.drop = true
  return Object.freeze(it)
}

// Whether two holds are for the same place, so that the later replaces the earlier.
export const samePlace = (a, b) =>
  a.kind === b.kind &&
  a.line === b.line &&
  (a.kind === 'avoid' ? a.d === b.d && a.x === b.x : a.from === b.from && a.to === b.to)

// The holds a rider keeps after taking up `more`.
export function keep(kept, more) {
  const out = kept.filter((k) => !more.some((h) => samePlace(k, h)))
  return [...out, ...more.filter((h) => !h.drop)]
}

export const isPast = (h, d) => d > (h.kind === 'avoid' ? h.d + HOLDS.past : h.to)

// Race's lateral speed at full steer, as src/rivals/follow.js has it for its pursuit, the most the
// steer changes in one step, and the least distance it aims at.
const CUT = { piste: 13, fork: 9 }
const SLEW = 0.45
const NEAREST_AIM = 6
// How far ahead the follower looks for a gate, and how it scales with the lookahead.
const GATE_EARLY = 10
// The length of one of the snowpack's bins of trees (src/snowpack.js).
const BIN = 8
// A tree nearer to a held trunk than this, along and across, is that trunk: a hold is placed where the
// strike left the rider standing, and a rider's graph tells trunks apart by the same distances.
const SAME = { along: 3, across: 2 }
// The seconds a rider's skis take to answer its steer, and the seconds it needs, with NEAREST_AIM metres
// besides, to get across in front of a tree.
const ANSWER = 0.12
const CROSSING = 0.4

// The next gate on the rider's own snow that the follower would bend its line for, or null.
function gateAhead(race, ahead) {
  for (const it of race.items ?? []) {
    if (it.d - race.d > ahead) break
    if (it.kind === 'gate' && !it.done && it.d > race.d && (it.line ?? null) === race.line) return it
  }
  return null
}

// The trees on the rider's own snow from its place to HOLDS.past beyond `trunk`, which is left out, as
// { d, x, trunk } with x measured as a hold's is. They come from the bins the contact check reads (collide in
// src/ski-contact.js), each tree from the bin its own middle is in, so none comes twice.
function treesBy({ course, d, line }, trunk) {
  const out = []
  const bins = course?.snow?.bins
  if (!bins) return out
  const to = trunk.d + HOLDS.past
  const last = Math.min(Math.floor(to / BIN), bins.length - 1)
  for (let i = Math.floor(d / BIN); i <= last; i++)
    for (const t of bins[i]) {
      if (t.line !== line || t.d <= d || t.d > to || Math.floor(t.d / BIN) !== i) continue
      const x = line ? t.x - line.offset(t.d) : t.x
      if (Math.abs(t.d - trunk.d) < SAME.along && Math.abs(x - trunk.x) < SAME.across) continue
      out.push({ d: t.d, x, trunk: t.trunk })
    }
  return out
}

// The way round `trunk` on one side, as { at, by, wait, beside }: the offset to aim at and the distance
// to be there by. A tree of `trees` that this way would pass too near joins the trunk as one obstacle, to
// be passed on the same side: the aim moves outside it, and is due where the first tree of them stands.
// beside: the trees that joined.
// wait: the rider is on the other side of one and too late to get across in front of it.
function wayRound(trunk, side, trees, { d, x, v }, { ahead, speed }) {
  const way = { at: trunk.x + side * HOLDS.aim, by: trunk.d, wait: false, beside: [] }
  const near = (t) => {
    const reach = Math.max(NEAREST_AIM, Math.min(ahead, way.by - d))
    return Math.abs(x + (way.at - x) * Math.min(1, (t.d - d) / reach) - t.x) < HOLDS.clear
  }
  const others = [...trees]
  for (let i = others.findIndex(near); i >= 0; i = others.findIndex(near)) {
    const [t] = others.splice(i, 1)
    way.beside.push(t)
    // Where its skis are taking it. Once it is in front of the trunk it goes through with the crossing:
    // to give up there is to hit it.
    const over = side * (t.x - x - v * ANSWER)
    if (over > t.trunk && t.d - d < NEAREST_AIM + speed * CROSSING) way.wait = true
    way.at = side * Math.max(side * way.at, side * t.x + HOLDS.aim)
    way.by = Math.min(way.by, t.d)
  }
  return way
}

// The steer the holds ask for in place of `own`, or null where they leave the rider alone.
// gain, damping and margin are those of the rider's follower. kept: the side the rider took round its last
// trunk and the trees that joined it, { d, x, side, beside }, which this writes. Pass the same object all
// heat, empty at the start: a rider that has begun to go round a trunk goes on round it on that side, and
// round the trees that joined it, whatever its own steer asks since.
export function heldSteer(race, own, holds, { gain, damping, margin }, kept = {}) {
  // In a range's run-in Race steers the rider into its lane, and a rider down cannot steer.
  if (race.phase !== 'ski' || race.down || race.runIn) return null
  const { d, x, v } = race
  const line = race.line ? race.line.i : -1
  const here = holds.filter((h) => h.line === line && !isPast(h, d))
  if (!here.length) return null
  const snow = line < 0 ? 'piste' : 'fork'
  const ahead = lookahead(race.speed)
  const speed = Math.max(race.speed, 5)
  // Where the rider's own steer takes it at the lookahead: the follower's pursuit solved for its aim.
  // The follower does not steer in the air, but Race does, so there the rider's place now stands in.
  const want = race.air ? x : x + (((own * CUT[snow] + damping * v) / (gain + damping)) * ahead) / speed

  const isKept = (h) => kept.d === h.d && kept.x === h.x
  // How far to the right of a tree the rider's own steer takes it by.
  const off = (t) => x + (want - x) * Math.min(1, Math.max(0, t.d - d) / ahead) - t.x
  // Whether its own steer leads into a tree it is going round along with the trunk.
  const intoBeside = () => kept.beside?.some((t) => t.d > d && Math.abs(off(t)) < HOLDS.clear)
  // The next trunk the rider would pass too near. One just passed counts only when none is ahead.
  let trunk = null
  let nearest = Infinity
  for (const h of here) {
    if (h.kind !== 'avoid' || h.d - d > HOLDS.before) continue
    const order = h.d < d ? HOLDS.before + d - h.d : h.d - d
    if (order >= nearest) continue
    // Its own steer leaves the rider clear of a trunk it is going round only on the side it took, and
    // only when it is clear of the trees that joined the trunk as well.
    const clear = h.d > d && isKept(h) ? kept.side * off(h) : Math.abs(off(h))
    if (clear >= HOLDS.clear && !(isKept(h) && intoBeside())) continue
    trunk = h
    nearest = order
  }
  // A trunk comes before a band: nothing the band asks for is worth hitting it.
  if (trunk) {
    const cost = (at) => (Math.abs(at) > HOLDS.edge[snow] ? 99 : Math.abs(at - x) + 0.3 * Math.abs(at - want))
    const trees = treesBy(race, trunk)
    const round = (side, beside = trees) => wayRound(trunk, side, beside, race, { ahead, speed })
    // A way that must wait comes after one that need not, and one beyond the edge last.
    const price = ({ at, wait }) => (wait ? Math.max(98, cost(at)) : cost(at))
    const cheaper = (a, b) => (price(a) <= price(b) ? a : b)
    const side = trunk.side || (isKept(trunk) && kept.side)
    let way = side && round(side)
    if (!way || cost(way.at) === 99) way = cheaper(round(-1), round(1))
    // With no way round them all inside the edge, the rider goes round the struck one alone.
    if (cost(way.at) === 99) way = cheaper(round(-1, []), round(1, []))
    // Too late to get across, it keeps to its own steer until it is past that tree.
    if (way.wait) return null
    Object.assign(kept, { d: trunk.d, x: trunk.x, side: way.at < trunk.x ? -1 : 1, beside: way.beside })
    return pursue(way.at, Math.min(ahead, way.by - d))
  }

  let at = want
  for (const h of here)
    if (h.kind === 'band' && d >= h.from) at = clamp(at, h.lo ?? -Infinity, h.hi ?? Infinity)
  if (at === want) return null
  // The rider still takes a gate that stands outside the band, on the side nearest to the band.
  const gate = gateAhead(race, ahead * 2 + GATE_EARLY)
  if (gate) {
    const inner = Math.max(0, gate.width - margin)
    const through = clamp(at, gate.x - inner, gate.x + inner)
    if (through !== at) return pursue(through, gate.d - d)
  }
  return pursue(at, ahead)

  // The follower's pure pursuit of an aim point `reach` metres ahead.
  function pursue(aim, reach) {
    const wanted = (speed * (aim - x)) / Math.max(NEAREST_AIM, reach)
    return clamp((gain * wanted - damping * (v - wanted)) / CUT[snow], -1, 1)
  }
}

// `steer` no further from `before`, the last tick's, than a rider changes it in dt.
export function slewed(steer, before, dt) {
  const limit = (SLEW * dt) / SUBSTEP
  return clamp(steer, before - limit, before + limit)
}
