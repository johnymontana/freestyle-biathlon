// Shared by the #68 command-line loader and the dev-only explorer.
import { batches } from '../../src/relate/execute.js'
import * as graph from '../../src/relate/statements/heat-graph.js'
import * as load from '../../src/relate/statements/capture.js'

// What a hold can say of its cause. seq is the event of the heat that taught it.
const CAUSE = ['kind', 'how', 'rider', 't', 'seq', 'heat', 'trunk', 'fork', 'saves']

// One flat row per hold (src/rivals/holds.js) of the intent at `seq`, for load.loadHolds.
const holdRows = (holds, seq) =>
  holds.map(({ kind, line, d, x, side, from, to, lo, hi, drop, cause }, n) => {
    const lost = Object.keys(cause ?? {}).find((key) => !CAUSE.includes(key))
    if (lost) throw new Error(`a hold's cause has ${lost}, which the capture graph does not keep`)
    const row = { intent: seq, n, kind, line, d, x, side, from, to, lo, hi, drop: drop || null }
    const why = {
      keys: cause && Object.keys(cause),
      cause: cause?.kind,
      how: cause?.how,
      rider: cause?.rider,
      t: cause?.t,
      event: cause?.seq,
      heat: cause?.heat,
      trunk: cause?.trunk,
      fork: cause?.fork,
      saves: cause?.saves,
    }
    return Object.fromEntries(Object.entries({ ...row, ...why }).map(([key, v]) => [key, v ?? null]))
  })

// A hold as the file had it, from a row of load.intentLog.
function readHold({ hold: h, event }) {
  const { kind, line } = h
  const place =
    kind === 'avoid'
      ? { d: h.d, x: h.x, ...(h.side != null && { side: h.side }) }
      : { from: h.from, to: h.to, lo: h.lo ?? null, hi: h.hi ?? null }
  const said = { ...h, kind: h.cause, seq: event }
  const cause = h.keys && Object.fromEntries(h.keys.map((key) => [key, said[key] ?? null]))
  return { kind, line, ...place, ...(cause && { cause }), ...(h.drop && { drop: true }) }
}

// The intents of the file from the rows of load.intentLog, in order, as tapedMinds
// (src/relate/minds.js) replays them. An intent without holds has no such key.
export const readIntents = (rows) =>
  rows.map(({ holds, watchCounter, ...it }) => ({
    ...it,
    ...(watchCounter && { watchCounter }),
    ...(holds.length && { holds: holds.map(readHold) }),
  }))

// The steps that build the graph from `capture` (readCapture's answer), as [statement, params]
// pairs. Every row carries only the fields its statement reads, in batches of load.BATCH.
export function captureSteps(capture) {
  const riders = capture.riders.map(({ id, name, player }) => ({ id, name, player: !!player }))
  const events = capture.events.map(({ seq, t, d, x, kind, msg, score, rider }) => ({
    seq,
    t,
    d,
    x,
    kind,
    msg,
    score,
    rider,
  }))
  const intents = (capture.intents ?? []).map(
    ({ tick, t, rider, reason, tactic, lane, target, expiry, watchCounter, holds }, seq) => ({
      seq,
      tick,
      t,
      rider,
      reason,
      tactic,
      lane: lane ?? null,
      target: target ?? null,
      expiry: expiry ?? null,
      watchCounter: watchCounter ?? null,
      holds: holds?.length || null,
    }),
  )
  const holds = (capture.intents ?? []).flatMap((it, seq) => holdRows(it.holds ?? [], seq))
  const passes = capture.events.filter((e) => e.passed != null).map(({ seq, passed }) => ({ seq, passed }))
  const splits = capture.splits.map(({ rider, mark, d, t }) => ({ rider, mark, d, t }))
  return [
    ...graph.schema.map((statement) => [statement]),
    [load.intentSeq],
    [graph.loadRiders, { riders }],
    ...batches(load.loadEvents, 'events', events, load.BATCH),
    ...batches(load.loadIntents, 'intents', intents, load.BATCH),
    ...batches(load.loadHolds, 'holds', holds, load.BATCH),
    [load.linkLast],
    [load.linkNext],
    ...batches(load.linkPasses, 'passes', passes, load.BATCH),
    ...batches(graph.loadSplits, 'splits', splits, load.BATCH),
  ]
}
