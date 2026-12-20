// Dedicated worker for the career rows: the path a player pays at the first results screen with
// ?relate=1, timed in parts. It uses the career store's own migrations, statements and heat writer
// (ADR 0047), on a store of its own, opfs://bench-career, so the page never touches the career.
// The engine loads only when the page asks, so worker start and engine start are timed apart.
import { now } from '../../../src/relate/execute.js'

const URI = 'opfs://bench-career'
let engine = null
let db = null
let career = null

// An eight-rider heat as src/relate/career-write.js's heatRecord() shapes one: placings, thirty
// moments, seven rivals' personas and a tour stop. `n` varies it from heat to heat.
function heat(n) {
  const ids = ['player', ...Array.from({ length: 7 }, (_, i) => `rider-0${i + 1}`)]
  const order = ids.map((_, i) => ids[(i + n) % ids.length])
  return {
    run: 13,
    course: 'rising-wolf',
    seed: n,
    at: 1_700_000_000_000 + n * 120_000,
    site: 'hidden-lake',
    riders: ids.map((id) => ({
      id,
      name: id === 'player' ? 'You' : id,
      kind: id === 'player' ? 'player' : 'ai',
    })),
    order: order.map((id, i) => ({ id, pos: i + 1, time: 95 + i * 1.5, score: 1200 - i * 60 })),
    moments: Array.from({ length: 30 }, (_, i) => ({
      kind: ['overtake', 'fall', 'lock', 'trick'][i % 4],
      t: i * 3,
      d: i * 40,
      by: order[i % 8],
      passed: i % 4 === 0 ? order[(i + 1) % 8] : null,
      cause: i % 4 === 1 ? 'balance' : null,
      other: null,
    })),
    traits: ids.slice(1).map((id) => ({
      id,
      skill: 0.7,
      risk: 0.4,
      aggression: 0.5,
      accuracy: 0.8,
      flair: 0.3,
      mistake: 0.3,
      form: 0.5,
    })),
  }
}

const ops = {
  // Compiles and instantiates the engine in this worker, as src/relate/career-worker.js does.
  async engine() {
    const t = now()
    const [{ start }, host, write, { execute }] = await Promise.all([
      import('../../../src/relate/boot.js'),
      import('../../../src/relate/career-host.js'),
      import('../../../src/relate/career-write.js'),
      import('../../../src/relate/execute.js'),
    ])
    engine = await start()
    career = { ...host, ...write, execute }
    return now() - t
  },
  async open() {
    const t = now()
    db = await engine.RelateDb.open(URI)
    return now() - t
  },
  // Brings the store to the newest schema: migration 1 on an empty store, a schema check after.
  migrate() {
    const t = now()
    if (career.migrate(db)) throw new Error('career store opened read-only')
    return now() - t
  },
  // One heat in one transaction, with the career's own writer.
  async write() {
    const { execute, named, writeHeat } = career
    const tx = { call: async (name, params) => execute(db, named.get(name), params).rows }
    const t = now()
    db.begin()
    try {
      const [{ n }] = await tx.call('career.nextHeat', {})
      await writeHeat(tx, heat(n))
      db.commit()
    } catch (error) {
      try {
        db.rollback()
      } catch {
        // After a wasm trap rollback() throws too (relatedb/relate#2209); keep the first error.
      }
      throw error
    }
    return now() - t
  },
  close() {
    db?.free()
    db = null
  },
  // Removes the bench's career store and nothing else.
  async wipe() {
    const root = await navigator.storage.getDirectory()
    const relate = await root.getDirectoryHandle('relate').catch((e) => {
      if (e.name === 'NotFoundError') return null
      throw e
    })
    await relate?.removeEntry(URI.slice('opfs://'.length), { recursive: true }).catch((e) => {
      if (e.name !== 'NotFoundError') throw e
    })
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
