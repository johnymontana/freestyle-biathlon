// The optional session belongs to the app (or a sequence of headless heats).
// Keep full episodes here. The durable career slot keeps a smaller selection.
import { observations, writeEpisodes } from './episodes.js'
import { closeShadow, playerShadow } from './shadow.js'
import { restoreMind, saveMind } from './mind-memory.js'

export async function forgetLearning(session, id = null, restored = false) {
  if (!session) return
  session.circuit?.forget(id)
  const forgotten = (session.forgotten ??= new Set())
  if (id !== null) {
    forgotten.add(id)
    session.episodes?.delete(id)
    return
  }
  for (const rider of session.active ?? []) forgotten.add(rider)
  session.circuit = null
  session.episodes?.clear()
  // The previous field's pending save keeps its own forget list. The next
  // field can immediately use the newly restored backup.
  if (restored) session.forgotten = new Set()
  await closeShadow(session)
}

// Never wait for the career store on the race path. A late answer is
// discarded rather than changing a rider that already started.
async function load(session, ids, previous) {
  if (!session.career) return null
  let timeout
  try {
    return await Promise.race([
      session.career.loadRivals(ids, previous),
      new Promise((resolve) => (timeout = setTimeout(() => resolve(null), session.timeoutMs ?? 100))),
    ])
  } catch (error) {
    console.warn('Starting with fresh rival memories', error)
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export async function learningLoop(engine, session, riders, heat, lattice) {
  const ids = riders.map((r) => r.id)
  session.active = ids
  session.episodes ??= new Map()
  // An outgoing field keeps its own set, even if another heat starts while
  // an old save is still in flight.
  const skipped = session.forgotten
  const forgotten = (session.forgotten = new Set())
  // A cold retry runs inside this field's own settlement. It must wait for
  // the previous field only, just like the initial read.
  const previous = session.career?.saving
  const records = await load(
    session,
    ids.filter((id) => !skipped?.has(id)),
    previous,
  )
  const shadow = await playerShadow(engine, session, heat, lattice)
  return {
    shadow,
    episodes: (id) => (forgotten.has(id) || skipped?.has(id) ? [] : (session.episodes.get(id) ?? [])),
    async restore(mind, persona) {
      const record = records?.get(mind.id)
      if (record && !forgotten.has(mind.id) && !skipped?.has(mind.id)) await restoreMind(engine, mind, record)
      await shadow?.share(mind, persona)
    },
    async save(states) {
      const out = new Map()
      // A cold store may have missed the loading screen. Try once more
      // to establish which riders really have no previous record.
      const retry = records ? null : await load(session, ids, previous)
      for (const state of states) {
        const { mind } = state
        if (forgotten.has(mind.id)) continue
        // Finishes can fall between scheduled turns.
        const rows = observations(mind.id, heat, state.since, state.sample)
        if (rows.length && !(await writeEpisodes(engine, mind, rows, true))) continue
        // Never replace an older memory we couldn't read before the heat.
        const canSave = !!records || retry?.has(mind.id) === false
        const record = canSave ? await saveMind(engine, mind) : null
        if (forgotten.has(mind.id)) continue
        // A restart may already be waiting for this save. Refresh its session
        // rows too, but never hide an unread history with a fresh session copy.
        if (session.career ? canSave : session.active === ids)
          session.episodes.set(mind.id, mind.episodes.slice())
        if (record) out.set(mind.id, record)
      }
      for (const id of forgotten) out.delete(id)
      return out
    },
  }
}
