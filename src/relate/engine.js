// The only gateway browser code uses to reach Relate. __RELATE__ is false in
// the offline build, so the dynamic import below and boot.js compile away.
import { execute, now as performanceNow, withDb } from './execute.js'

const boot = __RELATE__ ? () => import('./boot.js') : null

// On in every web build (ADR 0062) unless the address says ?relate=0 or the browser asks to save
// data. ?relate=1 asks for it there too, and for minds in every heat of a slow device.
const flag = __RELATE__ ? new URLSearchParams(location.search).get('relate') : '0'
export const asked = flag === '1'
export const enabled = asked || (flag !== '0' && !navigator.connection?.saveData)

// Statements on race handles end after this many ms. Loading work clears it.
const raceTimeoutMs = 8

// EXPLAIN has a plan instead of rows. Only the dev explorer uses this, on an idle handle.
export function explain(handle, statement, params) {
  return execute(handle, statement, params).plan
}

// Wraps the module boot.js resolves to. A trap ends the one wasm instance:
// later calls resolve to null, and only a new worker or a reload replaces it. timeoutMs: 0
// leaves race handles without a timeout, for headless tools whose heats must repeat from their
// seed however loaded the machine is. now: the clock that times every call.
export function createEngine({
  RelateDb,
  isWasmTrap,
  memory,
  timeoutMs = raceTimeoutMs,
  now = performanceNow,
}) {
  let failed = false
  let ms = 0
  // Every ms spent, never reset: rider minds (#59) read the time a turn takes from it, so they
  // leave spent() to the performance monitor.
  let total = 0
  const listeners = new Set()
  // Handle -> promise that settles when its open transaction ends.
  const open = new Map()

  function guard(fn, samples) {
    if (failed) return null
    const start = now()
    try {
      return fn()
    } catch (error) {
      if (!isWasmTrap(error)) throw error
      failed = true
      for (const listener of listeners) listener(error)
      listeners.clear()
      return null
    } finally {
      const took = now() - start
      samples?.push(took)
      ms += took
      total += took
    }
  }
  function raced(open) {
    return guard(() => {
      const db = open()
      db.setStatementTimeout(timeoutMs)
      return db
    })
  }

  const rows = (handle, statement, params, samples) =>
    guard(() => execute(handle, statement, params).rows, samples)

  return {
    create: (options) => raced(() => new RelateDb(false, null, options ?? null)),
    openBundle: (bytes) => raced(() => RelateDb.openBundle(bytes)),
    // Asynchronous so a worker can take over without changing callers.
    // Waits for an open transaction on the handle to end, so its write stays outside it.
    // Time this statement inside the guard. A different graph can run while this call awaits idle.
    async call(handle, statement, params, samples) {
      // Do not yield between seeing the handle idle and using it. Otherwise a
      // second queued transaction can start and roll back this outside call.
      while (open.has(handle)) await open.get(handle)
      return rows(handle, statement, params, samples)
    },
    // Begins, awaits fn(tx), commits and rolls back on failure. A speculative turn (#206)
    // keeps the race timeout and rolls back even a successful result before returning it.
    async transaction(handle, fn, { rollback = false, pair } = {}) {
      // A countdown exchange always locks the listener before the paddock.
      // One decision to commit or abandon both, with each query on its own store.
      if (pair != null) {
        if (pair === handle || rollback) throw new Error('Invalid paired transaction')
        return this.transaction(handle, (tx) => this.transaction(pair, (other) => fn(tx, other)))
      }
      // No await between the last check and open.set, so concurrent transactions queue.
      while (open.has(handle)) await open.get(handle)
      let end
      open.set(handle, new Promise((resolve) => (end = resolve)))
      try {
        const begun = guard(() => {
          if (!rollback) handle.setStatementTimeout(0)
          handle.begin()
          return true
        })
        if (!begun) return null
        let result
        try {
          result = await fn({
            call: async (statement, params, samples) => rows(handle, statement, params, samples),
          })
          if (!rollback) return guard(() => (handle.commit(), result))
        } catch (error) {
          guard(() => handle.rollback())
          throw error
        }
        return guard(() => (handle.rollback(), result))
      } finally {
        open.delete(handle)
        end()
        // Waiters resume only after this synchronous step, so they see the race timeout.
        guard(() => handle.setStatementTimeout(timeoutMs))
      }
    },
    // Waits for an open transaction on the handle to end before releasing it.
    async free(handle) {
      while (open.has(handle)) await open.get(handle)
      return guard(() => handle.free())
    },
    // Runs each [statement, params] pair once on a scratch store so the browser compiles its code paths.
    async warm(entries) {
      // withDb keeps a trap, not the throw from free() after it, so guard can see the trap.
      guard(() =>
        withDb(new RelateDb(), (db) => {
          for (const [statement, params] of entries) execute(db, statement, params)
        }),
      )
    },
    spent() {
      const frame = ms
      ms = 0
      return frame
    },
    elapsed: () => total,
    memoryBytes: () => memory?.buffer.byteLength ?? null,
    // -> a function that removes the listener.
    onFailure(listener) {
      if (failed) listener()
      else listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

let loading
// Memoised: resolves to an engine, or null when Relate is off or fails to load.
export function loadRelate() {
  loading ??= enabled
    ? boot()
        .then((module) => module.start())
        .then(createEngine)
        .catch((error) => {
          console.warn('Relate unavailable', error)
          return null
        })
    : Promise.resolve(null)
  return loading
}
