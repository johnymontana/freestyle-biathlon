import { towShare } from '../speed.js'

// Race-situation perception (#202): what a rider's mind is told of the race on its turn. Plain
// JavaScript over the heat, with no Relate and no randomness, so a fixture heat gives the same
// perceived set every time. src/relate/minds.js writes the result into the rider's mind.
//
// A mind acts on a view up to one turn old: each rider thinks at most five times a second (two
// under Battery saver, src/relate/scheduler.js), so a view is up to 0.2 s old when the rider next
// thinks, plus the twelve ticks before its intent takes effect, and longer when frames are slow.
// One rider thinks a frame, so seven riders at five turns a second need 35 frames a second.

// What a rider sees: VIEW.ahead metres down the course and VIEW.behind metres back, on its own
// snow; the NEAR riders, nearest first; and the newest VIEW.seen witnessed events.
export const VIEW = Object.freeze({ ahead: 80, behind: 20, near: 4, seen: 32 })

// The race events a rider can witness: shoves and knockdowns, falls, passes and range misses.
export const WITNESSED = Object.freeze(['shove', 'knockdown', 'fall', 'overtake', 'miss'])

// Index on the line key, so riders on different fork lines never see each other, as viewOf does.
const lineKey = (race) => (race.line ? race.line.i : -1)
// To the millimetre or millisecond.
const round = (v) => (v == null ? null : Math.round(v * 1000) / 1000)

// Where a tree fall struck its trunk: the rider's last 'tree' event up to the fall. One hit in the air
// goes down only on landing, so the fall itself can be logged many metres further on.
export function strikeOf(events, fall) {
  for (let i = fall.seq; i >= 0; i--)
    if (events[i].kind === 'tree' && events[i].rider === fall.rider) return events[i]
  return null
}
const treeFall = (e) => e.kind === 'fall' && e.cause === 'tree'

// Where a rider was when an event happened. places: { to, d, line } in order, each for the events before
// number `to` that no earlier one covers, with line as an event has it, or null where nobody noted the place.
const placeAt = (places, { seq }) => places.find((p) => p.to > seq)

// What a look tells the rider of trunks on the piste that were struck, in the order they were:
// { seq, how, mine, rider, line, d, x, t, fall }. seq and the place are the strike's own, and fall is
// the event number of the fall it led to, or null. how is the surest this look gives:
//   crashed  the rider struck it itself
//   saw      another rider struck it in view, or came down in view after striking it: in view of where the
//            rider was then (places) and not of where it is now. With `down`, also one that lies in view
//            ahead now from a tree fall, whenever it fell
//   mark     with `marks`: the scar of a strike in view ahead. It says neither who nor when
// teach: 'falls' waits for the fall that a strike led to. 'strikes' reports every strike, and again
// with its fall once the rider knows of that. A strike can be reported on many looks: this keeps no
// memory. The places come from the heat's events, never from the course's trees.
function strikesIn(rider, heat, inView, { since, places, teach, down, marks }) {
  const { events } = heat
  const key = lineKey(rider.race)
  const isAhead = (d) => d >= rider.race.d && d - rider.race.d <= VIEW.ahead
  const found = new Map()
  // Called with the surest first. A later report of the same strike only adds its fall.
  function report(strike, how, fall = null) {
    if (strike?.line !== -1) return
    const known = found.get(strike.seq)
    if (known) {
      known.fall ??= fall
      return
    }
    const scar = how === 'mark'
    found.set(strike.seq, {
      seq: strike.seq,
      how,
      mine: how === 'crashed',
      rider: scar ? null : strike.rider,
      line: strike.line,
      d: round(strike.d),
      x: round(strike.ax),
      t: scar ? null : round(strike.t),
      fall,
    })
  }
  for (let i = since; i < events.length; i++) {
    const e = events[i]
    const own = e.rider === rider.id
    const fell = treeFall(e)
    if (!fell && (e.kind !== 'tree' || teach !== 'strikes')) continue
    if (!own && !inView(e, placeAt(places, e))) continue
    const how = own ? 'crashed' : 'saw'
    if (fell) report(strikeOf(events, e), how, e.seq)
    else report(e, how)
  }
  if (down)
    for (const o of heat.riders) {
      const b = o.race
      if (o === rider || b.phase !== 'ski' || lineKey(b) !== key || !isAhead(b.d)) continue
      if (b.down?.cause !== 'tree') continue
      const fall = events.findLast((e) => e.rider === o.id && treeFall(e))
      if (fall) report(strikeOf(events, fall), 'saw', fall.seq)
    }
  if (marks && key === -1)
    for (const e of events) {
      const strike = teach === 'strikes' ? e.kind === 'tree' && e : treeFall(e) && strikeOf(events, e)
      if (strike && isAhead(strike.d)) report(strike, 'mark')
    }
  return [...found.values()].sort((a, b) => a.seq - b.seq)
}

// -> { situation, near, seen, strikes, next }. `since` is the first event seq not yet perceived, from the
// last turn's `next`. `behind` widens the view behind, as the look-back tactic does. teach, down and
// marks change `strikes` alone (strikesIn), and so does places, where the rider was at each event from
// `since` on: a look at another rider's strike or tree fall needs it, and fails without. `seen` is judged
// from where the rider is now.
export function perceive(
  rider,
  heat,
  { since = 0, behind = VIEW.behind, places, teach = 'falls', down = false, marks = false } = {},
) {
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
    // Rules 2: the rider's own slipstream (0 to 1) and the seconds it has been held at range exits
    // for missed targets. A rider thinks only on snow, never during its own hold.
    tow: round(race.tow ?? 0),
    penalties: round(race.penalties ?? 0),
    view: VIEW.ahead + behind,
  }
  // Whether the rider sees an event from a place: on its own snow and within its view.
  const inView = (e, { d, line }) => e.line === line && e.d - d <= VIEW.ahead && d - e.d <= behind
  const here = { d: race.d, line: key }
  const seen = []
  for (let i = since; i < heat.events.length; i++) {
    const e = heat.events[i]
    if (!WITNESSED.includes(e.kind) || !inView(e, here)) continue
    seen.push({
      seq: e.seq,
      kind: e.kind,
      rider: e.rider,
      // The other rider: who was passed, who was shoved, or who shoved the rider that fell. A shove
      // is logged on the shover and a knockdown on the rider knocked down.
      other: e.passed ?? (e.victim && e.victim !== e.rider ? e.victim : e.actor) ?? e.other ?? null,
      d: round(e.d),
      t: round(e.t),
    })
  }
  return {
    situation,
    near: near.slice(0, VIEW.near),
    seen: seen.slice(-VIEW.seen),
    strikes: strikesIn(rider, heat, inView, { since, places, teach, down, marks }),
    next: heat.events.length,
  }
}
