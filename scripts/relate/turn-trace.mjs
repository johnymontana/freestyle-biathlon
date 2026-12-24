// The trace of a heat with minds: every draw, every message to the race worker, when its answer was
// handled, and what the heat became. A page writes one from a real worker and Node one from a
// simulated worker, and compareTraces() names where two of them part. Whoever reports on two traces
// prints compareTraces(...).text, which also says what was compared: the bare null of firstDifference()
// for no difference does not, and by default the answers are left out.
//
// A trace begins when the race starts, after loading: its writer is made once the world, the minds and
// the heat graph are open and every answer to a message of the loading is handled, and before the first
// draw, which is the first of the countdown. Messages sent before that are not in it, and graphs and
// transactions are numbered from there. The paddock opens in the countdown, so its messages are in the
// trace: the first is sent in draw 0. So two traces of one heat begin alike however each was loaded.
//
// A trace ends at the writer's finish(), after the last draw. A page may wait before it for answers still
// on their way: they are in the trace, handled in the gap of the last draw, and so is what the page sends
// on hearing them, which the last draw counts. A message with no answer by then is open: no gap,
// no place and no error, and took and receive are 0. Its reached, began and ended may be set, as the
// worker may have had it in hand. An independent run may end with other messages open.
//
// A trace is plain JSON:
//   format    TRACE_FORMAT
//   heat      { course, seed, rules, options, commit, engine }: which heat, and what raced it
//   draws     [{ index, dt, ticks, tick, clock, lengths }]: the draw's place from 0, seconds drawn, the
//             ticks they were split in, and after them the heat's tick, its clock, and how many events,
//             intents and splits it had logged, riders it had seen finish and messages were sent before
//             the next draw. So the draw that made an entry is known, not guessed from a clock, which
//             stands at 0 up to and through the tick of the Go, and an entry or a draw cannot be lost
//             unseen
//   messages  in the order sent, [{
//     op, name, digest, graph    what it is: name is the statement, or the first of its steps, or the op;
//                                digest covers its parameters but no handle; graph numbers the graphs
//                                in the order the messages first name them, null for a message to none
//     tx, pair                   the transaction it is in, or ends, numbered by first use as graphs are,
//                                and the graph a begin takes beside its own, numbered with the others.
//                                Only a message that has one holds it
//     draw                       sent in this draw or before the next one. -1, before the first, is of a
//                                writer made too early: it is still read, and a comparison says so
//     send, receive              ms the page spent to post it and to handle the answer
//     reached, began, ended      ms on the page's clock at the worker, or null where nobody measured
//     gap, place                 handled after draw `gap` and before the next, as answer `place` of that
//                                gap from 0; both null if the trace ended first
//     error, took }]             the answer's error text or null, and the engine time it reported
//   intents, events, splits      the heat's own lists, entry for entry
//   finishes  [{ rider, time }]  time null for a rider still out
//   counts    the minds' counts of turns, late turns and records (COUNTS below); {} without minds
// Handlers of a page run only between its draws, so gap and place say all about when an answer can act.
// Older formats:
//   1  had no index and no lengths, no tx and no pair. It is still read, the draws of its entries are
//      inferred, and what is cut from it is not noticed
//   2  was written with no index and no count of messages at first, and later with both under the same
//      number. It is refused: write the trace again
// No Node imports, so a page can load it.
export const TRACE_FORMAT = 3
const FORMATS = [1, TRACE_FORMAT]

const COUNTS = [
  'turns',
  'finished',
  'onTime',
  'late',
  'missed',
  'retries',
  'errors',
  'skipped',
  'queueSkips',
  'records',
]

const isBytes = (v) => v instanceof ArrayBuffer || ArrayBuffer.isView(v)

// FNV-1a and a second stream beside it: 64 bits as hex. Not for security.
function hash(length, at) {
  let a = 0x811c9dc5
  let b = 0x9e3779b9
  for (let i = 0; i < length; i++) {
    a = Math.imul(a ^ at(i), 0x01000193)
    b = Math.imul(b ^ at(i), 0x85ebca6b)
    b ^= b >>> 13
  }
  return [a, b].map((h) => (h >>> 0).toString(16).padStart(8, '0')).join('')
}

