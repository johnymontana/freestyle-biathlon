// The career store's owner (#70, ADR 0047). It runs inside src/relate/career-worker.js, which
// passes in the engine loader, the Web Locks API, the durable open and the IndexedDB dump, so Node
// tests can run it on a MessageChannel. It imports no DOM, three or Relate build.
import { execute, now } from './execute.js'
import * as rows from './rows.js'
import {
  SHAPE,
  catalog,
  clearCareer,
  dumpNodes,
  dumpRels,
  engineVersion,
  migrations,
  counts as readCounts,
  readMeta,
  restore,
  sizes,
  writeMeta,
} from './statements/career.js'

export const LOCK = 'glacier-rush-career'
export const DUMP_FORMAT = SHAPE.format

// Resolves to a function that releases the lock, or null when another holder has it. Rejects when
// the Web Locks API itself fails, as on an opaque origin.
export function takeLock(locks) {
  return new Promise((resolve, reject) => {
    let release
    const held = new Promise((r) => (release = r))
    locks
      .request(LOCK, { ifAvailable: true }, (lock) => {
        resolve(lock ? release : null)
        return lock ? held : undefined
      })
      .catch(reject)
  })
}

// Every statement the page may name, by name.
export const named = new Map([...catalog.reads, ...catalog.writes].map((s) => [s.name, s]))

function versionOf(db) {
  return execute(db, engineVersion).rows[0]?.version ?? 'unknown'
}

function schemaOf(db) {
  return execute(db, readMeta).rows[0]?.schema ?? 0
}

// Reads the whole store as a row dump, the career file's format (#73).
export function dump(db) {
  return rows.dump(
    (statement) => execute(db, statement),
    { dumpNodes, dumpRels },
    {
      format: DUMP_FORMAT,
      schema: schemaOf(db),
      engine: versionOf(db),
    },
  )
}

// A dump this origin wrote may hold a newer schema than this code: migrate() then opens it
// read-only. Such a dump may carry labels, types and properties this code does not know, which the
// load skips; at this code's schema or older it is checked as strictly as a backup.
const OWN = { ...SHAPE, schema: Number.MAX_SAFE_INTEGER, lenientAbove: SHAPE.schema }

// Loads a dump from dump() into an empty handle with the catalog's own statements. Throws on a
// file that fails validation. A dump carries data only, so the constraints and indexes of its
// schema are made first, as its migrations made them.
export function load(db, file, steps = migrations, shape = OWN) {
  const checked = rows.validate(file, shape)
  if (!checked.ok) throw new Error(`Not a career dump: ${checked.reason}`)
  const run = (statement, params) => execute(db, statement, params)
  for (const step of steps.slice(0, checked.file.schema).flat()) if (step.kind === 'schema') run(step)
  rows.restore(run, checked.file, restore)
}

function rollback(db) {
  try {
    db.rollback()
  } catch {
    // After a wasm trap rollback() throws too (relatedb/relate#2209); keep the first error.
  }
}

// Brings the store up to the newest schema in `steps`, one transaction per step. Returns true when
// the career must open read-only: the stored schema is newer than the code, or a step failed and
// rolled back, leaving the schema it had.
export function migrate(db, steps = migrations, { rethrow = false } = {}) {
  const stored = schemaOf(db)
  if (stored > steps.length) return true
  const engine = versionOf(db)
  for (let v = stored; v < steps.length; v++) {
    db.begin()
    try {
      for (const step of steps[v]) execute(db, step)
      execute(db, writeMeta, { schema: v + 1, engine })
      db.commit()
    } catch (error) {
      rollback(db)
      // A restore needs the error itself, to tell a wasm trap from a bad file.
      if (rethrow) throw error
      console.warn(`Career migration to schema ${v + 1} failed`, error)
      return true
    }
  }
  return false
}

function release(db) {
  try {
    db?.free()
  } catch {
    // As in rollback().
  }
}

const refuse = (message) => {
  throw new Error(message)
}

