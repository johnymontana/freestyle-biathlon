// What a saved heat log (src/heat-capture.js) says of struck trees on the piste: who decided to go
// round one, and whether that came before the rider reached it. For the log of the frame check. A
// decision is not a turn of the skis, and none of these counts is an effect on the race.
import { SAME_TRUNK } from '../../src/relate/record.js'

// Where a rider was at heat time t and when it was at d metres, from its splits every 50 m. Null past
// the last one.
function track(splits) {
  const marks = [{ d: 0, t: 0 }, ...splits.toSorted((a, b) => a.d - b.d)]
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
// there, with `held` null or how long before it got there it decided to go round, and `struck` whether
// it hit that trunk itself all the same. holds: every such decision, `before` null when the log ends
// before the rider reaches the tree.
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
  const tracks = new Map(riders.map((r) => [r.id, track(splits.filter((s) => s.rider === r.id))]))
  const holds = intents.flatMap((i) =>
    (i.holds ?? [])
      .filter((h) => h.kind === 'avoid' && !h.drop)
      .map((h) => {
        const arrives = tracks.get(i.rider).t(h.d)
        const from = tracks.get(i.rider).d(i.t)
        return {
          rider: i.rider,
          how: h.cause?.how ?? null,
          t: i.t,
          d: h.d,
          x: h.x,
          before: arrives === null ? null : arrives - i.t,
          metres: from === null ? null : h.d - from,
        }
      }),
  )
  const met = trunks.flatMap((trunk) =>
    riders.flatMap(({ id }) => {
      const arrives = tracks.get(id).t(trunk.d)
      const first = trunk.strikes[0]
      if (id === first.rider || arrives === null || arrives <= first.t) return []
      const hold = holds.find((h) => h.rider === id && same(h, trunk) && h.before > 0)
      const struck = trunk.strikes.some((s) => s.rider === id)
      return [{ rider: id, d: trunk.d, held: hold?.before ?? null, struck }]
    }),
  )
  return { seed, through: clock, strikes: strikes.length, trunks: trunks.length, met, holds }
}
