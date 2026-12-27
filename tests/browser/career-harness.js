// Drives src/relate/career.js for tests/browser/career.spec.js on the Vite dev server.
import { careerLine, openCareer } from '/src/relate/career.js'
import { clearCareer, recordHeat } from '/src/relate/career-write.js'

// Workers that take storage away before the real career worker starts.
const workers = {
  real: new URL('/src/relate/career-worker.js', location.href),
  'no-opfs': new URL('./career-no-opfs.worker.js', import.meta.url),
  'no-storage': new URL('./career-no-storage.worker.js', import.meta.url),
}

let career = null
const riders = (n) => Array.from({ length: n }, (_, i) => ({ id: 'r' + i, name: 'Rider ' + i, kind: 'ai' }))
const state = () => ({
  status: career.status,
  reason: career.reason,
  readOnly: career.readOnly,
  line: careerLine(career),
})

window.harness = {
  // Opens the career and reports the longest main-thread gap while it opened, in ms.
  async open(kind = 'real', options = {}) {
    let gap = 0
    let last = performance.now()
    let watching = true
    const tick = () => {
      const now = performance.now()
      gap = Math.max(gap, now - last)
      last = now
      if (watching) setTimeout(tick, 0)
    }
    tick()
    const started = performance.now()
    career = await openCareer({ spawn: () => new Worker(workers[kind], { type: 'module' }), ...options })
    const ms = performance.now() - started
    watching = false
    return { ...state(), ms, gap }
  },
  state,
  // One heat's write: riders saved in one transaction.
  write: (n = 8) => career.transaction((tx) => tx.call('career.saveRiders', { riders: riders(n) })),
  // A heat write that fails halfway and must leave nothing behind.
  failedWrite: () =>
    career.transaction(async (tx) => {
      await tx.call('career.saveRiders', { riders: [{ id: 'ghost', name: 'Ghost', kind: 'ai' }] })
      throw new Error('moments missing')
    }),
  // Removes the durable store and the IndexedDB dump. Call before opening.
  async wipe() {
    const root = await navigator.storage.getDirectory().catch(() => null)
    for await (const name of root?.keys() ?? []) await root.removeEntry(name, { recursive: true })
    await new Promise((resolve) => {
      const req = indexedDB.deleteDatabase('glacier-rush-career')
      req.onsuccess = req.onerror = req.onblocked = resolve
    })
  },
  // `n` finished heats of four riders, in an order that turns with each heat (#73).
  async heats(n) {
    const field = ['player', 'kai', 'mira', 'oslo']
    for (let i = 0; i < n; i++) {
      const order = field.map((_, k) => field[(k + i * (i % 3)) % field.length])
      await recordHeat(career, {
        run: 13,
        course: 'rising-wolf',
        seed: i,
        at: 1_700_000_000_000 + i,
        site: null,
        riders: field.map((id) => ({ id, name: id, kind: id === 'player' ? 'player' : 'ai' })),
        order: order.map((id, k) => ({ id, pos: k + 1, time: 90 + k, score: 1000 - k })),
        moments: [
          { kind: 'overtake', t: 3, d: 40, by: order[0], passed: order[1], cause: null, other: null },
        ],
        traits: [],
      })
    }
  },
  backup: async () => JSON.stringify(await career.exportFile()),
  restore: (text) => career.importFile(text),
  clear: () => clearCareer(career),
  // Whether the origin's private files or the IndexedDB dump hold `text`. Close the career first.
  async traces(text) {
    const wanted = new TextEncoder().encode(text)
    const has = (bytes) => {
      for (let i = bytes.indexOf(wanted[0]); i >= 0; i = bytes.indexOf(wanted[0], i + 1))
        if (wanted.every((b, k) => bytes[i + k] === b)) return true
      return false
    }
    const found = []
    const walk = async (folder, path) => {
      for await (const [name, handle] of folder.entries())
        if (handle.kind === 'directory') await walk(handle, path + name + '/')
        else if (has(new Uint8Array(await (await handle.getFile()).arrayBuffer()))) found.push(path + name)
    }
    const root = await navigator.storage.getDirectory().catch(() => null)
    if (root) await walk(root, '')
    const db = await new Promise((resolve) => {
      const req = indexedDB.open('glacier-rush-career')
      // Without a dump there is no database, and looking for one must not make it.
      req.onupgradeneeded = () => req.transaction.abort()
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    })
    if (db) {
      const dumps = await new Promise((resolve, reject) => {
        const req = db.transaction('dump').objectStore('dump').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      if (JSON.stringify(dumps).includes(text)) found.push('IndexedDB')
      db.close()
    }
    return found
  },
  headToHead: async (pairs) =>
    Promise.all(pairs.map(([a, b]) => career.call('career.headToHead', { a, b }).then((rows) => rows[0]))),
  read: () => career.call('career.riders'),
  stats: () => career.stats(),
  close: () => career.close(),
}
document.title = 'ready'
