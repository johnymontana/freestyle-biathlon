// What a saved heat log (src/heat-capture.js) says of struck trees on the piste: who decided to go
// round one, and whether that came before the rider reached it. For the log of the frame check. A
// decision is not a turn of the skis, and none of these counts is an effect on the race.
import { SAME_TRUNK } from '../../src/relate/record.js'

// A decision counts as in time only when it came more than this many seconds before the rider reached
// the tree, because that moment is worked out and not logged. It is no safe bound: over 799 decisions in
// 84 heats on Rising Wolf (seeds 1 to 12 and 24041 to 24070, rules 2 and 3, 30 draws a second) the
// moment was off by less than 0.2 s in 19 of 20, but by 1.10 s at the worst. None of the 542 decisions
// counted there was really too late, and 170 of the 712 in time, about a quarter, were left out.
export const IN_TIME = 0.6

// About where a rider was at heat time t and when it was at d metres, between the places the log has it
// at: its splits every 50 m and its own events. Null past the last one.
function track(places) {
  const marks = [{ d: 0, t: 0 }, ...places.toSorted((a, b) => a.t - b.t || a.d - b.d)]
  const at = (from, to) => (value) => {
    const i = marks.findIndex((m) => m[from] >= value)
    if (i < 0) return null
    const [a, b] = [marks[Math.max(0, i - 1)], marks[i]]
    return b[from] === a[from] ? b[to] : a[to] + ((value - a[from]) / (b[from] - a[from])) * (b[to] - a[to])
  }
  return { d: at('t', 'd'), t: at('d', 't') }
}

// -> { seed, through, strikes, trunks, met, holds }. strikes: hits of a tree on the piste. trunks: how
// many different ones those are. met: a rider and a trunk somebody had struck before the rider got
// there, with `held` null or about how long before it got there it decided, in time, to go round, and
// `struck` whether it hit that trunk itself all the same. holds: every such decision, `before` about
// how long that was before the rider reached the tree, or null when the log ends first, and `inTime`
// by IN_TIME.
export function treeLog({ seed, clock, events, intents = [], splits, riders }) {
  const same = (a, b) => Math.abs(a.d - b.d) < SAME_TRUNK.along && Math.abs(a.x - b.x) < SAME_TRUNK.across
  const strikes = events
    .filter((e) => e.kind === 'tree' && e.line === -1)
    .map((e) => ({ rider: e.rider, t: e.t, d: e.d, x: e.ax }))
  const trunks = []
  for (const s of strikes) {
    const trunk = trunks.find((p) => same(p, s))
    if (trunk) trunk.strikes.push(s)
    else trunks.push({ d: s.d, x: s.x, strikes: [s] })
  }
  const places = [...splits, ...events]
  const tracks = new Map(riders.map((r) => [r.id, track(places.filter((p) => p.rider === r.id))]))
  const holds = intents.flatMap((i) =>
    (i.holds ?? [])
      .filter((h) => h.kind === 'avoid' && !h.drop)
      .map((h) => {
        const arrives = tracks.get(i.rider).t(h.d)
        const from = tracks.get(i.rider).d(i.t)
        const before = arrives === null ? null : arrives - i.t
        return {
          rider: i.rider,
          how: h.cause?.how ?? null,
          t: i.t,
          d: h.d,
          x: h.x,
          before,
          inTime: before !== null && before > IN_TIME,
          metres: from === null ? null : h.d - from,
        }
      }),
  )
  const met = trunks.flatMap((trunk) =>
    riders.flatMap(({ id }) => {
      const arrives = tracks.get(id).t(trunk.d)
      const first = trunk.strikes[0]
      if (id === first.rider || arrives === null || arrives <= first.t) return []
      const hold = holds.find((h) => h.rider === id && same(h, trunk) && h.inTime)
      const struck = trunk.strikes.some((s) => s.rider === id)
      return [{ rider: id, d: trunk.d, held: hold?.before ?? null, struck }]
    }),
  )
  return { seed, through: clock, strikes: strikes.length, trunks: trunks.length, met, holds }
}
