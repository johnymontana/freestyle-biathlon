// A signed shortcut (#206). The fork has one narrow centre line, so it
// contributes one unpriced glide, crossing the same stations as the piste.
// Dijkstra pays the full approach to the gate and compares both routes.
import { STEP, clamp } from '../terrain.js'
import { wipeout } from '../race.js'
import { branch, forkTrigger } from '../speed.js'
import { cellId, CENTRE_LANE, GLADE_LANES } from './lattice.js'
import { corridor, forkSpan, forkWindow, nearest, shortcutLane } from './map.js'
import { isOpen } from './seed.js'
import { conditions, tryLine } from './statements/shortcut.js'
import { trialRoute } from './statements/map.js'

export function shortcutSpots(lattice) {
  const lanes = new Set((lattice.glades ?? []).filter((g) => g.type === 'shortcut').flatMap(corridor))
  return lattice.cells.filter((c) => lanes.has(c.lane)).map((c) => c.key)
}

// At load time sum the centre glides of each signed shortcut. The fast
// profile prices skiing time, before the mind prices the risk of a fall.
export function shortcuts(lattice) {
  const out = new Map()
  for (const g of lattice.glades) {
    if (g.type !== 'shortcut') continue
    const lane = shortcutLane(g.i)
    let time = 0
    let count = 0
    for (const e of lattice.edges) {
      if (lattice.cells[e.from].lane !== lane || lattice.cells[e.to].lane !== lane) continue
      time += e.fast
      count++
    }
    if (count) out.set(g.i, { ...g, lane, lanes: corridor(g), step: time / count })
  }
  return out
}

// Try once per approach, when the fork sign appears. Both routes start at
// the rider's current cell and finish at the centre after the merge.
export function approach(fork, state, snap, at, near) {
  if (!fork || snap.line || at.down || !state.mind.map || state.checked === fork.i) return null
  const gap = fork.enter - snap.d
  if (gap <= 0 || gap >= 78) return null
  const { stride } = state.mind.map
  const start = Math.floor(snap.d / STEP / stride) * stride
  const { gate, end, side } = forkSpan(fork, stride)
  const lane = nearest(state.mind.map, at.lane)
  if (gate - start < Math.abs(side - lane)) return null
  const traffic = near.filter(
    (n) => n.along > 0 && n.along <= gap && (snap.lateral + n.across) * fork.side >= forkTrigger,
  )
  return {
    from: cellId(start, lane),
    to: cellId(end, CENTRE_LANE),
    hops: (end - start) / stride,
    base: (end - gate) * fork.step,
    step: fork.step,
    traffic: traffic.length,
    ...forkWindow(fork, side),
  }
}

// The fork glide skips several stations. Every ordinary route touches one
// cell per station of this grid, so the length identifies the winning path.
export async function whatIf(engine, mind, proposal, risk) {
  if (!isOpen(mind) || !mind.map || !proposal) return null
  const { from, to, hops, base, step, traffic, lanes, first, last, d, x, threshold } = proposal
  return engine.transaction(
    mind.handle,
    async (tx) => {
      const facts = await tx.call(conditions, { run: mind.run, lanes, first, last, d, x, threshold })
      if (!facts?.length) return null
      const { ice, scars, blocked } = facts[0]
      // A patch can cover several adjacent stations. Estimate the balance
      // lost one fork lane outside the safe strip for the time spent there.
      // A scar is evidence of an actual incident, independent of cell size.
      const laneWidth = GLADE_LANES[1] - GLADE_LANES[0]
      const loss = ice * step * laneWidth * branch.shortcut.drain
      // Price a fall for each full-to-unsteady loss of balance. Beyond
      // that threshold the next bump can bring down the skier.
      const exposure = loss / (1 - wipeout.unsteady)
      // Charge the snow to everyone. Only cautious riders budget an extra
      // recovery for weaving when no straight line is clear. Fade from the
      // rule's rough-snow caution threshold to neutral risk.
      const weave = blocked === lanes.length ? clamp((0.5 - risk) / (0.5 - 0.4), 0, 1) : 0
      const cost = base + (exposure + scars + weave) * branch.shortcut.recovery * (1 - risk) + traffic / 2
      if ((await tx.call(tryLine, { trial: { cost } })) === null) return null
      const route = await tx.call(trialRoute, { from, to })
      if (!route?.length) return null
      return { cost, weight: route[0].weight, take: route[0].hops < hops }
    },
    { rollback: true },
  )
}
