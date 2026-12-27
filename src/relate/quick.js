// How long the practice (practise in ./minds.js) may take on a device whose heats get minds, in ms from the
// start of the race worker (ADR 0062). It takes 1.8 to 2.4 s on a computer with four cores and 4.9 s or more
// on one core or on a page slowed four times.
export const QUICK_MS = 3500

// Whether this visit's heats get minds. On a slow device opening them holds a start up by seconds, so the
// device has to show itself quick first: the race worker practises while the player looks at the title, the
// riders or the results, and it must be done within `limit` and before the player goes on. A heat that starts
// before that goes without minds, and until its end nothing of Relate runs: the worker is ended. One that
// takes longer than the limit ends the matter for the visit.
//
// open() starts a race worker and resolves to its engine or null. practise(engine, signal) resolves to
// whether it came to its end. `always` is for an address that asks for Relate: every heat gets minds.
export function quickness({
  open,
  practise,
  always = false,
  limit = QUICK_MS,
  now = () => performance.now(),
}) {
  // The engine of the worker that runs, as a promise.
  let engine = null
  let practice = null
  let done = false
  let over = false
  const load = () => (engine ??= open())
  function stop(keep = always || done) {
    practice?.abort()
    practice = null
    if (keep) return
    engine?.then((e) => e?.end())
    engine = null
  }
  function giveUp() {
    over = true
    stop()
  }
  return {
    // Whether a heat that starts now gets minds.
    get ready() {
      return always || done
    },
    // Whether the device has shown what it is.
    get known() {
      return done || over
    },
    load,
    // The page is at rest: the practice may run.
    async rest() {
      if (practice || done || over) return
      const { signal } = (practice = new AbortController())
      const from = now()
      const timer = always ? 0 : setTimeout(giveUp, limit)
      signal.addEventListener('abort', () => clearTimeout(timer))
      const whole = await load()
        .then((e) => e && practise(e, signal))
        .catch((error) => (console.warn('Relate not warmed up', error), false))
      clearTimeout(timer)
      if (signal.aborted) return
      // The timer of a page that was held comes late.
      if (whole && (always || now() - from <= limit)) done = true
      else giveUp()
      practice = null
    },
    // The player goes on to a run.
    go: () => stop(),
    // The player goes to the tour, where nobody has a mind.
    leave() {
      done = false
      stop(false)
    },
  }
}
