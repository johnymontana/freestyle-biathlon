// Stand-ins for the career store's browser pieces, shared by tests/career-store.test.js and
// tests/career.test.js: Web Locks, IndexedDB, a durable store and a worker on a MessageChannel.
import assert from 'node:assert/strict'
import { MessageChannel } from 'node:worker_threads'
import { isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { careerHost, dump, load, serve } from '../src/relate/career-host.js'
import { PLAYER } from '../src/relate/career-write.js'
import { MOMENTS, migrations } from '../src/relate/statements/career.js'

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
export function memoryIdb({ failLoad = false, failSave = false, failClear = false } = {}) {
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
    clear: async () => {
      if (failClear) throw new Error('IndexedDB blocked')
      idb.record = null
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
    // How often its files were removed.
    drops: 0,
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
      const reset = db.reset.bind(db)
      db.reset = () => {
        reset()
        saved = null
      }
      d.handle = db
      return db
    },
    dropDurable: async () => {
      saved = null
      d.drops++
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

// A seeded random source, so every run writes the same heats.
export function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const POOL = [
  PLAYER,
  ...Array.from({ length: 11 }, (_, i) => `rider-${String(i + 1).padStart(2, '0')}`),
]
export const COURSES = [
  [1, 'logan-pass'],
  [5, 'hidden-lake'],
  [13, 'rising-wolf'],
]
const KINDS = ['overtake', 'fall', 'lock', 'trick']

// A synthetic heat record: eight riders from the pool in a random order, MOMENTS moments, and a
// tour stop every third heat. Shaped as heatRecord() shapes one.
export function syntheticHeat(i, next) {
  const field = [...POOL].sort(() => next() - 0.5).slice(0, 8)
  const [runNo, course] = COURSES[Math.floor(next() * COURSES.length)]
  const pick = () => field[Math.floor(next() * field.length)]
  return {
    run: runNo,
    course,
    seed: i,
    at: 1_700_000_000_000 + i * 120_000,
    site: i % 3 === 0 ? 'hidden-lake' : null,
    riders: field.map((id) => ({
      id,
      name: id === PLAYER ? 'You' : id,
      kind: id === PLAYER ? 'player' : 'ai',
    })),
    order: field.map((id, k) => ({ id, pos: k + 1, time: 90 + k * 1.5, score: 1000 - k * 50 })),
    moments: Array.from({ length: MOMENTS }, (_, k) => {
      const kind = KINDS[k % KINDS.length]
      return {
        kind,
        t: k * 3,
        d: k * 40,
        by: pick(),
        passed: kind === 'overtake' ? pick() : null,
        cause: kind === 'fall' ? 'balance' : null,
        other: null,
      }
    }),
    traits: field
      .filter((id) => id !== PLAYER)
      .map((id) => ({
        id,
        skill: next(),
        risk: 0.5,
        aggression: 0.5,
        accuracy: 0.5,
        flair: 0.5,
        mistake: 0.3,
        form: 0.5,
      })),
  }
}
