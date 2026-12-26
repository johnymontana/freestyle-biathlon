// The career store's dedicated worker (#70, ADR 0047). It owns its own Relate instance and the
// durable store opfs://career, which opens only in a worker. src/relate/career.js creates it and
// names statements; the worker never runs text it is sent.
import { careerHost, serve } from './career-host.js'

const DB = 'glacier-rush-career'
const STORE = 'dump'

const done = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

const finished = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = resolve
    tx.onerror = tx.onabort = () => reject(tx.error)
  })

// The in-memory fallback's row dump, one record in IndexedDB.
function indexedDb() {
  if (!self.indexedDB) return null
  let opening = null
  function open() {
    if (opening) return opening
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    // A failed open is tried again at the next save.
    opening = done(req).catch((error) => {
      opening = null
      throw error
    })
    return opening
  }
  return {
    load: async () =>
      (await done((await open()).transaction(STORE, 'readonly').objectStore(STORE).get('career'))) ?? null,
    async save(file) {
      const tx = (await open()).transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(file, 'career')
      await finished(tx)
    },
    async clear() {
      const tx = (await open()).transaction(STORE, 'readwrite')
      tx.objectStore(STORE).clear()
      await finished(tx)
    },
  }
}

// Removes the durable store's files. Relate keeps opfs://career in the folder relate/career.
async function dropDurable() {
  // A browser without a private file system, or that refuses it here, keeps no store there.
  const root = await self.navigator?.storage?.getDirectory?.().catch(() => null)
  try {
    const relate = await root?.getDirectoryHandle('relate')
    await relate?.removeEntry('career', { recursive: true })
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error
  }
}

serve(
  careerHost({
    // Relate loads only once the lock is held.
    start: () => import('./boot.js').then((boot) => boot.start()),
    locks: self.navigator?.locks,
    openDurable: (engine) => engine.RelateDb.open('opfs://career'),
    dropDurable,
    idb: indexedDb(),
  }),
  self,
)
