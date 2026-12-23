// The heat event graph of one heat in the game (#64, #65, #66), loaded lazily with ?relate=1 so
// neither the graph nor its statements reach the offline file. It opens with the heat, takes new
// events once a frame, answers the storyteller's reads, and at the results reads the result rows
// once and frees the graph.
import { ask, closeHeatGraph, flush, FLUSH_SKIP_MS, openHeatGraph } from './heat-graph.js'
import { meter } from './scheduler.js'
import { results, stories } from './statements/heat-graph.js'
import { readResults, resultStory, storyHtml } from './result-story.js'

// Without a live reader, spend at most one millisecond per frame on average
// on the backlog, leaving the other half of the 2 ms allowance for minds.
const BATCH = 32
const BACKGROUND_MS = 1
// Bound the delay before serving the next live batch even on a slow device.
// At 30 fps this leaves room for the next half-second poll before a story ages out.
const MAX_WAIT = 30

// The storyteller issues its four reads together with a single params
// object. Send one message for that poll. Never reuse an earlier result.
function storyReader(graph) {
  const polls = new WeakMap()
  let events = 0
  let splits = 0
  let lastPass = -Infinity
  let lastSplit = -Infinity
  let furthestMark = -Infinity
  let leftRange = false
  return async (name, params) => {
    if (!graph.engine.stories || !params || !Object.hasOwn(stories, name)) return ask(graph, name, params)
    if (graph.closed || graph.engine.failed) return null
    if (!polls.has(params)) {
      // Every story is dated by an overtake or a split strictly after
      // 'since'. Check only newly committed log entries. While a batch is
      // in flight always ask the worker, where the read waits for the write.
      while (events < graph.events) {
        const entry = graph.heat.events[events++]
        if (entry.kind === 'overtake') lastPass = Math.max(lastPass, entry.t)
        if (entry.kind === 'exit' || entry.kind === 'sweep') leftRange = true
      }
      while (splits < graph.splits) {
        const split = graph.heat.splits[splits++]
        lastSplit = Math.max(lastSplit, split.t)
        furthestMark = Math.max(furthestMark, split.mark)
      }
      // A comeback needs a range exit, a swing the mark after a range.
      // Before either, only a pass can date a story. Without range marks
      // stay conservative and send every poll with a fresh split.
      const beforeRange =
        !leftRange && params.ranges?.length && params.ranges.every((range) => range.after > furthestMark)
      const latest = beforeRange ? lastPass : Math.max(lastPass, lastSplit)
      if (!graph.busy && (events || splits) && Number.isFinite(params.since) && latest <= params.since)
        return []
      polls.set(params, graph.engine.stories(graph.handle, params))
      queueMicrotask(() => polls.delete(params))
    }
    return (await polls.get(params))?.[name] ?? null
  }
}

// -> the session, or null when the graph could not open.
export async function openHeatSession(engine, heat) {
  const graph = await openHeatGraph(engine, heat)
  if (!graph) return null
  const pending = () => heat.events.length - graph.events + heat.splits.length - graph.splits
  let wait = 0
  let live = true
  const { frame } = meter(engine)
  let mark = frame()
  const failed = (error) => {
    console.warn('Heat graph closed', error)
    return null
  }
  return {
    get handle() {
      return graph.handle
    },
    get events() {
      return graph.events
    },
    ask: storyReader(graph),
    // spent: what the frame has already spent on Relate; a busy frame skips (FLUSH_SKIP_MS).
    // A slow transaction uses later frames' allowances too. On a change
    // of reader, give the new queue its first opportunity immediately.
    async flush(spent, listening = true) {
      // With a worker the frame paid only for messages, whatever the minds had the worker do. Its
      // time is still repaid below, so a slow device gets a flush in turn and not a stream of them.
      const now = frame()
      if (engine.pageTime) spent = now - mark
      mark = now
      if (live !== listening) wait = 0
      live = listening
      if (wait > 0 && --wait > 0) return false
      if (!live && pending() < BATCH) return false
      const before = engine.elapsed()
      const wrote = await flush(graph, spent, BATCH).catch(failed)
      if (wrote) {
        const cost = engine.elapsed() - before
        wait = live ? Math.min(MAX_WAIT, cost / FLUSH_SKIP_MS) : cost / BACKGROUND_MS
      }
      return wrote
    },
    // Writes every event so far, reads the result rows once, and frees the graph. Resolves to
    // { moments, headToHead, places, html }, or null if the graph failed. finish: the final place.
    async results(finish, snapshot) {
      try {
        // Yield between bounded transactions if the last part of the race was busy.
        do {
          const wrote = await flush(graph, 0, BATCH)
          if (wrote === null) return null
          if (wrote && !pending()) break
          await new Promise((resolve) => setTimeout(resolve, 4))
        } while (true)
        // The last pass may still have been queued at the finishing line.
        // Freeze the debug view only after that final transaction.
        if (snapshot) await snapshot(graph.handle)
        // The field has finished. Read one consistent result snapshot in
        // the same kind of transaction as the final load. The live 8 ms
        // deadline still applies to the storyteller while the riders race.
        const rows = await engine.transaction(graph.handle, (tx) =>
          readResults((name, params) => tx.call(results[name], params)),
        )
        if (!rows) return null
        const story = resultStory(rows, heat)
        return { ...story, html: storyHtml(story, heat, finish) }
      } catch (error) {
        return failed(error)
      } finally {
        await closeHeatGraph(graph)
      }
    },
    close: () => closeHeatGraph(graph),
  }
}
