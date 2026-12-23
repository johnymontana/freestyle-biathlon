// Rows of known trunks and fork entrances from outside a rider's graph (`trunks` and `entry` of
// openMinds): plain JavaScript in its place, for headless comparisons only. The trunks were raced this
// way before the graph gave them, and tests/minds-equal.test.js holds the two to the same heats. No
// statement gives the entrances. A source is made per heat.
import { passMargin } from '../../src/heat.js'
import { HORIZON } from '../../src/relate/think.js'
import { VIEW, strikeOf } from '../../src/rivals/perceive.js'

export { strikeOf }

// Two strikes this near each other, along and across, are the same trunk. Its nearest neighbour on
// any course stands further off, and a strike is logged at the edge of the trunk the rider slid off, so
// strikes on its two sides can be 1.6 m apart.
const SAME = { along: 3, across: 2 }

// The ways a rider can come to know a struck trunk, each level knowing at least what the one before does:
//   own    it struck the trunk itself
//   saw    or it saw another rider's strike there, or that rider come down after it, in view of where the
//          rider was as that happened
//   down   or its turn has in view ahead a rider still down after a tree fall. It then knows that
//          fall as if it had seen it
//   marks  or it sees the mark a strike left, from the strike to the end of the heat, ahead of it on
//          its own snow and no further off than it sees a rider
//   heard  or any rider struck the trunk, wherever: what riders who told each other everything would
//          know. A ceiling, and not something a rider perceives.
export const KNOWS = ['own', 'saw', 'down', 'marks', 'heard']
// Which strikes teach: those that ended in a fall, or all of them.
export const TEACH = ['falls', 'strikes']
// How a row was learned, the surest first. A row keeps the surest it has had.
export const SOURCES = ['crashed', 'saw', 'mark', 'told']

// To the millimetre or millisecond, as perceive() reports a strike and the graph keeps it.
const round = (v) => Math.round(v * 1000) / 1000

// perceive()'s rule for an event, for a rider on the piste at `at`: { d, line }.
const inView = (at, d, behind = VIEW.behind) => !at.line && d - at.d <= VIEW.ahead && at.d - d <= behind

