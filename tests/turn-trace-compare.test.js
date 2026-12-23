// What the comparison of two traces must notice, and the draw it must name: the ground on which the
// proofs of the paced comparison stand.
import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { fieldLoop, ticksIn } from '../scripts/relate/field-loop.mjs'
import { heatSetup } from '../scripts/relate/heat-runner.mjs'
import { firstDifference, traceWriter } from '../scripts/relate/turn-trace.mjs'
import { grid } from './grid.js'

const course = makeCourse(grid, 'rising-wolf')
const FRAMES = [1 / 60, 1 / 30, 0.0334, 0.12]

// Races a field drawn `dt` at a time until stop(heat), noting beside the trace which draw made each entry.
function drawn(settings, dt, stop) {
  const setup = heatSetup(course, { seed: 3, rules: '3', policy: 'v3', pursuit: 'par', ...settings })
  const heat = new Heat(course, setup.make(), { seed: 3, rules: '3', start: setup.start, ...setup.options })
  heat.intents = []
  const made = { events: [], intents: [], splits: [], finishes: heat.riders.map(() => null) }
  const trace = traceWriter(heat)
  const step = fieldLoop(heat)
  for (let k = 0; !stop(heat); k++) {
    trace.draw(dt, ticksIn(dt))
    step(dt)
    // As a mind logs one: at the tick it takes effect, on the clock of that tick.
    if (k % 50 === 0) heat.intents.push({ tick: heat.ticks, t: heat.clock, rider: 'r1', tactic: 'block' })
    for (const list of ['events', 'intents', 'splits'])
      while (made[list].length < heat[list].length) made[list].push(k)
    heat.riders.forEach((r, i) => {
      if (r.finishedAt !== null) made.finishes[i] ??= k
    })
  }
  return { heat, trace: trace.finish(), made }
}

// The trace with entry i of a list changed.
const edited = (trace, list, i, change) => ({ ...trace, [list]: trace[list].with(i, change(trace[list][i])) })

const away = (heat) => heat.riders.every((r) => r.race.phase !== 'count' && r.race.elapsed > 1)

test('a changed event is named in the draw that made it, whatever the start and the frame', () => {
  for (const [start, riders] of Object.entries({ mass: 8, interval: 3, pursuit: 4 }))
    for (const dt of FRAMES) {
      const { heat, trace, made } = drawn({ start, riders }, dt, away)
      assert.equal(heat.start.type, start)
      const gos = heat.events.filter((e) => e.kind === 'go')
      assert.equal(gos.length, riders)
      // Three seconds of countdown stand on the heat's clock at 0, and so does the first Go.
      assert.equal(gos[0].t, 0)
      assert.ok(made.events[0] >= Math.floor(3 / dt) - 1, `${start} ${dt}: ${made.events[0]}`)
      assert.equal(new Set(gos.map((e) => made.events[e.seq])).size > 1, start !== 'mass')
      for (const [i, draw] of made.events.entries()) {
        const other = edited(trace, 'events', i, (e) => ({ ...e, x: e.x + 1 }))
        const found = firstDifference(trace, other)
        assert.deepEqual(
          [found.part, found.index, found.field, found.draw],
          ['event', i, 'x', draw],
          found.text,
        )
      }
    }
})

test('a cause in the countdown is named before the Go it changed', () => {
  const { trace, made } = drawn({ start: 'mass', riders: 8 }, 1 / 30, away)
  const digest = '0123456789abcdef'
  const message = { op: 'call', name: 's', digest, graph: 0, draw: 20, send: 0, receive: 0, took: 0 }
  const unanswered = { reached: null, began: null, ended: null, gap: null, place: null, error: null }
  const from = { ...trace, messages: [{ ...message, ...unanswered }] }
  const go = edited(from, 'events', 0, (e) => ({ ...e, x: e.x + 1 }))
  const both = edited(go, 'messages', 0, (m) => ({ ...m, digest: 'f'.repeat(16) }))
  assert.equal(firstDifference(from, go).draw, made.events[0])
  assert.equal(made.events[0], 90)
  const found = firstDifference(from, both)
  assert.deepEqual([found.part, found.index, found.field, found.draw], ['message', 0, 'digest', 20])
})

test('splits, intents and finishes are named in the draw that made them, to the last finish', () => {
  const { heat, trace, made } = drawn({ start: 'mass', riders: 4 }, 0.12, (heat) => heat.done)
  const times = heat.riders.map((r) => r.finishedAt)
  // The riders do not finish in the order they are listed, or the list would hide a wrong draw.
  assert.notDeepEqual(
    times,
    times.toSorted((a, b) => a - b),
  )
  for (const [list, part, change] of [
    ['splits', 'split', (e) => ({ ...e, rider: 'x' })],
    ['intents', 'intent', (e) => ({ ...e, lane: 1 })],
    ['finishes', 'finish', (e) => ({ ...e, time: e.time + 1e-9 })],
  ]) {
    assert.ok(made[list].length > 3)
    for (const [i, draw] of made[list].entries()) {
      const found = firstDifference(trace, edited(trace, list, i, change))
      assert.deepEqual([found.part, found.index, found.draw], [part, i, draw], found.text)
    }
  }
})

// The same trace as format 1 had it, without the lengths.
const old = (trace) => ({ ...trace, format: 1, draws: trace.draws.map(({ lengths, ...d }) => d) })