// A copy that JSON keeps as it is: absent fields are left out, and what JSON has no number for is text.
export function plain(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value || 0 : String(value)
  if (typeof value === 'bigint') return value + 'n'
  if (value === undefined || value === null) return null
  if (typeof value !== 'object') return value
  if (isBytes(value)) {
    const bytes = ArrayBuffer.isView(value)
      ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      : new Uint8Array(value)
    return `bytes:${bytes.length}:${hash(bytes.length, (i) => bytes[i])}`
  }
  if (Array.isArray(value)) return Array.from(value, plain)
  if (value instanceof Map || value instanceof Set) throw new Error('a trace holds plain values only')
  return Object.fromEntries(
    Object.entries(value).flatMap(([k, v]) => (v === undefined ? [] : [[k, plain(v)]])),
  )
}

const sorted = (_, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
    : v

// A race worker message's parameters as 16 hex digits, whatever order their fields are in. The ids of
// the message, its graphs and its transaction differ from run to run, and are left out: a trace numbers
// them instead.
export function messageDigest({ id, op, statement, handle, tx, pair, ...params }) {
  const text = JSON.stringify(plain(params), sorted)
  return hash(text.length, (i) => text.charCodeAt(i))
}

export const messageName = ({ op, statement, steps }) => statement ?? steps?.[0]?.[0] ?? op

// Writes the trace of `heat` as it is raced. Make it as the race starts, after loading. about: { options, commit, engine }.
//   draw(dt, ticks)        call before stepping the heat by a draw
//   sent(message)          call as a message is posted -> its entry, whose send, receive and worker times
//                          the caller may set at any time before finish()
//   handled(id, more)      call as the answer to message `id` is handled, before the page reacts -> its
//                          entry. more: { error, took, reached, began, ended, receive }
//   finish(stats)          -> the trace, checked. stats: the minds' (field.stats), or null
export function traceWriter(heat, about = {}) {
  const draws = []
  const messages = []
  const waiting = new Map()
  const graphs = new Map()
  const transactions = new Map()
  // A run's own id as a number that two runs of one heat share; undefined for no id.
  const number = (seen, id) => {
    if (id == null) return undefined
    if (!seen.has(id)) seen.set(id, seen.size)
    return seen.get(id)
  }
  let place = 0
  // Nothing moves a heat between draws, so what the last draw left is read when the next one comes.
  function close() {
    const last = draws.at(-1)
    if (!last) return
    const lengths = {
      events: heat.events.length,
      intents: heat.intents?.length ?? 0,
      splits: heat.splits.length,
      finishes: heat.riders.filter((r) => r.finishedAt !== null).length,
      messages: messages.length,
    }
    Object.assign(last, { tick: heat.ticks, clock: heat.clock, lengths })
  }
  return {
    draw(dt, ticks) {
      close()
      place = 0
      draws.push({ index: draws.length, dt, ticks })
    },
    sent(message) {
      const { id, op, handle, tx, pair } = message
      const entry = {
        op,
        name: messageName(message),
        digest: messageDigest(message),
        graph: number(graphs, handle) ?? null,
        tx: number(transactions, tx),
        pair: number(graphs, pair),
        draw: draws.length - 1,
        send: 0,
        receive: 0,
        reached: null,
        began: null,
        ended: null,
        gap: null,
        place: null,
        error: null,
        took: 0,
      }
      messages.push(entry)
      waiting.set(id, entry)
      return entry
    },
    handled(id, more = {}) {
      const entry = waiting.get(id)
      if (!entry) throw new Error('no message waits for answer ' + id)
      waiting.delete(id)
      return Object.assign(entry, more, { gap: draws.length - 1, place: place++ })
    },
    finish(stats = null) {
      close()
      const { options = {}, commit = null, engine = null } = about
      return checkTrace(
        plain({
          format: TRACE_FORMAT,
          heat: { course: heat.course.id, seed: heat.seed, rules: heat.rules, options, commit, engine },
          draws,
          messages,
          intents: heat.intents ?? [],
          events: heat.events,
          splits: heat.splits,
          finishes: heat.riders.map((r) => ({ rider: r.id, time: r.finishedAt })),
          counts: stats ? Object.fromEntries(COUNTS.map((k) => [k, stats[k]])) : {},
        }),
      )
    },
  }
}

const LISTS = ['draws', 'messages', 'intents', 'events', 'splits', 'finishes']
const ENTRY = { draws: 'draw', messages: 'message', intents: 'intent', events: 'event', splits: 'split' }
const COUNTED = ['events', 'intents', 'splits', 'finishes', 'messages']

// Returns the trace if a heat can be replayed from it and compared with it; else throws what is wrong.
export function checkTrace(trace) {
  const need = (ok, what) => {
    if (!ok) throw new Error('bad trace: ' + what)
  }
  const amount = (v) => Number.isFinite(v) && v >= 0
  const whole = (v) => Number.isInteger(v) && v >= 0
  need(trace?.format !== 2, 'format 2 is of an older writer and is no longer read: write the trace again')
  need(FORMATS.includes(trace?.format), `format ${trace?.format}, not ${FORMATS.join(' or ')}`)
  const { heat } = trace
  need(heat && typeof heat.course === 'string', 'no course')
  need(Number.isInteger(heat.seed) && typeof heat.rules === 'string', 'no seed or rules')
  need(heat.options && typeof heat.options === 'object', 'no options')
  for (const list of LISTS) {
    need(Array.isArray(trace[list]), 'no list of ' + list)
    for (const [i, entry] of trace[list].entries())
      need(entry && typeof entry === 'object', `${ENTRY[list] ?? 'finish'} ${i} is ${JSON.stringify(entry)}`)
  }
  need(trace.counts && typeof trace.counts === 'object', 'no counts')
  const { draws, messages } = trace
  need(draws.length > 0, 'no draws')
  const counted = trace.format !== 1
  let before = { tick: 0, clock: 0, lengths: Object.fromEntries(COUNTED.map((list) => [list, 0])) }
  for (const [i, d] of draws.entries()) {
    // Nothing else shows a draw lost from the countdown, which moves neither tick nor clock.
    if (counted) {
      need(whole(d.index), `draw ${i} has no index`)
      need(d.index <= i, `draw ${i} is missing: draw ${d.index} stands in its place`)
      need(d.index === i, `draw ${d.index} stands again as draw ${i}`)
    }
    need(amount(d.dt) && d.dt > 0 && whole(d.ticks) && d.ticks > 0, `draw ${i} has no length or ticks`)
    need(whole(d.tick) && amount(d.clock), `draw ${i} has no tick or clock`)
    const ran = d.tick - before.tick
    need(ran >= 0 && ran <= d.ticks && d.clock >= before.clock, `draw ${i} moves the heat wrongly`)
    if (counted)
      for (const list of COUNTED) {
        const n = d.lengths?.[list]
        need(whole(n) && n >= before.lengths[list], `draw ${i} counts its ${list} wrongly`)
      }
    before = d
  }
  for (const [i, e] of trace.events.entries()) {
    // An event knows its own place, so one lost from the middle is named.
    need(e.seq === undefined || e.seq === i, `event ${i} is missing or out of place: ${e.seq} stands there`)
    need(amount(e.t), `event ${i} (${e.kind}) has no time`)
  }
  for (const [i, s] of trace.splits.entries()) need(amount(s.t), `split ${i} (${s.rider}) has no time`)
  for (const [i, it] of trace.intents.entries())
    need(amount(it.t) && whole(it.tick), `intent ${i} (${it.rider}) has no time or tick`)
  for (const [i, f] of trace.finishes.entries())
    need(f.time === null || amount(f.time), `finish ${i} (${f.rider}) has no time`)
  // A rider still out is in finishes too, so a rider cut from it is missed by what it did.
  const riders = new Set()
  for (const [i, { rider }] of trace.finishes.entries()) {
    need(!riders.has(rider), `finish ${i} is of ${rider} again`)
    riders.add(rider)
  }
  for (const list of ['events', 'splits'])
    for (const [i, e] of trace[list].entries())
      need(riders.has(e.rider), `finishes lack rider ${e.rider}, who made entry ${i} of its ${list}`)
  const numbers = (value, at) => {
    if (value === null || typeof value !== 'object') return need(Number.isFinite(value), at + ' is no number')
    for (const [key, v] of Object.entries(value)) numbers(v, `${at}.${key}`)
  }
  numbers(trace.counts, 'counts')
  if (counted)
    for (const list of COUNTED) {
      const held = list === 'finishes' ? trace.finishes.filter((f) => f.time !== null) : trace[list]
      const [n, last] = [held.length, before.lengths[list]]
      need(n === last, `it holds ${n} ${list}, but draw ${draws.length - 1} counts ${last}`)
    }
  const gaps = new Map()
  let sent = -1
  // The draw that first counts the message in hand. One of a writer made too early is in the count of draw 0.
  let counts = 0
  for (const [i, m] of messages.entries()) {
    const at = `message ${i} (${m.name})`
    need(typeof m.op === 'string' && typeof m.name === 'string', `message ${i} has no op or name`)
    need(/^[0-9a-f]{16}$/.test(m.digest), at + ' has no digest')
    need(m.graph === null || whole(m.graph), at + ' names no graph')
    for (const key of ['tx', 'pair']) need(m[key] === undefined || whole(m[key]), `${at} has a bad ${key}`)
    need(Number.isInteger(m.draw) && m.draw >= sent && m.draw < draws.length, at + ' is out of order')
    sent = m.draw
    if (counted) {
      while (draws[counts].lengths.messages <= i) counts++
      need(Math.max(m.draw, 0) === counts, `${at} is of draw ${m.draw}, but draw ${counts} counts it`)
    }
    need(amount(m.send) && amount(m.receive) && amount(m.took), at + ' has no costs')
    need(m.error === null || typeof m.error === 'string', at + ' has no error text')
    const times = [m.reached, m.began, m.ended].filter((t) => t !== null)
    need(
      times.every((t, k) => Number.isFinite(t) && (!k || t >= times[k - 1])),
      at + ' has worker times out of order',
    )
    need((m.gap === null) === (m.place === null), at + ' has a gap or a place alone')
    if (m.gap === null) {
      need(m.receive === 0 && m.took === 0 && m.error === null, at + ' has part of an answer and no gap')
      continue
    }
    need(
      Number.isInteger(m.gap) && m.gap >= m.draw && m.gap < draws.length,
      at + ' is answered too soon or after the end',
    )
    if (!gaps.has(m.gap)) gaps.set(m.gap, [])
    gaps.get(m.gap).push(m.place)
  }
  for (const [gap, places] of gaps)
    need(
      places.sort((a, b) => a - b).every((p, i) => p === i),
      `the answers after draw ${gap} have no single order`,
    )
  return trace
}

// The first field in which two plain values differ, as { field, expected, actual }, or null.
function differ(expected, actual, field = '') {
  if (Object.is(expected, actual)) return null
  const both = [expected, actual].every((v) => v && typeof v === 'object')
  if (!both || Array.isArray(expected) !== Array.isArray(actual)) return { field, expected, actual }
  for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
    const path = Array.isArray(expected) ? `${field}[${key}]` : field ? field + '.' + key : key
    const found = differ(expected[key], actual[key], path)
    if (found) return found
  }
  return null
}

