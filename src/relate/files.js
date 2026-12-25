// The files a heat's Relate needs, fetched one at a time into the browser's cache before a start
// asks for them (ADR 0062). They are not run or compiled here. `list` is their addresses.
export function relateFiles(list, get = (url, options) => fetch(url, options)) {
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
