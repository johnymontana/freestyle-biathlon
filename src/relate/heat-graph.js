// The heat event graph (#64): every event and split of one heat in a small relate, so stories
// that span riders and time become queries. It reads heat.events and heat.splits and never
// changes how the heat records them. Replay never reads it.
import * as catalog from './statements/heat.js'

// A frame that has already spent this much on Relate leaves its events for the next flush.
export const FLUSH_SKIP_MS = 2

// Sample parameters that run each read once while the graph is empty, so the first ask is warm.
const warmParams = { mark: 0, t: 0, rider: '' }

// -> the graph, or null when Relate is off or has failed. `engine` is what loadRelate() resolves
// to; `heat` is a Heat from src/heat.js.
export async function openHeatGraph(engine, heat) {
  if (!engine) return null
  const handle = engine.create()
  if (!handle) return null
  const riders = heat.riders.map((r) => ({ id: r.id, name: r.name, player: r === heat.player }))
  let opened = null
  try {
    opened = await engine.transaction(handle, async (tx) => {
      for (const statement of catalog.schema) if ((await tx.call(statement)) === null) return null
      if ((await tx.call(catalog.loadRiders, { riders })) === null) return null
      for (const statement of Object.values(catalog.reads))
        if ((await tx.call(statement, warmParams)) === null) return null
      return true
    })
  } finally {
    if (!opened) await engine.free(handle)
  }
  if (!opened) return null
  // events and splits count what has been written; unranked holds splits written before their mark ranked.
  return { engine, handle, heat, events: 0, splits: 0, unranked: [], busy: null, closed: false }
}

const eventParams = ({ seq, t, d, x, kind, msg, score, rider }) => ({ seq, t, d, x, kind, msg, score, rider })
const splitParams = ({ rider, mark, d, t, pos }) => ({ key: rider + '@' + mark, rider, mark, d, t, pos })

// Writes the events and splits added since the last flush in one transaction, once a frame after
// physics. Resolves to true when written, false when skipped, null once the engine has failed or
// the graph is closed. A write that throws rolls back, closes the graph, frees it and rejects once,
// so a bad batch is not re-sent every frame.
// `spentMs` is what the frame has already spent on Relate; the caller reads engine.spent().
export function flush(graph, spentMs = 0) {
  if (!graph || graph.closed) return Promise.resolve(null)
  if (graph.busy || spentMs >= FLUSH_SKIP_MS) return Promise.resolve(false)
  const { engine, handle, heat } = graph
  const events = heat.events.slice(graph.events)
  const splits = heat.splits.slice(graph.splits)
  const ranked = graph.unranked.filter((s) => s.pos != null)
  if (!events.length && !splits.length && !ranked.length) return Promise.resolve(true)
  // Parameters are taken now, so a mark ranked while the write is in progress is caught next flush.
  const splitRows = splits.map(splitParams)
  const rankedRows = ranked.map(splitParams)
  const unranked = splits.filter((s, i) => splitRows[i].pos == null)
  const write = engine.transaction(handle, async (tx) => {
    // Events keep the heat's seq, so a late flush stays in order.
    for (const event of events) {
      if ((await tx.call(catalog.insertEvent, eventParams(event))) === null) return null
      if (
        event.passed != null &&
        (await tx.call(catalog.linkPassed, { seq: event.seq, passed: event.passed })) === null
      )
        return null
    }
    if (splitRows.length && (await tx.call(catalog.loadSplits, { splits: splitRows })) === null) return null
    if (rankedRows.length && (await tx.call(catalog.rankSplits, { ranked: rankedRows })) === null) return null
    return true
  })
  graph.busy = write
    .then((written) => {
      if (!written) return null
      graph.events += events.length
      graph.splits += splits.length
      graph.unranked = [...graph.unranked.filter((s) => !ranked.includes(s)), ...unranked]
      return true
    })
    .catch((error) => {
      graph.closed = true
      engine.free(handle)
      throw error
    })
    .finally(() => (graph.busy = null))
  return graph.busy
}

// Runs the read statement `name` from statements/heat.js. Resolves to its rows, or null once the
// engine has failed or the graph is closed. Waits for a flush in progress.
export async function ask(graph, name, params = {}) {
  const statement = catalog.reads[name]
  if (!statement) throw new Error(`unknown heat graph read ${name}`)
  if (!graph || graph.closed) return null
  return graph.engine.call(graph.handle, statement, params)
}

// Frees the relate once the results and the career write have read it. Waits for a flush in progress.
export function closeHeatGraph(graph) {
  if (!graph || graph.closed) return Promise.resolve(null)
  graph.closed = true
  return graph.engine.free(graph.handle)
}
