// What Relate may cost a start (ADR 0062): the files it fetches from the title, held back while a scene
// loads, and the wait until the riders' minds have been asked for. No browser and no engine;
// tests/e2e/relate.e2e.js times both in the built game.
import assert from 'node:assert/strict'
import test from 'node:test'
import { relateFiles, saveOffline } from '../src/relate/files.js'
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

// A start on a clock the test moves.
function staged(t, { done = true, early = true, load = async () => 'engine' } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const scene = new AbortController()
  let arrive
  const files = { done, load: t.mock.fn(() => new Promise((resolve) => (arrive = resolve))) }
  const engine = t.mock.fn(load)
  const start = heatStart({ load: engine, files, signal: scene.signal, early, now: Date.now })
  let over = false
  return {
    start,
    scene,
    files,
    engine,
    arrive: (all) => arrive(all),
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
  assert.equal(s.files.load.mock.callCount(), 0)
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

test('files that are not in yet leave the line to the course, and may come in after it', async (t) => {
  const s = staged(t, { done: false })
  s.send(never)
  assert.equal(await s.after(0), true, 'the course does not wait for them')
  await s.after(10_000)
  assert.equal(s.files.load.mock.callCount(), 0)
  s.start.drawn()
  await s.after(100)
  assert.equal(s.files.load.mock.callCount(), 1)
  assert.equal(s.engine.mock.callCount(), 0)
  s.arrive(true)
  assert.equal(await s.start.engine, 'engine')
  assert.equal(s.start.waited, 0)
})

test('files that come in after the first rider has left start no engine', async (t) => {
  const s = staged(t, { done: false })
  s.start.drawn()
  await s.after(0)
  s.start.end()
  assert.equal(await s.start.engine, null)
  s.arrive(true)
  await s.after(0)
  assert.equal(s.engine.mock.callCount(), 0)
})

test('files that cannot be had, and an engine that will not start, cost the start nothing', async (t) => {
  const warned = quiet(t)
  const missing = staged(t, { done: false })
  missing.start.drawn()
  await missing.after(0)
  missing.arrive(false)
  assert.equal(await missing.start.engine, null)
  assert.equal(missing.engine.mock.callCount(), 0)
  t.mock.timers.reset()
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
  for (const done of [true, false]) {
    const s = staged(t, { done, load: () => never })
    s.send(never)
    s.scene.abort()
    assert.equal(await s.after(0), true)
    assert.equal(s.start.signal.aborted, true)
    assert.equal(await s.start.engine, null)
    s.start.drawn()
    await s.after(0)
    assert.equal(s.files.load.mock.callCount(), 0)
    t.mock.timers.reset()
  }
  const files = { done: false, load: () => assert.fail('no download') }
  const late = heatStart({ load: () => assert.fail('no engine'), files, signal: AbortSignal.abort() })
  assert.equal(await late.engine, null)
})
