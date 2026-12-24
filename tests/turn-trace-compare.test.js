// What the comparison of two traces must notice, and the draw it must name: the ground on which the
// proofs of the paced comparison stand.
import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { fieldLoop, ticksIn } from '../scripts/relate/field-loop.mjs'
import { heatSetup } from '../scripts/relate/heat-runner.mjs'
import {
  checkTrace,
  compareTraces,
  firstDifference,
  messageDigest,
  traceWriter,
  plain,
} from '../scripts/relate/turn-trace.mjs'
import { grid } from './grid.js'
import { onlySeeds } from './only-seeds.js'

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

test('a changed event is named in the draw that made it, whatever the start and the frame', (t) => {
  onlySeeds(t, 3)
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
  const sent = (d, i) => ({ ...d, lengths: { ...d.lengths, messages: i < 20 ? 0 : 1 } })
  const from = { ...trace, draws: trace.draws.map(sent), messages: [{ ...message, ...unanswered }] }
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
    ['splits', 'split', (e) => ({ ...e, mark: -1 })],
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
const old = (trace) => ({ ...trace, format: 1, draws: trace.draws.map(({ index, lengths, ...d }) => d) })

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
  const extra = { ...trace.events.at(-1), seq: trace.events.length }
  const lengths = (k, change) => edited(trace, 'draws', k, (d) => ({ ...d, lengths: change(d.lengths) }))
  for (const [bad, says] of [
    [{ ...old(trace), format: trace.format }, /draw 0 has no index/],
    [lengths(0, () => undefined), /draw 0 counts its events wrongly/],
    [lengths(95, (l) => ({ ...l, events: 0 })), /draw 95 counts its events wrongly/],
    [lengths(95, (l) => ({ ...l, finishes: 0.5 })), /draw 95 counts its finishes wrongly/],
    [{ ...trace, events: [...trace.events, extra] }, /it holds \d+ events, but draw \d+ counts \d+/],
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

// Four draws of a second, each with a tick to spare, and one or a few of everything: small enough to read.
// With `old` it is a trace of format 1, where each entry's clock gives the same draw as its lengths.
function small() {
  const lengths = (messages, events, intents, splits, finishes) => ({
    ...{ events, intents, splits, finishes, messages },
  })
  const message = (draw, gap, place, graph) => ({
    ...{ op: 'call', name: 'mind.turn', digest: '0123456789abcdef', graph, tx: 0, pair: 1, draw },
    ...{ send: 1, receive: 1, reached: 1, began: 2, ended: 3, took: 1, gap, place, error: null },
  })
  return {
    format: 3,
    heat: { course: 'c', seed: 1, rules: '2', options: { fps: 30 }, commit: 'a', engine: '1' },
    draws: [
      { index: 0, dt: 1, ticks: 3, tick: 2, clock: 1, lengths: lengths(1, 0, 0, 0, 0) },
      { index: 1, dt: 1, ticks: 3, tick: 4, clock: 2, lengths: lengths(2, 1, 0, 0, 0) },
      { index: 2, dt: 1, ticks: 3, tick: 6, clock: 3, lengths: lengths(3, 1, 1, 0, 0) },
      { index: 3, dt: 1, ticks: 3, tick: 8, clock: 4, lengths: lengths(3, 1, 1, 1, 1) },
    ],
    messages: [message(0, 1, 0, 0), message(1, 1, 1, 1), message(2, 3, 0, 0)],
    events: [{ seq: 0, t: 2, rider: 'r1', kind: 'gate', x: 0 }],
    intents: [{ tick: 6, t: 3, rider: 'r1', tactic: 'block', lane: 0 }],
    splits: [{ t: 4, rider: 'r1', d: 50 }],
    finishes: [
      { rider: 'r1', time: 4 },
      { rider: 'r2', time: null },
    ],
    counts: { turns: 3, records: { committed: 2 } },
  }
}
// The draws of a trace changed by hand, counting the messages as the messages now say.
function resend(trace) {
  for (const [i, { lengths }] of trace.draws.entries())
    lengths.messages &&= trace.messages.filter((m) => m.draw <= i).length
}
const answers = true
const not = (keys) => keys.split(' ').map((k) => 'messages.' + k)

test('a change of any field is a difference, or the field is named as not compared', () => {
  // [list, entry, field, another value it can have, the draw to name]
  const read = [
    ...[
      ['heat', null, 'course', 'd', null],
      ['heat', null, 'seed', 2, null],
      ['heat', null, 'rules', '3', null],
      ['heat', null, 'options', { fps: 60 }, null],
      ['draws', 2, 'dt', 2, 2],
      ['draws', 2, 'ticks', 4, 2],
      ['draws', 2, 'tick', 5, 2],
      ['draws', 2, 'clock', 3.5, 2],
      ['draws', 2, 'lengths', { events: 1, intents: 1, splits: 1, finishes: 0, messages: 3 }, 2],
    ],
    ...[
      ['messages', 1, 'op', 'free', 1],
      ['messages', 1, 'name', 'mind.turnAhead', 1],
      ['messages', 1, 'digest', 'f'.repeat(16), 1],
      ['messages', 1, 'graph', 0, 1],
      ['messages', 1, 'tx', 1, 1],
      ['messages', 1, 'pair', 0, 1],
      ['messages', 2, 'draw', 1, 1],
      ['messages', 2, 'draw', 3, 2],
    ],
    ...[
      ['events', 0, 'x', 1, 1],
      ['intents', 0, 'lane', 1, 2],
      ['splits', 0, 'd', 100, 3],
      ['finishes', 0, 'time', 3.5, 3],
      ['counts', null, 'turns', 4, null],
      ['counts', null, 'records', { committed: 1 }, null],
    ],
  ]
  const asked = [
    ['messages', 2, 'gap', 2, 2],
    ['messages', 2, 'error', 'too slow', 2],
  ]
  const unread = [...Object.entries({ send: 2, receive: 2, reached: 0, began: 1, ended: 4, took: 2 })].map(
    ([field, value]) => ['messages', 1, field, value],
  )
  unread.push(['heat', null, 'commit', 'b'], ['heat', null, 'engine', '2'])

  const PARTS = { draws: 'draw', messages: 'message', events: 'event', intents: 'intent', splits: 'split' }
  const change = ([list, i, field, value]) => {
    const trace = small()
    ;(i === null ? trace[list] : trace[list][i])[field] = value
    resend(trace)
    return trace
  }
  const names = ([list, , field]) =>
    ['events', 'intents', 'splits', 'finishes'].includes(list) ? list : `${list}.${field}`
  const seen = (it, options) => {
    const [list, i, field, , draw] = it
    const result = compareTraces(small(), change(it), options)
    const { first } = result
    assert.ok(first, `${names(it)} was not compared`)
    const clock = ['tick', 'clock', 'lengths'].includes(field)
    const part = clock ? 'clock' : { ...PARTS, finishes: 'finish', heat: 'heat', counts: 'count' }[list]
    assert.deepEqual([first.part, first.index, first.field.split('.')[0], first.draw], [part, i, field, draw])
    assert.ok(result.compared.includes(names(it)), names(it))
    assert.ok(!result.notCompared.includes(names(it)), names(it))
  }
  const missed = (it, options) => {
    const result = compareTraces(small(), change(it), options)
    assert.equal(result.first, null, names(it))
    assert.ok(result.notCompared.includes(names(it)), names(it))
    assert.ok(!result.compared.includes(names(it)), names(it))
  }
  for (const options of [undefined, { answers }]) {
    for (const it of read) seen(it, options)
    for (const it of unread) missed(it, options)
    for (const it of asked) (options ? seen : missed)(it, options)
  }

  // No field of a trace is left without its line above, so a new one cannot go unread in silence.
  const known = new Set([...read, ...asked, ...unread].map(names))
  const { draws, messages, heat, counts } = small()
  const fields = Object.entries({ draws: draws[0], messages: messages[0], heat, counts })
  const all = fields.flatMap(([list, entry]) => Object.keys(entry).map((k) => `${list}.${k}`))
  assert.deepEqual(
    all.filter((f) => !known.has(f)),
    ['draws.index', 'messages.place'],
  )
  const { compared, notCompared } = compareTraces(small(), small())
  assert.deepEqual(new Set([...compared, ...notCompared]), new Set([...known, 'messages.place']))
})

// The trace with its last message unanswered when it ended.
function open(trace) {
  Object.assign(trace.messages.at(-1), { gap: null, place: null, receive: 0, took: 0 })
  return trace
}

test('a message open at the end is no damage, and the text says how to compare the answers', () => {
  const how = ' When and how the messages were answered was not compared: pass answers: true. Not compared: '
  const { first, text } = compareTraces(small(), open(small()))
  assert.equal(first, null)
  assert.ok(text.includes(how), text)
  const asked = compareTraces(small(), open(small()), { answers })
  assert.deepEqual([asked.first.part, asked.first.index, asked.first.field], ['message', 2, 'gap'])
  assert.ok(!asked.text.includes('pass answers'))
  // It would not help where the messages are left out.
  assert.ok(!compareTraces(small(), small(), { minds: false }).text.includes('pass answers'))
})

test('a trace holds the answers that come before it is finished, and leaves the others open', () => {
  const heat = new Heat(course, heatSetup(course, { seed: 3, riders: 2 }).make(), { seed: 3 })
  const trace = traceWriter(heat)
  const send = (id) => trace.sent({ id, op: 'call', handle: 1, statement: 's' })
  trace.draw(1 / 60, 2)
  send(1)
  trace.draw(1 / 60, 2)
  // After the last draw: one answer, and what the page sends on hearing it, which stays open.
  trace.handled(1, { took: 2, receive: 1 })
  send(2)
  const { draws, messages } = trace.finish()
  assert.deepEqual(
    messages.map((m) => [m.draw, m.gap, m.place, m.took]),
    [
      [0, 1, 0, 2],
      [1, null, null, 0],
    ],
  )
  assert.deepEqual(
    draws.map((d) => d.lengths.messages),
    [1, 2],
  )
})

test('two answers handled in the other order are a difference where answers are compared', () => {
  const swapped = small()
  swapped.messages[0].place = 1
  swapped.messages[1].place = 0
  assert.equal(firstDifference(small(), swapped), null)
  const found = firstDifference(small(), swapped, { answers })
  assert.deepEqual([found.part, found.index, found.field, found.draw], ['message', 0, 'place', 0])
})

test('no difference says what was compared and what was not', () => {
  const failed = small()
  failed.messages[2].error = 'too slow'
  const costs = not('send receive reached began ended took')
  const result = compareTraces(small(), failed)
  assert.equal(result.first, null)
  assert.deepEqual(result.notCompared, [...not('gap place error'), ...costs, 'heat.commit', 'heat.engine'])
  assert.match(
    result.text,
    /^no difference\. Compared: heat\.course, .*, messages\.digest, .*counts\.records\. /,
  )
  assert.match(
    result.text,
    / Not compared: messages\.gap, messages\.place, messages\.error, .*heat\.engine\.$/,
  )
  const asked = compareTraces(small(), failed, { answers })
  assert.deepEqual(asked.notCompared, [...costs, 'heat.commit', 'heat.engine'])
  assert.ok(asked.text.startsWith(asked.first.text + '. Compared: '))
  // The difference on its own says it too.
  const { text, ...found } = firstDifference(small(), failed, { answers })
  const { compared, notCompared, inferred } = asked
  assert.deepEqual({ ...found, text }, { ...asked.first, compared, notCompared, inferred })
  // An old trace lacks fields, and a heat without minds has no counts: neither is claimed.
  const bare = { ...old(small()), counts: {} }
  const poor = compareTraces(bare, bare)
  assert.match(poor.text, /^no difference \(draws of events inferred from the clock: format 1\)\. /)
  assert.ok(poor.inferred && !result.inferred)
  for (const field of ['draws.lengths', 'messages.tx', 'messages.pair'])
    assert.ok(poor.notCompared.includes(field) && !poor.compared.includes(field), field)
  assert.ok(!poor.compared.some((f) => f.startsWith('counts')))
})

test('within one draw the cause is named first, in either format', () => {
  // All of it in draw 1, where format 1 finds an entry timed at the very clock of the draw.
  const from = small()
  Object.assign(from.draws[1].lengths, { intents: 1, splits: 1, finishes: 1 })
  Object.assign(from.draws[2].lengths, { splits: 1, finishes: 1 })
  from.intents[0].t = from.splits[0].t = from.finishes[0].time = 2
  const changes = [
    ['draw', (t) => (t.draws[1].dt = 9)],
    ['event', (t) => (t.events[0].x = 9)],
    ['split', (t) => (t.splits[0].d = 9)],
    ['finish', (t) => (t.finishes[0].time = 1.5)],
    ['intent', (t) => (t.intents[0].lane = 9)],
    ['message', (t) => (t.messages[1].name = 'x')],
    ['clock', (t) => (t.draws[1].tick = 3)],
    ['count', (t) => (t.counts.turns = 9)],
  ]
  for (const as of [(t) => t, old])
    for (const [k, [part]] of changes.entries()) {
      const to = structuredClone(from)
      for (const [, change] of changes.slice(k)) change(to)
      const found = firstDifference(as(from), as(to))
      assert.deepEqual([found.part, found.draw], [part, part === 'count' ? null : 1], found.text)
    }
})

test('every count of the minds is kept and compared', () => {
  const names = [
    'turns',
    'finished',
    'onTime',
    'late',
    'missed',
    'retries',
    'errors',
    'skipped',
    'queueSkips',
  ]
  const stats = { ...Object.fromEntries(names.map((name, i) => [name, i])), records: { committed: 9 } }
  const counted = (change) => {
    const heat = new Heat(course, heatSetup(course, { seed: 3, riders: 2 }).make(), { seed: 3 })
    const trace = traceWriter(heat)
    trace.draw(1 / 60, 2)
    return trace.finish({ ...stats, ...change })
  }
  assert.deepEqual(counted().counts, stats)
  for (const name of names) {
    const found = firstDifference(counted(), counted({ [name]: 99 }))
    assert.deepEqual([found?.part, found?.field, found?.actual], ['count', name, 99])
  }
})

test('a damaged trace is refused, and the message names the place', () => {
  const text = (at, key) => (at[key] = String(at[key]))
  for (const [damage, says] of [
    [(t) => text(t.draws[1], 'dt'), /draw 1 has no length/],
    [(t) => (t.draws[1].dt = Infinity), /draw 1 has no length/],
    [(t) => text(t.draws[1], 'clock'), /draw 1 has no tick or clock/],
    [(t) => text(t.events[0], 't'), /event 0 \(gate\) has no time/],
    [(t) => text(t.splits[0], 't'), /split 0 \(r1\) has no time/],
    [(t) => text(t.intents[0], 't'), /intent 0 \(r1\) has no time or tick/],
    [(t) => text(t.intents[0], 'tick'), /intent 0 \(r1\) has no time or tick/],
    [(t) => text(t.finishes[0], 'time'), /finish 0 \(r1\) has no time/],
    [(t) => text(t.counts, 'turns'), /counts\.turns is no number/],
    [(t) => text(t.counts.records, 'committed'), /counts\.records\.committed is no number/],
    [(t) => (t.messages[1].tx = 0.5), /message 1 \(mind\.turn\) has a bad tx/],
    [(t) => (t.messages[1].pair = 0.5), /message 1 \(mind\.turn\) has a bad pair/],
    [(t) => (t.messages[1].graph = 0.5), /message 1 \(mind\.turn\) names no graph/],
    [(t) => t.draws.splice(2, 1), /draw 2 is missing: draw 3 stands in its place/],
    [(t) => t.draws.splice(1, 0, t.draws[0]), /draw 0 stands again as draw 1/],
    [(t) => t.draws.pop(), /it holds 1 splits, but draw 2 counts 0/],
    [(t) => t.events.pop(), /it holds 0 events, but draw 3 counts 1/],
    [(t) => t.intents.pop(), /it holds 0 intents, but draw 3 counts 1/],
    [(t) => t.splits.pop(), /it holds 0 splits, but draw 3 counts 1/],
    [(t) => t.messages.pop(), /it holds 2 messages, but draw 3 counts 3/],
    [(t) => (t.events[0].seq = 1), /event 0 is missing or out of place: 1 stands there/],
    [(t) => (t.finishes[0].time = null), /it holds 0 finishes, but draw 3 counts 1/],
    // The cut rider made no event: its split tells of it.
    [
      (t) => {
        t.splits[0].rider = 'r3'
      },
      /finishes lack rider r3, who made entry 0 of its splits/,
    ],
    [(t) => (t.finishes[1].rider = 'r1'), /finish 1 is of r1 again/],
    [(t) => (t.messages[1].draw = 2), /message 1 \(mind\.turn\) is of draw 2, but draw 1 counts it/],
    [(t) => (t.messages[1].draw = 0), /message 1 \(mind\.turn\) is of draw 0, but draw 1 counts it/],
    [(t) => (t.draws[0].lengths.messages = 0), /message 0 \(mind\.turn\) is of draw 0, but draw 1 counts it/],
    // An answer lost, but for what it cost.
    [
      (t) => Object.assign(t.messages[2], { gap: null, place: null }),
      /message 2 .* part of an answer and no gap/,
    ],
    [(t) => open(t).messages.at(-1).took++, /message 2 .* part of an answer and no gap/],
    [(t) => open(t).messages.at(-1).receive++, /message 2 .* part of an answer and no gap/],
    [(t) => (open(t).messages.at(-1).error = 'x'), /message 2 .* part of an answer and no gap/],
    // Nothing is answered after the last draw but in its own gap.
    [(t) => (t.messages[2].gap = 4), /message 2 .* answered too soon or after the end/],
    ...['draws', 'messages', 'intents', 'events', 'splits', 'finishes'].map((list) => [
      (t) => (t[list][0] = null),
      new RegExp(`^Error: bad trace: ${list === 'finishes' ? 'finish' : list.slice(0, -1)} 0 is null$`),
    ]),
    [(t) => (t.messages[1] = null), /message 1 is null/],
    [(t) => (t.finishes[1] = null), /finish 1 is null/],
    [(t) => (t.events[0] = 7), /event 0 is 7/],
    [(t) => (t.format = 2), /format 2 is of an older writer .*: write the trace again/],
    [(t) => (t.format = 4), /format 4, not 1 or 3/],
    [(t) => t.finishes.shift(), /finishes lack rider r1, who made entry 0 of its events/],
  ]) {
    const bad = small()
    damage(bad)
    assert.throws(() => checkTrace(bad), says)
  }
  assert.deepEqual(checkTrace(small()), small())
  // Format 1 has no counts to show a message of a draw that the trace does not have.
  const past = old(open(small()))
  past.messages[2].draw = 4
  assert.throws(() => checkTrace(past), /message 2 \(mind\.turn\) is out of order/)
})

test('a draw lost from the countdown is named itself, not a later one', () => {
  const { trace } = drawn({ start: 'mass', riders: 8 }, 1 / 30, away)
  for (const k of [0, 10, 88]) {
    assert.equal(trace.draws[k].clock, 0)
    const lost = { ...trace, draws: trace.draws.toSpliced(k, 1) }
    assert.throws(() => checkTrace(lost), new RegExp(`draw ${k} is missing: draw ${k + 1} stands`))
  }
})

test('a heat raced again with no minds is compared without messages and counts, and says so', () => {
  const bare = small()
  Object.assign(bare, { messages: [], counts: {} })
  for (const d of bare.draws) d.lengths.messages = 0
  assert.equal(firstDifference(small(), bare).part, 'message')
  for (const as of [(t) => t, old]) {
    const { first, compared, notCompared } = compareTraces(as(small()), as(bare), { minds: false })
    assert.equal(first, null)
    for (const what of ['messages', 'counts']) {
      assert.ok(notCompared.includes(what))
      assert.ok(!compared.some((f) => f.startsWith(what)))
    }
    // Of the lengths all but the count of messages is compared, and format 1 has none.
    const lengths = (fields) => fields.filter((f) => f.startsWith('draws.lengths'))
    const four = ['events', 'intents', 'splits', 'finishes'].map((list) => 'draws.lengths.' + list)
    assert.deepEqual(lengths(compared), as === old ? [] : four)
    assert.deepEqual(lengths(notCompared), [as === old ? 'draws.lengths' : 'draws.lengths.messages'])
  }
  // An entry made in another draw is a difference with no minds too.
  for (const list of ['events', 'intents', 'splits', 'finishes']) {
    const sooner = structuredClone(bare)
    const k = sooner.draws.findIndex((d) => d.lengths[list] === 1) - 1
    sooner.draws[k].lengths[list] = 1
    const found = firstDifference(small(), sooner, { minds: false })
    assert.deepEqual([found.part, found.draw, found.field], ['clock', k, 'lengths.' + list])
  }
  bare.intents[0].lane = 1
  assert.equal(firstDifference(small(), bare, { minds: false }).part, 'intent')
})

test('the earliest of the finishes that differ is named, with how many riders differ', () => {
  const { heat, trace, made } = drawn({ start: 'mass', riders: 4 }, 0.12, (heat) => heat.done)
  const order = heat.riders.map((r, i) => i).sort((a, b) => trace.finishes[a].time - trace.finishes[b].time)
  // The winner is not first in the list, or stopping at the first rider would pass.
  assert.notEqual(order[0], 0)
  const later = (riders) =>
    riders.reduce((t, i) => edited(t, 'finishes', i, (f) => ({ ...f, time: f.time + 1e-9 })), trace)
  for (const [riders, says] of [
    [order, /; 4 riders differ in the finish$/],
    [order.slice(1), /; 3 riders differ in the finish$/],
    [order.slice(3), /; 1 rider differs in the finish$/],
  ]) {
    const found = firstDifference(trace, later(riders))
    assert.deepEqual([found.part, found.index, found.draw], ['finish', riders[0], made.finishes[riders[0]]])
    assert.equal(found.riders, riders.length)
    assert.match(found.text, says)
  }
})

// A trace of riders who came home, or did not, at `times`, all in the last draw.
function home(times) {
  const trace = small()
  trace.finishes = Object.entries(times).map(([rider, time]) => ({ rider, time }))
  // Of a rider whom every test below keeps.
  trace.events[0].rider = trace.splits[0].rider = 'r3'
  trace.draws.at(-1).lengths.finishes = trace.finishes.filter((f) => f.time !== null).length
  return trace
}
const finish = (one, two) => {
  const found = firstDifference(home(one), home(two))
  assert.equal(found.part, 'finish', found.text)
  return found
}

test('a finish that only one trace holds counts at its own time', () => {
  const both = { r1: 3.8, r2: 3.5, r3: 3 }
  // The second home is out in one trace, and the third is home a little later: the second comes first.
  const one = { ...both, r2: null, r1: 3.9 }
  for (const [a, b] of [
    [both, one],
    [one, both],
  ]) {
    const { index, text, riders } = finish(a, b)
    assert.deepEqual([index, riders], [1, 2], text)
  }
  // The other way round, the rider who is out in one trace is the later of the two.
  const last = { ...both, r1: null, r2: 3.6 }
  for (const [a, b] of [
    [both, last],
    [last, both],
  ])
    assert.equal(finish(a, b).index, 1)
  // So is a rider whom one trace lacks.
  const { r1, ...without } = { ...both, r2: 3.6 }
  assert.deepEqual([finish(both, without).index, finish(without, both).index], [1, 0])
  // Of two at the same instant it is the first in the list.
  assert.equal(finish({ r1: 3.5, r2: 3.5, r3: 3 }, { r1: 3.6, r2: 3.6, r3: 3 }).index, 0)
})

test('riders who differ in the finish are counted by rider, not by their place in the list', () => {
  const all = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['r' + (i + 1), 3 + i / 10]))
  const { r1, ...seven } = all
  const cut = finish(all, seven)
  assert.deepEqual(
    [cut.index, cut.riders, cut.expected, cut.actual],
    [0, 1, { rider: 'r1', time: 3 }, undefined],
  )
  assert.match(cut.text, /^finish 0 \(r1\) in draw 3: nothing, not .*; 1 rider differs in the finish$/)
  const more = finish(seven, all)
  assert.deepEqual([more.index, more.riders, more.expected, more.actual.rider], [0, 1, undefined, 'r1'])
  assert.equal(finish(all, { ...seven, r9: 3 }).riders, 2)
  // The same finishes in another order of riders are a difference, though no rider differs. The text is of
  // one rider: r4 has given its place to r5, and it is r4's own finish and draw that are named.
  const [expected, actual] = [home(all), home(all)]
  // r5 comes home in draw 1 and r4 in draw 2.
  for (const { finishes, draws } of [expected, actual]) {
    for (const f of finishes) f.time = { r5: 2, r4: 3 }[f.rider] ?? 4
    ;[1, 2].forEach((k) => (draws[k].lengths.finishes = k))
  }
  const [r4, r5] = actual.finishes.splice(3, 2)
  actual.finishes.splice(3, 0, r5, r4)
  const order = firstDifference(expected, actual)
  assert.equal(
    order.text,
    'finish 3 (r4) in draw 2: index is 4, not 3; only the order of the riders in the list differs',
  )
  assert.deepEqual([order.part, order.index, order.draw, order.field], ['finish', 3, 2, 'index'])
  assert.ok(!('riders' in order))
  assert.equal(firstDifference(expected, structuredClone(expected)), null)
})

test('a zero has one form in a trace, as JSON keeps no minus zero', () => {
  const kept = plain({ x: -0, list: [-0, 0, -1] })
  assert.ok(Object.is(kept.x, 0) && Object.is(kept.list[0], 0))
  assert.deepEqual(kept, JSON.parse(JSON.stringify(kept)))
  // Else a trace fresh from its heat would differ from the same trace read from a file.
  const { trace } = drawn({ start: 'mass', riders: 8 }, 1 / 30, away)
  const zero = plain(edited(trace, 'events', 0, (e) => ({ ...e, x: -0 })))
  assert.equal(firstDifference(zero, JSON.parse(JSON.stringify(zero))), null)
})

test('a trace begun before the race started is told by name', () => {
  const early = small()
  early.messages.unshift({ ...early.messages[0], name: 'create', draw: -1, gap: -1 })
  for (const d of early.draws) d.lengths.messages++
  const rule = 'a trace begins when the race starts, after loading, and holds no message sent before'
  const says = (one, two) =>
    ` (sent before the first draw: ${one} messages of the expected trace and ${two} of the actual; ${rule})`
  const found = firstDifference(small(), early)
  assert.deepEqual([found.part, found.index, found.draw], ['message', 0, -1])
  assert.ok(found.text.endsWith(says(0, 1)), found.text)
  assert.ok(firstDifference(early, small()).text.endsWith(says(1, 0)))
  // It is told where nothing differs too, or something else does, and only once.
  const heard = (text) => text.split(rule).length - 1
  const { first, text } = compareTraces(early, early)
  assert.equal(first, null)
  assert.ok(text.startsWith('no difference' + says(1, 1) + '. '), text)
  assert.equal(heard(compareTraces(small(), early).text), 1)
  const other = structuredClone(early)
  other.events[0].x = 1
  assert.equal(heard(compareTraces(early, other).text), 1)
  assert.equal(heard(compareTraces(small(), small()).text), 0)
})

test('a digest covers whatever a message carries', () => {
  const steps = (params) => ({ op: 'writeSteps', handle: 1, steps: [['heat.event', params]] })
  const record = (at) => ({ op: 'record', handle: 1, mind: { rider: 'r1' }, records: [{ at }] })
  for (const [one, two] of [
    [steps({ seq: 1 }), steps({ seq: 2 })],
    [record(1), record(2)],
    [record(1), { ...record(1), mind: { rider: 'r2' } }],
    [
      { op: 'begin', handle: 1, rollback: true },
      { op: 'begin', handle: 1, rollback: false },
    ],
    [
      { op: 'create', options: { a: 1 } },
      { op: 'create', options: { a: 2 } },
    ],
  ]) {
    assert.equal(messageDigest(one), messageDigest(structuredClone(one)))
    assert.notEqual(messageDigest(one), messageDigest(two), JSON.stringify(two))
  }
})
