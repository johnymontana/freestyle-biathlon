// The debug overlay takes a snapshot only when the scheduler grants it a turn.
// Use graph keys for the layout. A rebuilt paddock can assign different storage
// ids to exactly the same riders, claims and spots.
import { STEP } from '../terrain.js'
import { cellId, LANES } from './lattice.js'
import * as catalog from './statements/graph-view.js'

function snapshot(row, ms, bytes) {
  if (!row) return null
  const index = new Map()
  const nodes = row.nodes.map(({ id, labels: [label], properties: props }) => {
    if (label === 'MCell') {
      props.station = Math.floor(props.id / LANES.length)
      props.lane = props.id % LANES.length
    }
    const key = props.key ?? props.id ?? props.seq ?? props.i ?? props.name
    const node = { id: label + ':' + key, label, props }
    index.set(id, node)
    return node
  })
  const edges = row.edges.map(({ start_node, end_node, type, properties: props }) => {
    const a = index.get(start_node)
    const b = index.get(end_node)
    if (type === 'ABOUT') {
      a.props.station = b.props.station
      a.props.lane = b.props.lane
    }
    return { id: a.id + '>' + type + '>' + b.id, from: a.id, to: b.id, type, props }
  })
  return { nodes, edges, ms, bytes }
}

function worldWindow(d) {
  return { lo: Math.max(0, Math.ceil((d - 60) / STEP)), hi: Math.floor((d + 60) / STEP) }
}

// The heat view only follows events. Compare committed counts, since an
// event in the simulation can still be queued for the next worker flush.
export function unchangedGraph(previous, source) {
  if (!previous || previous.handle !== source.handle || previous.engine !== source.engine) return false
  if (source.id === 'heat') return source.events != null && previous.events === source.events
  if (source.id === 'paddock') return previous.racing && source.racing
  if (source.id !== 'world') return false
  const a = worldWindow(previous.d)
  const b = worldWindow(source.d)
  return a.lo === b.lo && a.hi === b.hi
}

export async function readGraph(panel, { engine, handle, d, station, field, career }, previous) {
  if (panel === 'career') {
    const store = await career?.open()
    if (!store || store.status === 'none') return null
    const [row] = (await store.call(catalog.career.name, { field })) ?? []
    return snapshot(row, row?.ms, row?.bytes)
  }
  if (!engine || handle == null || !Object.hasOwn(catalog, panel)) return null
  let params, overlap
  if (panel === 'world') {
    params = worldWindow(d)
    // Course cells are immutable. Keep the overlap only on a forward move
    // in the same store. The old upper boundary supplies new outgoing edges.
    if (previous?.handle === handle && previous.engine === engine && d >= previous.d) {
      const boundary = worldWindow(previous.d).hi
      if (boundary > params.lo) {
        overlap = previous.nodes.filter(({ props }) => props.station >= params.lo && props.station < boundary)
        params.lo = boundary
      }
    }
  } else if (panel === 'mind') {
    params = { s: station, first: cellId(station, 0), last: cellId(station + 5, LANES.length - 1) }
  }
  const samples = []
  const [row] = (await engine.call(handle, catalog[panel], params, samples)) ?? []
  const result = snapshot(row, samples[0] ?? null, engine.memoryBytes?.() ?? null)
  if (overlap && result) {
    // Both lists start at the highest station. Previously clipped items
    // stay behind the cut. A retained GLIDE always ends one station ahead.
    result.nodes = result.nodes.concat(overlap).slice(0, 150)
    const ids = new Set(result.nodes.map((n) => n.id))
    result.edges = result.edges.concat(previous.edges.filter((e) => ids.has(e.from))).slice(0, 300)
  }
  return result
}
