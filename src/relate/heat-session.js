// The heat event graph of one heat in the game (#64, #65, #66), loaded lazily with ?relate=1 so
// neither the graph nor its statements reach the offline file. It opens with the heat, takes new
// events once a frame, answers the storyteller's reads, and at the results reads the result rows
// once and frees the graph.
import { ask, closeHeatGraph, flush, openHeatGraph } from './heat-graph.js'
import { readResults, resultStory, storyHtml } from './result-story.js'

// Without a live reader, spend at most one millisecond per frame on average
// on the backlog, leaving the other half of the 2 ms allowance for minds.
const BATCH = 32
const BACKGROUND_MS = 1

// -> the session, or null when the graph could not open.
export async function openHeatSession(engine, heat) {
  const graph = await openHeatGraph(engine, heat)
  if (!graph) return null
  const pending = () => heat.events.length - graph.events + heat.splits.length - graph.splits
  let debt = 0
  const failed = (error) => {
    console.warn('Heat graph closed', error)
    return null
  }
  return {
    ask: (name, params) => ask(graph, name, params),
    // spent: what the frame has already spent on Relate; a busy frame skips (FLUSH_SKIP_MS).
    // A slow batch borrows from later frames. Keep any excess in the heat's
    // own log. Live reads always get the ordinary flush with the 2 ms skip.
    async flush(spent, listening = true) {
      if (listening) return flush(graph, spent).catch(failed)
      debt = Math.max(0, debt - BACKGROUND_MS)
      if (debt || pending() < BATCH) return false
      const before = engine.elapsed()
      const wrote = await flush(graph, spent, BATCH).catch(failed)
      if (wrote) debt = engine.elapsed() - before
      return wrote
    },
    // Writes every event so far, reads the result rows once, and frees the graph. Resolves to
    // { moments, headToHead, places, html }, or null if the graph failed. finish: the final place.
    async results(finish) {
      try {
        // Yield between bounded transactions if the last part of the race was busy.
        do {
          const wrote = await flush(graph, 0, BATCH)
          if (wrote === null) return null
          if (wrote && !pending()) break
          await new Promise((resolve) => setTimeout(resolve, 4))
        } while (true)
        const rows = await readResults((name, params) => ask(graph, name, params))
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
