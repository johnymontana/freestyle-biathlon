import assert from 'node:assert/strict'
import test from 'node:test'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { connectRace, raceClient } from '../src/relate/race-client.js'
import { ask as askHeat, closeHeatGraph, flush, openHeatGraph } from '../src/relate/heat-graph.js'
import { openHeatSession } from '../src/relate/heat-session.js'
import { STORY_READS } from '../src/relate/stories.js'
import { stories } from '../src/relate/statements/heat-graph.js'
import { openSeeded, readSnapshot, writeSteps } from '../src/relate/seed.js'
import { raceHost } from '../src/relate/race-host.js'
import { circuitFeelings, crewSteps } from '../src/relate/feelings.js'
import { inspectMind } from '../src/relate/inspect.js'
import { beliefHistory } from '../src/relate/history.js'
import { beliefKey, perceive } from '../src/relate/mind.js'
import { grudges } from '../src/relate/statements/feelings.js'
import { createSelf, loadRivals, loadBeliefs, heard } from '../src/relate/statements/mind.js'
import { startGate } from '../src/relate/gossip.js'
import { ask, claimKey } from '../src/relate/paddock.js'
import { loadCells, loadCut, loadEdges, trialRoute } from '../src/relate/statements/map.js'
import { tryLine } from '../src/relate/statements/shortcut.js'
import { readMeta } from '../src/relate/statements/career.js'
import { loadFeatures, nextGate } from '../src/relate/statements/course.js'

// Keep the real graphs on the host side. Messages can overlap while one handle is busy.
async function connect(host, observe) {
  const dispatch = raceHost(host ?? (await mindEngine()))
  const worker = {
    postMessage(message) {
      const { id, ...request } = structuredClone(message)
      queueMicrotask(async () => {
        let data
        try {
          data = { id, result: await dispatch(request), took: 0.23 }
        } catch (error) {
          data = { id, error: error.message, took: 0.2 }
        }
        worker.onmessage({ data: structuredClone(data) })
      })
    },
    terminate() {},
  }
  return { worker, engine: await connectRace(worker, observe) }
}

// Puts the page on a clock that moves only when the test says so. A session leaves its events for a
// later flush once the page has spent 2 ms on messages (FLUSH_SKIP_MS), and on the real clock a slow
// moment of the machine can look like that. Call it before connect. Returns the function that moves it.
function pageClock(t) {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  return (ms) => (now += ms)
}

const gate = (d) => ({ id: d, d, x: 0 })
const load = (d) => ({ features: [{ ...gate(d), kind: 'gate', ax: 0, line: -1, width: 2, large: false }] })

test('seed a private graph in one worker request with the original catalog and parameters', async () => {
  const { worker, engine } = await connect()
  const sent = []
  const post = worker.postMessage
  worker.postMessage = (message) => {
    sent.push(message.op)
    post(message)
  }
  const db = await openSeeded(engine, [
    [loadFeatures, load(28)],
    [loadFeatures, load(14)],
  ])
  assert.deepEqual(sent, ['seed'])
  assert.equal(engine.hasPending(), false)
  const reading = engine.call(db, nextGate, { d: 0 })
  assert.equal(engine.hasPending(), true)
  assert.deepEqual(await reading, [gate(14)])
  assert.equal(engine.hasPending(), false)
  assert.deepEqual(await engine.call(db, nextGate, { d: 20 }), [gate(28)])
  sent.length = 0
  await writeSteps(engine, db, [
    [loadFeatures, load(8)],
    [loadFeatures, load(7)],
  ])
  assert.deepEqual(sent, ['writeSteps'])
  assert.deepEqual(await engine.call(db, nextGate, { d: 0 }), [gate(7)])
  await assert.rejects(openSeeded(engine, [[readMeta]]), /Unknown race statement/)
  await engine.free(db)
})

