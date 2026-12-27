// A single, in-memory engine for all the race graphs. Career storage is independent.
import { createEngine } from './engine.js'
import { start } from './boot.js'
import { raceHost } from './race-host.js'

const started = start().then((module) => {
  const engine = createEngine(module)
  engine.onFailure(() => self.postMessage({ failed: true }))
  return { engine, dispatch: raceHost(engine) }
})
// Every request reports the failure to the page. One before the first request is no error of its own.
started.catch(() => {})
self.onmessage = async ({ data }) => {
  const { id } = data
  let host
  const samples = []
  try {
    host = await started
    const result = await host.dispatch(data, samples)
    const response = { id, result, sample: samples[0], took: host.engine.spent() }
    const name = data.op === 'readSnapshot' ? data.steps[0]?.[0] : data.statement
    if (name && /^(graph|inspect)\./.test(name)) response.memory = host.engine.memoryBytes()
    self.postMessage(response)
  } catch (error) {
    self.postMessage({
      id,
      sample: samples[0],
      error: String(error.message ?? error),
      took: host?.engine.spent() ?? 0,
    })
  }
}
