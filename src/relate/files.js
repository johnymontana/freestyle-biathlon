// Asks the service worker of an installed game, when there is one, to save Relate for play offline:
// the worker in charge, and one of a newer release that waits for the windows to close.
export async function saveOffline(workers = navigator.serviceWorker) {
  const { active, waiting } = (await workers?.ready) ?? {}
  for (const worker of [active, waiting]) worker?.postMessage({ type: 'relate' })
}

// The files a heat's Relate needs, fetched one at a time into the browser's cache before a start
// asks for them (ADR 0062). They are not run or compiled here. `list` is their addresses; onDone()
// hears once that all of it is in.
export function relateFiles(list, { get = (...args) => fetch(...args), onDone = () => {} } = {}) {
  const left = [...list]
  let job = null
  async function run(signal) {
    while (left.length) {
      const response = await get(left[0], { priority: 'low', signal })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      // The body has to arrive whole for the browser to keep it.
      await response.blob()
      if (signal.aborted) return
      left.shift()
      if (!left.length) onDone()
    }
  }
  function pause() {
    job?.stop.abort()
    job = null
  }
  return {
    get done() {
      return !left.length
    },
    // Goes on from the first file that is not in yet. Resolves to whether they all are. A failure
    // is not tried again until the next call.
    load() {
      if (!job) {
        const stop = new AbortController()
        const mine = (job = { stop })
        mine.in = run(stop.signal)
          .catch((error) => {
            if (!stop.signal.aborted) console.warn('Relate not downloaded', error)
          })
          .then(() => {
            if (job === mine) job = null
            return !left.length
          })
      }
      return job.in
    },
    // Leaves the connection to a scene that loads. The file under way starts again later.
    pause,
  }
}