test('the worker is asked before it has started, and all it was asked resolves to null if it does not', async () => {
  for (const starts of [true, false]) {
    const sent = []
    let ended = 0
    const worker = { postMessage: (message) => sent.push(message), terminate: () => ended++ }
    const engine = raceClient(worker)
    const seeds = [
      openSeeded(engine, [[loadFeatures, load(1)]]),
      openSeeded(engine, [[loadFeatures, load(2)]]),
    ]
    assert.deepEqual(
      sent.map(({ op }) => op),
      ['ready', 'seed', 'seed'],
    )
    // A worker answers in order, each time in a task of its own.
    const answer = async (i, data) => {
      worker.onmessage({ data: { id: sent[i].id, took: 0, ...data } })
      await new Promise((resolve) => setImmediate(resolve))
    }
    await answer(0, starts ? { result: true } : { error: 'no memory' })
    assert.equal(await engine.started, starts)
    assert.equal(engine.failed, !starts)
    await answer(1, starts ? { result: 7 } : { error: 'no memory' })
    await answer(2, starts ? { result: 8 } : { error: 'no memory' })
    assert.deepEqual(await Promise.all(seeds), starts ? [7, 8] : [null, null])
    assert.equal(ended, starts ? 0 : 1)
  }
})

test('an interrupted map seed frees the unpublished cells locally and in the worker', async () => {
  const steps = [
    [loadCells, { cells: [{ id: 0 }, { id: 1 }] }],
    [loadEdges, { ids: [0, 1], edges: [[0, 1, null, 1]] }],
  ]
  for (const remote of [false, true]) {
    const base = await mindEngine()
    const calls = []
    const host = {
      ...base,
      transaction(db, fn) {
        calls.push('begin')
        return base.transaction(db, (tx) =>
          fn({
            call(statement, params) {
              calls.push(statement.name)
              if (statement === loadEdges) throw new Error('edge load failed')
              return tx.call(statement, params)
            },
          }),
        )
      },
      free(db) {
        calls.push('free')
        return base.free(db)
      },
    }
    const engine = remote ? (await connect(host)).engine : host
    await assert.rejects(openSeeded(engine, steps), /edge load failed/)
    assert.deepEqual(calls, ['begin', 'map.loadCells', 'map.loadEdges', 'free'])
  }
})

test('one worker snapshot reads in order and rejects disguised writes and unknown statements', async (t) => {
  const { worker, engine } = await connect()
  const db = await openSeeded(engine, [
    [loadFeatures, load(14)],
    [loadFeatures, load(28)],
  ])
  t.after(() => engine.free(db))
  const sent = []
  const post = worker.postMessage
  worker.postMessage = (message) => {
    sent.push(message.op)
    post(message)
  }
  const rows = await readSnapshot(engine, db, [
    [nextGate, { d: 20 }],
    [nextGate, { d: 0 }],
  ])
  assert.deepEqual(sent, ['readSnapshot'])
  assert.deepEqual(rows, [[gate(28)], [gate(14)]])
  const disguised = { ...loadFeatures, kind: 'read' }
  await assert.rejects(readSnapshot(engine, db, [[disguised, load(7)]]), /Expected a read statement/)
  await assert.rejects(engine.readSnapshot(db, [[tryLine]]), /Unknown race statement/)
  await assert.rejects(engine.readSnapshot(db, [[readMeta]]), /Unknown race statement/)
  assert.deepEqual(await engine.call(db, nextGate, { d: 0 }), [gate(14)])
})

test('the first inspection loads its catalog and snapshots one rider in a single message', async (t) => {
  const { worker, engine } = await connect()
  const spot = 'r13:s2:l4'
  const fact = {
    kind: 'ice',
    key: beliefKey('ice', spot),
    spot,
    run: 13,
    station: 2,
    lane: 4,
    source: 'saw',
    t: 1,
    conf: 0.9,
  }
  const handle = await openSeeded(engine, [[loadBeliefs, { beliefs: [fact] }]])
  t.after(() => engine.free(handle))
  const sent = []
  const post = worker.postMessage
  worker.postMessage = (message) => {
    sent.push(message.op)
    post(message)
  }
  const copy = await inspectMind(engine, { handle, run: 13 }, 0, 8)
  assert.deepEqual(sent, ['readSnapshot'])
  assert.equal(copy.ahead[0].key, fact.key)
  assert.deepEqual(copy.snow, copy.ahead)
  assert.deepEqual(copy.tips, [])
  assert.equal(copy.counts.find((r) => r.label === 'Belief').n, 1)
  await assert.rejects(engine.readSnapshot(handle, [[{ name: 'inspect.unknown' }]]), /Unknown race statement/)
})

