// A single, in-memory engine for all the race graphs. Career storage is independent.
import { createEngine } from './engine.js'
import { start } from './boot.js'
import { raceHost } from './race-host.js'

const started = start().then((module) => {
  const engine = createEngine(module)
  engine.onFailure(() => self.postMessage({ failed: true }))
  return { engine, dispatch: raceHost(engine) }
})
self.onmessage = async ({ data }) => {
  const { id } = data
  let host
  const samples = []
  try {
    host = await started
    const result = await host.dispatch(data, samples)
    const memory = /^(graph|inspect)\./.test(data.statement) ? host.engine.memoryBytes() : undefined
    self.postMessage({ id, result, memory, sample: samples[0], took: host.engine.spent() })
  } catch (error) {
    self.postMessage({
      id,
      sample: samples[0],
      error: String(error.message ?? error),
      took: host?.engine.spent() ?? 0,
    })
  }
}
