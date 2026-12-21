// Shared by the #68 command-line loader and the dev-only explorer.
import { batches } from '../../src/relate/execute.js'
import * as graph from '../../src/relate/statements/heat-graph.js'
import * as load from '../../src/relate/statements/capture.js'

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
    ({ tick, t, rider, reason, tactic, lane, target, expiry, action }, seq) => ({
      seq,
      tick,
      t,
      rider,
      reason,
      tactic,
      lane: lane ?? null,
      target: target ?? null,
      expiry: expiry ?? null,
      action: typeof action === 'string' ? action : null,
    }),
  )
  const passes = capture.events.filter((e) => e.passed != null).map(({ seq, passed }) => ({ seq, passed }))
  const splits = capture.splits.map(({ rider, mark, d, t }) => ({ rider, mark, d, t }))
  return [
    ...graph.schema.map((statement) => [statement]),
    [graph.loadRiders, { riders }],
    ...batches(load.loadEvents, 'events', events, load.BATCH),
    ...batches(load.loadIntents, 'intents', intents, load.BATCH),
    [load.linkLast],
    [load.linkNext],
    ...batches(load.linkPasses, 'passes', passes, load.BATCH),
    ...batches(graph.loadSplits, 'splits', splits, load.BATCH),
  ]
}