test('a live batch crosses the worker boundary once and preserves passes and splits', async (t) => {
  const { worker, engine } = await connect()
  const riders = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ]
  const heat = {
    riders,
    player: riders[0],
    events: [0, 1, 2].map((seq) => ({
      seq,
      t: seq + 1,
      d: 20,
      x: 0,
      score: 0,
      rider: 'a',
      passed: 'b',
      kind: 'overtake',
      msg: 'pass',
    })),
    splits: [{ rider: 'a', mark: 10, t: 2, d: 20 }],
  }
  const graph = await openHeatGraph(engine, heat)
  t.after(() => closeHeatGraph(graph))
  const post = worker.postMessage
  const sent = []
  worker.postMessage = (message) => {
    sent.push(message.op)
    post(message)
  }
  assert.equal(await flush(graph), true)
  assert.deepEqual(sent, ['writeSteps'])
  assert.deepEqual(await askHeat(graph, 'whoPassedWhom'), [{ rider: 'a', passed: 'b', passes: 3 }])
  assert.deepEqual(await askHeat(graph, 'standingsAtMark', { mark: 10 }), [{ rider: 'a', pos: 1, t: 2 }])
  assert.deepEqual(
    (await askHeat(graph, 'timeline', { rider: 'a' })).map((e) => e.seq),
    [0, 1, 2],
  )
  const session = await openHeatSession(engine, heat)
  t.after(() => session.close())
  assert.equal(await session.flush(0), true)
  const params = { since: 0, ranges: [] }
  const expected = await Promise.all(STORY_READS.map((name) => askHeat(graph, name, params)))
  const poll = () => Promise.all(STORY_READS.map((name) => session.ask(name, params)))
  sent.length = 0
  assert.deepEqual(await poll(), expected)
  assert.deepEqual(await poll(), expected)
  assert.deepEqual(sent, ['stories', 'stories'])
  await assert.rejects(session.ask('constructor', params), /unknown heat graph read/)
})

test('a live story poll keeps each query deadline and can recover at the next poll', async (t) => {
  const host = await mindEngine()
  const { engine } = await connect(host)
  const session = await openHeatSession(engine, { riders: [], events: [], splits: [] })
  t.after(() => session.close())
  const call = host.call.bind(host)
  const reads = []
  host.call = async (db, query, params) => {
    reads.push(query.name)
    if (reads.length === 2) throw new Error(query.name + ': query timed out after 8ms')
    return call(db, query, params)
  }
  const params = { since: 0, ranges: [] }
  const poll = () => Promise.all(STORY_READS.map((name) => session.ask(name, params)))
  await assert.rejects(poll(), /query timed out after 8ms/)
  assert.deepEqual(
    reads,
    STORY_READS.map((name) => 'heatGraph.' + name),
  )
  assert.deepEqual(
    await poll(),
    STORY_READS.map(() => []),
  )
})

test('a story window beyond committed passes and splits saves a worker poll without hiding new rows', async (t) => {
  pageClock(t)
  const { worker, engine } = await connect()
  const riders = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ]
  const heat = { riders, player: riders[0], splits: [], events: [] }
  const event = (t, rider, passed) =>
    heat.events.push({
      seq: heat.events.length,
      d: 20,
      x: 0,
      msg: 'test',
      score: 0,
      t,
      rider,
      passed,
      kind: passed ? 'overtake' : 'gate',
    })
  const session = await openHeatSession(engine, heat)
  t.after(() => session.close())
  const post = worker.postMessage
  let polls = 0
  worker.postMessage = (message) => {
    if (message.op === 'stories') polls++
    post(message)
  }
  const poll = (since) => {
    const params = { since, ranges: [] }
    return Promise.all(STORY_READS.map((name) => session.ask(name, params)))
  }
  const empty = STORY_READS.map(() => [])
  event(1, 'a', 'b')
  event(2, 'a')
  assert.equal(await session.flush(0), true)
  assert.deepEqual(await poll(1), empty)
  assert.equal(polls, 0)
  event(3, 'b', 'a')
  const flush = session.flush(0)
  const inFlight = poll(2)
  assert.equal(await flush, true)
  const rows = await inFlight
  assert.equal(rows[0][0].kind, 'duel')
  assert.equal(polls, 1)
  assert.deepEqual(await poll(3), empty)
  assert.equal(polls, 1)
  heat.splits.push({ rider: 'a', d: 50, mark: 50, t: 4 })
  assert.equal(await session.flush(0), true)
  assert.deepEqual(await poll(3), empty)
  assert.equal(polls, 2)
  assert.deepEqual(await poll(4), empty)
  assert.equal(polls, 2)
  assert.deepEqual(await poll(2), rows)
  assert.equal(polls, 3)
  worker.onerror({})
  assert.deepEqual(
    await poll(4),
    STORY_READS.map(() => null),
  )
  assert.equal(polls, 3)
})

