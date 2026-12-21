// A signed shortcut (#206). The fork has one narrow centre line, so it
// contributes one temporary glide, crossing the same stations as the piste.
// Dijkstra pays the full approach to the gate and compares both routes.
import { STEP } from '../terrain.js'
import { branch, forkTrigger } from '../speed.js'
import { cellId, CENTRE_LANE, GLADE_LANES, LANES } from './lattice.js'
import { nearest } from './map.js'
import { isOpen } from './seed.js'
import { conditions, tryLine } from './statements/shortcut.js'
import { shortest } from './statements/map.js'

// A skier can move across the narrow strip before losing balance (#151).
// Share only actual spots on that strip. Scenic and air lines stay private.
function corridor(g) {
  const start = LANES.length + g.i * GLADE_LANES.length
  return GLADE_LANES.flatMap((x, i) => (Math.abs(x) <= branch.shortcut.narrow ? [start + i] : []))
}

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
    const lane = LANES.length + g.i * GLADE_LANES.length + GLADE_LANES.indexOf(0)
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
  const end = Math.ceil(fork.exit / STEP / stride) * stride
  const gate = (Math.ceil(fork.enter / STEP / stride) - 1) * stride
  const side = CENTRE_LANE + fork.side * 2
  const lane = nearest(state.mind.map, at.lane)
  if (gate - start < Math.abs(side - lane)) return null
  const x = LANES[side]
  const traffic = near.filter(
    (n) => n.along > 0 && n.along <= gap && (snap.lateral + n.across) * fork.side >= forkTrigger,
  )
  return {
    from: cellId(start, lane),
    entry: cellId(gate, side),
    to: cellId(end, CENTRE_LANE),
    length: (end - start) / stride + 1,
    base: (end - gate) * fork.step,
    traffic: traffic.length,
    lanes: fork.lanes,
    first: Math.ceil(fork.enter / STEP),
    last: Math.floor(fork.exit / STEP),
    d: fork.enter,
    x,
  }
}

// The fork glide skips several stations. Every ordinary route touches one
// cell per station of this grid, so the length identifies the winning path.
export async function whatIf(engine, mind, proposal, risk) {
  if (!isOpen(mind) || !mind.map || !proposal) return null
  const { from, entry, to, length, base, traffic, lanes, first, last, d, x } = proposal
  return engine.transaction(
    mind.handle,
    async (tx) => {
      const facts = await tx.call(conditions, { run: mind.run, lanes, first, last, d, x })
      if (!facts?.length) return null
      const { ice, scars } = facts[0]
      // Pay a fraction of a shortcut fall for each hazardous station or scar,
      // and half a second to leave space for a rider crossing the gate.
      const cost = base + (ice + scars) * branch.shortcut.recovery * (1 - risk) + traffic / 2
      if ((await tx.call(tryLine, { entry, to, cost })) === null) return null
      const route = await tx.call(shortest, { from, to })
      if (!route?.length) return null
      return { cost, weight: route[0].weight, take: route[0].lanes.length < length }
    },
    { rollback: true },
  )
}