// Messages with their graphs numbered as format 1 did, by the messages sent to them alone.
function renumbered(messages) {
  const seen = new Map([[null, null]])
  return messages.map((m) => {
    if (!seen.has(m.graph)) seen.set(m.graph, seen.size - 1)
    return { ...m, graph: seen.get(m.graph) }
  })
}

const pick = (keys) => (o) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const show = (v) => (v === undefined ? 'nothing' : JSON.stringify(v))

// What a comparison reads of a trace, by list. ANSWERS it reads only when asked, UNREAD never. The
// index of a draw is its place, which checkTrace() has made sure of.
const HEAT = ['course', 'seed', 'rules', 'options']
const DRAWN = ['dt', 'ticks']
const CLOCK = ['tick', 'clock']
const RACED = COUNTED.filter((list) => list !== 'messages')
const SENT = ['name', 'op', 'graph', 'draw', 'digest']
const ANSWERS = ['gap', 'place', 'error']
const UNREAD = [
  ...['send', 'receive', 'reached', 'began', 'ended', 'took'].map((k) => 'messages.' + k),
  ...['heat.commit', 'heat.engine'],
]
const BEGINS = 'a trace begins when the race starts, after loading, and holds no message sent before'
const within = (list, keys) => Array.from(keys, (k) => `${list}.${k}`)