test('a flush waits for the next frame once the page has spent 2 ms on messages, and hides nothing', async (t) => {
  const pass = pageClock(t)
  // Every message costs the page this much.
  let cost = 0
  const { worker, engine } = await connect()
  const post = worker.postMessage
  worker.postMessage = (message) => {
    pass(cost)
    post(message)
  }
  const riders = ['a', 'b'].map((id) => ({ id, name: id }))
  const heat = { riders, player: riders[0], splits: [], events: [] }
  const session = await openHeatSession(engine, heat)
  t.after(() => session.close())
  const event = (t) =>
    heat.events.push({
      ...{ seq: heat.events.length, d: 20, x: 0, msg: 'pass', score: 0, t },
      ...{ rider: 'a', passed: 'b', kind: 'overtake' },
    })
  const poll = () => session.ask('storyDuel', { since: 0, ranges: [] })

  event(1)
  assert.equal(await session.flush(0), true)
  // One poll just inside the allowance leaves room for the write.
  cost = 1.99
  await poll()
  cost = 0
  event(2)
  assert.equal(await session.flush(0), true)
  assert.equal(session.events, 2)
  // One at the allowance does not, whatever the caller says the frame has spent.
  cost = 2
  await poll()
  cost = 0
  event(3)
  assert.equal(await session.flush(0), false)
  assert.equal(session.events, 2)
  // The next frame has spent nothing, so the event is written then.
  assert.equal(await session.flush(0), true)
  assert.equal(session.events, 3)
})

test('early splits save a poll while passes, range swings and comebacks match the live graph', async (t) => {
  pageClock(t)
  let polls = 0
  const { engine } = await connect(undefined, (direction, name) => {
    if (direction === 'send' && name === 'stories') polls++
  })
  const riders = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }))
  const heat = { riders, player: riders[0], splits: [], events: [] }
  const session = await openHeatSession(engine, heat)
  t.after(() => session.close())
  const split = (mark, start, order) =>
    [...order].forEach((rider, i) => heat.splits.push({ rider, d: mark, mark, t: start + i }))
  const event = (t, rider, kind, passed) =>
    heat.events.push({ seq: heat.events.length, d: 110, x: 0, score: 0, msg: kind, t, rider, kind, passed })
  const poll = async (since, after = 150) => {
    assert.equal(await session.flush(0), true)
    const params = { since, ranges: [{ range: 0, before: after - 50, after }] }
    const rows = await Promise.all(STORY_READS.map((name) => session.ask(name, params)))
    const direct = await Promise.all(
      STORY_READS.map((name) => engine.call(session.handle, stories[name], params)),
    )
    assert.deepEqual(rows, direct)
    return rows.flat().map((s) => s.kind)
  }
  split(100, 10, 'abcd')
  assert.deepEqual(await poll(12), [])
  assert.equal(polls, 0)
  event(14, 'a', 'overtake', 'b')
  event(15, 'b', 'overtake', 'a')
  assert.deepEqual(await poll(13), ['duel'])
  assert.equal(polls, 1)
  // A swing is possible at the after mark even without an exit event.
  split(150, 20, 'bcda')
  assert.deepEqual(await poll(20), ['rangeSwing'])
  assert.equal(polls, 2)
  // A comeback after a sweep does not depend on the supplied range marks.
  event(24, 'a', 'sweep')
  split(200, 30, 'bcda')
  split(250, 40, 'abcd')
  assert.deepEqual(await poll(39, 350), ['comeback'])
  assert.equal(polls, 3)
})

test('race transactions commit, isolate uncommitted rows and roll back on error', async () => {
  const { engine } = await connect()
  const db = await engine.create()
  const other = await engine.create()
  const result = await engine.transaction(db, async (tx) => {
    await tx.call(loadFeatures, load(20))
    return tx.call(nextGate, { d: 0 })
  })
  assert.deepEqual(result, [gate(20)])
  let outside
  await assert.rejects(
    engine.transaction(db, async (tx) => {
      await tx.call(loadFeatures, load(10))
      outside = engine.call(db, nextGate, { d: 0 })
      assert.deepEqual(await engine.call(other, nextGate, { d: 0 }), [])
      assert.deepEqual(await tx.call(nextGate, { d: 0 }), [gate(10)])
      throw new Error('cancel')
    }),
    /cancel/,
  )
  assert.deepEqual(await outside, [gate(20)])
  await engine.free(db)
  await engine.free(other)
})

