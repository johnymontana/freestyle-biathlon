// Drives src/relate/career.js for tests/browser/career.spec.js on the Vite dev server.
import { careerLine, openCareer } from '/src/relate/career.js'
import { recordHeat } from '/src/relate/career-write.js'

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
  headToHead: async (pairs) =>
    Promise.all(pairs.map(([a, b]) => career.call('career.headToHead', { a, b }).then((rows) => rows[0]))),
  read: () => career.call('career.riders'),
  stats: () => career.stats(),
  close: () => career.close(),
}
document.title = 'ready'
