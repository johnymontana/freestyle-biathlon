// The heat event graph (#64): every event and split of one heat in a small relate, so stories
// that span riders and time become queries. It reads heat.events and heat.splits and never
// changes how the heat records them. Replay never reads it.
import { closeOnce, isOpen, openSeeded } from './seed.js'
import * as catalog from './statements/heat-graph.js'

// A frame that has already spent this much on Relate leaves its events for the next flush.
export const FLUSH_SKIP_MS = 2

// Sample parameters that run each read once while the graph is empty, so the first ask is warm.
const warmParams = { mark: 0, t: 0, rider: '', since: 0, ranges: [] }

// -> the graph, or null when Relate is off or has failed. `engine` is what loadRelate() resolves
// to; `heat` is a Heat from src/heat.js.
export async function openHeatGraph(engine, heat) {
  const riders = heat.riders.map((r) => ({ id: r.id, name: r.name, player: r === heat.player }))
  const handle = await openSeeded(engine, [
    ...catalog.schema.map((statement) => [statement]),
    [catalog.loadRiders, { riders }],
    ...Object.values(catalog.reads).map((statement) => [statement, warmParams]),
  ])
  // events and splits count what has been written.
  return (
    handle && { engine, handle, heat, tails: new Set(), events: 0, splits: 0, busy: false, closed: false }
  )
}

const eventParams = ({ seq, t, d, x, kind, msg, score, rider }) => ({ seq, t, d, x, kind, msg, score, rider })
const splitParams = ({ rider, mark, d, t }) => ({ rider, mark, d, t })

// Writes the events and splits added since the last flush in one transaction, once a frame after
// physics. Resolves to true when written or nothing was new, false when skipped, and null once the
// engine has failed or the graph is closed. A write that throws closes the graph and rejects once,
// so a bad batch is not re-sent every frame.
// `spentMs` is what the frame has already spent on Relate; the caller reads engine.spent().
// A session without a live reader can bound work per transaction and catch up at results.
export async function flush(graph, spentMs = 0, limit = Infinity) {
  if (!isOpen(graph)) return null
  if (graph.busy || spentMs >= FLUSH_SKIP_MS) return false
  const { engine, handle, heat } = graph
  const events = heat.events.slice(graph.events, graph.events + limit)
  const splits = heat.splits.slice(graph.splits, graph.splits + limit - events.length).map(splitParams)
  if (!events.length && !splits.length) return true
  graph.busy = true
  try {
    const written = await engine.transaction(handle, async (tx) => {
      // Each batch extends a rider's chain at most once. Event order across riders
      // is the heat's seq, independent of the order the rows reach the store.
      const counts = new Map()
      const batches = []
      for (const event of events) {
        const { rider, ...properties } = eventParams(event)
        if (!graph.tails.has(rider)) {
          if ((await tx.call(catalog.insertEvent, { rider, ...properties })) === null) return null
          graph.tails.add(rider)
          continue
        }
        const i = counts.get(rider) ?? 0
        ;(batches[i] ??= []).push({ rider, properties })
        counts.set(rider, i + 1)
      }
      for (const batch of batches) {
        const write =
          batch.length === 1 ? tx.call(catalog.appendOne, batch[0]) : tx.call(catalog.appendEvent, { batch })
        if ((await write) === null) return null
      }
      for (const { seq, passed } of events) {
        if (passed != null && (await tx.call(catalog.linkPassed, { seq, passed })) === null) return null
      }
      return splits.length ? tx.call(catalog.loadSplits, { splits }) : true
    })
    if (written === null) return null
    graph.events += events.length
    graph.splits += splits.length
    return true
  } catch (error) {
    await closeHeatGraph(graph)
    throw error
  } finally {
    graph.busy = false
  }
}

// Runs the read statement `name` from statements/heat-graph.js. Resolves to its rows, or null once
// the engine has failed or the graph is closed. Waits for a flush in progress.
export async function ask(graph, name, params = {}) {
  // Own keys only, so a name such as 'constructor' is refused rather than sent to the engine.
  if (!Object.hasOwn(catalog.reads, name)) throw new Error(`unknown heat graph read ${name}`)
  const statement = catalog.reads[name]
  if (!isOpen(graph)) return null
  return graph.engine.call(graph.handle, statement, params)
}

// Frees the relate once the results and the career write have read it. Waits for a flush in
// progress, and frees the handle once however often it is called.
export async function closeHeatGraph(graph) {
  return closeOnce(graph?.engine, graph)
}
