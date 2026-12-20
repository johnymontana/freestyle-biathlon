// Stand-ins for the career store's browser pieces, shared by tests/career-store.test.js and
// tests/career.test.js: Web Locks, IndexedDB, a durable store and a worker on a MessageChannel.
import assert from 'node:assert/strict'
import { MessageChannel } from 'node:worker_threads'
import { isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { careerHost, dump, load, serve } from '../src/relate/career-host.js'
import { migrations } from '../src/relate/statements/career.js'

export const engine = { ...(await loadEngine()), isWasmTrap }

// A Web Locks stand-in shared by the "tabs" of one test.
export function lockManager() {
  const held = new Set()
  return {
    async request(name, { ifAvailable }, cb) {
      assert.ok(ifAvailable)
      if (held.has(name)) return cb(null)
      held.add(name)
      try {
        return await cb({ name })
      } finally {
        held.delete(name)
      }
    },
  }
}

// An IndexedDB stand-in: one record, cloned like structured clone.
export function memoryIdb({ failLoad = false, failSave = false } = {}) {
  const idb = {
    record: null,
    load: async () => {
      if (failLoad) throw new Error('IndexedDB blocked')
      return idb.record && structuredClone(idb.record)
    },
    save: async (file) => {
      if (failSave) throw new Error('Quota')
      idb.record = structuredClone(file)
    },
  }
  return idb
}

// One "device": a durable store that outlives tabs, kept as a dump between opens. `commits` counts
// the engine's own commits on it, migrations included. `steps` are the migrations a reopened store
// restores its schema objects with. Without `reopen` commits are not dumped, for tests that time
// writes on a store they never open again.
export function device({ durable = true, steps = migrations, reopen = true } = {}) {
  let saved = null
  const d = {
    commits: 0,
    locks: lockManager(),
    idb: memoryIdb(),
    handle: null,
    steps,
    openDurable: async (e) => {
      if (!durable) throw new Error('No origin private file system')
      const db = new e.RelateDb()
      if (saved) load(db, saved, d.steps)
      const commit = db.commit.bind(db)
      db.commit = () => {
        commit()
        d.commits++
        if (reopen) saved = dump(db)
      }
      d.handle = db
      return db
    },
    get saved() {
      return saved
    },
  }
  return d
}

// A worker stand-in: the host serves one end of a channel, the client gets the other.
export function spawner(options) {
  const spawned = []
  const spawn = () => {
    const { port1, port2 } = new MessageChannel()
    const host = careerHost({ start: async () => engine, ...options })
    serve(host, port1)
    const worker = {
      host,
      postMessage: (m) => port2.postMessage(m),
      set onmessage(fn) {
        port2.onmessage = fn
      },
      onerror: null,
      terminate() {
        host.close()
        port1.close()
        port2.close()
      },
    }
    spawned.push(worker)
    return worker
  }
  return { spawn, spawned }
}
