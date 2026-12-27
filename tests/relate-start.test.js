// What Relate may cost a start (ADR 0062): the files it fetches from the title, held back while a scene
// loads, the practice that shows whether the device is quick enough for minds, and the wait until they have
// been asked for. No browser and no engine; tests/e2e/relate.e2e.js times them in the built game.
import assert from 'node:assert/strict'
import test from 'node:test'
import { relateFiles, saveOffline } from '../src/relate/files.js'
import { QUICK_MS, quickness } from '../src/relate/quick.js'
import { SEND_MS, heatStart } from '../src/relate/start.js'

const turn = () => new Promise((resolve) => setImmediate(resolve))
const quiet = (t) => t.mock.method(console, 'warn', () => {}).mock

// A server whose answers the test sends. `asked` lists the requests that were made; `open` holds
// those without an answer.
function server() {
  const asked = []
  const open = new Map()
  const get = (url, { priority, signal }) => {
    asked.push(url)
    assert.equal(priority, 'low')
    return new Promise((resolve, reject) => {
      open.set(url, { resolve, reject })
      signal.addEventListener('abort', () => (open.delete(url), reject(signal.reason)))
    })
  }
  const answer = async (url, response = { ok: true, blob: async () => {} }) => {
    const { resolve } = open.get(url)
    open.delete(url)
    resolve(response)
    await turn()
  }
  return { get, asked, open, answer }
}

test('the files come in their order, and the last makes the set complete', async (t) => {
  const s = server()
  const onDone = t.mock.fn()
  const files = relateFiles(['a.js', 'b.wasm'], { get: s.get, onDone })
  assert.equal(files.done, false)
  assert.deepEqual(s.asked, [], 'nothing is fetched before it is asked for')
  const all = files.load()
  assert.equal(files.load(), all, 'a second call joins the first')
  await s.answer('a.js')
  assert.deepEqual(s.asked, ['a.js', 'b.wasm'])
  assert.equal(files.done, false)
  assert.equal(onDone.mock.callCount(), 0)
  await s.answer('b.wasm')
  assert.equal(await all, true)
  assert.equal(files.done, true)
  assert.equal(await files.load(), true)
  assert.equal(onDone.mock.callCount(), 1)
  assert.deepEqual(s.asked, ['a.js', 'b.wasm'], 'and none is fetched twice')
})

test('a pause stops the file under way, and the next call goes on from it', async (t) => {
  const warned = quiet(t)
  const s = server()
  const files = relateFiles(['a.js', 'b.wasm'], { get: s.get })
  const first = files.load()
  await s.answer('a.js')
  files.pause()
  assert.equal(s.open.size, 0, 'the connection is free at once')
  // A call straight after the pause does not join the job that was stopped.
  const second = files.resume()
  assert.notEqual(second, first)
  assert.equal(await first, false)
  assert.deepEqual(s.asked, ['a.js', 'b.wasm', 'b.wasm'])
  await s.answer('b.wasm')
  assert.equal(await second, true)
  assert.equal(warned.callCount(), 0, 'a pause is no failure')
  files.pause()
  assert.equal(files.done, true)
})

test('a missing or cut file leaves the set open, and only the next call tries again', async (t) => {
  const warned = quiet(t)
  const s = server()
  const files = relateFiles(['a.js', 'b.wasm'], { get: s.get })
  const cut = async () => Promise.reject(new TypeError('cut short'))
  for (const bad of [
    { ok: false, status: 404 },
    { ok: true, blob: cut },
  ]) {
    const all = files.load()
    await s.answer('a.js', bad)
    assert.equal(await all, false)
    await turn()
    assert.equal(s.open.size, 0, 'nothing is asked again by itself')
  }
  assert.deepEqual(s.asked, ['a.js', 'a.js'])
  assert.equal(warned.callCount(), 2)
  files.resume()
  assert.equal(s.asked.length, 2, 'nor after the scene')
  const all = files.load()
  await s.answer('a.js')
  await s.answer('b.wasm')
  assert.equal(await all, true)
})

