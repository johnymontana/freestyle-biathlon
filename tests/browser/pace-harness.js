// Races one heat of eight minds in real time against the real race worker and records it, for
// tests/browser/pace.spec.js on the Vite dev server. The heat is the one scripts/relate/heat-runner.mjs
// builds in Node, stepped a drawn frame at a time by the loop Node shares with the game. No scene is
// drawn, so the page can keep time. What the trace of scripts/relate/turn-trace.mjs has no place for goes
// into a second record, the measure, whose messages have the same numbers as the trace's.
import heightUrl from '/src/assets/geo/glacier.bin?url'
import { makeCourse } from '/src/geo.js'
import { Heat } from '/src/heat.js'
import { unpack } from '/src/terrain.js'
import { openHeatSession } from '/src/relate/heat-session.js'
import { loadLines } from '/src/relate/lines.js'
import { openMinds } from '/src/relate/minds.js'
import { openWorld } from '/src/relate/pack.js'
import { connectRace } from '/src/relate/race-client.js'
import { FRAME_CALL_MS } from '/src/relate/scheduler.js'
import { fieldLoop, playerView, storyTurn, ticksIn } from '/scripts/relate/field-loop.mjs'
import { fieldSetup } from '/scripts/relate/heat-field.mjs'
import { traceWriter } from '/scripts/relate/turn-trace.mjs'
import workerPath from './pace-worker.js?worker&url'

const PINGS = 50
// Seconds a drawn frame may race at most: tick() in src/main.js clamps to the same.
const LONGEST = 0.12
// Race seconds after which a heat that has not finished is given up: LIMIT in scripts/relate/heat-runner.mjs.
const LIMIT = 900
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const median = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)]

let wire
let engine
let heat
let field
let story
let view
let settings
let recorder = null

// The worker as connectRace() wants one, with the times of each message taken around the client's own
// handlers. frame: the origin of the slowed renderer (./race-worker-cpu.js), or null for a dedicated worker.
function connect(frame) {
  let port
  if (frame) {
    const { port1, port2 } = new MessageChannel()
    window.frames['race-worker'].postMessage(workerPath, frame, [port2])
    port = port1
    port.terminate = () => port.close()
  } else port = new Worker(workerPath, { type: 'module' })

  // The message being posted or handled, and what the client says it cost the page.
  const now = { message: null, sent: 0, cost: 0, asked: null }
  let loading = 0
  const worker = {
    postMessage(message) {
      now.message = message
      now.sent = performance.now()
      port.postMessage(message)
    },
    terminate: () => port.terminate(),
  }
  port.onerror = (event) => worker.onerror?.(event)
  port.onmessageerror = (event) => worker.onmessageerror?.(event)
  port.onmessage = (event) => {
    const at = performance.now()
    if (now.asked) {
      const { resolve } = now.asked
      now.asked = null
      return resolve({ at, ...event.data })
    }
    now.cost = 0
    // The client reads event.data first, inside its own timer.
    worker.onmessage(event)
    recorder?.handled(event.data, at, now.cost)
  }
  // Called where the client's timer has stopped: a digest made here costs the riders' budget nothing.
  const observe = (direction, name, ms) => {
    if (direction === 'receive') now.cost = ms
    else if (recorder) recorder.sent(now.message, now.sent, ms)
    else loading++
  }
  // One question to the wrapper at a time, and none while the engine has work.
  const ask = (pace) =>
    new Promise((resolve) => {
      now.asked = { resolve }
      port.postMessage({ pace })
    })
  return { worker, observe, ask, loaded: () => loading }
}

function clockStep() {
  let least = Infinity
  let last = performance.now()
  for (let steps = 0; steps < 200;) {
    const now = performance.now()
    if (now === last) continue
    least = Math.min(least, now - last)
    last = now
    steps++
  }
  return least
}

// How far the worker's clock is ahead of the page's, from the five fastest of many round trips.
async function ping() {
  const trips = []
  for (let i = 0; i < PINGS; i++) {
    const from = performance.now()
    const { at, taken } = await wire.ask('ping')
    trips.push({ rtt: at - from, offset: taken - (from + at) / 2, when: from })
    await pause(2)
  }
  const fast = trips.toSorted((a, b) => a.rtt - b.rtt)
  const best = fast.slice(0, 5)
  return {
    when: median(trips.map((t) => t.when)),
    offset: best.reduce((sum, t) => sum + t.offset, 0) / best.length,
    rtt: fast[0].rtt,
    medianRtt: median(trips.map((t) => t.rtt)),
  }
}

