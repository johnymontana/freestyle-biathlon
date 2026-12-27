// Asks the service worker of an installed game, when there is one, to save Relate for play offline:
// the worker in charge, and one of a newer release that waits for the windows to close.
export async function saveOffline(workers = navigator.serviceWorker) {
  const { active, waiting } = (await workers?.ready) ?? {}
  for (const worker of [active, waiting]) worker?.postMessage({ type: 'relate' })
}

// The files a heat's Relate needs, fetched into the browser's cache before a start asks for them
// (ADR 0062). They are not run or compiled here. `list` is their addresses, the engine last; onDone()
// hears once that all of it is in.
export function relateFiles(list, { get = (...args) => fetch(...args), onDone = () => {} } = {}) {
  const left = new Set(list)
  const engine = list.at(-1)
  let job = null
  let failed = false
  async function take(file, signal) {
    const response = await get(file, { priority: 'low', signal })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    // The body has to arrive whole for the browser to keep it.
    await response.blob()
    if (!signal.aborted) left.delete(file)
  }
  // The small ones together and then the engine. One after another they took a second visit, which only
  // reads them back, longer than a start may wait.
  async function run(signal) {
    if (!left.size) return
    await Promise.all([...left].filter((file) => file !== engine).map((file) => take(file, signal)))
    if (!signal.aborted) await take(engine, signal)
    if (!left.size) onDone()
  }
  function pause() {
    job?.stop.abort()
    job = null
  }
  // Goes on with the files that are not in yet. Resolves to whether they all are. A failure is
  // not tried again until the next call.
  function load() {
    if (!job) {
      failed = false
      const stop = new AbortController()
      const mine = (job = { stop })
      mine.in = run(stop.signal)
        .catch((error) => {
          if (stop.signal.aborted) return
          failed = true
          console.warn('Relate not downloaded', error)
        })
        .then(() => {
          if (job === mine) job = null
          return !left.size
        })
    }
    return job.in
  }
  return {
    get done() {
      return !left.size
    },
    load,
    // Leaves the connection to a scene that loads. The files under way start again later.
    pause,
    // After the scene: what failed is left to the next time the riders or the results are up.
    resume: () => failed || load(),
  }
}