// What each rider learned of trunks on the piste in this heat, all of it from the heat's events. The
// course's list of trees is never read. What a turn perceives is stored with that turn's record and
// first read on the rider's next, as a graph written once a turn would have it. late: false makes it
// readable on the turn that perceives it, to show what the wait costs. What is told is always there to
// be read on the turn itself.
// read: false keeps the store and returns nothing from it.
// The rows are those the rider's graph gives, but for the graph's own names of a trunk and a heat.
// asRaced: true gives them as the experiments before the graph had them: a strike or a fall judged in view
// from where the rider was on its next turn and not as it happened, the rows unrounded, in the order they
// were learned, with the time of the fall in place of the strike's, a mark that names its rider, at most as
// many falls from one look as perceive() reports, a trunk placed by the first of its strikes that this
// store took up and not the earliest, the first trunk within reach of a strike and not the nearest, and
// rows for a rider on a fork, whose graph is not asked for any there.
export function trunkMemory(
  heat,
  { read = true, knows = 'saw', teach = 'falls', late = true, asRaced = false } = {},
) {
  if (!KNOWS.includes(knows)) throw new Error('a rider knows trunks by one of ' + KNOWS)
  if (!TEACH.includes(teach)) throw new Error('trunks are taught by one of ' + TEACH)
  const reaches = (level) => KNOWS.indexOf(knows) >= KNOWS.indexOf(level)
  const stores = new Map()
  const of = (rider) => stores.get(rider.id) ?? stores.set(rider.id, []).get(rider.id)
  const exact = asRaced ? (v) => v : round
  // By row: the strikes it stands for, what the rider knows of each, how many events the heat had when the
  // rider learned it, and the first turn it was there to read, as { d, tick }: where the rider was and
  // when the turn read it.
  const about = new Map()

  // The strike an event teaches: { strike, rider, t } with who struck and when, or null.
  function lesson(e, by = teach) {
    const strike =
      by === 'strikes'
        ? e.kind === 'tree' && e
        : e.kind === 'fall' && e.cause === 'tree' && strikeOf(heat.events, e)
    return strike && strike.line === -1 ? { strike, rider: e.rider, t: e.t } : null
  }
  // The row a strike belongs to: the one that has it, or the nearest trunk within reach.
  function rowOf(rider, seq, d, x) {
    const rows = of(rider)
    const near = rows.filter((r) => Math.abs(r.d - d) < SAME.along && Math.abs(r.x - x) < SAME.across)
    if (asRaced) return near[0]
    const off = (r) => (r.d - d) ** 2 + (r.x - x) ** 2
    return rows.find((r) => about.get(r).strikes.has(seq)) ?? near.sort((a, b) => off(a) - off(b))[0]
  }
  const surer = (a, b) => SOURCES.indexOf(a) < SOURCES.indexOf(b)
  function learn(rider, { strike, rider: who, t }, source) {
    const { seq } = strike
    const [d, x] = [exact(strike.d), exact(strike.ax)]
    let row = rowOf(rider, seq, d, x)
    if (!row) {
      row = { d, x, hits: 0, source, rider: who, t }
      of(rider).push(row)
      about.set(row, { strikes: new Set(), known: new Map(), since: heat.events.length, read: null })
    }
    const { strikes, known } = about.get(row)
    if (!strikes.has(seq)) row.hits++
    strikes.add(seq)
    if (surer(source, row.source)) row.source = source
    if (asRaced) return
    if (!known.has(seq) || surer(source, known.get(seq).how)) {
      const scar = source === 'mark'
      known.set(seq, { how: source, rider: scar ? null : who, t: scar ? null : round(strike.t), seq })
    }
    // Why the rider would go round it: the surest way it knows, then the earliest strike.
    row.why = [...known.values()].sort((a, b) =>
      surer(a.how, b.how) ? -1 : surer(b.how, a.how) ? 1 : a.seq - b.seq,
    )[0]
    row.rider = row.why.rider
    row.t = row.why.t
  }

  // Every lesson of the heat so far, in order, for the marks and for what is told.
  const lessons = []
  let taken = 0
  function lookAround(rider, at, next, take = (it, source) => learn(rider, it, source)) {
    for (; taken < heat.events.length; taken++) {
      const it = lesson(heat.events[taken])
      if (it) lessons.push({ ...it, seq: taken })
    }
    for (const it of lessons) {
      // What happened after the turn began waits for the next.
      if (it.seq >= next) break
      const own = it.rider === rider.id
      if (knows === 'heard') take(it, own ? 'crashed' : 'told')
      else if (inView(at, it.strike.d, 0)) take(it, own ? 'crashed' : 'mark')
    }
  }

  // The last tree fall of a rider before event `to`.
  function treeFallOf(id, to) {
    for (let i = to - 1; i >= 0; i--) {
      const e = heat.events[i]
      if (e.rider === id && e.kind === 'fall' && e.cause === 'tree') return e
    }
    return null
  }

  // Whether an event was in view of where the rider was as it happened, by places, or by the old rule of
  // where it was at the turn.
  function sawIt(e, at, places) {
    const p = asRaced ? { d: at.d, line: at.line ? at.line.i : -1 } : places.find(({ to }) => to > e.seq)
    return e.line === p.line && e.d - p.d <= VIEW.ahead && p.d - e.d <= VIEW.behind
  }

  // Learns all that a turn perceived, as src/relate/minds.js reports it: at is where the rider was when
  // the turn looked, places where it was at each event, and riders are those it had in view at the turn.
  function perceived(rider, { from, to, seen, at, places, riders = [] }) {
    const taught = []
    const add = (e, source, by) => {
      const it = e && lesson(e, by)
      if (it) taught.push({ ...it, seq: e.seq, source })
    }
    for (const e of heat.events.slice(from, to)) {
      if (e.rider === rider.id) add(e, 'crashed')
      // perceive() does not report a strike, only the fall it caused.
      else if (teach === 'strikes' && reaches('saw') && e.kind === 'tree' && sawIt(e, at, places))
        add(e, 'saw')
    }
    // Its fall can come into view when the strike did not.
    const inSight = asRaced
      ? seen.map((e) => heat.events[e.seq])
      : heat.events.slice(from, to).filter((e) => e.kind === 'fall' && sawIt(e, at, places))
    if (reaches('saw')) for (const e of inSight) if (e.rider !== rider.id) add(e, 'saw', 'falls')
    if (reaches('down'))
      for (const r of riders) if (r.down === 'tree' && r.d >= at.d) add(treeFallOf(r.id, to), 'saw', 'falls')
    if (asRaced) {
      for (const it of taught.sort((a, b) => a.seq - b.seq)) learn(rider, it, it.source)
      if (knows === 'marks') lookAround(rider, at, to)
      return
    }
    // One look, whatever it was that told of each strike: the earliest strike at a trunk gives its place.
    if (knows === 'marks') lookAround(rider, at, to, (it, source) => taught.push({ ...it, source }))
    for (const it of taught.sort((a, b) => a.strike.seq - b.strike.seq)) learn(rider, it, it.source)
  }

  return {
    observe(rider, witnessed) {
      if (late) perceived(rider, witnessed)
    },
    // at: the turn's place, { d, line }, and next, the number of events the heat had when it began.
    // witnessed: what the turn perceived, as observe gets it once the turn's record is written.
    rows(rider, at, witnessed) {
      if (knows === 'heard') lookAround(rider, at, at.next ?? heat.events.length)
      if (!late) perceived(rider, witnessed)
      let ahead = of(rider).filter((r) => r.d > at.d && r.d - at.d <= HORIZON)
      // A rider on a fork does not ask its graph for the trunks of the piste.
      if (!asRaced) ahead = at.line ? [] : ahead.sort((a, b) => a.d - b.d || a.x - b.x)
      for (const r of ahead) about.get(r).read ??= { d: at.d, tick: heat.ticks }
      return read ? ahead : []
    },
    // For measures and tests, never for a rider: every row learned, whose it is, the strikes it stands
    // for, the number of events before it was learned and the first turn that read it, or null. With
    // read: false the rows no rider got, and the turn that would have read each.
    learned: () =>
      [...stores].flatMap(([id, rows]) =>
        rows.map((row) => {
          const { strikes, since, read } = about.get(row)
          return { knower: id, ...row, strikes, since, read }
        }),
      ),
  }
}