test('a queued write stays outside the next transaction even when that transaction rolls back', async () => {
  const { engine } = await connect()
  const db = await engine.create()
  let write, second
  await engine.transaction(db, async () => {
    write = engine.call(db, loadFeatures, load(42))
    second = engine.transaction(db, async (tx) => {
      await tx.call(loadFeatures, load(18))
      throw new Error('discard')
    })
  })
  await assert.rejects(second, /discard/)
  await write
  assert.deepEqual(await engine.call(db, nextGate, { d: 0 }), [gate(42)])
  await engine.free(db)
})

test('free waits for the last call and commit of an open race transaction', async () => {
  const { engine } = await connect()
  const db = await engine.create()
  let freed
  let closed = false
  await engine.transaction(db, async (tx) => {
    freed = engine.free(db).then(() => (closed = true))
    assert.deepEqual(await tx.call(nextGate, { d: 0 }), [])
    assert.equal(closed, false)
  })
  await freed
  assert.equal(closed, true)
  await assert.rejects(engine.call(db, nextGate, { d: 0 }), /Unknown race handle/)
})

test('the race worker rejects career statements and accounts for worker and page time separately', async () => {
  const log = []
  const { engine } = await connect(undefined, (direction, name, ms, error) =>
    log.push({ direction, name, ms, error }),
  )
  const db = await engine.create()
  await assert.rejects(engine.call(db, readMeta), /Unknown race statement/)
  const samples = []
  const before = engine.elapsed()
  assert.deepEqual(await engine.call(db, nextGate, { d: 0 }, samples), [])
  assert.deepEqual(samples, [0.23])
  assert.equal(engine.elapsed(), before + 0.23)
  assert.ok(engine.pageTime() > 0)
  assert.equal(
    log.reduce((sum, { ms }) => sum + ms, 0),
    engine.pageTime(),
  )
  assert.match(log.at(-3).error, /Unknown race statement/)
  assert.deepEqual(
    log.slice(-2).map(({ direction, name }) => [direction, name]),
    [
      ['send', nextGate.name],
      ['receive', nextGate.name],
    ],
  )
  assert.equal(engine.spent(), engine.pageTime())
  assert.equal(engine.spent(), 0)
  assert.equal(engine.elapsed(), before + 0.23)
  await engine.free(db)
})

test('a worker error releases all pending requests and notifies failure listeners once', async () => {
  const { worker, engine } = await connect()
  let failures = 0
  const count = () => failures++
  engine.onFailure(count)
  const unsubscribe = engine.onFailure(() => assert.fail('removed listener'))
  unsubscribe()
  worker.postMessage = () => {}
  const pending = Promise.all([engine.create(), engine.create()])
  worker.onerror({})
  worker.onmessageerror()
  assert.deepEqual(await pending, [null, null])
  assert.equal(await engine.create(), null)
  assert.equal(failures, 1)
  engine.onFailure(count)
  assert.equal(failures, 2)
})

test('one race watchdog follows the oldest outstanding request across replies and idle periods', async (t) => {
  let now = 0
  const timers = []
  t.mock.method(performance, 'now', () => now)
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    const timer = { fn, at: now + ms }
    timers.push(timer)
    return timer
  })
  t.mock.method(globalThis, 'clearTimeout', (timer) => {
    if (timer) timer.cancelled = true
  })
  const requests = []
  let terminated = 0
  const worker = {
    postMessage: (m) => requests.push(m),
    terminate: () => terminated++,
  }
  const reply = (index) => worker.onmessage({ data: { id: requests[index].id, result: true, took: 0 } })
  const connected = connectRace(worker)
  reply(0)
  const engine = await connected
  now = 30000
  timers[0].fn()
  assert.equal(terminated, 0)
  const first = engine.create()
  now += 50
  const second = engine.create()
  const third = engine.create()
  reply(3)
  reply(1)
  assert.equal(await third, true)
  assert.equal(await first, true)
  assert.equal(timers.length, 2)
  assert.equal(timers[1].at, 60000)
  now = 60000
  timers[1].fn()
  assert.equal(terminated, 0)
  assert.equal(timers[2].at, 60050)
  now = 60050
  timers[2].fn()
  assert.equal(terminated, 1)
  assert.equal(await second, null)
  assert.equal(engine.hasPending(), false)
})

