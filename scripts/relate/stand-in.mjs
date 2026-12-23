// Where a rider's rows of known trunks and fork entrances come from while no statement returns them
// (`trunks` and `entry` of openMinds): plain JavaScript in place of the rider's graph, for headless
// comparisons only. A source is made per heat.
import { HORIZON } from '../../src/relate/think.js'
import { VIEW } from '../../src/rivals/perceive.js'

// Two strikes this near each other, along and across, are the same trunk. Its nearest neighbour on
// any course stands further off, and a strike is logged at the edge of the trunk the rider slid off.
const SAME = { along: 3, across: 1.5 }

// Where a tree fall struck its trunk: the rider's last 'tree' event up to the fall. One hit in the air
// goes down only on landing, so the fall itself can be logged many metres further on.
export function strikeOf(events, fall) {
  for (let i = fall.seq; i >= 0; i--)
    if (events[i].kind === 'tree' && events[i].rider === fall.rider) return events[i]
  return null
}

// The ways a rider can come to know a struck trunk, each level knowing at least what the one before does:
//   own    it struck the trunk itself
//   saw    or its turn saw another rider's strike there, as perceive() sees an event
//   marks  or it sees the mark a strike left, from the strike to the end of the heat, ahead of it on
//          its own snow and no further off than it sees a rider
//   heard  or any rider struck the trunk, wherever: what riders who told each other everything would
//          know. A ceiling, and not something a rider perceives.
export const KNOWS = ['own', 'saw', 'marks', 'heard']
// Which strikes teach: those that ended in a fall, or all of them.
export const TEACH = ['falls', 'strikes']
// How a row was learned, the surest first. A row keeps the surest it has had.
export const SOURCES = ['crashed', 'saw', 'mark', 'told']

// perceive()'s rule for an event, for a rider on the piste at `at`: { d, line }.
const inView = (at, d, behind = VIEW.behind) => !at.line && d - at.d <= VIEW.ahead && at.d - d <= behind

// What each rider learned of trunks on the piste in this heat, all of it from the heat's events. The
// course's list of trees is never read. A strike a turn saw is stored with that turn's record and
// first read on the next. A mark, or what is told, is there to be read on the turn itself.
// read: false keeps the store and returns nothing from it.
export function trunkMemory(heat, { read = true, knows = 'saw', teach = 'falls' } = {}) {
  if (!KNOWS.includes(knows)) throw new Error('a rider knows trunks by one of ' + KNOWS)
  if (!TEACH.includes(teach)) throw new Error('trunks are taught by one of ' + TEACH)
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
      return
    }
    const { strikes } = about.get(known)
    if (!strikes.has(strike.seq)) known.hits++
    strikes.add(strike.seq)
    if (SOURCES.indexOf(source) < SOURCES.indexOf(known.source)) known.source = source
  }

  // Every lesson of the heat so far, in order, for the marks and for what is told.
  const lessons = []
  let taken = 0
  function lookAround(rider, { next = heat.events.length, ...at }) {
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

  return {
    // at: where the rider was when the turn looked.
    observe(rider, { from, to, seen, at }) {
      const taught = []
      const add = (e, source, by) => {
        const it = lesson(e, by)
        if (it) taught.push({ ...it, seq: e.seq, source })
      }
      for (const e of heat.events.slice(from, to)) {
        if (e.rider === rider.id) add(e, 'crashed')
        // perceive() does not report a strike, only the fall it caused.
        else if (teach === 'strikes' && knows !== 'own' && e.kind === 'tree' && inView(at, e.d)) add(e, 'saw')
      }
      // Its fall can come into view when the strike did not.
      if (knows !== 'own')
        for (const { seq, rider: who } of seen) if (who !== rider.id) add(heat.events[seq], 'saw', 'falls')
      for (const it of taught.sort((a, b) => a.seq - b.seq)) learn(rider, it, it.source)
    },
    // at: the turn's place, { d, line }, and next, the number of events the heat had when it began.
    rows(rider, at) {
      if (knows === 'marks' || knows === 'heard') lookAround(rider, at)
      const ahead = of(rider).filter((r) => r.d > at.d && r.d - at.d <= HORIZON)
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

export function entrances(heat) {
  const rows = entranceRows(heat)
  return { rows: (_, { d }) => rows.filter((r) => r.to > d && r.to - d <= HORIZON) }
}