// start() resolves to { RelateDb, isWasmTrap }, the engine; locks is navigator.locks;
// openDurable(engine) opens opfs://career and dropDurable() removes its files; idb is { load(),
// save(dump), clear() } or null. `steps` are the migrations, which tests replace.
export function careerHost({
  start,
  locks,
  openDurable,
  dropDurable = async () => {},
  idb,
  steps = migrations,
}) {
  let engine = null
  let db = null
  let opened = null
  let status = 'none'
  let reason = null
  let readOnly = false
  let failed = false
  // The open transaction's token, or 0.
  let tx = 0
  let tokens = 0
  let unlock = null
  // False while the in-memory career is not being saved to IndexedDB.
  let saved = true
  const stats = { commits: 0, rollbacks: 0, saves: 0 }

  // Marks the instance dead after a trap, as the page's gateway does.
  function guard(fn) {
    if (failed) throw Object.assign(new Error('Career engine has failed'), { dead: true })
    try {
      return fn()
    } catch (error) {
      if (engine?.isWasmTrap?.(error)) {
        failed = true
        db = null
        error.dead = true
      }
      throw error
    }
  }

  async function durable() {
    let handle = null
    try {
      handle = await openDurable(engine)
    } catch (error) {
      console.warn('Career store unavailable', error)
      return null
    }
    try {
      readOnly = migrate(handle, steps)
      return handle
    } catch (error) {
      // The store opened but cannot be read: leave it untouched and fall back.
      release(handle)
      console.warn('Career store unreadable', error)
      return null
    }
  }

  async function memory() {
    if (!idb) return null
    let file
    try {
      file = await idb.load()
    } catch (error) {
      console.warn('Career memory fallback unavailable', error)
      return null
    }
    let handle = new engine.RelateDb()
    if (file)
      try {
        load(handle, file, steps)
      } catch (error) {
        // A dump that will not load stays in IndexedDB, never saved over: this tab starts empty.
        console.warn('Career dump unreadable', error)
        release(handle)
        handle = new engine.RelateDb()
        saved = false
      }
    readOnly = migrate(handle, steps)
    return handle
  }

  async function save() {
    if (status !== 'memory' || !saved) return
    try {
      await idb.save(dump(db))
      stats.saves++
    } catch (error) {
      // The heat stays in this tab's career.
      saved = false
      console.warn('Career save failed', error)
    }
  }

  async function open() {
    if (!locks?.request) return { status, reason: (reason = 'unsupported') }
    // The lock comes before Relate starts, so a second tab learns its state without the start.
    try {
      unlock = await takeLock(locks)
    } catch (error) {
      console.warn('Career lock unavailable', error)
      return { status, reason: (reason = 'unsupported') }
    }
    if (!unlock) return { status, reason: (reason = 'locked') }
    try {
      engine = await start()
      db = await durable()
      if (db) status = 'durable'
      else if ((db = await memory())) status = 'memory'
      else reason = 'storage'
    } catch (error) {
      console.warn('Career engine unavailable', error)
      reason = 'engine'
    }
    if (!db) {
      unlock()
      unlock = null
    }
    return { status, reason, readOnly, saved }
  }

  return {
    // Opens once; a second open answers as the first did.
    open: () => (opened ??= open()),
    // A write runs only inside the transaction whose token it carries.
    async call(name, params, token = 0) {
      // Only the debug panel loads its read. The timing and memory belong to
      // this worker's engine, independent of the one that runs the heat.
      if (name === 'graph.career') {
        const { career } = await import('./statements/graph-view.js')
        if (!db || tx) return null
        const start = now()
        const rows = guard(() => execute(db, career, params).rows)
        return [{ ...rows[0], ms: now() - start, bytes: engine.memory?.buffer.byteLength ?? null }]
      }
      const found = named.get(name) ?? refuse(`Unknown career statement ${name}`)
      if (!db) refuse('No career is open')
      if (found.kind === 'write' && (!tx || token !== tx))
        refuse(`${name} writes only in its own transaction`)
      return guard(() => execute(db, found, params).rows)
    },
    begin() {
      if (!db) refuse('No career is open')
      if (readOnly) refuse('The career is read-only')
      if (tx) refuse('A career transaction is already open')
      guard(() => db.begin())
      return (tx = ++tokens)
    },
    async commit(token) {
      if (!tx || token !== tx) refuse('No such career transaction')
      tx = 0
      try {
        guard(() => db.commit())
      } catch (error) {
        // A commit that fails without a trap must not leave the engine inside the transaction.
        if (db) rollback(db)
        stats.rollbacks++
        throw error
      }
      stats.commits++
      await save()
      return { saved }
    },
    rollback(token) {
      if (!tx || token !== tx) return
      tx = 0
      stats.rollbacks++
      guard(() => db.rollback())
    },
    // The whole career as a backup file's object (#73). Not while a heat's transaction is open,
    // whose rows are not committed yet.
    exportFile() {
      if (!db) refuse('No career is open')
      if (tx) refuse('The career is busy')
      return guard(() => dump(db))
    },
    // Replaces the career with a backup (#73). `text` is the file as the player chose it. It is
    // validated, loaded into a fresh in-memory relate, brought to this code's schema and counted
    // there; only then does the live career change, in one transaction, so a file that fails at
    // any step leaves it as it was. The fresh relate shares the live one's wasm instance, so a trap
    // in it marks the career dead as one in the live store would. Resolves to the restored
    // career's counts.
    async importFile(text) {
      if (!db) refuse('No career is open')
      if (readOnly) refuse('The career is read-only')
      if (tx) refuse('The career is busy')
      const checked = rows.validate(text, SHAPE)
      if (!checked.ok) refuse(checked.reason)
      const { file } = checked
      const current = guard(() => {
        const fresh = new engine.RelateDb()
        try {
          load(fresh, file, steps, SHAPE)
          const older = file.schema < steps.length
          if (older) migrate(fresh, steps, { rethrow: true })
          const [size] = execute(fresh, sizes).rows
          if (size.nodes < file.nodes.length || size.rels < file.rels.length)
            refuse('The backup did not load whole.')
          // A file at this code's schema goes in as it is; an older one as its migrated copy.
          return older ? dump(fresh) : file
        } finally {
          release(fresh)
        }
      })
      guard(() => db.begin())
      try {
        guard(() => {
          execute(db, clearCareer)
          rows.restore((statement, params) => execute(db, statement, params), current, restore)
          db.commit()
        })
      } catch (error) {
        if (db) rollback(db)
        stats.rollbacks++
        throw error
      }
      stats.commits++
      // The player chose to replace what this browser kept, so an unreadable earlier dump in
      // IndexedDB is now saved over.
      saved = true
      await save()
      return { ...guard(() => execute(db, readCounts).rows[0]), saved }
    },
    // Deletes the whole career (ADR 0062). A reset store holds nothing, but its files still hold the
    // bytes of the old rows, so they go too and the store starts again in new ones. So do the copies
    // another visit may have left: the dump in IndexedDB and, when this visit could not open it, the
    // durable store. `left` says that one of those would not go.
    async clear() {
      if (!db) refuse('No career is open')
      if (tx) refuse('The career is busy')
      guard(() => db.reset())
      let left = false
      const drop = async (copy) => {
        try {
          await copy()
          return true
        } catch (error) {
          console.warn('Career copy not deleted', error)
          left = true
          return false
        }
      }
      // Files can go only once the store has let go of them.
      if (status === 'durable') release(db)
      await drop(dropDurable)
      if (status === 'durable')
        db = await openDurable(engine).catch((error) => {
          console.warn('Career store unavailable', error)
          status = 'memory'
          return new engine.RelateDb()
        })
      readOnly = guard(() => migrate(db, steps))
      if (idb && (await drop(idb.clear))) saved = true
      return { left, status, readOnly, saved }
    },
    stats: () => ({ ...stats, status, readOnly, saved }),
    close() {
      if (tx && db) rollback(db)
      tx = 0
      release(db)
      db = null
      unlock?.()
      unlock = null
    },
  }
}