// Compares two traces and says what it looked at, so that "no difference" claims no more than was read.
// -> { first, compared, notCompared, inferred, text }
//   first        where `actual` first departs from `expected`, as firstDifference gives it, or null
//   compared     the fields read, such as 'messages.digest', and whole lists, such as 'events'. A heat
//                without minds has no counts, and none is named
//   notCompared  the fields of a trace that were not
//   inferred     whether a trace of format 1 left the draws of events to be inferred from the clock
//   text         all of it as a line to print
// What an answer held is in no trace. answers: also compare when each answer was handled and its error,
// which a replay is told and an independent run is not. minds: false leaves out the messages and the
// counts, for a heat raced again from its intents with no Relate; a list emptied by hand is refused.
// Without answers a message that one trace leaves open is no difference, and text says how to ask.
export function compareTraces(expected, actual, { answers = false, minds = true } = {}) {
  const traces = [expected, actual].map((t) => ({ ...checkTrace(t) }))
  const inferred = traces.some((t) => t.format === 1)
  if (!minds)
    for (const t of traces) {
      const silent = ({ lengths: { messages, ...lengths } = {}, ...d }) => ({ ...d, lengths })
      Object.assign(t, { draws: t.draws.map(silent), messages: [], counts: {} })
    }
  // Format 1 had none of these.
  const added = (keys) => (inferred ? [] : keys)
  const clock = [...CLOCK, ...added(['lengths'])]
  const message = [...SENT, ...added(['tx', 'pair']), ...(answers ? ANSWERS : [])]
  const compared = [
    ...within('heat', HEAT),
    ...within('draws', [...DRAWN, ...CLOCK]),
    ...added(minds ? ['draws.lengths'] : within('draws.lengths', RACED)),
    ...['events', 'splits', 'finishes', 'intents'],
    ...(minds ? within('messages', message) : []),
    ...within('counts', new Set(traces.flatMap((t) => Object.keys(t.counts)))),
  ]
  const old = inferred ? ['draws.lengths', ...(minds ? ['messages.tx', 'messages.pair'] : [])] : []
  const notCompared = minds
    ? [...(answers ? [] : within('messages', ANSWERS)), ...old, ...UNREAD]
    : [
        'messages',
        'counts',
        ...added(['draws.lengths.messages']),
        ...old,
        ...UNREAD.filter((f) => !f.startsWith('messages.')),
      ]
  const first = departure(traces, { clock, message, inferred })
  const guess = inferred ? ' (draws of events inferred from the clock: format 1)' : ''
  if (first) first.text += guess
  // Two traces that begin at different points differ at once, or in the numbers of their graphs.
  const early = traces.map((t) => t.messages.filter((m) => m.draw < 0).length)
  const loading = early.some(Boolean)
    ? ` (sent before the first draw: ${early[0]} messages of the expected trace and ${early[1]} of the actual; ${BEGINS})`
    : ''
  if (first?.part === 'message') first.text += loading
  const text =
    `${first ? first.text : 'no difference' + guess}${first?.part === 'message' ? '' : loading}. ` +
    `Compared: ${compared.join(', ')}. ` +
    `${minds && !answers ? 'When and how the messages were answered was not compared: pass answers: true. ' : ''}` +
    `Not compared: ${notCompared.join(', ')}.`
  return { first, compared, notCompared, inferred, text }
}