test('the small files come together, and the engine after them', async (t) => {
  const warned = quiet(t)
  const s = server()
  const onDone = t.mock.fn()
  const files = relateFiles(['a.js', 'b.js', 'c.js', 'd.wasm'], { get: s.get, onDone })
  const title = files.load()
  assert.deepEqual(s.asked, ['a.js', 'b.js', 'c.js'])
  await s.answer('b.js')
  files.pause()
  assert.equal(await title, false)
  // What is in stays in.
  const start = files.load()
  assert.deepEqual(s.asked.splice(0), ['a.js', 'b.js', 'c.js', 'a.js', 'c.js'])
  await s.answer('c.js')
  assert.deepEqual(s.asked, [], 'the engine waits for the last of them')
  await s.answer('a.js')
  assert.deepEqual(s.asked, ['d.wasm'])
  assert.equal(files.done, false)
  await s.answer('d.wasm')
  assert.equal(await start, true)
  assert.equal(onDone.mock.callCount(), 1)
  assert.equal(warned.callCount(), 0)
})

test('a page with no list, as on the dev server, has nothing to wait for', () => {
  assert.equal(relateFiles([]).done, true)
})

test('an installed game asks its service worker to save Relate, and a waiting one too', async () => {
  const sent = []
  const worker = (name) => ({ postMessage: ({ type }) => sent.push(name + ' ' + type) })
  const ready = (registration) => ({ ready: Promise.resolve(registration) })
  await saveOffline(ready({ active: worker('active'), waiting: null }))
  await saveOffline(ready({ active: worker('active'), waiting: worker('waiting') }))
  assert.deepEqual(sent, ['active relate', 'active relate', 'waiting relate'])
  // Over plain HTTP a browser has no service workers.
  await saveOffline(undefined)
})

// A visit whose practice the test ends, on a clock it moves.
function visit(t, given = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const workers = []
  const practices = []
  const quick = quickness({
    open: async () => {
      const lost = []
      const end = () => {
        worker.ended = true
        for (const tell of lost) tell()
      }
      // A worker that is ended says so too, as the one that dies by itself does.
      const worker = { ended: false, end, die: end, onFailure: (listener) => lost.push(listener) }
      workers.push(worker)
      return worker
    },
    practise: (engine, signal) =>
      new Promise((resolve, reject) => practices.push({ engine, signal, resolve, reject })),
    now: Date.now,
    ...given,
  })
  return {
    quick,
    workers,
    practices,
    running: () => workers.filter((worker) => !worker.ended).length,
    async after(ms) {
      await turn()
      t.mock.timers.tick(ms)
      await turn()
    },
    // The practice that runs comes to its end.
    async pass() {
      await turn()
      practices.at(-1).resolve(true)
      await turn()
    },
  }
}

test('a device that ends its practice in time has minds, and keeps its one worker', async (t) => {
  const v = visit(t)
  assert.deepEqual([v.quick.ready, v.quick.known], [false, false])
  assert.equal(v.workers.length, 0, 'nothing starts by itself')
  v.quick.rest()
  v.quick.rest()
  await v.after(QUICK_MS)
  assert.equal(v.practices.length, 1, 'one practice at a time')
  assert.equal(v.quick.ready, false)
  t.mock.timers.reset()

  const w = visit(t)
  w.quick.rest()
  await w.after(QUICK_MS - 1)
  w.practices[0].resolve(true)
  await w.after(0)
  assert.deepEqual([w.quick.ready, w.quick.known], [true, true])
  w.quick.go()
  await w.after(60_000)
  assert.equal(w.running(), 1)
  assert.equal(await w.quick.load(), w.workers[0])
  w.quick.rest()
  await w.after(0)
  assert.equal(w.practices.length, 1, 'and needs no other practice')
})

test('a slow device has its worker ended at the limit, and none again before the results', async (t) => {
  const v = visit(t)
  v.quick.rest()
  await v.after(QUICK_MS - 1)
  assert.equal(v.running(), 1)
  await v.after(1)
  assert.deepEqual([v.quick.ready, v.quick.known, v.running()], [false, true, 0])
  assert.equal(v.practices[0].signal.aborted, true)
  // An end that comes in after it changes nothing.
  v.practices[0].resolve(true)
  await v.after(0)
  assert.equal(v.quick.ready, false)
  v.quick.go()
  v.quick.rest()
  await v.after(0)
  assert.equal(v.workers.length, 1)
  t.mock.timers.reset()

  // The timer of a page that is held for seconds can come after the practice.
  let at = 0
  const held = visit(t, { now: () => at })
  held.quick.rest()
  await held.after(0)
  at = QUICK_MS + 1
  held.practices[0].resolve(true)
  await held.after(0)
  assert.deepEqual([held.quick.ready, held.quick.known, held.running()], [false, true, 0])
})

