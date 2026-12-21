// Loads a heat capture (#68), the file the game saves with ?capture=1, into an in-memory relate as
// the heat event graph of #64 and prints the standard heat queries:
//   node scripts/relate/load-capture.mjs glacier-rush-heat-rising-wolf-123456.json [--json]
// With --out and the native relate CLI 1.6+ on PATH it also writes an on-disk store to explore:
//   node scripts/relate/load-capture.mjs heat.json --out heat.rl
//   relate query --database heat.rl --read-only 'MATCH (e:Event)-[:BY]->(r:Rider) RETURN r.id, count(*)'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { readCapture } from '../../src/heat-capture.js'
import * as graph from '../../src/relate/statements/heat-graph.js'
import * as load from '../../src/relate/statements/capture.js'
import { batches, buildDb, cliQuery, cliVersion, loadEngine, rows } from './engine.mjs'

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
    ({ tick, t, rider, reason, tactic, lane, target, expiry }, seq) => ({
      seq,
      tick,
      t,
      rider,
      reason,
      tactic,
      lane: lane ?? null,
      target: target ?? null,
      expiry: expiry ?? null,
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

// A new RelateDb holding the capture's graph. `engine` is what loadEngine() resolves to.
export const loadCapture = (engine, capture) => buildDb(engine, captureSteps(capture))

// The standard heat queries over a loaded capture: the event count, events by kind, the last
// split mark every rider reached with its standings, the live gaps, who passed whom, duels,
// stomps followed by a pass, and the player's timeline.
export function heatReport(db, capture) {
  const read = (name, params = {}) => rows(db, graph.reads[name], params)
  const marks = Map.groupBy(capture.splits, (s) => s.mark)
  const common = [...marks].filter(([, at]) => at.length === capture.riders.length).map(([mark]) => mark)
  const mark = common.length ? Math.max(...common) : null
  const player = capture.riders.find((r) => r.player)
  return {
    events: rows(db, load.eventCount)[0].n,
    kinds: rows(db, load.eventKinds),
    intents: rows(db, load.intentLog),
    mark,
    standings: mark === null ? [] : read('standingsAtMark', { mark }),
    gaps: read('liveGaps'),
    passes: read('whoPassedWhom'),
    duels: read('duels'),
    stompThenPass: read('stompThenPass'),
    timeline: player ? read('timeline', { rider: player.id }) : [],
  }
}

// Writes the capture's graph to the on-disk store `out` with the native CLI, one query a step.
export function writeStore(capture, out) {
  cliVersion()
  if (existsSync(out)) throw new Error(`${out} already exists; choose another --out or remove it`)
  for (const [statement, params] of captureSteps(capture)) cliQuery(out, statement.text, params)
}

const names = (capture) => new Map(capture.riders.map((r) => [r.id, r.name]))

function print(capture, report) {
  const name = names(capture)
  const who = (id) => `${name.get(id) ?? id}`
  const { course, rules, seed, build, settled } = capture
  console.log(
    `${course.id} (run ${course.run}), rules ${rules}, seed ${seed}, build ${build}: ` +
      `${capture.riders.length} riders, ${capture.clock.toFixed(1)} s${settled ? '' : ', not settled'}`,
  )
  console.log(`events: ${report.events} in the graph, ${capture.events.length} in the file`)
  console.log('by kind: ' + report.kinds.map(({ kind, n }) => `${kind} ${n}`).join(', '))
  for (const i of report.intents)
    console.log(`tick ${i.tick} ${who(i.rider)}: ${i.reason} ${i.tactic ?? 'rule'} lane ${i.lane ?? '—'}`)
  if (report.mark !== null) {
    console.log(`standings at ${report.mark} m:`)
    for (const s of report.standings) console.log(`  ${s.pos}. ${who(s.rider)} ${s.t.toFixed(2)} s`)
  }
  console.log("gaps at each rider's latest mark:")
  for (const g of report.gaps) console.log(`  ${who(g.rider)} ${g.mark} m +${g.gap.toFixed(2)} s`)
  console.log(
    'who passed whom: ' +
      (report.passes.map((p) => `${who(p.rider)} > ${who(p.passed)} x${p.passes}`).join(', ') || 'none'),
  )
  console.log(
    'duels: ' + (report.duels.map((d) => `${who(d.a)} / ${who(d.b)} x${d.passes}`).join(', ') || 'none'),
  )
  console.log(
    'stomp then pass: ' +
      (report.stompThenPass
        .map((s) => `${who(s.rider)} ${s.stompAt.toFixed(1)} → ${s.passAt.toFixed(1)} s`)
        .join(', ') || 'none'),
  )
  if (report.timeline.length) console.log(`player timeline: ${report.timeline.length} events`)
  console.log('result:')
  for (const r of capture.result)
    console.log(
      `  ${r.place}. ${who(r.id)} ${r.finished ? r.time.toFixed(2) + ' s' : 'DNF'}${r.held ? ` (${r.held} s held)` : ''}`,
    )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    allowPositionals: true,
    options: { out: { type: 'string' }, json: { type: 'boolean', default: false } },
  })
  if (positionals.length !== 1) {
    console.error('usage: node scripts/relate/load-capture.mjs <capture.json> [--json] [--out heat.rl]')
    process.exit(2)
  }
  const capture = readCapture(readFileSync(positionals[0], 'utf8'))
  const db = loadCapture(await loadEngine(), capture)
  try {
    const report = heatReport(db, capture)
    if (values.json) console.log(JSON.stringify(report, null, 1))
    else print(capture, report)
    if (report.events !== capture.events.length) {
      console.error(`the graph holds ${report.events} events, the file ${capture.events.length}`)
      process.exitCode = 1
    }
  } finally {
    db.free()
  }
  if (values.out) {
    writeStore(capture, values.out)
    console.log(`wrote ${values.out}; explore it with relate query --database ${values.out} --read-only`)
  }
}
