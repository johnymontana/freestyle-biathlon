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
import { buildDb, cliQuery, cliVersion, loadEngine, rows } from './engine.mjs'
import { captureSteps, readIntents } from './explore-capture.js'
export { captureSteps, readIntents }

// A new RelateDb holding the capture's graph. `engine` is what loadEngine() resolves to.
export const loadCapture = (engine, capture) => buildDb(engine, captureSteps(capture))

// The standard heat queries over a loaded capture: the event count, events by kind, the last
// split mark every rider reached with its standings, the live gaps, who passed whom, duels,
// stomps followed by a pass, the player's timeline, every intent with its holds, and who decided to
// go round a struck tree and why.
export function heatReport(db, capture) {
  const read = (name, params = {}) => rows(db, graph.reads[name], params)
  const marks = Map.groupBy(capture.splits, (s) => s.mark)
  const common = [...marks].filter(([, at]) => at.length === capture.riders.length).map(([mark]) => mark)
  const mark = common.length ? Math.max(...common) : null
  const player = capture.riders.find((r) => r.player)
  return {
    events: rows(db, load.eventCount)[0].n,
    kinds: rows(db, load.eventKinds),
    intents: readIntents(rows(db, load.intentLog)),
    decided: rows(db, load.becauseOf),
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

const metres = (n) => (n == null ? 'open' : n.toFixed(1) + ' m')

// One hold in words: its kind, its place and what caused it.
function describe({ kind, line, d, x, side, from, to, lo, hi, drop, cause }, who) {
  const at =
    kind === 'avoid'
      ? `avoid the trunk at ${metres(d)}, ${metres(x)} across${side ? ` on side ${side}` : ''}`
      : `band ${metres(from)} to ${metres(to)}, ${metres(lo)} to ${metres(hi)} across`
  const why = cause && [
    cause.kind,
    cause.how,
    cause.rider != null && who(cause.rider),
    cause.t != null && `at ${cause.t.toFixed(1)} s`,
    cause.seq != null && `event ${cause.seq}`,
    cause.fork != null && `fork ${cause.fork}`,
    cause.saves != null && `saves ${cause.saves.toFixed(2)} s`,
  ]
  const snow = line < 0 ? '' : ` in fork ${line}`
  return `${drop ? 'let go: ' : ''}${at}${snow}, because: ${why?.filter(Boolean).join(', ') || 'not said'}`
}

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
  for (const i of report.intents) {
    console.log(`tick ${i.tick} ${who(i.rider)}: ${i.reason} ${i.tactic ?? 'rule'} lane ${i.lane ?? '—'}`)
    for (const h of i.holds ?? []) console.log('  ' + describe(h, who))
  }
  if (report.decided.length) console.log('who decided to go round a struck tree, and why:')
  for (const { strike, struckAt, struckBy, how, rider, decidedAt } of report.decided)
    console.log(
      `  ${who(rider)} at ${decidedAt.toFixed(1)} s (${how ?? 'how not said'}): ` +
        `${who(struckBy)} struck it at ${struckAt.toFixed(1)} s, event ${strike}`,
    )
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
