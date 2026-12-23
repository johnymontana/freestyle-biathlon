// Where a rider's rows of known trunks and fork entrances come from while no statement returns them
// (`trunks` and `entry` of openMinds): plain JavaScript in place of the rider's graph, for headless
// comparisons only. A source is made per heat.
import { HORIZON } from '../../src/relate/think.js'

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

// What each rider learned of trunks on the piste in this heat: those it fell at, and those it saw
// another rider fall at, as perceive() reported the fall. The course's list of trees is never read.
// read: false keeps the store and returns nothing from it.
export function trunkMemory(heat, { read = true } = {}) {
  const stores = new Map()
  const of = (rider) => stores.get(rider.id) ?? stores.set(rider.id, []).get(rider.id)
  return {
    observe(rider, { from, to, seen }) {
      const own = heat.events.slice(from, to).filter((e) => e.rider === rider.id)
      const others = seen.filter((e) => e.rider !== rider.id).map((e) => heat.events[e.seq])
      for (const e of [...own, ...others].sort((a, b) => a.seq - b.seq)) {
        const strike = e.kind === 'fall' && e.cause === 'tree' && strikeOf(heat.events, e)
        if (!strike || strike.line !== -1) continue
        const source = e.rider === rider.id ? 'crashed' : 'saw'
        const known = of(rider).find(
          (r) => Math.abs(r.d - strike.d) < SAME.along && Math.abs(r.x - strike.ax) < SAME.across,
        )
        if (known) {
          known.hits++
          if (source === 'crashed') known.source = source
        } else of(rider).push({ d: strike.d, x: strike.ax, hits: 1, source, rider: e.rider, t: e.t })
      }
    },
    rows: (rider, { d }) => (read ? of(rider).filter((r) => r.d > d && r.d - d <= HORIZON) : []),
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
