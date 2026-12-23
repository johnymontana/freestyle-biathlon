// A capture keeps the holds of its intents (src/rivals/holds.js), gives them back as they were, and
// can say who decided to go round a struck tree and why.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadEngine, rows } from '../scripts/relate/engine.mjs'
import { captureSteps, readIntents } from '../scripts/relate/explore-capture.js'
import { heatReport, loadCapture } from '../scripts/relate/load-capture.mjs'
import { captureText, readCapture } from '../src/heat-capture.js'
import { BATCH, becauseOf, intentLog, loadHolds } from '../src/relate/statements/capture.js'
import { hold } from '../src/rivals/holds.js'
import { intent } from '../src/rivals/intent.js'
import { read } from './count.js'

const relate = await loadEngine()

const event = (seq, kind, rider, t, d) => ({ seq, kind, rider, t, d, x: 2, score: 0, msg: '' })
// a and then b strike the trunk at 500 m. Each falls after it.
const events = [
  event(0, 'tree', 'a', 20, 500),
  event(1, 'fall', 'a', 20.5, 504),
  event(2, 'tree', 'b', 24, 500.4),
  event(3, 'fall', 'b', 24, 500.4),
]
const place = { kind: 'avoid', d: 500, x: 2.25 }
const why = (seq, over) => ({
  kind: 'trunk',
  how: 'saw',
  rider: events[seq].rider,
  t: events[seq].t,
  seq,
  heat: 1,
  trunk: '13:-1:500000:2250',
  ...over,
})
const band = {
  kind: 'band',
  from: 80,
  to: 182.5,
  hi: -6.5,
  cause: { kind: 'entry', fork: 0, t: 0, saves: 1.25 },
}
const settle = (t, holds) => intent({ tactic: 'settle', reason: 'map', expiry: t + 1, holds })
const taken = (rider, t, it) => ({ tick: Math.round(t * 60), t, rider, ...it })

const file = (intents) =>
  readCapture(
    captureText({
      format: 2,
      build: 'test',
      course: { id: 'rising-wolf', run: 13 },
      rules: '3',
      seed: 1,
      clock: 40,
      settled: false,
      riders: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: 'Rider ' + id.toUpperCase() })),
      events,
      splits: [],
      result: [],
      intents,
    }),
  )

// c takes the trunk up twice for the first strike and d once. e takes it up for the second. d also
// saw the mark b's strike left, and lets go of the trunk because of it later.
const capture = file([
  taken('d', 1, settle(1, [hold(band)])),
  taken('c', 21, settle(21, [hold({ ...place, cause: why(0) })])),
  taken('d', 22, settle(22, [hold({ ...place, side: -1, cause: why(0, { how: 'crashed' }) })])),
  taken('c', 23, settle(23, [hold({ ...place, side: 1, cause: why(0, { how: 'mark' }) })])),
  taken('e', 25, settle(25, [hold({ ...place, cause: why(2) })])),
  taken('a', 26, settle(26, [hold({ ...place, cause: why(2), drop: true })])),
  taken('d', 27, settle(27, [hold({ ...place, cause: why(2, { how: 'mark', rider: null, t: null }) })])),
])

function graph(t, of) {
  const db = loadCapture(relate, of)
  t.after(() => db.free())
  return db
}

