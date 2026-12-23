// A race worker for Node heats that takes time, on a simulated clock. In front of it stands the game's
// own client (connectRace in src/relate/race-client.js), behind it the game's own host (raceHost) over
// the Node engine. So late turns, retries, one turn at a time and lost records come from the code the
// game runs. runMindHeat in ./minds-runner.mjs races a heat through it with its `device` option.
//
// The real query runs at once and only its answer waits, so contents are true and times simulated:
//   reaches the worker = sent + transit
//   begins             = the later of that and the worker being free
//   ends               = begins + service time
//   handled            = ends + transit, between two draws and not while the page is busy with one
// Neither channel lets a message overtake another. Nothing here reads a real clock or Math.random.
import { hash } from 'node:crypto'
import { setImmediate } from 'node:timers/promises'
import { connectRace } from '../../src/relate/race-client.js'
import { raceHost } from '../../src/relate/race-host.js'
import { ticksIn } from './field-loop.mjs'
import { traceWriter } from './turn-trace.mjs'

// The reads of a turn: the only messages here that the game's 8 ms limit stops.
const READS = new Set(['mind.turn', 'mind.turnAhead'])

// A table of times is an object of these functions, in ms. A rank from 0 to 1 says how slow the moment
// is, 1 being the slowest.
//   service(name, rank)          one statement, or a whole message of another op, by the op's name:
//                                'stories', 'writeSteps' (the heat graph), 'readSnapshot', 'seed',
//                                'begin', 'commit', 'abort', 'free'. It must throw for a name it lacks
//   recordFixed(rank)            a record beside its statements, each of which costs its service()
//   timeoutRate(name, attempt)   the share of a turn's reads that are stopped, attempt being 1 or 2
//   stopped(name, rank)          how long a stopped read held the worker
//   transit(rank)                a message on its way, each way
//   send(rank), receive(rank)    what posting a message and handling its answer cost the page
const TABLE = ['service', 'recordFixed', 'timeoutRate', 'stopped', 'transit', 'send', 'receive']
const nothing = () => 0
export const NO_DELAY = Object.freeze(Object.fromEntries(TABLE.map((name) => [name, nothing])))

// A number between 0 and 1 from a key, never either. Close keys give unrelated numbers.
export const rankOf = (key) => (parseInt(hash('sha1', key).slice(0, 12), 16) + 0.5) / 2 ** 48

// The standard normal value below which a share p lies (Acklam's approximation, good to 1e-9).
export function normalAt(p) {
  const over = (top, bottom, x) => top.reduce((s, c) => s * x + c, 0) / bottom.reduce((s, c) => s * x + c, 0)
  const tail = [
    [
      -7.784894002430293e-3, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968,
      2.938163982698783,
    ],
    [7.784695709041462e-3, 0.3224671290700398, 2.445134137142996, 3.754408661907416, 1],
  ]
  if (p < 0.02425) return over(...tail, Math.sqrt(-2 * Math.log(p)))
  if (p > 1 - 0.02425) return -over(...tail, Math.sqrt(-2 * Math.log(1 - p)))
  const q = p - 0.5
  const middle = [
    [
      -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716,
      2.506628277459239,
    ],
    [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572, 1],
  ]
  return q * over(...middle, q * q)
}

// The time at a rank of the lognormal curve through a median and a 95th percentile.
const curve = ([median, p95], rank) => median * Math.exp((Math.log(p95 / median) / 1.645) * normalAt(rank))

