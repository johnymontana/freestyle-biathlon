import assert from 'node:assert/strict'

// Slices of plain arithmetic at full speed and at the requested rate in turn, and how many of each.
// A slice takes about 65 ms at full speed. Slices of 5 ms are too short for the throttle: at a rate of
// 4 single ones read from 2 to 6 times, and the quartile of nine from 3.1 to 4.6, lowest on a page
// just opened. Slices of this length read 4.2 to 4.6 there, and 3.1 to 3.4 at a rate of 3.
const SLICE = 60_000_000
const PAIRS = 5

const throttle = (session, rate) => session.send('Emulation.setCPUThrottlingRate', { rate })

function slice(steps) {
  let x = 1
  const start = performance.now()
  for (let k = 0; k < steps; k++) x = Math.imul(x ^ k, 131)
  return { ms: performance.now() - start, check: x }
}

// How many times slower the page or frame runs with the CDP throttle at `asked`: the median of the
// pairs. A pair has both its slices within half a second, so that what else the machine does falls on
// both. Leaves the throttle at `asked`.
// It reads the moment it is taken and no other, so a slowdown lost in the middle of a race and back by
// its end does not show. Nor is there an upper limit: more slowdown than asked for makes a limit harder
// to meet, not easier.
export async function slowdown(target, session, asked) {
  const pairs = []
  for (let i = 0; i < PAIRS; i++) {
    await throttle(session, 1)
    const quick = await target.evaluate(slice, SLICE)
    await throttle(session, asked)
    const slow = await target.evaluate(slice, SLICE)
    assert.equal(slow.check, quick.check)
    assert.ok(quick.ms > 0)
    pairs.push(slow.ms / quick.ms)
  }
  const factor = pairs.toSorted((a, b) => a - b)[PAIRS >> 1]
  return { asked, factor, pairs }
}