test('a page held for longer than the watchdog allows hears its replies before it gives the worker up', async (t) => {
  let now = 0
  const timers = []
  t.mock.method(performance, 'now', () => now)
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    const timer = { fn, at: now + ms }
    timers.push(timer)
    return timer
  })
  t.mock.method(globalThis, 'clearTimeout', () => {})
  const requests = []
  let terminated = 0
  const worker = { postMessage: (m) => requests.push(m), terminate: () => terminated++ }
  const engine = raceClient(worker)
  const minds = [engine.create(), engine.create()]
  const reply = ({ id }) => worker.onmessage({ data: { id, result: id, took: 0 } })
  // A course that takes 48 s to draw on a slow phone holds the page. The worker has answered long ago,
  // but the overdue timer is the first that the page gets to.
  now = 48000
  timers.shift().fn()
  assert.equal(terminated, 0)
  requests.forEach(reply)
  assert.deepEqual(await Promise.all(minds), [2, 3])
  // On such a phone a seed can take seconds, and those behind it wait that long for each.
  requests.length = 0
  const slow = [engine.create(), engine.create(), engine.create(), engine.create()]
  for (const request of [...requests]) {
    now += 12000
    while (timers.length && timers[0].at <= now) timers.shift().fn()
    reply(request)
  }
  assert.equal(terminated, 0)
  assert.ok((await Promise.all(slow)).every(Boolean))
  now = 100000
  // A worker that says nothing while the page listens is given up as before.
  const last = engine.create()
  while (!terminated && timers.length) {
    const timer = timers.shift()
    now = Math.max(now, timer.at)
    timer.fn()
  }
  assert.equal(await last, null)
  assert.equal(engine.failed, true)
  assert.ok(now >= 130000 && now < 132000, `given up after ${now - 100000} ms`)
})

test('a speculative transaction in the race worker returns its result and rolls back', async () => {
  const { engine } = await connect()
  const db = await engine.create()
  const samples = []
  const result = await engine.transaction(
    db,
    async (tx) => {
      await tx.call(loadFeatures, load(12))
      return tx.call(nextGate, { d: 0 }, samples)
    },
    { rollback: true },
  )
  assert.deepEqual(samples, [0.23])
  assert.deepEqual(result, [gate(12)])
  assert.deepEqual(await engine.call(db, nextGate, { d: 0 }), [])
  await engine.free(db)
})

test('a worker turn records the cause of a grudge and a crash in the same private graph', async (t) => {
  const { engine } = await connect()
  const handle = await engine.create()
  t.after(() => engine.free(handle))
  const me = { id: 'a', name: 'A', skill: 0.5, risk: 0.4, aggression: 0.6, accuracy: 0.7, flair: 0.2 }
  const social = circuitFeelings().seed({ ...me, rivals: ['b'] }, [{ id: 'b', name: 'B' }])
  await engine.transaction(handle, async (tx) => {
    await tx.call(createSelf, me)
    await tx.call(loadRivals, { rivals: social.rivals })
    for (const [statement, params] of crewSteps(social)) await tx.call(statement, params)
  })
  const mind = { handle, id: me.id, run: 1, social }
  const seen = [
    { seq: 0, t: 1, d: 9, kind: 'shove', rider: 'b', other: me.id },
    { seq: 1, t: 2, d: 10, kind: 'fall', rider: me.id, other: null },
  ]
  const hit = { kind: 'ice', spot: 'r1:s1:l4', station: 1, lane: 4, t: 2, event: 1 }
  assert.ok(await perceive(engine, mind, { situation: {}, near: [], seen }, [], 2, [hit]))
  const [cause] = await engine.call(handle, grudges, { threshold: 0.6 })
  const [revision] = await beliefHistory(engine, mind, beliefKey(hit.kind, hit.spot))
  assert.deepEqual([cause.target, cause.seq, revision.cause, revision.event], ['b', 0, 'crashed', 1])
})