// Collects one heat. Its own work on the page is timed as `own` and kept out of the draw's busy time.
function record(about) {
  const trace = traceWriter(heat, about)
  const draws = []
  const messages = []
  const waiting = new Map()
  // The handle of each graph, in the trace's numbering.
  const graphs = []
  const owners = new Map(field.minds().map(({ id, mind }) => [mind.handle, id]))
  let own = 0
  const timed = (work) => {
    const from = performance.now()
    work()
    own += performance.now() - from
  }
  const ownerOf = (handle) =>
    owners.get(handle) ??
    (handle === story.handle ? 'heat' : handle === field.paddock?.handle ? 'paddock' : 'other')
  return {
    draw(dt, ticks, delta) {
      timed(() => {
        trace.draw(dt, ticks)
        // at, end: when the loop began and ended the step. busy: how long that took it, less what was
        // recorded in it. delta: seconds since the last draw, before the clamp.
        draws.push({ at: 0, end: 0, busy: 0, delta, own: 0 })
      })
    },
    // Around the step itself. own is all the recording since the last draw ended.
    step(work) {
      const draw = draws.at(-1)
      const before = own
      draw.at = performance.now()
      work()
      draw.end = performance.now()
      draw.busy = draw.end - draw.at - (own - before)
      draw.own = own
      own = 0
    },
    sent(message, at, ms) {
      timed(() => {
        const entry = trace.sent(message)
        entry.send = ms
        if (entry.graph !== null) graphs[entry.graph] ??= message.handle
        // A begin may be the first to name the other graph it takes.
        if (entry.pair !== undefined) graphs[entry.pair] ??= message.pair
        const steps = message.steps?.map(([name]) => name)
        const more = { sent: at, handled: null, sample: null, ...(steps && { steps }) }
        messages.push(more)
        waiting.set(message.id, { entry, more, i: messages.length - 1 })
      })
    },
    handled({ id, error, took, sample, result }, at, ms) {
      const it = waiting.get(id)
      if (!it) return
      timed(() => {
        trace.handled(id, { error: error ?? null, took, receive: ms })
        it.more.handled = at
        it.more.sample = sample ?? null
        if (it.entry.op === 'record' && result) it.more.calls = result.calls
      })
    },
    // The worker's notes, put on the page's clock by `toPage`.
    worker(notes, toPage) {
      for (const [id, began, ended, shared] of notes) {
        const it = waiting.get(id)
        if (!it) continue
        it.entry.began = toPage(began)
        it.entry.ended = ended === null ? null : toPage(ended)
        it.more.shared = shared
      }
      arrivals([...waiting.values()])
    },
    // graphs: whose each graph is, a rider's id, 'heat' or 'paddock'.
    finish: () => ({ trace: trace.finish(field.stats), draws, messages, graphs: graphs.map(ownerOf) }),
  }
}

// When each message reached the worker. A free worker takes a message up as it arrives; a busy one
// notices it only once it is free, so the arrival of a message that had to wait is estimated from
// the median transit of those that did not.
function arrivals(list) {
  let free = -Infinity
  const times = []
  for (const it of list) {
    const { entry, more } = it
    if (entry.began === null) continue
    more.idle = free <= more.sent
    if (more.idle) times.push(entry.began - more.sent)
    free = Math.max(free, entry.ended ?? Infinity)
  }
  const usual = times.length ? median(times) : 0
  for (const { entry, more } of list)
    if (entry.began !== null)
      entry.reached = more.idle ? entry.began : Math.min(entry.began, more.sent + usual)
}

const frame = () => new Promise(requestAnimationFrame)

// The draw from one callback's time stamp to the next, in seconds, or null if no time passed between them.
// The game steps such a draw with no ticks (its clock restarts after a pause), but this page never pauses,
// and the loop and the trace hold none: its time goes to the next draw.
function drawBetween(last, now) {
  if (!(now > last)) return null
  const delta = (now - last) * 0.001
  const dt = Math.min(delta, LONGEST)
  return { delta, dt, ticks: ticksIn(dt) }
}

