// The page's side of the career store (#70, ADR 0047). main.js imports this module behind
// __RELATE__, so neither it nor the worker reaches Glacier-Rush.html. Every call resolves, to rows
// or to null: the career never blocks or breaks play.

import { validate } from './rows.js'
import { SHAPE } from './career-shape.js'

// The heat record and writer travel in this module's chunk, so the slot needs no import of its own.
export { clearCareer, heatRecord, recordHeat } from './career-write.js'

// Settings lines, in the tone of the tour notice.
export const LINES = Object.freeze({
  durable: 'Career saved on this device.',
  memory: 'Career saved in this browser.',
  unsaved: 'Career lasts until this tab closes.',
  none: 'Career unavailable.',
  locked: 'Another tab holds the career.',
})

// `saved` is false while the in-memory career is not being saved to IndexedDB.
export function careerLine({ status, reason, saved = true }) {
  if (status === 'none' && reason === 'locked') return LINES.locked
  if (status === 'memory' && !saved) return LINES.unsaved
  return LINES[status]
}

// Longest waits for the worker. Opening includes fetching and starting Relate (1.4 s to start on
// one phone); a write's fn gets as long as a call.
const OPEN_MS = 60_000
const CALL_MS = 10_000
// A restore loads the backup twice, once to check it and once into the career.
const IMPORT_MS = 60_000

// Checks a backup's text in this page before the worker sees it (#73), so the player hears what is
// wrong at once and the confirmation can name what the backup holds. Resolves to { ok, reason } and,
// when ok, { heats, riders }.
export function checkBackup(text) {
  const checked = validate(text, SHAPE)
  return checked.ok ? { ok: true, heats: checked.counts.Heat, riders: checked.counts.Rider } : checked
}

const spawnWorker = () => new Worker(new URL('./career-worker.js', import.meta.url), { type: 'module' })

