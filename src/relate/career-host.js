// The career store's owner (#70, ADR 0047). It runs inside src/relate/career-worker.js, which
// passes in the engine loader, the Web Locks API, the durable open and the IndexedDB dump, so Node
// tests can run it on a MessageChannel. It imports no DOM, three or Relate build.
import { execute } from './execute.js'
import {
  LABELS,
  TYPES,
  catalog,
  dumpNodes,
  dumpRels,
  engineVersion,
  migrations,
  readMeta,
  restore,
  writeMeta,
} from './statements/career.js'

export const LOCK = 'glacier-rush-career'
export const DUMP_FORMAT = 'glacier-rush-career'
// Rows per restore statement: small parameters (relatedb/relate#2209).
const BATCH = 500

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

// Reads the whole store as a row dump.
export function dump(db) {
  const nodes = execute(db, dumpNodes).rows
  const rels = execute(db, dumpRels).rows
  return { format: DUMP_FORMAT, schema: schemaOf(db), engine: versionOf(db), nodes, rels }
}

// Loads a dump from dump() into an empty handle with the catalog's own statements. Throws on a
// dump of another format. Unknown labels and types are skipped: the dump only ever comes from
// this origin's IndexedDB. A dump carries data only, so the constraints and indexes of its schema
// are made first, as its migrations made them.
export function load(db, file, steps = migrations) {
  if (file?.format !== DUMP_FORMAT || !Array.isArray(file.nodes) || !Array.isArray(file.rels))
    throw new Error('Not a career dump')
  const schema = Number.isInteger(file.schema) ? file.schema : 0
  for (const step of steps.slice(0, schema).flat()) if (step.kind === 'schema') execute(db, step)
  const chunks = (rows, run) => {
    for (let i = 0; i < rows.length; i += BATCH) run(rows.slice(i, i + BATCH))
  }
  const restored = LABELS.filter((label) => file.nodes.some((n) => n?.label === label))
  for (const label of restored) {
    const rows = file.nodes
      .filter((n) => n?.label === label)
      .map(({ id, props }) => ({ id, props: props ?? {} }))
    execute(db, restore.keys[label])
    chunks(rows, (part) => execute(db, restore.nodes[label], { rows: part }))
  }
  for (const type of Object.keys(TYPES)) {
    const rows = file.rels
      .filter((r) => r?.type === type)
      .map(({ a, b, props }) => ({ a, b, props: props ?? {} }))
    chunks(rows, (part) => execute(db, restore.rels[type], { rows: part }))
  }
  execute(db, restore.clearKeys)
  for (const label of restored) execute(db, restore.drops[label])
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
export function migrate(db, steps = migrations) {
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
// openDurable(engine) opens opfs://career; idb is { load(), save(dump) } or null. `steps` are the
// migrations, which tests replace.
export function careerHost({ start, locks, openDurable, idb, steps = migrations }) {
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
    call(name, params, token = 0) {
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
// 'stats', tx } or { id, name, params, tx }. Replies { id, rows }, { id, result } or
// { id, error, dead }.
export function serve(host, port) {
  // One message at a time, so a commit's IndexedDB save finishes before the next call.
  let queue = Promise.resolve()
  const ops = {
    open: () => host.open(),
    begin: () => host.begin(),
    commit: (tx) => host.commit(tx),
    rollback: (tx) => host.rollback(tx),
    stats: () => host.stats(),
  }
  const answer = async ({ id, op, name, params, tx }) => {
    try {
      if (op) {
        if (!Object.hasOwn(ops, op)) refuse(`Unknown career op ${op}`)
        port.postMessage({ id, result: (await ops[op](tx)) ?? null })
      } else port.postMessage({ id, rows: host.call(name, params, tx) })
    } catch (error) {
      port.postMessage({ id, error: String(error?.message ?? error), dead: !!error?.dead })
    }
  }
  port.onmessage = ({ data }) => {
    queue = queue.then(() => answer(data ?? {})).catch(() => {})
  }
}
