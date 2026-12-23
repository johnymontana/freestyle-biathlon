// The trace of a heat with minds: every draw, every message to the race worker, when its answer was
// handled, and what the heat became. A page writes one from a real worker and Node one from a
// simulated worker, and firstDifference() names where two of them part. A trace is plain JSON:
//   format    TRACE_FORMAT
//   heat      { course, seed, rules, options, commit, engine }: which heat, and what raced it
//   draws     [{ dt, ticks, tick, clock }]: seconds drawn, the ticks they were split in, and the
//             heat's tick and clock after them
//   messages  in the order sent, [{
//     op, name, digest, graph    what it is: name is the statement, or the first of its steps, or the op;
//                                digest covers its parameters but no handle; graph numbers the graphs
//                                in the order the messages first name them, null for a message to none
//     draw                       sent in this draw or before the next one; -1 is before the first
//     send, receive              ms the page spent to post it and to handle the answer
//     reached, began, ended      ms on the page's clock at the worker, or null where nobody measured
//     gap, place                 handled after draw `gap` and before the next, as answer `place` of that
//                                gap from 0; both null if the heat ended first
//     error, took }]             the answer's error text or null, and the engine time it reported
//   intents, events, splits      the heat's own lists, entry for entry
//   finishes  [{ rider, time }]  time null for a rider still out
//   counts    the minds' counts of turns, late turns and records (COUNTS below); {} without minds
// Handlers of a page run only between its draws, so gap and place say all about when an answer can act.
// No Node imports, so a page can load it.
export const TRACE_FORMAT = 1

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
// the message, its graphs and its transaction differ from run to run, and are left out.
export function messageDigest({ id, op, statement, handle, tx, pair, ...params }) {
  const text = JSON.stringify(plain(params), sorted)
  return hash(text.length, (i) => text.charCodeAt(i))
}

export const messageName = ({ op, statement, steps }) => statement ?? steps?.[0]?.[0] ?? op

