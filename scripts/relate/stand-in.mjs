// Where a rider's rows of known trunks and fork entrances come from while no statement returns them
// (`trunks` and `entry` of openMinds): plain JavaScript in place of the rider's graph, for headless
// comparisons only. A source is made per heat.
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
//   saw    or its turn saw another rider's strike there, as perceive() sees an event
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

// perceive()'s rule for an event, for a rider on the piste at `at`: { d, line }.
const inView = (at, d, behind = VIEW.behind) => !at.line && d - at.d <= VIEW.ahead && at.d - d <= behind

// What each rider learned of trunks on the piste in this heat, all of it from the heat's events. The
// course's list of trees is never read. What a turn perceives is stored with that turn's record and
// first read on the rider's next, as a graph written once a turn would have it. late: false makes it
// readable on the turn that perceives it, to show what the wait costs. What is told is always there to
// be read on the turn itself.
// read: false keeps the store and returns nothing from it.
// news: riders tell each other (./news.mjs). It is given the store and returns what rows() and observe()
// call, and has(row), which says whether a row that was only told is there to be read yet.
export function trunkMemory(
  heat,
  { read = true, knows = 'saw', teach = 'falls', late = true, news = null } = {},
) {
  if (!KNOWS.includes(knows)) throw new Error('a rider knows trunks by one of ' + KNOWS)
  if (!TEACH.includes(teach)) throw new Error('trunks are taught by one of ' + TEACH)
  const reaches = (level) => KNOWS.indexOf(knows) >= KNOWS.indexOf(level)
  const stores = new Map()
  const of = (rider) => stores.get(rider.id) ?? stores.set(rider.id, []).get(rider.id)
  // By row: the strikes it stands for, how many events the heat had when the rider learned it, and the
  // first turn it was there to read, as { d, tick }: where the rider was and when the turn read it.
  const about = new Map()

  // The strike an event teaches: { strike, rider, t } with who struck and when, or null.
  function lesson(e, by = teach) {
    const strike =
      by === 'strikes'
        ? e.kind === 'tree' && e
        : e.kind === 'fall' && e.cause === 'tree' && strikeOf(heat.events, e)
    return strike && strike.line === -1 ? { strike, rider: e.rider, t: e.t } : null
  }
  function learn(rider, { strike, rider: who, t }, source) {
    const known = of(rider).find(
      (r) => Math.abs(r.d - strike.d) < SAME.along && Math.abs(r.x - strike.ax) < SAME.across,
    )
    if (!known) {
      const row = { d: strike.d, x: strike.ax, hits: 1, source, rider: who, t }
      of(rider).push(row)
      about.set(row, { strikes: new Set([strike.seq]), since: heat.events.length, read: null })
      return row
    }
    const { strikes } = about.get(known)
    if (!strikes.has(strike.seq)) known.hits++
    strikes.add(strike.seq)
    if (SOURCES.indexOf(source) < SOURCES.indexOf(known.source)) known.source = source
    return known
  }

  // Every lesson of the heat so far, in order, for the marks and for what is told.
  const lessons = []
  let taken = 0
  function lookAround(rider, at, next) {
    for (; taken < heat.events.length; taken++) {
      const it = lesson(heat.events[taken])
      if (it) lessons.push({ ...it, seq: taken })
    }
    for (const it of lessons) {
      // What happened after the turn began waits for the next.
      if (it.seq >= next) break
      const own = it.rider === rider.id
      if (knows === 'heard') learn(rider, it, own ? 'crashed' : 'told')
      else if (inView(at, it.strike.d, 0)) learn(rider, it, own ? 'crashed' : 'mark')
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

  // Learns all that a turn perceived, as src/relate/minds.js reports it: at is where the rider was when
  // the turn looked, and riders are those it had in view.
  function perceived(rider, { from, to, seen, at, riders = [] }) {
    const taught = []
    const add = (e, source, by) => {
      const it = e && lesson(e, by)
      if (it) taught.push({ ...it, seq: e.seq, source })
    }
    for (const e of heat.events.slice(from, to)) {
      if (e.rider === rider.id) add(e, 'crashed')
      // perceive() does not report a strike, only the fall it caused.
      else if (teach === 'strikes' && reaches('saw') && e.kind === 'tree' && inView(at, e.d)) add(e, 'saw')
    }
    // Its fall can come into view when the strike did not.
    if (reaches('saw'))
      for (const { seq, rider: who } of seen) if (who !== rider.id) add(heat.events[seq], 'saw', 'falls')
    if (reaches('down'))
      for (const r of riders) if (r.down === 'tree' && r.d >= at.d) add(treeFallOf(r.id, to), 'saw', 'falls')
    for (const it of taught.sort((a, b) => a.seq - b.seq)) learn(rider, it, it.source)
    if (knows === 'marks') lookAround(rider, at, to)
  }

  const told = news?.({ of, about, learn }) ?? null
  return {
    observe(rider, witnessed) {
      if (late) perceived(rider, witnessed)
      told?.observe(rider, witnessed)
    },
    // at: the turn's place, { d, line }, and next, the number of events the heat had when it began.
    // witnessed: what the turn perceived, as observe gets it once the turn's record is written.
    rows(rider, at, witnessed) {
      if (knows === 'heard') lookAround(rider, at, at.next ?? heat.events.length)
      if (!late) perceived(rider, witnessed)
      told?.rows(rider, at, witnessed)
      const ahead = of(rider)
        .filter((r) => r.d > at.d && r.d - at.d <= HORIZON)
        .filter((r) => !told || told.has(r))
      for (const r of ahead) about.get(r).read ??= { d: at.d, tick: heat.ticks }
      return read ? ahead : []
    },
    // For measures and tests, never for a rider: every row learned, whose it is, the strikes it stands
    // for, the number of events before it was learned and the first turn that read it, or null. With
    // read: false the rows no rider got, and the turn that would have read each.
    learned: () =>
      [...stores].flatMap(([id, rows]) => rows.map((row) => ({ knower: id, ...row, ...about.get(row) }))),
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
