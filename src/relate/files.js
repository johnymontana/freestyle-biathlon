// Asks the service worker of an installed game, when there is one, to save Relate for play offline:
// the worker in charge, and one of a newer release that waits for the windows to close.
export async function saveOffline(workers = navigator.serviceWorker) {
  const { active, waiting } = (await workers?.ready) ?? {}
  for (const worker of [active, waiting]) worker?.postMessage({ type: 'relate' })
}

// Holds the list that a visit last had whole. The names in it change with a release.
const KEY = 'glacier.relate.v1'

// The files a heat's Relate needs, fetched one at a time into the browser's cache before a start
// asks for them (ADR 0062). They are not run or compiled here. `list` is their addresses; onDone()
// hears once that all of it is in. `store` is localStorage or null.
export function relateFiles(
  list,
  { get = (...args) => fetch(...args), onDone = () => {}, store = null } = {},
) {
  let left = [...list]
  let look = false
  try {
    look = store?.getItem(KEY) === list.join(' ')
  } catch {
    // No storage: every visit reads the files.
  }
  let job = null
  let failed = false
  // Whether the browser has a file, without reading it. One that it holds only in part does not count.
  async function has(file, signal) {
    try {
      const response = await get(file, { cache: 'only-if-cached', mode: 'same-origin', signal })
      await response.body?.cancel()
      return response.ok
    } catch {
      return false
    }
  }
  function whole() {
    try {
      store?.setItem(KEY, list.join(' '))
    } catch {
      // Full or blocked: the next visit reads the files.
    }
    onDone()
  }
  async function run(signal) {
    // An earlier visit had them all. To read 17 MB back, one file after another, can take longer than
    // a start may wait, so only ask for them, all at once. The browser logs an error for each file that
    // is gone, which is why a first visit does not ask.
    if (look) {
      const here = await Promise.all(left.map((file) => has(file, signal)))
      if (signal.aborted) return
      look = false
      left = left.filter((_, i) => !here[i])
      if (!left.length) whole()
    }
    while (left.length) {
      const response = await get(left[0], { priority: 'low', signal })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      // The body has to arrive whole for the browser to keep it.
      await response.blob()
      if (signal.aborted) return
      left.shift()
      if (!left.length) whole()
    }
  }
  function pause() {
    job?.stop.abort()
    job = null
  }
  // Goes on from the first file that is not in yet. Resolves to whether they all are. A failure is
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
          return !left.length
        })
    }
    return job.in
  }
  return {
    get done() {
      return !left.length
    },
    load,
    // Leaves the connection to a scene that loads. The file under way starts again later.
    pause,
    // After the scene: what failed is left to the next start of a heat.
    resume: () => failed || load(),
  }
}