// Metres a rider flies from the jump before a fork, as traced on four of them, and the approach within
// which the follower lines up for one (src/rivals/follow.js).
const FLIGHT = 90
const APPROACH = 40
// How far before the entrance a rider moves across, and how far across.
const ENTRY = { ahead: 175, across: 6.5 }

// The entrances a rider has to line up for before it jumps: signed shortcuts whose last jump lands
// it, still in the air or with less than the follower's approach left. All of it is on the public map.
export function entranceRows(heat) {
  if (!heat.ruleset.branches) return []
  const jumps = heat.riders[0].race.items.filter((i) => i.kind === 'jump' && !i.line)
  return heat.course.glades
    .filter((g) => {
      const last = Math.max(...jumps.filter((j) => j.d < g.enter).map((j) => j.d))
      return g.type === 'shortcut' && g.enter - last - FLIGHT < APPROACH
    })
    .map((g) => ({
      from: Math.max(0, g.enter - ENTRY.ahead),
      to: g.enter,
      side: g.side,
      across: ENTRY.across,
    }))
}

// Neither clear nor chase gives every rider each entrance. clear: true gives a rider one only if the way
// to it is clear on the rider's first turn inside the row: no rider in its view that has yet to pass the
// entrance is further towards the fork's side than it is. chase: true asks for that and for a rival to
// catch: a rider in its view that is ahead by more than the margin of a pass, past the entrance or not.
// The answer is kept for the rest of the heat.
export function entrances(heat, { clear = false, chase = false } = {}) {
  const picks = clear || chase
  const all = entranceRows(heat)
  // By row: the riders that had a turn inside it, and the answer each got on the first.
  const answers = new Map(all.map((r) => [r, new Map()]))
  const given = new Map()
  const wayClear = (row, at, riders) =>
    !riders.some((o) => o.d < row.to && o.lateral * row.side > at.lateral * row.side)
  const hasRival = (at, riders) => riders.some((o) => o.d - at.d > passMargin)
  const chosen = (row, at, riders) => wayClear(row, at, riders) && (!chase || hasRival(at, riders))
  function open(row, rider, at, witnessed) {
    const of = answers.get(row)
    if (!of.has(rider.id) && at.d >= row.from) of.set(rider.id, !picks || chosen(row, at, witnessed.riders))
    return of.get(rider.id) ?? !picks
  }
  // Notes the first time a rider is given a row. place is for whoever reads the measures and not something
  // the rider perceives: it counts every rider in the heat, where each is as the turn reads its rows, a
  // few frames after the turn looked when the engine is paced. Level riders share a place.
  function note(row, rider, at) {
    const index = all.indexOf(row)
    const key = rider.id + '@' + index
    if (given.has(key)) return
    const { d } = rider.race ?? at
    const place = 1 + heat.riders.filter((o) => o.id !== rider.id && o.race.d > d).length
    given.set(key, { rider: rider.id, row: index, d: Math.round(at.d * 10) / 10, place })
  }
  return {
    // at: the turn's place, { d, lateral }. witnessed.riders: those in the rider's view.
    rows(rider, at, witnessed) {
      const rows = all
        .filter((r) => r.to > at.d && r.to - at.d <= HORIZON)
        .filter((r) => open(r, rider, at, witnessed))
      for (const r of rows) note(r, rider, at)
      return rows
    },
    // For measures and tests: the ids of the riders given an entrance so far, each entrance given with
    // where the rider was, in heat order, and how many pairs of rider and row had a turn inside the row.
    linedUp: () => [...new Set([...given.values()].map((g) => g.rider))],
    linedUpAt: () => [...given.values()],
    asked: () => [...answers.values()].reduce((n, of) => n + of.size, 0),
  }
}
