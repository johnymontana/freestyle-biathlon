import { towShare } from '../speed.js'

// Race-situation perception (#202): what a rider's mind is told of the race on its turn. Plain
// JavaScript over the heat, with no Relate and no randomness, so a fixture heat gives the same
// perceived set every time. src/relate/minds.js writes the result into the rider's mind.
//
// A mind acts on a view up to one round of turns old: one rider thinks per frame, so with six
// riders a view is at most six frames, about 100 ms, old when the rider next thinks.

// What a rider sees: VIEW.ahead metres down the course and VIEW.behind metres back, on its own
// snow; the NEAR riders, nearest first; and the newest VIEW.seen witnessed events.
export const VIEW = Object.freeze({ ahead: 80, behind: 20, near: 4, seen: 32 })

// The race events a rider can witness: shoves and knockdowns, falls, passes and range misses.
export const WITNESSED = Object.freeze(['shove', 'knockdown', 'fall', 'overtake', 'miss'])

// Index on the line key, so riders on different fork lines never see each other, as viewOf does.
const lineKey = (race) => (race.line ? race.line.i : -1)
const round = (v, digits = 3) => (v == null ? null : Math.round(v * 10 ** digits) / 10 ** digits)

// -> { situation, near, seen, next }. `since` is the first event seq not yet perceived, from the
// last turn's `next`. `behind` widens the view behind, as the look-back tactic does.
export function perceive(rider, heat, { since = 0, behind = VIEW.behind } = {}) {
  const race = rider.race
  const key = lineKey(race)
  const pace = Math.max(race.speed, 8)
  let place = 1
  let ahead = Infinity
  let back = Infinity
  const near = []
  for (const o of heat.riders) {
    if (o === rider) continue
    const b = o.race
    const along = b.d - race.d
    if (along > 0) {
      place++
      ahead = Math.min(ahead, along)
    } else back = Math.min(back, -along)
    if (b.phase !== 'ski' || lineKey(b) !== key || along > VIEW.ahead || -along > behind) continue
    const across = b.lateral - race.lateral
    near.push({
      id: o.id,
      along: round(along),
      across: round(across),
      // Positive while the gap shrinks.
      closing: round(along > 0 ? race.speed - b.speed : b.speed - race.speed),
      // Whether the rider would sit in this one's wake where it rides now.
      tow: along > 0 && towShare(along, across) > 0,
    })
  }
  near.sort((a, b) => Math.abs(a.along) - Math.abs(b.along) || (a.id < b.id ? -1 : 1))
  const ranges = race.course.ranges
  const situation = {
    place,
    gapAhead: Number.isFinite(ahead) ? round(ahead / pace) : null,
    gapBehind: Number.isFinite(back) ? round(back / pace) : null,
    boost: round(race.boost),
    balance: round(race.balance ?? 1),
    // The gate chain: gates cleared in a row (Race.streak). Race has no exertion yet.
    chain: race.streak ?? 0,
    toRange: race.next < ranges.length ? round(ranges[race.next] - race.d) : null,
    toFinish: round(race.course.length - race.d),
    view: VIEW.ahead + behind,
  }
  const seen = []
  for (let i = since; i < heat.events.length; i++) {
    const e = heat.events[i]
    if (!WITNESSED.includes(e.kind) || e.line !== key) continue
    if (e.d - race.d > VIEW.ahead || race.d - e.d > behind) continue
    seen.push({
      seq: e.seq,
      kind: e.kind,
      rider: e.rider,
      // The other rider: who was passed, or who was shoved or knocked down.
      other: e.passed ?? e.victim ?? e.other ?? null,
      d: round(e.d),
      t: round(e.t),
    })
  }
  return {
    situation,
    near: near.slice(0, VIEW.near),
    seen: seen.slice(-VIEW.seen),
    next: heat.events.length,
  }
}
