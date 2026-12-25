// What a start gives Relate (ADR 0062): from the click until the course is in, and then at most
// this many milliseconds more. It is under the second that a start may wait, so that a late timer
// on a slow device stays within it.
export const START_MS = 900

// One start of a heat with rivals. `load(signal)` resolves to the race engine or null. `files`
// (./files.js) are the downloads it reads, held back while the course loads if they are not all in
// yet. `signal` is the scene's: aborting it ends the wait.
export function heatStart({ load, files, signal, ms = START_MS }) {
  const own = new AbortController()
  const end = () => own.abort()
  const over = new Promise((resolve) => own.signal.addEventListener('abort', () => resolve(null)))
  signal.addEventListener('abort', end, { once: true })
  if (signal.aborted) end()
  let landed
  const ready = files.done ? Promise.resolve(true) : new Promise((resolve) => (landed = resolve))
  const opening = ready.then((all) => (all && !own.signal.aborted ? load(own.signal) : null))
  return {
    // Aborted once the start goes on without Relate. What opens later is closed, not attached.
    signal: own.signal,
    // The engine for this heat, or null once it is too late for one.
    engine: Promise.race([opening, over]).catch(() => null),
    // The course is in: waits for `work`, the riders' minds, for as long as a start may.
    async land(work) {
      landed?.(files.load())
      const timer = setTimeout(end, ms)
      await Promise.race([work, over])
      clearTimeout(timer)
    },
  }
}