// Where `actual` first departs from `expected`, or null where what was compared is the same. null does
// not say what that was, and by default it leaves out the answers: a proof should take compareTraces().
// The earliest draw decides, so a cause is named before what followed from it: within one draw its
// length, then events, splits, finishes and intents, then messages, then the heat's clock and lengths.
// Counts come last. In a trace of format 1 the draw of an entry is inferred from the clock, and text
// says so: a Go is then named in draw 0, too early.
// -> { part, index, draw, field, expected, actual, text, compared, notCompared, inferred }. part is
// heat, draw, event, split, finish, intent, message, clock or count, and draw is null for a heat or a
// count. The last three are those of compareTraces. A finish is the earliest that differs, and `riders`
// says how many do. Where only their order in the list differs there is no `riders`, and field is index.
export function firstDifference(expected, actual, options) {
  const { first, compared, notCompared, inferred } = compareTraces(expected, actual, options)
  return first && { ...first, compared, notCompared, inferred }
}

// The first entry in which two lists differ, as { i, by, entries }, or null. entries: the two.
function entryDeparture(a, b, of) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const by = differ(a[i] && of(a[i]), b[i] && of(b[i]))
    if (by) return { i, by, entries: [a[i], b[i]] }
  }
  return null
}

// finishes is in the riders' order, not in that of time, so the first entry that differs need not be the
// earliest, and one rider missing moves all after it. -> { i, by, entries, riders } for the rider whose
// time in either trace is the earliest, and how many riders differ, or null. i is the rider's place in the
// expected list, or in the actual one if only that has it.
function finishDeparture(a, b) {
  const when = (f) => f?.time ?? Infinity
  const place = (list, rider) => list.findIndex((f) => f.rider === rider)
  const riders = [...new Set([...a, ...b].map((f) => f.rider))]
  const differing = riders.flatMap((rider) => {
    const [i, j] = [place(a, rider), place(b, rider)]
    const by = differ(a[i], b[j])
    return by ? [{ i: i < 0 ? j : i, by, entries: [a[i], b[j]], time: Math.min(when(a[i]), when(b[j])) }] : []
  })
  // The same finishes in another order: the first rider of the expected list who stands elsewhere.
  if (!differing.length) {
    const i = a.findIndex((f, k) => f.rider !== b[k].rider)
    if (i < 0) return null
    const j = place(b, a[i].rider)
    return { i, by: { field: 'index', expected: i, actual: j }, entries: [a[i], b[j]], riders: 0 }
  }
  const { time, ...least } = differing.reduce((least, next) => (next.time < least.time ? next : least))
  return { ...least, riders: differing.length }
}

