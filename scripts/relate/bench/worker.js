// Dedicated worker for the storage workload: durable OPFS stores open only in a worker.
import { start } from '../../../src/relate/boot.js'
import { execute, now } from '../../../src/relate/execute.js'
import { sample } from '../measure.mjs'
import { benchStores, wipeStores } from './wipe.js'

const { RelateDb } = await start()
let db = null

const commit = { name: 'commit', text: 'CREATE (:Event {seq: $i, t: $t, kind: "gate", score: 100})' }
const nodes = { name: 'count', text: 'MATCH (n) RETURN count(n) AS n' }
const grow = {
  name: 'grow',
  text: 'UNWIND range(1, $n) AS i CREATE (:Event {seq: i, kind: "gate", score: 100})',
}

const ops = {
  // Removes the bench's own stores, never the player's career beside them.
  async wipe() {
    await wipeStores(await navigator.storage.getDirectory(), benchStores)
  },
  async open({ uri }) {
    const t = now()
    db = await RelateDb.open(uri)
    return now() - t
  },
  // Commit latency: one small autocommitted write per call.
  commits({ n }) {
    return sample((i) => execute(db, commit, { i, t: i * 0.1 }), n, 0)
  },
  // Grows the store to `total` nodes in transactions of 1,000.
  fill({ total }) {
    let count = execute(db, nodes).rows[0].n
    while (count < total) {
      const n = Math.min(1000, total - count)
      db.begin()
      try {
        execute(db, grow, { n })
        db.commit()
      } catch (error) {
        try {
          db.rollback()
        } catch {
          // After a wasm trap rollback() throws too (relatedb/relate#2209); keep the first error.
        }
        throw error
      }
      count += n
    }
    return count
  },
  close() {
    db?.free()
    db = null
  },
  // Opens opfs://<prefix>-1, -2, … one after another, keeping each open, until one fails or
  // `cap` are open. Frees them all before returning; the page then wipes the files.
  async stores({ prefix, cap }) {
    const open = []
    const ms = []
    let error = null
    try {
      while (open.length < cap) {
        const t = now()
        try {
          open.push(await RelateDb.open(`opfs://${prefix}-${open.length + 1}`))
        } catch (e) {
          error = String(e?.message ?? e)
          break
        }
        ms.push(now() - t)
      }
    } finally {
      for (const store of open)
        try {
          store.free()
        } catch {
          // After a trap free() throws too (relatedb/relate#2209); terminating the worker frees it.
        }
    }
    return { count: open.length, ms, error }
  },
}

self.onmessage = async ({ data: { id, op, args } }) => {
  try {
    self.postMessage({ id, result: await ops[op](args ?? {}) })
  } catch (error) {
    self.postMessage({ id, error: String(error?.message ?? error) })
  }
}
self.postMessage({ ready: true })