// Answers the page's messages on `port`: { id, op: 'open' | 'begin' | 'commit' | 'rollback' |
// 'stats' | 'export' | 'clear', tx }, { id, op: 'import', text } or { id, name, params, tx }. Replies
// { id, rows }, { id, result } or { id, error, dead }.
export function serve(host, port) {
  // One message at a time, so a commit's IndexedDB save finishes before the next call.
  let queue = Promise.resolve()
  const ops = {
    open: () => host.open(),
    begin: () => host.begin(),
    commit: (tx) => host.commit(tx),
    rollback: (tx) => host.rollback(tx),
    stats: () => host.stats(),
    export: () => host.exportFile(),
    import: (_, text) => host.importFile(text),
    clear: () => host.clear(),
  }
  const answer = async ({ id, op, name, params, tx, text }) => {
    try {
      if (op) {
        if (!Object.hasOwn(ops, op)) refuse(`Unknown career op ${op}`)
        port.postMessage({ id, result: (await ops[op](tx, text)) ?? null })
      } else port.postMessage({ id, rows: await host.call(name, params, tx) })
    } catch (error) {
      port.postMessage({ id, error: String(error?.message ?? error), dead: !!error?.dead })
    }
  }
  port.onmessage = ({ data }) => {
    queue = queue.then(() => answer(data ?? {})).catch(() => {})
  }
}
