// What Relate may cost a start (ADR 0062): the files it fetches from the title, held back while a
// scene loads, and the waits for the riders' minds before the course loads and once it is in. No browser and no engine;
// tests/e2e/relate.e2e.js times both in the built game.
import assert from 'node:assert/strict'
import test from 'node:test'
import { relateFiles, saveOffline } from '../src/relate/files.js'
import { SEND_MS, START_MS, heatStart } from '../src/relate/start.js'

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

// A start on a clock the test moves.
function staged(t, { done = true, load = async () => 'engine', card = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const scene = new AbortController()
  let arrive
  const files = {
    done,
    load: t.mock.fn(() => new Promise((resolve) => (arrive = resolve))),
    pause: t.mock.fn(() => arrive(false)),
  }
  const engine = t.mock.fn(load)
  const start = heatStart({ load: engine, files, signal: scene.signal, card, now: Date.now })
  // Whether the last send or landing is over.
  let over
  const follow = (wait) => ((over = false), wait.then(() => (over = true)))
  return {
    start,
    scene,
    files,
    engine,
    arrive: (all) => arrive(all),
    send: (work) => follow(start.send(work)),
    land: () => follow(Promise.resolve(start.land())),
    go: () => follow(Promise.resolve(start.go())),
    // Whether the start has gone on once `ms` more have passed.
    async after(ms) {
      await turn()
      t.mock.timers.tick(ms)
      await turn()
      return over
    },
  }
}
const never = new Promise(() => {})

test('the engine is asked before the course loads, and the start then waits only for the minds', async (t) => {
  const s = staged(t)
  let open
  const minds = new Promise((resolve) => (open = resolve))
  s.send(minds)
  assert.equal(await s.after(SEND_MS / 2), false)
  assert.equal(await s.start.engine, 'engine')
  s.start.asked()
  assert.equal(await s.after(0), true, 'the course loads while the engine works')
  // However long the course takes, the wait after it is what is left of the start's own time.
  await s.after(10_000)
  s.land()
  assert.equal(await s.after(START_MS / 2), false)
  open()
  assert.equal(await s.after(0), true)
  assert.equal(s.start.waited, SEND_MS / 2 + START_MS / 2, 'and counts both waits, not the course')
  // The minds are open: the time that passes later closes nothing.
  await s.after(START_MS * 2)
  assert.equal(s.start.signal.aborted, false)
  assert.equal(s.files.load.mock.callCount(), 0)
})

test('a start goes on without minds that take longer than it may wait in all, and tells them so', async (t) => {
  assert.ok(START_MS <= 1000)
  const s = staged(t)
  s.send(never)
  assert.equal(await s.after(SEND_MS - 1), false)
  assert.equal(await s.after(1), true)
  await s.after(5000)
  s.land()
  assert.equal(await s.after(START_MS - SEND_MS - 1), false)
  assert.equal(s.start.signal.aborted, false)
  assert.equal(await s.after(1), true)
  assert.equal(s.start.signal.aborted, true)
  assert.equal(s.start.waited, START_MS)
})

test('files that another visit left in the browser are in time for this heat', async (t) => {
  const s = staged(t, { done: false })
  s.send(s.start.engine)
  assert.equal(await s.after(SEND_MS / 2), false)
  assert.equal(s.files.load.mock.callCount(), 1)
  assert.equal(s.engine.mock.callCount(), 0)
  s.arrive(true)
  assert.equal(await s.after(0), true)
  assert.equal(await s.start.engine, 'engine')
  assert.equal(s.files.pause.mock.callCount(), 0)
})

test('files that are not leave the heat without Relate and the connection to the course', async (t) => {
  const s = staged(t, { done: false })
  s.send(s.start.engine)
  assert.equal(await s.after(SEND_MS), true)
  assert.equal(s.files.pause.mock.callCount(), 1)
  assert.equal(s.start.signal.aborted, true)
  assert.equal(await s.start.engine, null)
  s.land()
  assert.equal(await s.after(0), true, 'and there is nothing more to wait for')
  assert.equal(s.engine.mock.callCount(), 0, 'no engine starts in a race')
})

test('files that cannot be had, and an engine that will not start, cost the start nothing', async (t) => {
  const missing = staged(t, { done: false })
  missing.send(missing.start.engine)
  missing.arrive(false)
  assert.equal(await missing.after(0), true)
  assert.equal(await missing.start.engine, null)
  assert.equal(missing.engine.mock.callCount(), 0)
  t.mock.timers.reset()
  for (const load of [async () => null, () => Promise.reject(new Error('no memory'))]) {
    const broken = staged(t, { load })
    broken.send(broken.start.engine)
    assert.equal(await broken.after(0), true)
    broken.land()
    assert.equal(await broken.after(0), true)
    assert.equal(await broken.start.engine, null)
    t.mock.timers.reset()
  }
})

test('minds that fail end the wait with a warning, and the heat starts', async (t) => {
  const warned = quiet(t)
  const s = staged(t)
  const minds = Promise.reject(new Error('no minds'))
  s.send(minds)
  await s.after(0)
  s.land()
  assert.equal(await s.after(0), true)
  assert.equal(warned.callCount(), 1)
})

test('leaving while the course loads ends the wait', async (t) => {
  const s = staged(t, { done: false })
  s.send(never)
  s.scene.abort()
  assert.equal(await s.after(0), true)
  assert.equal(s.start.signal.aborted, true)
  assert.equal(await s.start.engine, null)
  const gone = new AbortController()
  gone.abort()
  const files = { done: false, load: () => assert.fail('no download') }
  const late = heatStart({ load: () => assert.fail('no engine'), files, signal: gone.signal })
  assert.equal(await late.engine, null)
})

// Behind the line-up card (#185), which holds the countdown until the player presses Start.
test('with a card Relate waits for the course, and the course and the card for nothing', async (t) => {
  for (const done of [true, false]) {
    const s = staged(t, { done, card: true })
    let open
    const minds = new Promise((resolve) => (open = resolve))
    s.send(minds)
    assert.equal(await s.after(0), true, 'the course loads at once')
    await s.after(10_000)
    assert.equal(s.files.load.mock.callCount() + s.engine.mock.callCount(), 0, 'with nothing beside it')
    s.land()
    assert.equal(await s.after(0), true, 'the card shows at once')
    if (!done) s.arrive(true)
    assert.equal(await s.start.engine, 'engine')
    await s.after(60_000)
    assert.equal(s.start.signal.aborted, false, 'however long the player reads it')
    open()
    s.files.done = true
    s.go()
    assert.equal(await s.after(0), true)
    assert.equal(s.start.waited, 0)
    assert.equal(s.start.signal.aborted, false)
    t.mock.timers.reset()
  }
})

test('pressing Start gives minds that are opening a moment, and a download none', async (t) => {
  const s = staged(t, { card: true })
  s.send(never)
  s.land()
  await s.after(5000)
  s.go()
  assert.equal(await s.after(START_MS - 1), false)
  assert.equal(await s.after(1), true)
  assert.equal(s.start.waited, START_MS)
  assert.equal(s.start.signal.aborted, true, 'what opens later is closed')
  t.mock.timers.reset()

  const slow = staged(t, { done: false, card: true })
  slow.send(never)
  slow.land()
  await slow.after(0)
  slow.go()
  assert.equal(await slow.after(0), true)
  assert.equal(slow.start.waited, 0)
  slow.arrive(true)
  assert.equal(await slow.start.engine, null)
  assert.equal(slow.engine.mock.callCount(), 0, 'no engine starts in a race')
})

test('leaving while the course loads for a card starts nothing', async (t) => {
  const s = staged(t, { done: false, card: true })
  s.send(never)
  s.scene.abort()
  assert.equal(await s.start.engine, null)
  await s.after(START_MS * 2)
  assert.equal(s.files.load.mock.callCount() + s.files.pause.mock.callCount(), 0)
})