// Writes the trace of `heat` as it is raced. about: { options, commit, engine }.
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
  let place = 0
  // Nothing moves a heat between draws, so the last draw's clock is read when the next one comes.
  function close() {
    const last = draws.at(-1)
    if (last) Object.assign(last, { tick: heat.ticks, clock: heat.clock })
  }
  return {
    draw(dt, ticks) {
      close()
      place = 0
      draws.push({ dt, ticks })
    },
    sent(message) {
      const { id, op, handle } = message
      if (handle != null && !graphs.has(handle)) graphs.set(handle, graphs.size)
      const entry = {
        op,
        name: messageName(message),
        digest: messageDigest(message),
        graph: graphs.get(handle) ?? null,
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

// Returns the trace if a heat can be replayed from it and compared with it; else throws what is wrong.
export function checkTrace(trace) {
  const need = (ok, what) => {
    if (!ok) throw new Error('bad trace: ' + what)
  }
  const amount = (v) => typeof v === 'number' && v >= 0
  need(trace?.format === TRACE_FORMAT, `format ${trace?.format}, not ${TRACE_FORMAT}`)
  const { heat } = trace
  need(heat && typeof heat.course === 'string', 'no course')
  need(Number.isInteger(heat.seed) && typeof heat.rules === 'string', 'no seed or rules')
  need(heat.options && typeof heat.options === 'object', 'no options')
  for (const list of LISTS) need(Array.isArray(trace[list]), 'no list of ' + list)
  need(trace.counts && typeof trace.counts === 'object', 'no counts')
  const { draws, messages } = trace
  need(draws.length > 0, 'no draws')
  let before = { tick: 0, clock: 0 }
  for (const [i, d] of draws.entries()) {
    need(d.dt > 0 && Number.isInteger(d.ticks) && d.ticks > 0, `draw ${i} has no length or ticks`)
    need(Number.isInteger(d.tick) && amount(d.clock), `draw ${i} has no tick or clock`)
    const ran = d.tick - before.tick
    need(ran >= 0 && ran <= d.ticks && d.clock >= before.clock, `draw ${i} moves the heat wrongly`)
    before = d
  }
  const gaps = new Map()
  let sent = -1
  for (const [i, m] of messages.entries()) {
    const at = `message ${i} (${m.name})`
    need(typeof m.op === 'string' && typeof m.name === 'string', `message ${i} has no op or name`)
    need(/^[0-9a-f]{16}$/.test(m.digest), at + ' has no digest')
    need(m.graph === null || amount(m.graph), at + ' names no graph')
    need(Number.isInteger(m.draw) && m.draw >= sent && m.draw < draws.length, at + ' is out of order')
    sent = m.draw
    need(amount(m.send) && amount(m.receive) && amount(m.took), at + ' has no costs')
    need(m.error === null || typeof m.error === 'string', at + ' has no error text')
    const times = [m.reached, m.began, m.ended].filter((t) => t !== null)
    need(
      times.every((t, k) => Number.isFinite(t) && (!k || t >= times[k - 1])),
      at + ' has worker times out of order',
    )
    need((m.gap === null) === (m.place === null), at + ' has a gap or a place alone')
    if (m.gap === null) continue
    need(Number.isInteger(m.gap) && m.gap >= m.draw && m.gap < draws.length, at + ' is answered too soon')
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

const pick = (keys) => (o) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const show = (v) => (v === undefined ? 'nothing' : JSON.stringify(v))

// Where `actual` first departs from `expected`, or null where they are the same heat. The earliest
// draw decides, so a cause is named before what followed from it: within one draw its length, then
// events, splits, finishes and intents, then messages, then the heat's clock. Counts come last.
// Costs, worker times and the commit are not compared. answers: also when each answer was handled and
// its error, which a replay is told and an independent run is not.
// -> { part, index, draw, field, expected, actual, text }. part is heat, draw, event, split, finish,
// intent, message, clock or count, and draw is null for a heat or a count.
export function firstDifference(expected, actual, { answers = false } = {}) {
  const traces = [expected, actual].map(checkTrace)
  const found = (part, index, draw, by, name = '') => {
    const where = [part, index, name && `(${name})`, draw !== null && draw !== index && `in draw ${draw}`]
    const what = where.filter((w) => w || w === 0).join(' ')
    const text = `${what}: ${by.field ? by.field + ' is ' : ''}${show(by.actual)}, not ${show(by.expected)}`
    return { part, index, draw, ...by, text }
  }
  const heats = traces.map((t) => pick(['course', 'seed', 'rules', 'options'])(t.heat))
  const other = differ(...heats)
  if (other) return found('heat', null, null, other)

  // The draw in which an entry timed `t` on the heat's clock happened.
  const drawOf = (trace, t) => {
    const i = t === null ? -1 : trace.draws.findIndex((d) => d.clock >= t)
    return i < 0 ? trace.draws.length - 1 : i
  }
  const message = pick([
    ...['name', 'op', 'graph', 'draw', 'digest'],
    ...(answers ? ['gap', 'place', 'error'] : []),
  ])
  const index = (_, entry, i) => i
  const parts = [
    ['draw', 'draws', pick(['dt', 'ticks']), index],
    ['event', 'events', (e) => e, (trace, e) => drawOf(trace, e.t), (e) => e.kind],
    ['split', 'splits', (e) => e, (trace, e) => drawOf(trace, e.t), (e) => e.rider],
    ['finish', 'finishes', (e) => e, (trace, e) => drawOf(trace, e.time), (e) => e.rider],
    ['intent', 'intents', (e) => e, (trace, e) => drawOf(trace, e.t), (e) => e.rider],
    ['message', 'messages', message, (_, e) => e.draw, (e) => e.name],
    ['clock', 'draws', pick(['tick', 'clock']), index],
  ]
  let first = null
  for (const [part, list, of, at, name = () => ''] of parts) {
    const [a, b] = traces.map((t) => t[list])
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const by = differ(a[i] && of(a[i]), b[i] && of(b[i]))
      if (!by) continue
      const draws = traces.flatMap((t) => (t[list][i] ? [at(t, t[list][i], i)] : []))
      const draw = Math.min(...draws)
      if (!first || draw < first.draw) first = found(part, i, draw, by, name(a[i] ?? b[i]))
      break
    }
  }
  if (first) return first
  const count = differ(...traces.map((t) => t.counts))
  return count && found('count', null, null, count)
}