test('a player who goes on before the practice is over ends the worker, and it is tried again', async (t) => {
  const v = visit(t)
  v.quick.rest()
  await v.after(10)
  v.quick.go()
  await v.after(0)
  assert.deepEqual([v.quick.ready, v.quick.known, v.running()], [false, false, 0])
  assert.equal(v.practices[0].signal.aborted, true)
  // The limit of the first practice is not that of the second.
  await v.after(QUICK_MS - 20)
  v.quick.rest()
  await v.after(20)
  assert.equal(v.running(), 1)
  v.practices[1].resolve(true)
  await v.after(0)
  assert.equal(v.quick.ready, true)
  assert.equal(await v.quick.load(), v.workers[1])
  t.mock.timers.reset()

  // So does one who goes on while the worker is still being started.
  let started
  const early = visit(t, { open: () => new Promise((resolve) => (started = resolve)) })
  early.quick.rest()
  early.quick.go()
  const worker = { end: t.mock.fn() }
  started(worker)
  await early.after(0)
  assert.equal(worker.end.mock.callCount(), 1)
})

test('a device that was over the limit has one more trial at the results', async (t) => {
  // It was busy with something else, and is quick after the first heat.
  const v = visit(t)
  v.quick.rest()
  await v.after(QUICK_MS)
  v.quick.go()
  v.quick.again()
  assert.equal(v.quick.known, false)
  v.quick.rest()
  await v.after(QUICK_MS - 1)
  await v.pass()
  assert.deepEqual([v.quick.ready, v.quick.known, v.running()], [true, true, 1])
  t.mock.timers.reset()

  // A player who goes on in the middle of the second ends it, and it is taken up again.
  const w = visit(t)
  w.quick.rest()
  await w.after(QUICK_MS)
  w.quick.again()
  w.quick.rest()
  await w.after(10)
  w.quick.go()
  await w.after(QUICK_MS)
  assert.deepEqual([w.quick.ready, w.quick.known, w.running()], [false, false, 0])
  w.quick.again()
  w.quick.rest()
  await w.after(0)
  assert.equal(w.running(), 1)
  // A second one over the limit ends the matter for the visit, the tour included.
  await w.after(QUICK_MS)
  for (const go of [w.quick.go, w.quick.leave, w.quick.go]) {
    go()
    w.quick.again()
    w.quick.rest()
    await w.after(0)
    assert.deepEqual([w.quick.ready, w.quick.known, w.running()], [false, true, 0])
  }
  assert.equal(w.workers.length, 3)
})

test('the tour frees the worker, and the riders start it anew', async (t) => {
  const v = visit(t)
  v.quick.rest()
  await v.pass()
  v.quick.opened()
  assert.equal(v.quick.used, true)
  // The limit of a practice that was passed long ago means nothing.
  await v.after(QUICK_MS)
  v.quick.go()
  assert.equal(v.quick.used, true, 'which a heat does not')
  v.quick.leave()
  await v.after(0)
  assert.deepEqual([v.quick.ready, v.quick.known, v.running()], [false, false, 0])
  assert.equal(v.quick.used, false, 'the next worker has opened no field')
  v.quick.rest()
  await v.after(0)
  assert.deepEqual([v.workers.length, v.practices.length, v.running()], [2, 2, 1])
  await v.pass()
  assert.equal(v.quick.ready, true, 'and the end of the first counts for nothing')
})

test('a worker that is lost after its practice is replaced once', async (t) => {
  const v = visit(t)
  for (const worker of [0, 1]) {
    v.quick.rest()
    await v.pass()
    v.quick.opened()
    assert.equal(await v.quick.load(), v.workers[worker])
    v.workers[worker].die()
    assert.deepEqual([v.quick.ready, v.quick.known, v.quick.used], [false, worker === 1, false])
    v.quick.again()
  }
  v.quick.rest()
  await v.after(0)
  assert.equal(v.workers.length, 2)
  t.mock.timers.reset()

  // An address that asks for Relate practises no second time for it: the next heat starts the worker.
  const w = visit(t, { always: true })
  for (const worker of [0, 1, 1]) {
    assert.equal(await w.quick.load(), w.workers[worker])
    if (!w.workers[worker].ended) w.workers[worker].die()
    assert.equal(w.quick.ready, true)
  }
  assert.equal(w.workers.length, 2)
})