test('holds come back from the graph as the file had them, in order and with their causes', (t) => {
  const mark = why(2, { how: 'mark', rider: null, t: null })
  const many = Array.from({ length: 6 }, (_, i) => hold({ ...place, d: 700 - i, cause: why(0) }))
  const intents = [
    // Two kinds on one intent, beside a tactic.
    taken('c', 1, {
      ...intent({ tactic: 'block', target: 'b', lane: 0, expiry: 2, reason: 'grudge' }),
      holds: [
        hold(band),
        hold({ ...place, side: -1, cause: why(0) }),
        // As track H's stand-in wrote them, with no more than a rider and a time, or a kind.
        hold({ ...place, d: 600, cause: { kind: 'trunk', rider: 'a', t: 20.5 } }),
        hold({ kind: 'band', line: 0, from: 5, to: 9, lo: 1, cause: { kind: 'entry' } }),
        hold({ kind: 'band', from: 6, to: 9 }),
      ],
    }),
    taken('c', 2, { tactic: null, reason: 'rule', target: null, lane: null, expiry: null }),
    taken('d', 3, settle(3, [hold({ ...place, side: 1, cause: mark }), hold({ ...place, drop: true })])),
    taken('d', 4, settle(4, many)),
    taken('e', 5, {
      ...intent({ tactic: 'settle', target: 'b', expiry: 6, reason: 'payoff', watchCounter: true }),
    }),
  ]
  const of = file(intents)
  // The order is that of the file, whatever order the rows were written in.
  const steps = captureSteps(of).map(([statement, params]) =>
    statement === loadHolds ? [statement, { holds: params.holds.toReversed() }] : [statement, params],
  )
  const db = graph(t, of)
  const back = readIntents(rows(db, intentLog))
  assert.deepEqual(
    back,
    of.intents.map((it, seq) => ({ seq, ...it })),
  )
  assert.ok(!Object.hasOwn(back[1], 'holds'))
  assert.ok(back.slice(0, 4).every((it) => !Object.hasOwn(it, 'watchCounter')))
  // A mark's strike has no name or time, and an older cause never had a way of knowing.
  assert.equal(back[2].holds[0].cause.rider, null)
  assert.ok(!Object.hasOwn(back[0].holds[2].cause, 'how'))
  // hold() accepts each as it is.
  for (const h of back.flatMap((it) => it.holds ?? [])) assert.deepEqual(hold(h), h)

  const other = new relate.RelateDb()
  t.after(() => other.free())
  for (const [statement, params] of steps) rows(other, statement, params)
  assert.deepEqual(readIntents(rows(other, intentLog)), back)
})

test('a capture with more holds than two batches keeps every one, each with its intent and its strike', (t) => {
  // Three to an intent, so that the end of a batch falls between the holds of one. No two are alike.
  const intents = Array.from({ length: Math.ceil((2 * BATCH + 1) / 3) }, (_, i) =>
    taken(
      'cde'[i % 3],
      25 + i / 60,
      settle(
        25 + i / 60,
        [0, 1, 2].map((n) => hold({ ...place, d: 500 + 3 * i + n, cause: why(n % 2 ? 0 : 2) })),
      ),
    ),
  )
  const of = file(intents)
  const sizes = captureSteps(of)
    .filter(([statement]) => statement === loadHolds)
    .map(([, { holds }]) => holds.length)
  assert.deepEqual(sizes, [BATCH, BATCH, 3 * intents.length - 2 * BATCH])
  assert.ok(sizes[2] > 0 && BATCH % 3)
  assert.deepEqual(
    readIntents(rows(graph(t, of), intentLog)),
    of.intents.map((it, seq) => ({ seq, ...it })),
  )
})

test('a hold is tied to its intent and to the strike that taught it, and a band to no event', (t) => {
  const db = graph(t, capture)
  assert.deepEqual(
    read(
      db,
      `MATCH (i:Intent)-[:HOLDS]->(h:Hold)
       RETURN i.seq AS intent, h.kind AS kind, COLLECT { MATCH (h)-[:BECAUSE]->(e:Event) RETURN e.seq } AS strikes
       ORDER BY intent`,
    ),
    [
      { intent: 0, kind: 'band', strikes: [] },
      ...[0, 0, 0, 2, 2, 2].map((seq, i) => ({ intent: i + 1, kind: 'avoid', strikes: [seq] })),
    ],
  )
})

test('the graph names who decided to go round a struck tree, for whose strike, how it knew and when', (t) => {
  const db = graph(t, capture)
  const first = { strike: 0, struckAt: 20, struckBy: 'a' }
  const second = { strike: 2, struckAt: 24, struckBy: 'b' }
  // c counts once, from its first hold. a only let go of the trunk. The band names no strike.
  const want = [
    { ...first, how: 'saw', rider: 'c', decidedAt: 21 },
    { ...first, how: 'crashed', rider: 'd', decidedAt: 22 },
    { ...second, how: 'saw', rider: 'e', decidedAt: 25 },
    { ...second, how: 'mark', rider: 'd', decidedAt: 27 },
  ]
  assert.deepEqual(rows(db, becauseOf), want)
  assert.deepEqual(heatReport(db, capture).decided, want)
})

