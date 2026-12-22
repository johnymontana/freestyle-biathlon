// A signed shortcut (#206). The fork has one narrow centre line, so it
// has one glide per station and a crossing at each end.
// Dijkstra pays the full approach to the gate and compares both routes.
import { STEP, clamp } from '../terrain.js'
import { wipeout } from '../race.js'
import { branch, forkTrigger } from '../speed.js'
import { cellId, CENTRE_LANE, GLADE_LANES } from './lattice.js'
import { corridor, crossing, nearest } from './map.js'
import { isOpen } from './seed.js'
import { conditions, tryLine } from './statements/shortcut.js'
import { trialRoute } from './statements/map.js'

export { shortcuts } from './map.js'

export function shortcutSpots(lattice) {
  const lanes = new Set((lattice.glades ?? []).filter((g) => g.type === 'shortcut').flatMap(corridor))
  return lattice.cells.filter((c) => lanes.has(c.lane)).map((c) => c.key)
}

// Try once per approach, when the fork sign appears. Both routes start at
// the rider's current cell and finish at the centre after the merge.
export function approach(fork, state, snap, at, near, reach = 78) {
  if (!fork || snap.line || at.down || !state.mind.map || state.checked === fork.i) return null
  const gap = fork.enter - snap.d
  if (gap <= 0 || gap >= reach) return null
  const { stride } = state.mind.map
  const start = Math.floor(snap.d / STEP / stride) * stride
  const { gate, end, side, ...window } = crossing(fork, stride)
  const lane = nearest(state.mind.map, at.lane)
  if (gate - start < Math.abs(side - lane)) return null
  const traffic = near.filter(
    (n) => n.along > 0 && n.along <= gap && (snap.lateral + n.across) * fork.side >= forkTrigger,
  )
  return {
    ...window,
    from: cellId(start, lane),
    to: cellId(end, CENTRE_LANE),
    entry: cellId(gate, side),
    hops: (end - start) / stride,
    step: fork.step,
    traffic: traffic.length,
  }
}

// Leave dry glides at their seeded prices. Stage the entrance and hazards
// together on the rider's graph, plan, then discard even a successful trial.
export async function whatIf(engine, mind, proposal, risk) {
  if (!isOpen(mind) || !mind.map || !proposal) return null
  const { from, to, entry, base, unit, step, traffic, lanes, first, last, d, x, threshold } = proposal
  const laneWidth = GLADE_LANES[1] - GLADE_LANES[0]
  // Charge a recovery per full-to-unsteady loss of balance. Traversing
  // the icy station for longer costs more, even with the same belief.
  const recovery = branch.shortcut.recovery * (1 - risk)
  const loss = ((step * laneWidth * branch.shortcut.drain) / (1 - wipeout.unsteady)) * recovery
  return engine.transaction(
    mind.handle,
    async (tx) => {
      const facts = await tx.call(conditions, {
        runs: [mind.run],
        lanes,
        first,
        last,
        d,
        x,
        threshold,
        unit,
        traffic,
        recovery,
        loss,
        weave: clamp((0.5 - risk) / (0.5 - 0.4), 0, 1),
      })
      if (!facts?.length) return null
      const { prices, ice, penalty } = facts[0]
      const cost = base + penalty + ice * loss
      const edges = { [entry + ':' + (first - 1)]: unit + penalty }
      for (const [station, price] of prices) edges[entry + ':' + station] = price
      if ((await tx.call(tryLine, { keys: Object.keys(edges), prices: edges })) === null) return null
      const route = await tx.call(trialRoute, { from, to })
      if (!route?.length) return null
      // Every piste route has one hop per map step. The shortcut includes
      // all stations, even on a coarse map, and crosses twice.
      const out = { cost, weight: route[0].weight, take: route[0].hops > proposal.hops, ice, penalty, base }
      if (!globalThis.SCRATCH_TRIAL) return out
      // SCRATCH: price the cut out for the piste route, and at nothing for the way there and back.
      const keys = Object.keys(edges)
      const at = async (price) => {
        await tx.call(tryLine, { keys, prices: Object.fromEntries(keys.map((k) => [k, price])) })
        return (await tx.call(trialRoute, { from, to }))[0]
      }
      const piste = (await at(1000)).weight
      // The cut's own edges at zero leave the approach and the return.
      const free = await at(0)
      const cut = free.weight + Object.values(edges).reduce((a, b) => a + b, 0)
      return { ...out, piste, cut, saving: piste - cut, freeHops: free.hops, hops: proposal.hops, traffic }
    },
    { rollback: true },
  )
}
