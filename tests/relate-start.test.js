// What Relate may cost a start (ADR 0062): the files it fetches from the title, held back while a
// scene loads, and the wait for the riders' minds once the course is in. No browser and no engine;
// tests/e2e/relate.e2e.js times both in the built game.
import assert from 'node:assert/strict'
import test from 'node:test'
import { relateFiles, saveOffline } from '../src/relate/files.js'
import { START_MS, heatStart } from '../src/relate/start.js'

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

test('the files come one at a time, and the last makes the set complete', async (t) => {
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
  const second = files.load()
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
  const all = files.load()
  await s.answer('a.js')
  await s.answer('b.wasm')
  assert.equal(await all, true)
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
function staged(t, { done = true, load = async () => 'engine' } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const scene = new AbortController()
  let arrive
  const files = { done, load: t.mock.fn(() => new Promise((resolve) => (arrive = resolve))) }
  const engine = t.mock.fn(load)
  const start = heatStart({ load: engine, files, signal: scene.signal })
  let landed = false
  return {
    start,
    scene,
    files,
    engine,
    arrive: (all) => arrive(all),
    land: (work) => start.land(work).then(() => (landed = true)),
    // Whether the start has gone on by `ms` after the course came in.
    async after(ms) {
      t.mock.timers.tick(ms)
      await turn()
      return landed
    },
  }
}

test('with the files in, the engine starts beside the course and the start waits only for the minds', async (t) => {
  const s = staged(t)
  assert.equal(await s.start.engine, 'engine')
  let open
  s.land(new Promise((resolve) => (open = resolve)))
  assert.equal(await s.after(START_MS / 2), false)
  open()
  assert.equal(await s.after(0), true)
  // The minds are open: the time that passes later closes nothing.
  await s.after(START_MS * 2)
  assert.equal(s.start.signal.aborted, false)
  assert.equal(s.files.load.mock.callCount(), 0)
})

test('a start goes on without minds that take longer than it may wait, and tells them so', async (t) => {
  assert.ok(START_MS <= 1000)
  const s = staged(t)
  s.land(new Promise(() => {}))
  assert.equal(await s.after(START_MS - 1), false)
  assert.equal(s.start.signal.aborted, false)
  assert.equal(await s.after(1), true)
  assert.equal(s.start.signal.aborted, true)
})

test('files not in yet are fetched once the course is, and never slow its own load', async (t) => {
  const s = staged(t, { done: false })
  await turn()
  assert.equal(s.files.load.mock.callCount(), 0, 'not beside the course')
  assert.equal(s.engine.mock.callCount(), 0)
  s.land(s.start.engine)
  assert.equal(s.files.load.mock.callCount(), 1)
  s.arrive(true)
  assert.equal(await s.start.engine, 'engine')
  assert.equal(await s.after(0), true)
})

test('files that come too late leave this heat without an engine, even once they are in', async (t) => {
  const s = staged(t, { done: false })
  s.land(s.start.engine)
  assert.equal(await s.after(START_MS), true)
  assert.equal(await s.start.engine, null)
  s.arrive(true)
  await turn()
  assert.equal(s.engine.mock.callCount(), 0, 'no engine starts in a race')
})

test('files that cannot be had, and an engine that will not start, cost the start nothing', async (t) => {
  const missing = staged(t, { done: false })
  missing.land(missing.start.engine)
  missing.arrive(false)
  assert.equal(await missing.after(0), true)
  assert.equal(await missing.start.engine, null)
  assert.equal(missing.engine.mock.callCount(), 0)
  t.mock.timers.reset()
  for (const load of [async () => null, () => Promise.reject(new Error('no memory'))]) {
    const broken = staged(t, { load })
    broken.land(broken.start.engine)
    assert.equal(await broken.after(0), true)
    assert.equal(await broken.start.engine, null)
    t.mock.timers.reset()
  }
})

test('leaving while the course loads ends the wait', async (t) => {
  const s = staged(t, { done: false })
  s.scene.abort()
  assert.equal(s.start.signal.aborted, true)
  assert.equal(await s.start.engine, null)
  const gone = new AbortController()
  gone.abort()
  const files = { done: true }
  const late = heatStart({ load: () => assert.fail('no engine'), files, signal: gone.signal })
  assert.equal(await late.engine, null)
})
