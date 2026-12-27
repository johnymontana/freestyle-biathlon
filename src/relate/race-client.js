// The rendering thread pays only for the messages, and pageTime() is all that the
// scheduler's frame budget counts. The worker's own time, elapsed(), delays a turn's
// replies, so the decision deadline still includes every round trip.
const RESPONSE_MS = 30000
// A timer this late says that the page was held, as drawing a course does for seconds, and for more
// than RESPONSE_MS on a slow device. The replies of that time may still wait behind the timer.
const HELD_MS = 1000

// The engine in `worker`, at once: what is asked of it before it has started waits there in order, so
// it can work while the page is busy. `started` resolves to whether it did start. If it did not,
// every request resolves to null.
export function raceClient(worker, observe) {
  const pending = new Map()
  const listeners = new Set()
  let id = 0
  let failed = false
  let total = 0
  let page = 0
  let last = 0
  let memory = null
  let watchdog
  // When the oldest request became the oldest: the worker takes them in turn.
  let turn = 0

  // Avoid installing and cancelling a browser timer for every statement.
  // Map iteration keeps send order, even if two graphs reply out of order.
  // A new request cannot extend another request's deadline. One that waits behind others has its
  // whole time from when they are done, since a slow worker may need seconds for each.
  function watch(delay) {
    const due = performance.now() + delay
    watchdog = setTimeout(() => {
      watchdog = undefined
      const oldest = pending.values().next().value
      if (!oldest) return
      const now = performance.now()
      const remaining = Math.max(oldest.sent, turn) + RESPONSE_MS - now
      if (remaining > 0) watch(Math.ceil(remaining))
      else if (now - due >= HELD_MS) watch(HELD_MS)
      else stop()
    }, delay)
    watchdog.unref?.()
  }

  function stop() {
    if (failed) return
    failed = true
    clearTimeout(watchdog)
    worker.terminate()
    for (const item of pending.values()) item.resolve(null)
    pending.clear()
    for (const listener of listeners) listener()
    listeners.clear()
  }
  worker.onerror = (event) => {
    event.preventDefault?.()
    stop()
  }
  worker.onmessageerror = stop
  worker.onmessage = (event) => {
    const before = performance.now()
    const { id, result, failed, error, sample, took } = event.data
    if (failed) return stop()
    const item = pending.get(id)
    if (!item) return
    if (item === pending.values().next().value) turn = before
    pending.delete(id)
    total += took
    if (event.data.memory != null) memory = event.data.memory
    item.samples?.push(sample ?? took)
    if (error != null) item.reject(new Error(error))
    else item.resolve(result)
    const ms = performance.now() - before
    page += ms
    observe?.('receive', item.name, ms, error)
  }

  function ask(message, samples) {
    if (failed) return Promise.resolve(null)
    return new Promise((resolve, reject) => {
      const before = performance.now()
      if (watchdog === undefined) watch(RESPONSE_MS)
      const name = observe && (message.statement ?? message.steps?.[0]?.[0] ?? message.op)
      pending.set(++id, { resolve, reject, samples, sent: before, name })
      try {
        message.id = id
        worker.postMessage(message)
      } catch {
        stop()
      }
      const ms = performance.now() - before
      page += ms
      observe?.('send', name, ms)
    })
  }
  const names = (steps) => steps.map(([statement, params]) => [statement.name, params])
  const call = (handle, statement, params, samples, tx) =>
    ask({ op: 'call', handle, statement: statement.name, params, tx }, samples)

  const started = ask({ op: 'ready' }).catch(stop).then(Boolean)
  return {
    started,
    // Ends the worker. What it still owes resolves to null.
    end: stop,
    get failed() {
      return failed
    },
    create: (options) => ask({ op: 'create', options }),
    seed: (steps) => ask({ op: 'seed', steps: names(steps) }),
    stories: (handle, params) => ask({ op: 'stories', handle, params }),
    readSnapshot: (handle, steps) => ask({ op: 'readSnapshot', handle, steps: names(steps) }),
    writeSteps: (handle, steps) => ask({ op: 'writeSteps', handle, steps: names(steps) }),
    // One rider's turn, as recordTurn in ./record.js takes it, in one message and one transaction.
    record: (handle, { mind, records }, samples) => ask({ op: 'record', handle, mind, records }, samples),
    openBundle: (bytes) => ask({ op: 'openBundle', bytes }),
    call,
    async transaction(handle, fn, { rollback = false, pair } = {}) {
      const tx = await ask({ op: 'begin', handle, rollback, pair })
      if (tx === null) return null
      const on = (db) => ({
        call: (statement, params, samples) => call(db, statement, params, samples, tx),
      })
      let result
      try {
        result = await fn(on(handle), pair == null ? undefined : on(pair))
      } catch (error) {
        await ask({ op: 'abort', tx })
        throw error
      }
      return (await ask({ op: 'commit', tx })) ? result : null
    },
    free: (handle) => ask({ op: 'free', handle }),
    elapsed: () => total,
    // elapsed() includes only replies. A flush or a story can still
    // be running on the same worker when a new decision comes due.
    hasPending: () => pending.size > 0,
    memoryBytes: () => memory,
    pageTime: () => page,
    spent() {
      const ms = page - last
      last = page
      return ms
    },
    onFailure(listener) {
      if (failed) listener()
      else listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

// The same engine once it has started, or null.
export async function connectRace(worker, observe) {
  const engine = raceClient(worker, observe)
  return (await engine.started) ? engine : null
}

export function raceEngine() {
  return raceClient(
    new Worker(new URL('./race-worker.js', import.meta.url), { type: 'module' }),
    globalThis.glacierRaceProbe?.sample,
  )
}