test('a capture that says less, or nothing, of its holds still loads', (t) => {
  // A cause without a strike's number names nobody, and one without how leaves that open.
  const told = { kind: 'trunk', rider: 'a', t: 20 }
  const old = file([
    taken('c', 21, settle(21, [hold({ ...place, cause: told })])),
    taken('d', 22, settle(22, [hold({ ...place, cause: { ...told, seq: 0 } })])),
    // Keeping to a band is not going round a tree, whatever event it names.
    taken('e', 23, settle(23, [hold({ ...band, cause: { kind: 'entry', seq: 0 } })])),
  ])
  assert.deepEqual(rows(graph(t, old), becauseOf), [
    { strike: 0, struckAt: 20, struckBy: 'a', how: null, rider: 'd', decidedAt: 22 },
  ])
  const { intents, ...rest } = capture
  assert.equal(intents.length, 7)
  const first = readCapture({ ...rest, format: 1 })
  const report = heatReport(graph(t, first), first)
  assert.deepEqual([report.intents, report.decided, report.events], [[], [], 4])
  // A reason the graph has no place for is an error and not a silent loss.
  const strange = file([taken('c', 21, settle(21, [hold({ ...place, cause: { ...told, mood: 1 } })]))])
  assert.throws(() => captureSteps(strange), /cause has mood/)
})

test('the script prints each hold with its cause, and who decided to go round', () => {
  const dir = mkdtempSync(join(tmpdir(), 'capture-holds-'))
  try {
    const path = join(dir, 'heat.json')
    writeFileSync(path, captureText(capture))
    const out = spawnSync(process.execPath, ['scripts/relate/load-capture.mjs', path], { encoding: 'utf8' })
    assert.equal(out.status, 0, out.stderr)
    for (const line of [
      '  band 80.0 m to 182.5 m, open to -6.5 m across, because: entry, at 0.0 s, fork 0, saves 1.25 s',
      '  avoid the trunk at 500.0 m, 2.3 m across, because: trunk, saw, Rider A, at 20.0 s, event 0',
      '  let go: avoid the trunk at 500.0 m, 2.3 m across, because: trunk, saw, Rider B, at 24.0 s, event 2',
      '  avoid the trunk at 500.0 m, 2.3 m across, because: trunk, mark, event 2',
      'who decided to go round a struck tree, and why:',
      '  Rider C at 21.0 s (saw): Rider A struck it at 20.0 s, event 0',
      '  Rider D at 27.0 s (mark): Rider B struck it at 24.0 s, event 2',
    ])
      assert.ok(out.stdout.split('\n').includes(line), `${line}\nis not in\n${out.stdout}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// A heat of eight minds logs about a hundred intents, a dozen of them with a hold. Each time is a
// share of what the plain log of as many intents takes in alternate calls, so that a busy machine
// slows both. Four runs gave 2.0 to 2.6 for the log, 0.3 for who decided and 1.7 to load the holds.
test('a log with a hold on every fifth intent costs a few times one without', (t) => {
  const logOf = (every) =>
    file(
      Array.from({ length: 500 }, (_, i) => {
        const holds = i % every ? null : [hold({ ...place, cause: why(i % 2 ? 0 : 2) })]
        return taken('cde'[i % 3], 21 + i / 90, settle(21 + i / 90, holds))
      }),
    )
  const held = logOf(5)
  const without = logOf(Infinity)
  without.intents = without.intents.map(({ holds, ...it }) => it)
  const db = graph(t, held)
  const plain = graph(t, without)
  const filled = graph(t, without)
  const { holds } = captureSteps(held).find(([statement]) => statement === loadHolds)[1]
  assert.equal(holds.length, 100)
  const calls = {
    plain: () => rows(plain, intentLog),
    intentLog: () => rows(db, intentLog),
    becauseOf: () => rows(db, becauseOf),
    // On a graph of its own, which each call leaves with more holds.
    loadHolds: () => rows(filled, loadHolds, { holds }),
  }
  const times = Object.fromEntries(Object.keys(calls).map((name) => [name, []]))
  for (let k = 0; k < 14; k++)
    for (const [name, call] of Object.entries(calls)) {
      const from = performance.now()
      call()
      if (k > 3) times[name].push(performance.now() - from)
    }
  const median = (list) => list.sort((a, b) => a - b)[list.length >> 1]
  const unit = median(times.plain)
  t.diagnostic(`plain ${unit.toFixed(1)} ms`)
  for (const [name, most] of Object.entries({ intentLog: 5, becauseOf: 1, loadHolds: 5 })) {
    const share = median(times[name]) / unit
    t.diagnostic(`${name} ${share.toFixed(2)}`)
    assert.ok(share < most, `${name} took ${share.toFixed(2)} times the plain log, over ${most}`)
  }
})
