// The only gateway browser code uses to reach Relate. __RELATE__ is false in
// the offline build, so the dynamic import below and boot.js compile away.
import { execute, now, withDb } from './execute.js'

const boot = __RELATE__ ? () => import('./boot.js') : null

// Opt in with ?relate=1 until the adoption gate.
export const enabled = __RELATE__ && new URLSearchParams(location.search).get('relate') === '1'

// Statements on race handles end after this many ms. Loading work clears it.
const raceTimeoutMs = 8

// Wraps the module boot.js resolves to. A trap ends the one wasm instance:
// later calls resolve to null, and only a new worker or a reload replaces it.
export function createEngine({ RelateDb, isWasmTrap }) {
  let failed = false
  let ms = 0
  const listeners = new Set()
  // Handle -> promise that settles when its open transaction ends.
  const open = new Map()

  function guard(fn) {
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
      ms += now() - start
    }
  }
  function raced(open) {
    return guard(() => {
      const db = open()
      db.setStatementTimeout(raceTimeoutMs)
      return db
    })
  }

  const rows = (handle, statement, params) => guard(() => execute(handle, statement, params).rows)
  async function idle(handle) {
    while (open.has(handle)) await open.get(handle)
  }

  return {
    create: (options) => raced(() => new RelateDb(false, null, options ?? null)),
    openBundle: (bytes) => raced(() => RelateDb.openBundle(bytes)),
    // Asynchronous so a worker can take over without changing callers.
    // Waits for an open transaction on the handle to end, so its write stays outside it.
    async call(handle, statement, params) {
      await idle(handle)
      return rows(handle, statement, params)
    },
    // Begins, awaits fn(tx), commits; rolls back if fn throws. Only tx.call runs inside it.
    async transaction(handle, fn) {
      // No await between the last check and open.set, so concurrent transactions queue.
      while (open.has(handle)) await open.get(handle)
      let end
      open.set(handle, new Promise((resolve) => (end = resolve)))
      try {
        const begun = guard(() => {
          handle.setStatementTimeout(0)
          handle.begin()
          return true
        })
        if (!begun) return null
        try {
          const result = await fn({ call: async (statement, params) => rows(handle, statement, params) })
          return guard(() => (handle.commit(), result))
        } catch (error) {
          guard(() => handle.rollback())
          throw error
        }
      } finally {
        open.delete(handle)
        end()
        // Waiters resume only after this synchronous step, so they see the race timeout.
        guard(() => handle.setStatementTimeout(raceTimeoutMs))
      }
    },
    // Waits for an open transaction on the handle to end before releasing it.
    async free(handle) {
      await idle(handle)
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
      const total = ms
      ms = 0
      return total
    },
    onFailure(listener) {
      if (failed) listener()
      else listeners.add(listener)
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
