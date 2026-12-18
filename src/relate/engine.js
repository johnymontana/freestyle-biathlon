// The only gateway browser code uses to reach Relate. __RELATE__ is false in
// the offline build, so the dynamic import below and boot.js compile away.
import { execute, now, RelateError } from './execute.js'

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

  return {
    create: (options) => raced(() => new RelateDb(false, null, options ?? null)),
    openBundle: (bytes) => raced(() => RelateDb.openBundle(bytes)),
    // Asynchronous so a worker can take over without changing callers.
    async call(handle, statement, params) {
      return guard(() => execute(handle, statement, params).rows)
    },
    // Begins, awaits fn, commits; rolls back if fn throws.
    async transaction(handle, fn) {
      const begun = guard(() => {
        handle.setStatementTimeout(0)
        handle.begin()
        return true
      })
      if (!begun) return null
      try {
        const result = await fn()
        return guard(() => (handle.commit(), result))
      } catch (error) {
        guard(() => handle.rollback())
        throw error
      } finally {
        guard(() => handle.setStatementTimeout(raceTimeoutMs))
      }
    },
    free: (handle) => guard(() => handle.free()),
    // Runs each statement shape once on a scratch store so the browser compiles its code paths.
    async warm(statements) {
      guard(() => {
        const db = new RelateDb()
        for (const statement of statements) {
          try {
            execute(db, statement)
          } catch (error) {
            // A statement that needs parameters still compiled; anything else is a real fault.
            if (!(error instanceof RelateError && error.message.includes('ParameterMissing'))) throw error
          }
        }
        db.free()
      })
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
