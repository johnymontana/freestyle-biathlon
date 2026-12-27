// How long the practice (practise in ./minds.js) may take on a device whose heats get minds, in ms from the
// start of the race worker (ADR 0062). It takes 1.8 to 2.4 s on a computer with four cores and 4.9 s or more
// on one core or on a page slowed four times.
export const QUICK_MS = 3500

// Whether this visit's heats get minds. On a slow device opening them holds a start up by seconds, so the
// device has to show itself quick first: the race worker practises while the player looks at the title, the
// riders or the results, and it must be done within `limit` and before the player goes on. A heat that starts
// before that goes without minds, and until its end nothing of Relate runs: the worker is ended. A practice
// that takes longer than the limit has one more trial, at the next results.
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
  // The engine of the worker that runs, as a promise, and whether it has opened a field of minds.
  let engine = null
  let used = false
  let practice = null
  let done = false
  // No practice begins, at least until again().
  let over = false
  // Practices that went over the limit and workers lost after one. Either may be bad luck once: a computer
  // that was busy with something else, an engine short of memory. The second ends the matter for the visit.
  let faults = 0
  function load() {
    if (engine) return engine
    const own = (engine = open())
    own.then((e) => e?.onFailure(() => engine === own && lose())).catch(() => {})
    return own
  }
  function lose() {
    done = used = false
    // A dead engine that is kept gives every later heat no minds.
    if (++faults > 1) over = true
    else engine = null
  }
  function stop(keep = always || done) {
    practice?.abort()
    practice = null
    if (keep) return
    engine?.then((e) => e?.end())
    engine = null
    used = false
  }
  function giveUp(slow) {
    over = true
    faults = slow ? faults + 1 : Infinity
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
    // Whether this worker has opened a field: it has then done all that a start asks of it.
    get used() {
      return used
    },
    opened: () => (used = true),
    load,
    // The page is at rest: the practice may run.
    async rest() {
      if (practice || done || over) return
      const { signal } = (practice = new AbortController())
      const from = now()
      const timer = always ? 0 : setTimeout(() => giveUp(true), limit)
      signal.addEventListener('abort', () => clearTimeout(timer))
      const whole = await load()
        .then((e) => e && practise(e, signal))
        .catch((error) => (console.warn('Relate not warmed up', error), false))
      clearTimeout(timer)
      if (signal.aborted) return
      // The timer of a page that was held comes late.
      if (whole && (always || now() - from <= limit)) done = true
      else giveUp(whole)
      practice = null
    },
    // The results are up: a device that has been over the limit once may practise again.
    again() {
      if (faults < 2) over = false
    },
    // The player goes on to a run.
    go: () => stop(),
    // The player goes to the tour or chooses to ride alone, where nobody has a mind. The worker is ended,
    // which counts against no device, and the next one practises anew.
    leave() {
      done = false
      stop(false)
    },
  }
}