// Resolves to { status, reason, readOnly, saved, call(name, params), transaction(fn), stats(),
// exportFile(), importFile(text), clear(), close() }. status is 'durable', 'memory' or 'none'. `spawn`
// returns a Worker or anything with postMessage, onmessage, onerror and terminate; tests pass their
// own. `onChange` hears the career whenever its status or saved flag changes after it opened.
export async function openCareer({
  spawn = spawnWorker,
  openMs = OPEN_MS,
  callMs = CALL_MS,
  onChange = () => {},
} = {}) {
  let worker
  try {
    worker = spawn()
  } catch (error) {
    console.warn('Career worker unavailable', error)
    return closed('worker')
  }
  let next = 0
  let ready = false
  const pending = new Map()
  const ok = (reply) => !!reply && reply.error === undefined
  const changed = () => {
    if (!ready) return
    try {
      onChange(career)
    } catch (error) {
      console.warn('Career listener failed', error)
    }
  }
  const career = {
    status: 'none',
    reason: null,
    readOnly: false,
    saved: true,
    // Reads only: a write named here is refused, since it belongs to no transaction.
    async call(name, params) {
      const reply = await send({ name, params })
      return reply?.rows ?? null
    },
    // Runs fn({ call }) between begin and commit. tx.call rejects on any error, so fn stops; the
    // transaction then rolls back and resolves to null, as it does when fn takes longer than a
    // call may. Resolves to fn's result after the commit.
    async transaction(fn) {
      const begun = await send({ op: 'begin' })
      if (!ok(begun)) return null
      const tx = begun.result
      const call = async (name, params) => {
        const reply = await send({ name, params, tx })
        if (!ok(reply)) throw new Error(reply?.error ?? 'Career call failed')
        return reply.rows
      }
      let result
      let timer
      try {
        result = await Promise.race([
          fn({ call }),
          new Promise(
            (_, reject) =>
              (timer = setTimeout(() => reject(new Error('Career write took too long')), callMs)),
          ),
        ])
      } catch (error) {
        console.warn('Career write rolled back', error)
        await send({ op: 'rollback', tx })
        return null
      } finally {
        clearTimeout(timer)
      }
      const committed = await send({ op: 'commit', tx })
      if (!ok(committed)) return null
      if (career.saved !== (committed.result?.saved !== false)) {
        career.saved = !career.saved
        changed()
      }
      return result
    },
    async stats() {
      return (await send({ op: 'stats' }))?.result ?? null
    },
    // The career as a backup file's object (#73), or null.
    async exportFile() {
      const reply = await send({ op: 'export' })
      return ok(reply) ? reply.result : null
    },
    // Replaces the career with a backup's text (#73). Resolves to { counts } with the restored
    // career's counts, or { error } naming why nothing changed.
    async importFile(text) {
      if (importing) return { error: 'A restore is already running.' }
      importing = send({ op: 'import', text }, IMPORT_MS)
      const reply = await importing
      importing = null
      if (!reply) return { error: 'The career is unavailable.' }
      if (!ok(reply)) return { error: reply.error }
      if (career.saved !== (reply.result?.saved !== false)) {
        career.saved = !career.saved
        changed()
      }
      return { counts: reply.result }
    },
    // Deletes the career (ADR 0062). Resolves to { left }, true when a copy from another visit
    // would not go, or to { error }. Go through clearCareer(), which waits for a heat being written.
    async clear() {
      const reply = await send({ op: 'clear' })
      if (!reply) return { error: 'The career is unavailable.' }
      if (!ok(reply)) return { error: reply.error }
      const { left, ...now } = reply.result
      const same = career.saved === now.saved && career.status === now.status
      Object.assign(career, now)
      if (!same) changed()
      return { left }
    },
    close: () => die('closed'),
  }

  function die(reason) {
    if (!worker) return
    try {
      worker.terminate?.()
    } catch {
      /* Already gone. */
    }
    worker = null
    const was = career.status
    career.status = 'none'
    career.reason ??= reason
    for (const resolve of pending.values()) resolve(null)
    pending.clear()
    if (was !== 'none') changed()
  }

  // Resolves to the worker's reply, or null when the worker is gone, refuses the message or stays
  // silent too long.
  // While a restore runs, the worker answers nothing else, so other messages wait for it rather
  // than time out behind it.
  let importing = null
  function send(message, ms = callMs) {
    if (importing && message.op !== 'import') return importing.then(() => send(message, ms))
    if (!worker) return Promise.resolve(null)
    const id = ++next
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        // A worker that stops answering is treated as gone.
        pending.delete(id)
        resolve(null)
        die('timeout')
      }, ms)
      pending.set(id, (reply) => {
        clearTimeout(timer)
        resolve(reply)
      })
      try {
        worker.postMessage({ id, ...message })
      } catch (error) {
        // A parameter that cannot be cloned fails this call only.
        console.warn('Career message refused', error)
        clearTimeout(timer)
        pending.delete(id)
        resolve(null)
      }
    })
  }

  worker.onmessage = ({ data }) => {
    const resolve = pending.get(data?.id)
    if (!resolve) return
    pending.delete(data.id)
    resolve(data)
    if (data.dead) die('failed')
  }
  worker.onerror = (event) => {
    event?.preventDefault?.()
    console.warn('Career worker failed', event?.message ?? event)
    die('failed')
  }

  const opened = (await send({ op: 'open' }, openMs))?.result
  if (!opened || opened.status === 'none') {
    career.reason = opened?.reason ?? career.reason ?? 'worker'
    die(career.reason)
    return career
  }
  career.status = opened.status
  career.readOnly = !!opened.readOnly
  career.saved = opened.saved !== false
  ready = true
  return career
}

function closed(reason) {
  return {
    status: 'none',
    reason,
    readOnly: false,
    saved: true,
    call: async () => null,
    transaction: async () => null,
    stats: async () => null,
    exportFile: async () => null,
    importFile: async () => ({ error: 'The career is unavailable.' }),
    clear: async () => ({ error: 'The career is unavailable.' }),
    close() {},
  }
}