// Hand-set [median, 95th percentile] in ms, for tuning only, until measured times replace them. They
// come from one GitHub run of the race worker at 53fa118 at normal speed and slowed four times. A line
// under `guessed` is a guess, or rests on few calls. "4x" is four times slower than that runner, no phone.
const SETS = {
  '1x': {
    measured: {
      'mind.turn': [1.2, 2.5],
      'mind.sawSnow': [2.2, 4.7],
      'mind.reviseLocal': [1.9, 5.6],
      'mind.report': [2.0, 4.7],
      'mind.witness': [1.4, 2.2],
      'mind.cleanPass': [2.1, 4.0],
    },
    guessed: {
      'mind.turnAhead': [3.0, 5.0],
      'mind.react': [2.4, 7.7],
      'mind.defendMate': [3.0, 4.5],
      'mind.intends': [1.1, 2.1],
      'mind.recordStrike': [4.3, 6.4],
      writeSteps: [2, 6],
      stories: [2, 5],
    },
    exchange: [1, 3],
    recordFixed: [0.7, 1.5],
    transit: 0.5,
    send: [0.05, 1.5],
    receive: [0.03, 0.3],
    timeouts: { 'mind.turn': [0, 0], 'mind.turnAhead': [0, 0] },
    stopped: [9, 13],
  },
  '4x': {
    measured: {
      'mind.turn': [5.8, 12.2],
      'mind.sawSnow': [12.6, 30.9],
      'mind.reviseLocal': [10.6, 29.0],
      'mind.report': [10.9, 21.5],
      'mind.witness': [7.1, 14.5],
      'mind.cleanPass': [11.5, 24.6],
    },
    guessed: {
      'mind.turnAhead': [9.4, 14.9],
      'mind.react': [11.2, 23.9],
      'mind.defendMate': [16.0, 22.7],
      'mind.intends': [9.6, 19.0],
      'mind.recordStrike': [22.6, 58.7],
      writeSteps: [10, 25],
      stories: [9, 18],
    },
    exchange: [5, 12],
    recordFixed: [2.5, 6],
    transit: 2,
    send: [0.3, 3],
    receive: [0.1, 0.8],
    timeouts: { 'mind.turn': [0.038, 0.04], 'mind.turnAhead': [0.36, 0.04] },
    stopped: [9, 13],
  },
}

// Statements with no figure of their own take the nearest one's.
const NEAREST = {
  'mind.crashed': 'mind.sawSnow',
  'mind.absent': 'mind.sawSnow',
  'mind.revise': 'mind.reviseLocal',
  'mind.reviseSeen': 'mind.reviseLocal',
  'mind.reviseTold': 'mind.reviseLocal',
}
// The messages of the countdown exchange (src/relate/gossip.js and paddock.js).
const EXCHANGE = [
  ...['seed', 'readSnapshot', 'begin', 'commit', 'abort', 'free'],
  ...['mind.failedTips', 'mind.listen', 'mind.firstTips', 'mind.reviseTips'],
  ...['offers', 'delivered', 'loadClaims', 'loadShared', 'loadOffers', 'loadShows', 'linkHeard'].map(
    (name) => 'paddock.' + name,
  ),
]

// The hand-set times '1x' or '4x', every time (but no timeout rate) multiplied by `scale`.
export function handSetTimes(name, { scale = 1 } = {}) {
  if (!Object.hasOwn(SETS, name)) throw new Error('hand-set times are 1x or 4x, not ' + name)
  const set = SETS[name]
  const work = new Map(Object.entries({ ...set.measured, ...set.guessed }))
  for (const name of EXCHANGE) work.set(name, set.exchange)
  for (const [name, near] of Object.entries(NEAREST)) work.set(name, work.get(near))
  const at = (pair) => (rank) => scale * curve(pair, rank)
  return Object.freeze({
    service(name, rank) {
      if (!work.has(name)) throw new Error(`the hand-set times have none for ${name}`)
      return at(work.get(name))(rank)
    },
    recordFixed: at(set.recordFixed),
    timeoutRate: (name, attempt) => set.timeouts[name][attempt - 1],
    stopped: (_, rank) => at(set.stopped)(rank),
    transit: () => scale * set.transit,
    send: at(set.send),
    receive: at(set.receive),
  })
}

// The draws of a page that aims at 30 a second. A browser's time stamps step by 0.1 ms, so its draws last
// 33.3 ms, which the game splits in 3 ticks, or 33.4 ms, which makes 4. `long` is the share of the latter.
// -> (i, seed) => { dt, ticks }, draw i of a heat. The seed and i alone decide, so mind and control get
// the same draws in every arm.
export const mixedDraws = (long) => {
  if (!(long >= 0 && long <= 1)) throw new Error('the share of long draws is from 0 to 1, not ' + long)
  const [three, four] = [0.0333, 0.0334].map((dt) => Object.freeze({ dt, ticks: ticksIn(dt) }))
  return (i, seed) => (rankOf(`${seed}|draw ${i}|length`) < long ? four : three)
}

// The devices a paced comparison names.
export const DEVICES = Object.freeze({
  none: NO_DELAY,
  '1x': handSetTimes('1x'),
  '4x': handSetTimes('4x'),
})

