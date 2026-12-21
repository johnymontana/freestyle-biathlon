// The heat event graph of one heat in the game (#64, #65, #66), loaded lazily with ?relate=1 so
// neither the graph nor its statements reach the offline file. It opens with the heat, takes new
// events once a frame, answers the storyteller's reads, and at the results reads the result rows
// once and frees the graph.
import { ask, closeHeatGraph, flush, openHeatGraph } from './heat-graph.js'
import { readResults, resultStory, storyHtml } from './result-story.js'

// -> the session, or null when the graph could not open.
export async function openHeatSession(engine, heat) {
  const graph = await openHeatGraph(engine, heat)
  if (!graph) return null
  const failed = (error) => {
    console.warn('Heat graph closed', error)
    return null
  }
  return {
    ask: (name, params) => ask(graph, name, params),
    // spent: what the frame has already spent on Relate; a busy frame skips (FLUSH_SKIP_MS).
    // After the storyteller gives up on live lookups there is no reader until
    // results. Coalesce the backlog, without leaving a whole heat for results.
    flush(spent, listening = true) {
      if (!listening && heat.events.length - graph.events + heat.splits.length - graph.splits < 32)
        return Promise.resolve(false)
      return flush(graph, spent).catch(failed)
    },
    // Writes every event so far, reads the result rows once, and frees the graph. Resolves to
    // { moments, headToHead, places, html }, or null if the graph failed. finish: the final place.
    async results(finish) {
      try {
        while ((await flush(graph, 0)) === false) await new Promise((resolve) => setTimeout(resolve, 4))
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