// Chromium rejects Emulation.setCPUThrottlingRate on dedicated workers. For a
// second measurement, run the same release module in a separate renderer with
// its own CPU throttle. A MessagePort keeps structured cloning and asynchronous
// round trips. The module, its WASM clock and all the deadlines are unchanged.
async function raceFrame(page, rate) {
  const url = new URL('/race-worker-frame.html', page.url())
  url.hostname = 'localhost' // A different site from 127.0.0.1 on the same preview server.
  await page.route(
    url.href,
    (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    {
      times: 1,
    },
  )
  await page.evaluate(
    (src) =>
      new Promise((resolve) => {
        const frame = document.createElement('iframe')
        frame.name = 'race-worker'
        frame.style.cssText = 'position:fixed;width:1px;height:1px;border:0;opacity:0;pointer-events:none'
        frame.src = src
        frame.onload = () => resolve()
        document.body.append(frame)
      }),
    url.href,
  )
  const frame = page.frame({ name: 'race-worker' })
  const session = await page.context().newCDPSession(frame)
  await throttle(session, rate)
  await frame.evaluate(attachWorker, { game: new URL(page.url()).origin, inspect: rate === 6 })
  return { origin: url.origin, slowdown: (asked) => slowdown(frame, session, asked) }
}

// This function runs in the isolated renderer.
function attachWorker({ game, inspect }) {
  window.onmessage = async ({ source, origin, data, ports: [port] }) => {
    if (source !== parent || origin !== game || !port) return
    window.onmessage = null
    self.postMessage = port.postMessage.bind(port)
    try {
      await import(data)
      const dispatch = self.onmessage
      port.onmessage = dispatch
      window.onmessage = null
      if (!inspect) return

      // Learn the private handles from successful seeds, including
      // riders who may never get a turn. The page opens and frees a few
      // minds for practice first (practise in src/relate/minds.js), so
      // the heat's are the first seven that are open together. Remove
      // both hooks then, before Go.
      const seeds = new Set()
      const handles = new Set()
      const send = self.postMessage
      port.onmessage = (event) => {
        const { op, id, steps, handle } = event.data
        if (op === 'free') handles.delete(handle)
        if (op === 'seed' && steps.some(([name]) => name === 'mind.createSelf')) seeds.add(id)
        return dispatch(event)
      }
      self.postMessage = (reply) => {
        if (seeds.delete(reply.id) && reply.result != null) handles.add(reply.result)
        if (handles.size === 7) {
          port.onmessage = dispatch
          self.postMessage = send
        }
        send(reply)
      }

      // Called once, after the page has copied all timing samples. Use
      // the built worker's ordinary read-only snapshot and handle locks.
      // Negative ids distinguish these reads from positive game requests.
      window.readRaceMinds = async (steps) => {
        if (handles.size !== 7) throw new Error(`Only ${handles.size} private graphs opened`)
        const replies = []
        self.postMessage = (reply) => {
          if (reply.id < 0) replies.push(reply)
          else send(reply)
        }
        try {
          await Promise.all(
            [...handles].map((handle) =>
              dispatch({ data: { id: -handle, op: 'readSnapshot', handle, steps } }),
            ),
          )
          return replies
        } finally {
          self.postMessage = send
        }
      }
    } catch (error) {
      port.postMessage({ failed: true })
      throw error
    }
  }
}

// Count only committed rows. A successful decision can still lose a later
// write, and an updated belief can replace an earlier sighting of the same spot.
export async function readRaceMinds(page, run) {
  const frame = page.frame({ name: 'race-worker' })
  const minds = await frame.evaluate(async (run) => {
    const replies = await window.readRaceMinds([
      ['inspect.counts', {}],
      ['inspect.snow', { run }],
      ['graph.mind', { s: 0, first: 0, last: 53 }],
    ])
    // Summarize here so the full graph and snow copies stay in the renderer.
    return replies.map(({ error, result }) => {
      if (!result) throw new Error(error ?? 'mind snapshot failed')
      const [counts, [snow], [graph]] = result
      const self = graph.nodes.find(({ labels }) => labels.includes('Self')).properties
      const n = (name) => counts.find((row) => row.label === name)?.n ?? 0
      const direct = snow.facts.filter((row) => row[3] === 'saw' || row[3] === 'crashed')
      return {
        rider: self.id,
        beliefs: n('Belief'),
        direct: direct.length,
        directAt: direct.length ? Math.max(...direct.map((row) => row[4])) : null,
        revisions: n('Revision'),
        events: n('Seen'),
        payoffs: n('Payoff'),
        scars: n('Scar'),
      }
    })
  }, run)
  assert.equal(new Set(minds.map((row) => row.rider)).size, 7, 'expected seven distinct mind snapshots')
  return minds.sort((a, b) => a.rider.localeCompare(b.rider))
}

// Returns what measures the slowdown of the race module's renderer at the rate asked for, and leaves it at
// that, or null when it is not slowed.
export async function watchRaceWorker(page, rate, slow) {
  const renderer = slow ? await raceFrame(page, rate) : null
  await page.evaluate((renderer) => {
    const probe = (window.glacierRaceProbe = {
      starts: 0,
      // When the page gave its race worker up, in ms of its own clock.
      ended: [],
      timeouts: {},
      messages: [],
      // By name: the graph each decision read went to, in order, and how many were a second try.
      reads: { 'mind.turn': { graphs: [], retried: 0 }, 'mind.turnAhead': { graphs: [], retried: 0 } },
      // Turn records sent, and those of them with a struck tree in them.
      records: { sent: 0, withStrike: 0 },
      // The tips delivered at the start gate before the race clock moved: to rivals, who learn from them,
      // and to the player, who has no mind.
      tips: { toRivals: 0, toPlayer: 0 },
    })
    // A tip is delivered once the transaction that marks it so in the paddock is committed. A rival's is
    // the one that also has it listen to the facts, in its own graph. Reads no message once the race is
    // under way. The client's own handler has read each reply by then.
    const open = new Map()
    const commits = new Map()
    const watchTips = (worker) => {
      const waiting = () => document.getElementById('timer').textContent.trim() === '00:00.00'
      const hear = ({ data }) => {
        const to = commits.get(data.id)
        if (commits.delete(data.id) && data.result && waiting()) probe.tips[to]++
      }
      let listening = false
      return ({ op, statement, params, tx, id }) => {
        if (op === 'call' && (statement === 'mind.listen' || statement === 'paddock.delivered')) {
          const tip = open.get(tx) ?? {}
          if (statement === 'paddock.delivered') tip.delivered = true
          else tip.told = params.facts.length > 0
          open.set(tx, tip)
        } else if (op === 'commit' && open.get(tx)?.delivered) {
          commits.set(id, open.get(tx).told ? 'toRivals' : 'toPlayer')
          if (!listening) worker.addEventListener('message', hear)
          listening = true
        } else if (op === 'record' && listening) {
          worker.removeEventListener('message', hear)
          listening = false
        }
      }
    }
    // Count the messages themselves, as they leave for the engine. A retry sends the same parameters.
    let tried
    const count = ({ op, statement, handle, params, records }) => {
      if (op === 'record') {
        probe.records.sent++
        if (records.some((r) => r.strikes?.length)) probe.records.withStrike++
      } else if (op === 'call' && Object.hasOwn(probe.reads, statement)) {
        const read = probe.reads[statement]
        read.graphs.push(handle)
        if (params === tried) read.retried++
        tried = params
      }
    }
    // Observe the same deltas charged to spent(). A second message listener
    // reading event.data first could deserialize the reply outside the timer.
    probe.sample = (direction, name, ms, error) => {
      const frame = window.glacierRelate.length
      if (ms && frame) probe.messages.push([frame, direction, name, ms])
      const failed = error?.match(/^([^:]+): query timed out after /)?.[1]
      if (failed) probe.timeouts[failed] = (probe.timeouts[failed] ?? 0) + 1
    }
    window.Worker = new Proxy(Worker, {
      construct(Worker, args) {
        const { pathname } = new URL(args[0], location.href)
        if (!/^\/assets\/relate\/race-worker-[\w-]+\.js$/.test(pathname)) return new Worker(...args)
        probe.starts++
        let worker
        if (renderer) {
          const { port1, port2 } = new MessageChannel()
          window.frames['race-worker'].postMessage(pathname, renderer, [port2])
          port1.terminate = () => port1.close()
          worker = port1
        } else worker = new Worker(...args)
        const terminate = worker.terminate.bind(worker)
        worker.terminate = () => {
          probe.ended.push(performance.now())
          terminate()
        }
        const send = worker.postMessage.bind(worker)
        const tips = watchTips(worker)
        worker.postMessage = (message) => {
          count(message)
          tips(message)
          send(message)
        }
        return worker
      },
    })
  }, renderer?.origin)
  return renderer && renderer.slowdown
}