test('an engine that will not start, and a practice that fails, end the matter', async (t) => {
  const warned = quiet(t)
  for (const [open, end] of [
    [async () => null, null],
    [null, (practice) => practice.resolve(false)],
    [null, (practice) => practice.reject(new Error('no memory'))],
  ]) {
    const v = visit(t, open ? { open } : {})
    v.quick.rest()
    await v.after(0)
    end?.(v.practices[0])
    await v.after(0)
    assert.deepEqual([v.quick.ready, v.quick.known, v.running()], [false, true, 0])
    // Nor do the results try it again.
    v.quick.again()
    assert.equal(v.quick.known, true)
    t.mock.timers.reset()
  }
  assert.equal(warned.callCount(), 1)
})

test('an address that asks for Relate has minds however slow the device is', async (t) => {
  const v = visit(t, { always: true })
  assert.equal(v.quick.ready, true)
  v.quick.rest()
  await v.after(QUICK_MS * 10)
  assert.equal(v.running(), 1)
  v.quick.go()
  await v.after(0)
  assert.equal(v.practices[0].signal.aborted, true, 'the practice makes way for the heat')
  assert.deepEqual([v.quick.ready, v.running()], [true, 1])
  assert.equal(await v.quick.load(), v.workers[0])
})

// A start on a clock the test moves.
function staged(t, { early = true, load = async () => 'engine' } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const scene = new AbortController()
  const engine = t.mock.fn(load)
  const start = heatStart({ load: engine, signal: scene.signal, early, now: Date.now })
  let over = false
  return {
    start,
    scene,
    engine,
    send: (minds) => void start.send(minds).then(() => (over = true)),
    // Whether the course can load once `ms` more have passed.
    async after(ms) {
      await turn()
      t.mock.timers.tick(ms)
      await turn()
      return over
    },
  }
}
const never = new Promise(() => {})

test('the course loads as soon as the engine has been asked for the minds', async (t) => {
  const s = staged(t)
  s.send(never)
  assert.equal(await s.start.engine, 'engine')
  assert.equal(await s.after(SEND_MS / 2), false)
  s.start.asked()
  assert.equal(await s.after(0), true)
  assert.equal(s.start.waited, SEND_MS / 2)
  // However long the course and the player take, the minds may still open.
  await s.after(60_000)
  assert.equal(s.start.signal.aborted, false)
  s.start.end()
  assert.equal(s.start.signal.aborted, true, 'until the first rider leaves the start')
})

test('an engine that cannot be asked holds the course up for a moment and no more', async (t) => {
  assert.ok(SEND_MS < 1000)
  const s = staged(t, { load: () => never })
  s.send(never)
  assert.equal(await s.after(SEND_MS - 1), false)
  assert.equal(await s.after(1), true)
  assert.equal(s.start.waited, SEND_MS)
  s.start.end()
  assert.equal(await s.start.engine, null)
})

test("a visit's first heat asks nothing of the engine before the course is drawn", async (t) => {
  const s = staged(t, { early: false })
  s.send(never)
  assert.equal(await s.after(0), true)
  await s.after(10_000)
  assert.equal(s.engine.mock.callCount(), 0)
  s.start.drawn()
  assert.equal(await s.start.engine, 'engine')
  assert.equal(s.start.waited, 0)
  assert.equal(s.start.signal.aborted, false)
})

test('a first heat whose first rider leaves before the course is drawn starts no engine', async (t) => {
  const s = staged(t, { early: false })
  s.start.end()
  assert.equal(await s.start.engine, null)
  s.start.drawn()
  await s.after(0)
  assert.equal(s.engine.mock.callCount(), 0)
})

test('an engine that will not start costs the start nothing', async (t) => {
  const warned = quiet(t)
  for (const load of [async () => null, () => Promise.reject(new Error('no memory'))]) {
    const broken = staged(t, { load })
    // openFieldMinds in src/main.js gives up without an engine.
    broken.send(broken.start.engine)
    assert.equal(await broken.after(0), true)
    assert.equal(await broken.start.engine, null)
    t.mock.timers.reset()
  }
  assert.equal(warned.callCount(), 1)
})

test('leaving while the course loads ends it', async (t) => {
  for (const early of [true, false]) {
    const s = staged(t, { early, load: () => never })
    s.send(never)
    s.scene.abort()
    assert.equal(await s.after(0), true)
    assert.equal(s.start.signal.aborted, true)
    assert.equal(await s.start.engine, null)
    s.start.drawn()
    await s.after(0)
    assert.equal(s.engine.mock.callCount(), 0)
    t.mock.timers.reset()
  }
  const late = heatStart({ load: () => assert.fail('no engine'), signal: AbortSignal.abort() })
  assert.equal(await late.engine, null)
})
