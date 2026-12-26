// What a start may wait for Relate, in ms (ADR 0062). Nothing else of a start does.
export const SEND_MS = 400

// One start of a heat with rivals. `load()` resolves to the race engine or null. `files` (./files.js) are
// the downloads it reads. `signal` is the scene's: aborting it ends the start.
// With `early` the engine works on the minds beside the course's drawing, else after it: an engine that
// has not opened a field yet would slow that drawing by a second.
// The minds may open until end(), which the page calls as the first rider leaves the start. The course
// and the countdown do not wait for them, and the heat is the same whenever before that they came.
export function heatStart({
  load,
  files,
  signal,
  early = true,
  ms = SEND_MS,
  now = () => performance.now(),
}) {
  const own = new AbortController()
  const end = () => own.abort()
  const over = new Promise((resolve) => own.signal.addEventListener('abort', () => resolve(null)))
  signal.addEventListener('abort', end, { once: true })
  if (signal.aborted) end()
  let drawn
  const course = new Promise((resolve) => (drawn = resolve))
  // The course has the connection to itself while it loads. Files that an earlier visit left in the
  // browser are in within a moment after that.
  const beside = early && files.done
  const opening = Promise.race([beside || course, over])
    .then(() => !own.signal.aborted && (files.done || files.load()))
    .then((all) => (all && !own.signal.aborted ? load() : null))
  let asked
  const sent = new Promise((resolve) => (asked = resolve))
  let waited = 0
  return {
    // How long this start has waited for Relate, in ms.
    get waited() {
      return waited
    },
    // Aborted once the heat goes on without what is not open. Minds that open later are closed.
    signal: own.signal,
    // The engine for this heat, or null when it is to go without one.
    engine: Promise.race([opening, over]).catch((error) => (console.warn('Relate unavailable', error), null)),
    // Says that the engine has been asked for all that `minds` needs.
    asked,
    // Before the course loads. Drawing it can hold the page for seconds, in which the engine works on
    // `minds` if it was asked before.
    async send(minds) {
      if (!beside) return
      const from = now()
      let timer
      const late = new Promise((resolve) => (timer = setTimeout(resolve, ms)))
      await Promise.race([sent, minds, over, late]).catch(() => {})
      clearTimeout(timer)
      waited = now() - from
    },
    // The course is on the screen.
    drawn,
    end,
  }
}