test('worker paddock delivers a tip or rolls the pair back if the countdown ends in flight', async () => {
  for (const timing of ['normal', 'before commit', 'after commit']) {
    const cancel = timing === 'before commit'
    const { worker, engine } = await connect()
    const riders = ['a', 'b'].map((id) => ({
      id,
      name: id,
      race: { phase: 'count' },
      persona: { skill: 0.5, risk: 0.4, aggression: 0.6, accuracy: 0.7, flair: 0.2 },
    }))
    const spot = 'r1:s1:l4'
    const fact = {
      kind: 'ice',
      spot,
      run: 1,
      station: 1,
      lane: 4,
      key: beliefKey('ice', spot),
      conf: 0.9,
      t: 0,
      source: 'saw',
    }
    const minds = []
    for (const { id, name, persona } of riders) {
      const other = id === 'a' ? 'b' : 'a'
      const rivals = [{ id: other, name: other, respect: 0.8, grudge: 0, trust: 0.5, mate: false }]
      const handle = await openSeeded(engine, [
        [createSelf, { id, name, ...persona }],
        [loadRivals, { rivals }],
        [loadBeliefs, { beliefs: id === 'a' ? [fact] : [] }],
      ])
      minds.push({ id, handle, run: 1 })
    }
    const gate = startGate(engine, minds, { riders, seed: 10, clock: 0 })
    const send = worker.postMessage
    const snapshots = []
    let attempted = false
    let commit
    const afterStart = []
    const reply = worker.onmessage
    worker.onmessage = (event) => {
      // The worker finished but Go intervenes before the page sees its reply.
      if (timing === 'after commit' && event.data.id === commit) {
        riders[0].race.phase = 'ski'
        gate.frame()
      }
      reply(event)
    }
    worker.postMessage = (message) => {
      if (riders[0].race.phase === 'ski' && message.op !== 'abort') afterStart.push(message.op)
      if (message.op === 'readSnapshot') snapshots.push(message.steps.map(([name]) => name))
      if (message.statement === 'paddock.delivered') {
        attempted = true
        if (cancel) riders[0].race.phase = 'ski'
      }
      if (attempted && message.op === 'commit') commit = message.id
      send(message)
    }
    try {
      for (let i = 0; i < 10 && !gate.done; i++) await gate.frame()
      assert.ok(gate.done && attempted)
      assert.deepEqual(snapshots, [
        ...minds.map(() => ['mind.publishClaims', 'mind.publishFeelings']),
        ['paddock.offers'],
      ])
      assert.equal(riders[0].race.phase, timing === 'normal' ? 'count' : 'ski')
      assert.deepEqual(afterStart, [])
      const who = await ask(engine, gate.paddock, 'whoKnows', { spots: [spot] })
      assert.deepEqual(
        who.map(({ id, told }) => [id, told]),
        cancel
          ? [['a', null]]
          : [
              ['a', 'b'],
              ['b', null],
            ],
      )
      const tips = await engine.call(minds[1].handle, heard)
      const history = await beliefHistory(engine, minds[1], fact.key)
      assert.equal(tips.length, cancel ? 0 : 1)
      assert.equal(history.length, tips.length)
      if (!cancel) {
        assert.equal(tips[0].conf, 0.54)
        assert.equal(history[0].rival, 'a')
        const key = claimKey('b', fact.kind, spot)
        const [chain] = await ask(engine, gate.paddock, 'tipChain', { key })
        assert.equal(chain.origin, 'a')
      }
    } finally {
      await gate.close()
      for (const mind of minds) await engine.free(mind.handle)
    }
  }
})

test('only a rolling-back worker transaction can stage a shortcut price', async () => {
  const { engine } = await connect()
  const db = await openSeeded(engine, [
    [loadCells, { cells: [{ id: 77 }, { id: 95 }] }],
    [loadCut, { entry: 77, to: 95, first: 9, last: 9, unit: 1 }],
  ])
  const params = { keys: ['77:8', '77:9'], prices: { '77:8': 3, '77:9': 5 } }
  const route = { from: 77, to: 95 }
  const unknown = /Unknown race statement/
  await assert.rejects(engine.call(db, tryLine, params), unknown)
  await assert.rejects(engine.seed([[tryLine, params]]), unknown)
  await assert.rejects(engine.writeSteps(db, [[tryLine, params]]), unknown)
  const trial = async (tx) => {
    await tx.call(tryLine, params)
    return tx.call(trialRoute, route)
  }
  await assert.rejects(engine.transaction(db, trial), unknown)
  assert.deepEqual(await engine.transaction(db, trial, { rollback: true }), [{ weight: 9, hops: 3 }])
  assert.deepEqual(await engine.call(db, trialRoute, route), [])
  await engine.free(db)
})
