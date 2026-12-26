// What a start gives Relate (ADR 0062): the time while the course loads and this many milliseconds
// more. It is under the second that a start may wait, so that a late timer on a slow device stays
// within it.
export const START_MS = 900
// How much of it may go before the course loads.
export const SEND_MS = 400

// One start of a heat with rivals. `load(signal)` resolves to the race engine or null. `files`
// (./files.js) are the downloads it reads. `signal` is the scene's: aborting it ends every wait.
// `card` says that the line-up card will hold the countdown once the course is in (../prerace/). Then
// all of Relate's work waits for the card, since beside the course it would slow the drawing down, and
// goes on until the player presses Start.
export function heatStart({
  load,
  files,
  signal,
  card = false,
  ms = START_MS,
  now = () => performance.now(),
}) {
  const from = now()
  const own = new AbortController()
  const end = () => own.abort()
  const over = new Promise((resolve) => own.signal.addEventListener('abort', () => resolve(null)))
  signal.addEventListener('abort', end, { once: true })
  if (signal.aborted) end()
  // The downloads the browser has kept from another visit are in within a moment.
  const take = () => !own.signal.aborted && (files.done || files.load())
  let drawn
  const course = new Promise((resolve) => (drawn = resolve))
  const ready = Promise.resolve(card ? Promise.race([course, over]).then(take) : take())
  const opening = ready.then((all) => (all && !own.signal.aborted ? load(own.signal) : null))
  let asked
  const sent = new Promise((resolve) => (asked = resolve))
  let left = ms
  let waited = 0
  let minds
  // Waits for `work` as long as the start may, and at most `most` ms. Resolves to whether it is over.
  async function wait(work, most = left) {
    const began = now()
    let timer
    const late = new Promise((resolve) => (timer = setTimeout(resolve, Math.max(0, most), false)))
    const came = await Promise.race([work.then(() => true), over, late])
    clearTimeout(timer)
    left -= now() - began
    return !!came
  }
  // What opens after this is closed again.
  async function rest() {
    const began = now()
    if (!(await wait(minds))) end()
    waited += now() - began
  }
  return {
    // The time this start has spent on Relate, in ms: from here until the course could load, with what the
    // page itself did for Relate then, and once it was in.
    get waited() {
      return waited
    },
    // Aborted once the start goes on without Relate. What opens later is closed, not attached.
    signal: own.signal,
    // The engine for this heat, or null when it is to go without one.
    engine: Promise.race([opening, over]).catch(() => null),
    // Says that the engine has been asked for all that `work` needs.
    asked,
    // Before the course loads. Drawing it can hold the page for seconds, in which the engine works on
    // `work`, the riders' minds, if it was asked before. Files that are not in by now would come too
    // late for this heat, so it goes without Relate and they leave the connection to the course.
    async send(work) {
      minds = Promise.resolve(work).catch((error) => console.warn('Relate unavailable', error))
      if (card) return
      if (!(await wait(ready, SEND_MS))) {
        end()
        files.pause()
      } else await wait(Promise.race([sent, minds]), SEND_MS - (ms - left))
      waited = now() - from
    },
    // The course is in: waits for the minds for what is left of the time.
    land: () => (card ? drawn() : rest()),
    // The player presses Start on the card: minds that are opening get the same time, and a download
    // none.
    go: () => (files.done ? rest() : end()),
  }
}
