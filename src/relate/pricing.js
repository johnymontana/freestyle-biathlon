// What a belief does to the prices on a rider's own map (#50). The page prices the map it seeds,
// and the race worker each change a turn records, so this imports nothing of the game.
import { cellId, LANES } from './lanes.js'
import { isOpen } from './seed.js'
import { changeCost } from './statements/map.js'

export const nearest = ({ lanes }, lane) =>
  lanes.reduce((a, b) => (Math.abs(a - lane) <= Math.abs(b - lane) ? a : b))
const effect = { ice: 1, well: 2, powder: 0.3, goodLine: -0.3 }

const mapped = (grid, station, lane) =>
  cellId(Math.min(grid.last, Math.ceil(station / grid.stride) * grid.stride), nearest(grid, lane))

// Where a belief is priced on this map and by how much, for recordSnow. A cell of null has no price.
export const priceOf = (grid, { station, lane, kind }) => ({
  cell: grid && lane < LANES.length ? mapped(grid, station, lane) : null,
  weight: grid?.blind ? null : effect[kind],
})

// Project snow onto the destination of the coarse step that crosses it.
// Group kinds per cell so the query only visits each incoming edge once.
export function prices(grid, beliefs) {
  const byId = new Map()
  for (const { station, lane, kind, conf } of beliefs) {
    if (lane >= LANES.length || !Object.hasOwn(effect, kind)) continue
    const id = mapped(grid, station, lane)
    if (!byId.has(id)) byId.set(id, { id, factors: {} })
    // Exercise the same cells and incoming edges in a paced control.
    if (grid.blind) continue
    const f = byId.get(id).factors
    const price = 1 + effect[kind] * conf
    f[kind] = (effect[kind] > 0 ? Math.max : Math.min)(f[kind] ?? 1, price)
  }
  return byId
}

// With mind.reprices off no decision reads a price, so there is nothing to write. That is a success:
// callers take null for a failed write.
export async function repriceMany(engine, mind, beliefs) {
  if (!isOpen(mind)) return null
  if (mind.reprices === false) return true
  if (!mind.map) return null
  const changes = [...prices(mind.map, beliefs).values()]
  if (!changes.length) return true
  return (await engine.call(mind.handle, changeCost, { changes })) && true
}

export const reprice = (engine, mind, spot, kind, conf) =>
  repriceMany(engine, mind, [{ ...spot, kind, conf }])
