import { isOpen } from './seed.js'
import * as catalog from './statements/history.js'

// Sequence numbers increase even when a write is interrupted. They bound
// the total number of surviving revisions, including restored records.
function revisionStatement(seq, rival, event) {
  if (seq > 400 || (rival != null && event != null)) return catalog.revise
  if (rival != null) return catalog.reviseTold
  if (event != null) return catalog.reviseSeen
  return catalog.reviseLocal
}

// Keep a change of source or a shift of more than 0.15. A first crash or tip
// starts a chain at zero confidence. A first ordinary sighting just seeds it.
function important({ from, conf, source, previous }, cause) {
  if (cause === 'nothing-there') return true
  if (from == null) return cause !== 'saw'
  return previous !== source || Math.abs(conf - from) > 0.15 + Number.EPSILON
}

export async function revise(engine, mind, row, cause, t, rival = null, event = null) {
  if (!isOpen(mind)) return null
  if (mind.history === false || !important(row, cause)) return true
  const { key, source, conf, from } = row
  mind.revisionSeq = (mind.revisionSeq ?? 0) + 1
  const statement = revisionStatement(mind.revisionSeq, rival, event)
  const rows = await engine.call(mind.handle, statement, {
    key,
    seq: mind.revisionSeq,
    source,
    conf,
    from: from ?? 0,
    t,
    cause,
    rival,
    event,
  })
  return rows && rows.length > 0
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
