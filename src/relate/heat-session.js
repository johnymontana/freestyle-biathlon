// The heat event graph of one heat in the game (#64, #65), loaded lazily with ?relate=1 so
// neither the graph nor its statements reach the offline file. It opens with the heat, takes new
// events once a frame and answers the storyteller's reads.
import { ask, closeHeatGraph, flush, openHeatGraph } from './heat-graph.js'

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
    flush: (spent) => flush(graph, spent).catch(failed),
    close: () => closeHeatGraph(graph),
  }
}