window.pace = {
  drawBetween,
  // Starts the worker and the engine in it. A first call on a cold server also compiles both.
  async spawn(origin = null) {
    wire = connect(origin)
    engine = await connectRace(wire.worker, wire.observe)
    if (!engine) throw new Error('the race engine did not start')
  },
  // Builds the heat and opens the world, the minds and the heat graph.
  async load(options) {
    settings = options
    const grid = await fetch(heightUrl)
      .then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
      .then(unpack)
    const course = makeCourse(grid, settings.course)
    const { seed, rules, riders, difficulty, policy } = settings
    const lines = await loadLines(course)
    const setup = fieldSetup(course, { seed, riders, rules, difficulty, policy }, lines)
    if (setup.startType !== 'mass') throw new Error('this page races mass starts only')
    const entries = setup.make()
    heat = new Heat(course, entries, { seed, rules, start: { type: 'mass' }, ...setup.options })
    // No pack, so the course graph is built from the lattice, as Node builds it.
    const world = await openWorld(engine, course, {})
    field = await openMinds(engine, heat, {
      lines,
      event: null,
      world: () => world,
      rate: settings.rate,
      callMs: FRAME_CALL_MS,
      brains: entries.brains,
    })
    view = playerView(heat)
    const session = await openHeatSession(engine, view)
    if (!world || !field || !session) throw new Error('the graphs of the heat did not open')
    story = Object.assign(storyTurn(engine, view), { handle: session.handle })
    story.attach(session)
  },
  // Races to the last finish, or to `seconds` on the heat's clock. The field has no player, so the minds
  // think until the last rider is home.
  async race({ fps, seconds = LIMIT, commit, version }) {
    const steps = { page: clockStep(), worker: (await wire.ask('step')).step }
    // A trace begins with the first draw of the countdown. What was sent to load the heat is no part of
    // it, and has been answered before: open and waited say what was still to come, and for how long.
    const loading = { open: engine.hasPending(), waited: performance.now() }
    while (engine.hasPending()) await pause(1)
    loading.waited = performance.now() - loading.waited
    await wire.ask('notes')
    const before = await ping()
    let told = 0
    const { riders, difficulty, policy, rate } = settings
    const options = { riders, difficulty, policy, start: 'mass', rate, fps }
    recorder = record({ options, commit, engine: version })
    Object.assign(loading, { sent: wire.loaded(), late: engine.hasPending(), ticks: heat.ticks })
    loading.count = heat.riders[0].race.count
    const step = fieldLoop(heat, {
      player: null,
      frame: () => field.frame(),
      stop: () => field.stopTurns(),
      story: () => {
        if (story.tell()) told++
      },
    })
    const every = 60 / fps
    let last = await frame()
    const started = last
    for (let calls = 1; !heat.done && heat.clock < seconds; calls++) {
      const now = await frame()
      if (calls % every) continue
      const drawn = drawBetween(last, now)
      if (!drawn) continue
      last = now
      const { dt, ticks, delta } = drawn
      recorder.draw(dt, ticks, delta)
      recorder.step(() => step(dt, ticks))
    }
    const wall = (last - started) / 1000
    // Answers still on their way are handled in the gap after the last draw.
    const until = performance.now() + 5000
    for (let quiet = 0; quiet < 3 && performance.now() < until; await pause(5))
      quiet = engine.hasPending() || field.busy ? 0 : quiet + 1
    const after = await ping()
    const { notes } = await wire.ask('notes')
    const drift = after.offset - before.offset
    const slope = drift / (after.when - before.when)
    recorder.worker(notes, (t) => t - before.offset - slope * (t - before.offset - before.when))
    const { stats } = field
    const { trace, ...measured } = recorder.finish()
    recorder = null
    const measure = {
      ...measured,
      loading,
      // ms on the page's clock. bound: half the fastest round trip, the most the two can be out by.
      clock: { step: steps, before, after, drift, bound: Math.max(before.rtt, after.rtt) / 2 },
      wall,
      told,
      stats: {
        worker: stats.worker,
        failed: stats.failed,
        calls: stats.calls,
        recorded: stats.recorded,
        deferrals: stats.deferrals,
        exhaustedWrites: stats.exhaustedWrites,
      },
    }
    // Kept as text, since this page may be slowed: the spec takes it once it no longer is.
    window.pace.take = () => [JSON.stringify(trace), exact(measure)]
  },
}

// JSON of numbers only as they are: it has none for infinity, and would write null for it.
function exact(value) {
  return JSON.stringify(value, (key, v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${key} is ${v}`)
    return v
  })
}
document.title = 'ready'