// What a message has the worker do, as the table names it.
const workOf = ({ op, statement }) => (op === 'call' ? statement : op)

// The simulated worker of one heat, with a clock, a queue and luck of its own.
//   times    the table above
//   busyMs   how long a draw keeps the page busy, less than a draw lasts
//   trace    { options, commit, engine } to write the heat's trace (./turn-trace.mjs)
//   replay   a trace to race again: its draws, and each answer in its recorded gap and place with its
//            recorded error, `took` and page costs. A message it does not expect throws
//   answer   tests only: (message, entry) => { result } or { error } in place of running the query, null
//            for no answer before the heat is closed, undefined to run it
// A heat goes through three phases: opening and closing cost nothing, and from start() on the table counts.
//   client          the engine for openMinds and openHeatSession
//   during(work)    delivers answers until the promise resolves -> its value
//   start(minds)    field.minds(): whose graph is whose. The race starts, and the trace with it. Throws while
//                   a message of the loading is unanswered: then it would not be the heat a trace holds
//   draw(dt, ticks) delivers what is due before the next draw and starts that draw
//   settle()        delivers what is due before the draw after this one, for a loop that waits within a draw
//   finish(stats)   ends the race -> the trace, or null
//   stop()          the race is over, finished or not: nothing costs time from here on
//   close()         lets go of the engine, after everything using the client is closed
//   messages        every message since the client connected, in the order sent: { op, name (as the table
//                   names it), rider, draw, tick, attempt, sent, reached, began, ended, handled, handledTick,
//                   took, send, receive, error, strikes }. Times are ms on the clock, handled null if the
//                   heat ended first; strikes are { seq, d } of what a record tells its rider's graph
export async function slowWorker(engine, heat, options = {}) {
  const { times = NO_DELAY, busyMs = 0, trace = null, replay = null, answer = null } = options
  for (const name of TABLE)
    if (typeof times[name] !== 'function') throw new Error('a table of times needs ' + name + '()')
  if (replay && busyMs) throw new Error('a replay has its own draws')
  const dispatch = raceHost(engine)
  const messages = []
  const riders = new Map()
  // Which rider's last read was stopped: the next is its second attempt.
  const retried = new Set()
  // Posted and not begun; ended without a time yet; ready to be handled, in the order the worker ended
  // them; and kept from an answer.
  const posted = []
  const ended = []
  const ready = []
  const withheld = []
  let writer = null
  let phase = 'open'
  let clock = 0
  let busyUntil = 0
  let period = 0
  // Where the draws of this length began, and how many there were since.
  let base = 0
  let alike = 0
  let draws = 0
  let free = 0
  let lastReached = 0
  let lastHandled = 0
  let posting = null
  let handling = null
  let tracing = false
  let died = false
  let fault = null
  let expected = 0
  // The trace's answers by the gap they were handled in, in order.
  const gaps = new Map()
  replay?.messages.forEach((m, i) => {
    if (m.gap === null) return
    if (!gaps.has(m.gap)) gaps.set(m.gap, [])
    gaps.get(m.gap)[m.place] = i
  })
  let place = 0
  const byIndex = []

  const timed = () => phase === 'race' && !replay
  const unsubscribe = engine.onFailure(() => (died = true))

  // The same doing of the same rider at the same moment has the same luck in any heat of the seed: no
  // count of messages or graphs is in the key. The countdown has no ticks, so there the draw stands in.
  function luck(entry) {
    const when = entry.tick || 'draw ' + entry.draw
    const key = [heat.seed, entry.rider ?? entry.op, when, entry.name, entry.attempt].join('|')
    return (part) => rankOf(key + '|' + part)
  }

  // A graph's number as a trace of format 1 has it, by the messages sent to it alone.
  const graphs = new Map()
  function numbered(handle) {
    if (handle == null) return null
    if (!graphs.has(handle)) graphs.set(handle, graphs.size)
    return graphs.get(handle)
  }

  // Takes the next message of the trace for this one, or notes that they differ.
  function expect(entry, written) {
    const i = expected++
    const want = replay.messages[i]
    const old = replay.format === 1
    const keys = ['name', 'op', 'graph', 'draw', 'digest', ...(old ? [] : ['tx', 'pair'])]
    const is = old ? { ...written, graph: numbered(entry.request.handle) } : written
    const key = want ? keys.find((k) => want[k] !== is[k]) : 'name'
    if (!key) {
      byIndex[i] = entry
      entry.want = want
      return
    }
    const says = want ? `${key} is ${is[key]}, not ${want[key]}` : 'no message is left'
    fault ??= new Error(
      `the trace does not expect message ${i} (${written.name}) in draw ${written.draw}: ${says}`,
    )
  }

  const worker = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    postMessage(message) {
      const request = structuredClone(message)
      const name = workOf(request)
      const rider = riders.get(request.handle) ?? null
      const read = request.op === 'call' && READS.has(name) && rider !== null
      const entry = {
        ...{ op: request.op, name, rider, draw: draws - 1, tick: heat.ticks },
        attempt: read && retried.delete(rider) ? 2 : 1,
        ...{ sent: clock, reached: clock, began: null, ended: null, handled: null, handledTick: null },
        ...{ took: 0, send: 0, receive: 0, error: null },
        strikes: (request.records ?? []).flatMap((r) => (r.strikes ?? []).map(({ seq, d }) => ({ seq, d }))),
      }
      // What only this module needs stays out of sight of whoever reads the entries.
      Object.defineProperties(entry, {
        id: { value: request.id },
        reply: { value: null, writable: true },
        data: { value: null, writable: true },
        due: { value: 0, writable: true },
        request: { value: request, writable: true },
        rank: { value: null, writable: true },
        written: { value: writer?.sent(request) ?? null },
        want: { value: null, writable: true },
        stopped: { value: false, writable: true },
      })
      if (replay && entry.written) expect(entry, entry.written)
      if (entry.want) entry.send = entry.want.send
      if (timed()) {
        const rank = (entry.rank = luck(entry))
        entry.send = times.send(rank('send'))
        lastReached = entry.reached = Math.max(lastReached, clock + times.transit(rank('there')))
        entry.stopped = read && rank('stopped') < times.timeoutRate(name, entry.attempt)
        if (entry.stopped && entry.attempt === 1) retried.add(rider)
      }
      if (entry.written) entry.written.send = entry.send
      if (tracing) messages.push(entry)
      posting = entry
      posted.push(entry)
    },
    terminate() {},
  }

  function serve(entry) {
    const { request } = entry
    const { id, ...message } = request
    const samples = []
    const end = (reply) => ended.push(Object.assign(entry, { reply, request: null }))
    if (phase === 'race' && answer) {
      const own = answer(message, entry)
      if (own === null) return withheld.push(entry)
      if (own) return end(own)
    }
    const error = entry.want?.error ?? (entry.stopped ? `${entry.name}: query timed out after 8ms` : null)
    if (error !== null) {
      // The worker ended the transaction all the same.
      if (message.op === 'commit') dispatch({ ...message, op: 'abort' }).catch(nothing)
      return end({ error })
    }
    dispatch(message, samples).then(
      (result) => end({ result }),
      (error) => end({ error: String(error.message ?? error) }),
    )
  }

  // How long the worker took over a message, now that what it did is known.
  function serviceTime(entry) {
    if (entry.want) return entry.want.took
    if (!entry.rank) return 0
    const { name, op, reply } = entry
    const rank = entry.rank('work')
    if (entry.stopped) return times.stopped(name, rank)
    if (op !== 'record') return times.service(name, rank)
    // One slow moment slows all parts of a record.
    const calls = reply.result?.calls ?? []
    for (const call of calls) call[1] = times.service(call[0], rank)
    return calls.reduce((ms, call) => ms + call[1], times.recordFixed(rank))
  }

  // Gives what the worker has ended its times. A message that waited for another's transaction is
  // ended only after that one's commit, and held nothing up meanwhile.
  function schedule() {
    while (ended.length) {
      const [entry] = ended
      const { op, want, reply } = entry
      if (phase === 'close') entry.rank = null
      // A name the table lacks throws here. The entry stays, so that closing still answers it.
      const took = (entry.took = serviceTime(entry))
      // A trace has one time for a whole record.
      const calls = want && reply.result?.calls
      if (calls && op === 'record') for (const call of calls) call[1] = took / calls.length
      entry.began = Math.max(entry.reached, free)
      free = entry.ended = entry.began + took
      const back = entry.rank ? times.transit(entry.rank('back')) : 0
      entry.due = lastHandled = Math.max(lastHandled, entry.ended + back)
      entry.error = reply.error ?? null
      if (want) Object.assign(entry, { reached: want.reached, began: want.began, ended: want.ended })
      const sample = op === 'call' ? took : undefined
      entry.data = structuredClone({ id: entry.id, ...reply, sample, took })
      ready.push(ended.shift())
    }
  }

  // Runs what was posted, one message at a time as the worker does. One turn of the event loop is
  // enough for a message to end, unless another's transaction holds its graph: then the next begins.
  async function run() {
    await setImmediate()
    schedule()
    while (posted.length) {
      serve(posted.shift())
      await setImmediate()
      schedule()
    }
    if (fault) throw fault
  }

  // The next answer to handle by `limit`, or null.
  function next(limit) {
    if (replay && phase === 'race') {
      const i = gaps.get(draws - 1)?.[place]
      const at = i === undefined ? -1 : ready.indexOf(byIndex[i])
      if (at < 0) return null
      place++
      return ready.splice(at, 1)[0]
    }
    return ready.length && ready[0].due <= limit ? ready.shift() : null
  }

  function handle(entry) {
    if (timed()) clock = Math.max(clock, busyUntil, entry.due)
    if (entry.want) entry.receive = entry.want.receive
    else if (entry.rank) entry.receive = times.receive(entry.rank('receive'))
    if (phase !== 'close') {
      entry.handled = clock
      entry.handledTick = heat.ticks
      const { error, took, reached, began, ended, receive } = entry.want ?? entry
      writer?.handled(entry.id, { error, took, reached, began, ended, receive })
    }
    handling = entry
    // A trap ends the worker, and the page hears of that before the answer that met it.
    if (died) worker.onmessage({ data: { failed: true } })
    worker.onmessage({ data: entry.data })
    entry.data = entry.reply = null
  }

  // Delivers, in order, every answer due by `limit`. The page reacts to each before the next.
  async function until(limit) {
    for (;;) {
      await run()
      const entry = next(limit)
      if (!entry) return
      handle(entry)
    }
  }

  async function during(work) {
    let open = true
    const end = () => (open = false)
    Promise.resolve(work).then(end, end)
    while (open) await until(Infinity)
    return work
  }

  const cost = (direction) => (direction === 'send' ? posting.send : handling.receive)
  const client = await during(connectRace(worker, undefined, { now: () => clock, cost }))
  if (!client) throw new Error('the simulated worker did not start')
  tracing = true

  return {
    client,
    messages,
    during,
    start(minds) {
      // A page's heat fails too if a message of the loading is still open at its first draw.
      if (client.hasPending() || posted.length || ended.length || ready.length)
        throw new Error('a message of the loading is still open as the race starts')
      for (const { id, mind } of minds) riders.set(mind.handle, id)
      phase = 'race'
      // What was sent to open the graphs is in no trace: a page records from its first draw too.
      if (trace || replay) writer = traceWriter(heat, trace ?? replay.heat)
    },
    async draw(dt, ticks) {
      // It starts as the one before it ends. Equal draws are counted, so that no rounding adds up.
      const at = base + alike * period
      if (dt * 1000 !== period) [base, alike, period] = [at, 0, dt * 1000]
      alike++
      if (!(busyMs < period))
        throw new Error(`a draw of ${period} ms cannot keep the page busy for ${busyMs}`)
      await until(at)
      if (replay) {
        const missing = gaps.get(draws - 1)?.[place]
        if (missing !== undefined)
          throw new Error(
            `the trace answers message ${missing} (${replay.messages[missing].name}) after draw ${draws - 1}, and it was not sent`,
          )
        place = 0
      }
      clock = at
      busyUntil = at + busyMs
      writer?.draw(dt, ticks)
      draws++
    },
    settle: () => until(clock + period),
    async finish(stats = null) {
      // A page may have handled answers between its last draw and the end of its trace.
      if (replay) await until(clock)
      else if (fault) throw fault
      return writer?.finish(stats) ?? null
    },
    // The race is over, finished or not: from here on nothing costs time, and what was kept from an answer
    // gets one, so that closing waits for nothing.
    stop() {
      phase = 'close'
      tracing = false
      writer = null
      fault = null
      posted.push(...withheld.splice(0))
    },
    close: unsubscribe,
  }
}