function departure(traces, { clock, message, inferred }) {
  const found = (part, index, draw, by, name = '') => {
    const where = [part, index, name && `(${name})`, draw !== null && draw !== index && `in draw ${draw}`]
    const what = where.filter((w) => w || w === 0).join(' ')
    const text = `${what}: ${by.field ? by.field + ' is ' : ''}${show(by.actual)}, not ${show(by.expected)}`
    return { part, index, draw, ...by, text }
  }
  const heats = traces.map((t) => pick(HEAT)(t.heat))
  const other = differ(...heats)
  if (other) return found('heat', null, null, other)

  // The draw that made entry i of a list, timed `t` on the heat's clock: the first that left the list
  // longer than i. finishes is in the riders' order, so there it is the first that had seen as many
  // riders finish as finished by t. A rider still out counts at the last draw.
  const madeIn = (list, timed) => (trace, entry, i) => {
    const t = timed(entry)
    const by = (f) => f.time !== null && f.time <= t
    const n = list === 'finishes' ? trace.finishes.filter(by).length : i + 1
    const made = trace.format === 1 ? (d) => d.clock >= t : (d) => d.lengths[list] >= n
    const draw = t === null ? -1 : trace.draws.findIndex(made)
    return draw < 0 ? trace.draws.length - 1 : draw
  }
  // A pair that no message had named before takes a number, which format 1 did not count.
  if (inferred) for (const t of traces) if (t.format !== 1) t.messages = renumbered(t.messages)
  const index = (_, entry, i) => i
  const parts = [
    ['draw', 'draws', pick(DRAWN), index],
    ['event', 'events', (e) => e, madeIn('events', (e) => e.t), (e) => e.kind],
    ['split', 'splits', (e) => e, madeIn('splits', (e) => e.t), (e) => e.rider],
    ['finish', 'finishes', (e) => e, madeIn('finishes', (e) => e.time), (e) => e.rider],
    ['intent', 'intents', (e) => e, madeIn('intents', (e) => e.t), (e) => e.rider],
    ['message', 'messages', pick(message), (_, e) => e.draw, (e) => e.name],
    ['clock', 'draws', pick(clock), index],
  ]
  let first = null
  for (const [part, list, of, at, name = () => ''] of parts) {
    const [a, b] = traces.map((t) => t[list])
    const { i, by, entries, riders } =
      (part === 'finish' ? finishDeparture(a, b) : entryDeparture(a, b, of)) ?? {}
    if (!by) continue
    const draw = Math.min(...traces.flatMap((t, k) => (entries[k] ? [at(t, entries[k], i)] : [])))
    if (first && draw >= first.draw) continue
    first = found(part, i, draw, by, name(entries[0] ?? entries[1]))
    if (riders === 0) first.text += '; only the order of the riders in the list differs'
    if (!riders) continue
    first.riders = riders
    first.text += `; ${riders} ${riders === 1 ? 'rider differs' : 'riders differ'} in the finish`
  }
  if (first) return first
  const count = differ(...traces.map((t) => t.counts))
  return count && found('count', null, null, count)
}
