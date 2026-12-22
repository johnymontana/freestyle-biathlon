import { isOpen } from './seed.js'
import * as catalog from './statements/history.js'

// Sequence numbers increase even when a write is interrupted. They bound
// the total number of surviving revisions, including restored records.
function revisionStatement(seq, rival, event) {
  if (seq > CAP || (rival != null && event != null)) return catalog.revise
  if (rival != null) return catalog.reviseTold
  return event != null ? catalog.reviseSeen : catalog.reviseLocal
}

// The revisions a mind keeps, and the shift in confidence that makes one.
const CAP = 400
export const SHIFT = 0.15 + Number.EPSILON

// The number of the last revision when the next `n` still fit under the cap, or null when they do
// not or the mind keeps no history. Then a statement may append without pruning the whole mind.
export function reserve(mind, n) {
  const seq = mind.revisionSeq ?? 0
  return mind.history === false || seq + n > CAP ? null : seq
}
export const nextRevision = (mind, n) => (mind.revisionSeq = (mind.revisionSeq ?? 0) + n)

// Keep a change of source or a shift of more than 0.15. A first crash or tip
// starts a chain at zero confidence. A first ordinary sighting just seeds it.
function important({ from, conf, source, previous }, cause) {
  if (cause === 'nothing-there') return true
  if (from == null) return cause !== 'saw'
  return previous !== source || Math.abs(conf - from) > SHIFT
}

export async function revise(engine, mind, row, cause, t, rival = null, event = null) {
  if (!isOpen(mind)) return null
  if (mind.history === false) return true
  const changes = (Array.isArray(row) ? row : [row]).filter((r) => important(r, cause))
  if (!changes.length) return true
  const start = mind.revisionSeq ?? 0
  const statement = revisionStatement(start + changes.length, rival, event)
  // Two snow readings can share one paced write. A second update to the
  // same head must see the first, and a global prune must run after each.
  if (
    changes.length > 1 &&
    (statement !== catalog.reviseLocal || changes.length > 2 || changes[0].key === changes[1].key)
  ) {
    for (const r of changes) if (!(await revise(engine, mind, r, cause, t, rival, event))) return null
    return true
  }
  mind.revisionSeq = start + changes.length
  const records = changes.map(({ key, source, conf, from }, i) => ({
    key,
    seq: start + i + 1,
    source,
    conf,
    from: from ?? 0,
  }))
  const params = statement === catalog.reviseLocal ? { changes: records } : { ...records[0], rival, event }
  const rows = await engine.call(mind.handle, statement, { ...params, t, cause })
  return rows && rows.length === changes.length
}

export async function beliefHistory(engine, mind, key) {
  return isOpen(mind) ? engine.call(mind.handle, catalog.beliefHistory, { key }) : null
}

export async function changedMind(engine, mind, since = 0) {
  return isOpen(mind) ? engine.call(mind.handle, catalog.changedMind, { since }) : null
}

// One listener, one teller and at most five distinct claims (#60). A repeated
// tip may have raised confidence without moving it enough to merit a revision.
export async function reviseTips(engine, mind, rows, t, rival) {
  if (!isOpen(mind)) return null
  if (mind.history === false) return true
  const changes = []
  for (const row of rows.toSorted((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))) {
    if (!important(row, 'told')) continue
    if (row.key === changes.at(-1)?.key) throw new Error('duplicate tip in one exchange')
    const cause = row.previous === 'told' ? 'retold' : 'told'
    const seq = (mind.revisionSeq ?? 0) + changes.length + 1
    changes.push({ key: row.key, seq, from: row.from ?? 0, conf: row.conf, cause })
  }
  if (!changes.length) return true
  mind.revisionSeq = changes.at(-1).seq
  const fresh = mind.revisionSeq <= 400 && rows.every((row) => row.from == null)
  const statement = fresh ? catalog.firstTips : catalog.reviseTips
  const written = await engine.call(mind.handle, statement, { changes, t, rival })
  return written && written[0]?.added === changes.length
}
