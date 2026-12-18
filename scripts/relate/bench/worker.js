// Dedicated worker for the storage workload: durable OPFS stores open only in a worker.
import { start } from '../../../src/relate/boot.js'
import { execute } from '../../../src/relate/execute.js'

const { RelateDb } = await start()
let db = null

const commit = { name: 'commit', text: 'CREATE (:Event {seq: $i, t: $t, kind: "gate", score: 100})' }
const nodes = { name: 'count', text: 'MATCH (n) RETURN count(n) AS n' }
const grow = {
  name: 'grow',
  text: 'UNWIND range(1, $n) AS i CREATE (:Event {seq: i, kind: "gate", score: 100})',
}

const ops = {
  async wipe() {
    const root = await navigator.storage.getDirectory()
    await root.removeEntry('relate', { recursive: true }).catch(() => {})
  },
  async open({ uri }) {
    const t = performance.now()
    db = await RelateDb.open(uri)
    return performance.now() - t
  },
  // Commit latency: one small autocommitted write per call.
  commits({ n }) {
    const out = []
    for (let i = 0; i < n; i++) {
      const t = performance.now()
      execute(db, commit, { i, t: i * 0.1 })
      out.push(performance.now() - t)
    }
    return out
  },
  // Grows the store to `total` nodes in transactions of 1,000.
  fill({ total }) {
    let count = execute(db, nodes).rows[0].n
    while (count < total) {
      const n = Math.min(1000, total - count)
      db.begin()
      execute(db, grow, { n })
      db.commit()
      count += n
    }
    return count
  },
  close() {
    db?.free()
    db = null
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