test('a trace of format 1 is still read, and says that its draws were inferred', () => {
  const { trace, made } = drawn({ start: 'mass', riders: 8 }, 1 / 30, away)
  const last = trace.events.length - 1
  const change = (e) => ({ ...e, x: e.x + 1 })
  assert.ok(trace.events[last].t > 0)
  const says = / \(draws of events inferred from the clock: format 1\)$/
  for (const mine of [trace, old(trace)]) {
    assert.equal(firstDifference(mine, old(trace)), null)
    const found = firstDifference(mine, old(edited(trace, 'events', last, change)))
    assert.deepEqual([found.index, found.draw], [last, made.events[last]])
    assert.match(found.text, says)
  }
  // The clock stands at 0 through the first Go, so format 1 cannot tell its draw.
  assert.equal(firstDifference(old(trace), old(edited(trace, 'events', 0, change))).draw, 0)
  assert.doesNotMatch(firstDifference(trace, edited(trace, 'events', 0, change)).text, says)
})

test('a trace whose draws do not count its entries is refused', () => {
  const { trace } = drawn({ start: 'mass', riders: 8 }, 1 / 30, away)
  const lengths = (k, change) => edited(trace, 'draws', k, (d) => ({ ...d, lengths: change(d.lengths) }))
  for (const [bad, says] of [
    [{ ...old(trace), format: trace.format }, /draw 0 counts its events wrongly/],
    [lengths(95, (l) => ({ ...l, events: 0 })), /draw 95 counts its events wrongly/],
    [lengths(95, (l) => ({ ...l, finishes: 0.5 })), /draw 95 counts its finishes wrongly/],
    [{ ...trace, events: [...trace.events, trace.events.at(-1)] }, /last of its events were made in no draw/],
  ])
    assert.throws(() => firstDifference(trace, bad), says)
  // Two heats that logged the same in other draws are not the same.
  const later = lengths(89, (l) => ({ ...l, events: 1 }))
  const found = firstDifference(trace, later)
  assert.deepEqual([found.part, found.draw, found.field], ['clock', 89, 'lengths.events'])
})

// A trace of `messages` sent in one draw. first: the first id the engine gives, which differs from run to run.
function sending(messages, first = 1) {
  const heat = new Heat(course, heatSetup(course, { seed: 3, riders: 2 }).make(), { seed: 3 })
  const trace = traceWriter(heat)
  trace.draw(1 / 60, 2)
  const ids = Object.fromEntries(['a', 'b', 'c', 't', 'u'].map((name, i) => [name, first + 3 * i]))
  const real = ({ handle, tx, pair, ...m }) => ({ ...m, handle: ids[handle], tx: ids[tx], pair: ids[pair] })
  messages.forEach((m, i) => trace.sent({ id: first + i, ...real(m) }))
  return JSON.parse(JSON.stringify(trace.finish()))
}

test('a message’s transaction and paired graph are numbered and compared', () => {
  const call = { op: 'call', handle: 'a', statement: 's', params: {} }
  const begin = { op: 'begin', handle: 'a', rollback: false }
  const paired = { ...begin, pair: 'b' }
  const commit = { op: 'commit', tx: 't' }
  const cases = [
    // The call inside a transaction, and the same call outside it.
    [[begin, { ...call, tx: 't' }, commit], [begin, call, commit], 1, 'tx', 0, undefined],
    [[paired], [begin], 0, 'pair', 1, undefined],
    // Another transaction than the one before, and another graph.
    [
      [{ ...call, tx: 't' }, commit],
      [
        { ...call, tx: 't' },
        { ...commit, tx: 'u' },
      ],
      1,
      'tx',
      0,
      1,
    ],
    [[paired, { ...paired, pair: 'c' }], [paired, paired], 1, 'pair', 2, 1],
    // One numbering serves a graph as handle and as pair.
    [[paired, { ...call, handle: 'b' }], [paired, { ...call, handle: 'c' }], 1, 'graph', 1, 2],
  ]
  for (const [one, two, index, field, expected, actual] of cases) {
    const found = firstDifference(sending(one), sending(two))
    assert.ok(found, field)
    const { part, draw, ...by } = found
    assert.deepEqual([part, by.index, draw, by.field], ['message', index, 0, field], found.text)
    assert.deepEqual([by.expected, by.actual], [expected, actual], found.text)
    for (const list of [one, two]) assert.equal(firstDifference(sending(list), sending(list, 700)), null)
  }
  const [first, second] = sending([call, { ...call, tx: 't' }]).messages
  assert.ok(!('tx' in first) && !('pair' in first))
  assert.equal(second.digest, first.digest)
  const bad = sending([call])
  bad.messages[0].tx = 'x'
  assert.throws(() => firstDifference(bad, bad), /message 0 \(s\) has a bad tx/)
})

test('a trace of format 1 knows no transaction or pair, and its graphs still compare', () => {
  const begin = { op: 'begin', handle: 'a', pair: 'b' }
  const now = sending([begin, { op: 'free', handle: 'c' }, { op: 'free', handle: 'b' }])
  assert.deepEqual(
    now.messages.map((m) => m.graph),
    [0, 2, 1],
  )
  // The numbers format 1 gave these messages.
  const then = old(now)
  then.messages = now.messages.map(({ pair, ...m }, i) => ({ ...m, graph: i }))
  assert.equal(firstDifference(then, now), null)
  const other = edited(then, 'messages', 2, (m) => ({ ...m, graph: 0 }))
  const found = firstDifference(other, now)
  assert.deepEqual([found.index, found.field, found.expected, found.actual], [2, 'graph', 0, 2])
})
