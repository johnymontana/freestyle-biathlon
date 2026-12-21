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
export async function revise(engine, mind, row, cause, t, rival = null, event = null) {
  if (!isOpen(mind)) return null
  const { key, source, conf, from, previous } = row
  if (mind.history === false) return true
  if (cause !== 'nothing-there') {
    if (from == null) {
      if (cause === 'saw') return true
    } else if (previous === source && Math.abs(conf - from) <= 0.15 + Number.EPSILON) return true
  }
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
