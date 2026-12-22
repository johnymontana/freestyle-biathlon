// Opens a new relate and keeps it private until seeding succeeds. Shared by the rider
// minds (#58) and the heat graph (#64).

// `steps` is a list of [statement, params] pairs. Resolves to the handle, or null when the engine
// has failed; frees the handle when seeding does not finish, including when a step throws.
export async function openSeeded(engine, steps) {
  if (!engine) return null
  // The whole seed is known before opening. Avoid a round trip for every
  // schema entry and every chunk while the page is drawing the scenery.
  if (engine.seed) return engine.seed(steps)
  const handle = await engine.create()
  if (!handle) return null
  let seeded = null
  try {
    // Commit a mind's map cells before its glides. Relate can then reuse
    // the cells' temporary buffers when committing the larger edge list.
    // Both writes run inside the same seed request on the unpublished handle.
    const edges = steps.findIndex(([s]) => s.name === 'map.loadEdges')
    if (edges > 0 && !(await writeSteps(engine, handle, steps.slice(0, edges)))) return null
    seeded = await writeSteps(engine, handle, edges > 0 ? steps.slice(edges) : steps)
  } finally {
    if (!seeded) await engine.free(handle)
  }
  return seeded ? handle : null
}

// For a known list of writes, commit the whole batch in the worker. The
// gateway still applies the same lock and rollback as an interactive transaction.
export async function writeSteps(engine, handle, steps) {
  if (engine.writeSteps) return engine.writeSteps(handle, steps)
  return engine.transaction(handle, async (tx) => {
    for (const [statement, params] of steps) if ((await tx.call(statement, params)) === null) return null
    return true
  })
}

// Read a consistent snapshot in one worker request. The worker checks
// every name against its own catalog before starting the transaction.
export async function readSnapshot(engine, handle, steps) {
  if (steps.some(([statement]) => statement.kind !== 'read')) throw new Error('Expected a read statement')
  if (engine.readSnapshot) return engine.readSnapshot(handle, steps)
  return engine.transaction(handle, (tx) =>
    Promise.all(steps.map(([statement, params]) => tx.call(statement, params))),
  )
}

// Whether a relate opened here can still be used: not the null of an absent or failed engine,
// and not yet closed.
export const isOpen = (holder) => holder != null && !holder.closed

// Frees `holder.handle` once however often it is called, marking the holder closed. Resolves to
// null for a holder that is null or already closed. Waits for a transaction in progress.
export async function closeOnce(engine, holder) {
  if (!isOpen(holder)) return null
  holder.closed = true
  return engine.free(holder.handle)
}

// A mind's seed from the heat seed and the rider id, apart from the rider's own stream, which the
// policy draws from and a mind must not.
export function mindSeed(seed, id) {
  let h = (Math.imul(seed ^ 0x6d696e64, 2246822519) ^ 0x9e3779b9) >>> 0
  for (const ch of String(id)) h = Math.imul(h ^ ch.codePointAt(0), 3266489917) >>> 0
  return h >>> 1
}
