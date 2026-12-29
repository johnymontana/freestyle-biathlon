import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const worker = readFileSync(new URL('../src/offline-worker.js', import.meta.url), 'utf8')
const scope = 'https://example.test/games/rush/'
const prefix = 'glacier-rush:' + scope + ':'
const files = ['index.html', 'assets/radio.mp3', 'LICENSE']
const relateFiles = ['assets/relate/minds-22222222.js', 'assets/relate/engine-22222222.wasm']
const extras = prefix + 'relate'

// `fetch` answers what the worker asks of the network itself; `held` is what Relate's cache starts with.
function fixture(fail = false, { fetch = async () => new Response('new'), held = null } = {}) {
  const handlers = {}
  const old = prefix + 'previous'
  const unrelated = 'glacier-rush:https://example.test/other/:x'
  const stores = new Map([old, unrelated].map((name) => [name, new Map()]))
  if (held) stores.set(extras, new Map(held.map((file) => [scope + file, 'held'])))
  const asked = []
  const priorities = []
  const caches = {
    async keys() {
      return [...stores.keys()]
    },
    async delete(key) {
      stores.delete(key)
    },
    async open(key) {
      if (!stores.has(key)) stores.set(key, new Map())
      const data = stores.get(key)
      return {
        async addAll(requests) {
          if (fail) throw new Error('network offline')
          for (const { url } of requests) data.set(url, 'abcdefghij')
        },
        async put(url, response) {
          data.set(url, await response.text())
        },
        async keys() {
          return [...data.keys()].map((url) => ({ url }))
        },
        async delete({ url }) {
          data.delete(url)
        },
        async match(url) {
          if (data.has(url)) return new Response(data.get(url))
        },
      }
    },
  }
  const data = (name) => stores.get(name) ?? new Map()
  runInNewContext(worker, {
    self: {
      registration: { scope },
      addEventListener: (kind, fn) => {
        handlers[kind] = fn
      },
    },
    BUILD_ID: 'new',
    FILES: files,
    RELATE: relateFiles,
    caches,
    fetch: (request, { priority } = {}) => {
      const url = request.url ?? request
      asked.push(url.replace(scope, ''))
      priorities.push(priority)
      return fetch(url)
    },
    Request,
    Response,
    URL,
  })
  const event = (type, request, message) => {
    let result
    const accept = (p) => {
      result = p
    }
    handlers[type]({ request, data: message, waitUntil: accept, respondWith: accept })
    return result
  }
  function get(path, range) {
    return event('fetch', {
      url: scope + path,
      method: 'GET',
      mode: range ? 'cors' : 'navigate',
      headers: new Headers(range ? { range } : {}),
    })
  }
  const relate = () => event('message', null, { type: 'relate' })
  return { get, event, relate, handlers, data, stores, asked, priorities, old, unrelated }
}
test('install preserves existing release, activation only retires older caches within this scope', async () => {
  const { data, stores, old, unrelated, event, get } = fixture()
  await event('install')
  assert.deepEqual(
    [...data(prefix + 'new').keys()],
    files.map((f) => scope + f),
  )
  assert.ok(stores.has(old))
  await event('activate')
  assert.deepEqual([...stores.keys()], [unrelated, prefix + 'new'])
  assert.equal((await get('?run=rising-wolf')).status, 200)
  assert.equal((await get('index.html?run=13')).status, 200)
  assert.equal(get('missing.bin'), undefined)
})
test('the worker leaves the page-view script and its reports to the network', async () => {
  const { event, asked } = fixture()
  await event('install')
  const url = 'https://example.test/_vercel/insights/'
  const request = { mode: 'no-cors', headers: new Headers() }
  assert.equal(event('fetch', { ...request, url: url + 'script.js', method: 'GET' }), undefined)
  assert.equal(event('fetch', { ...request, url: url + 'view', method: 'POST' }), undefined)
  assert.deepEqual(asked, [])
})
test('a failed download leaves the active version intact', async () => {
  const { event, stores, old } = fixture(true)
  await assert.rejects(event('install'), /network offline/)
  assert.ok(stores.has(old))
})
test('cached music supports initial probes, seeks, suffixes and unsatisfiable ranges', async () => {
  const { event, get } = fixture()
  await event('install')
  const radio = (range) => get('assets/radio.mp3', range)
  const probe = await radio('bytes=0-1')
  assert.equal(probe.status, 206)
  assert.equal(probe.headers.get('Content-Range'), 'bytes 0-1/10')
  assert.equal(await probe.text(), 'ab')
  assert.equal(await (await radio('bytes=6-')).text(), 'ghij')
  assert.equal(await (await radio('bytes=-3')).text(), 'hij')
  assert.equal((await radio('bytes=10-12')).status, 416)
})
test('the worker tells a page its build id for a heat capture', () => {
  const { handlers } = fixture()
  const answers = []
  const port = { postMessage: (m) => answers.push(m) }
  handlers.message({ data: { type: 'build' }, ports: [port] })
  handlers.message({ data: { type: 'other' }, ports: [port] })
  handlers.message({ data: null, ports: [] })
  assert.equal(JSON.stringify(answers), '[{"build":"new"}]')
})

// Relate and the packs (ADR 0062) are saved on their own once the page asks.
const names = (store) => [...store.keys()].map((url) => url.replace(scope, ''))
test('an install neither asks for Relate nor needs it', async () => {
  const { event, asked, data, stores } = fixture(false, { fetch: () => Promise.reject(new Error('blocked')) })
  await event('install')
  await event('activate')
  assert.deepEqual(asked, [])
  assert.equal(data(prefix + 'new').size, files.length)
  assert.ok(!stores.has(extras))
})
test('asked by the page, the worker saves Relate, then serves it with no network', async () => {
  let online = true
  const w = fixture(false, {
    fetch: async (url) => {
      if (!online) throw new TypeError('offline')
      return new Response('body of ' + url.replace(scope, ''))
    },
  })
  await w.event('install')
  await Promise.all([w.relate(), w.relate()])
  assert.deepEqual(w.asked, relateFiles, 'two pages that ask at once share one download')
  assert.ok(
    w.priorities.every((p) => p === 'low'),
    'that gives way to a scene',
  )
  assert.deepEqual(names(w.data(extras)), relateFiles)
  online = false
  await w.relate()
  assert.deepEqual(w.asked, relateFiles, 'what is saved is not asked for again')
  const page = { mode: 'cors', method: 'GET', headers: new Headers() }
  for (const file of relateFiles) {
    const response = await w.event('fetch', { ...page, url: scope + file })
    assert.equal(await response.text(), 'body of ' + file)
  }
})
test('a Relate file that is not saved comes from the network', async () => {
  const w = fixture()
  const request = { url: scope + relateFiles[0], mode: 'cors', method: 'GET', headers: new Headers() }
  assert.equal(await (await w.event('fetch', request)).text(), 'new')
})
test('a Relate file that fails holds up neither the others nor the game, and is tried again later', async () => {
  const [first, second] = relateFiles
  for (const bad of [
    async () => new Response('gone', { status: 404 }),
    async () => Promise.reject(new TypeError()),
  ]) {
    let broken = true
    const w = fixture(false, {
      fetch: (url) => (broken && url.endsWith(first) ? bad() : Promise.resolve(new Response('new'))),
    })
    await w.event('install')
    await w.relate()
    assert.deepEqual(names(w.data(extras)), [second])
    assert.equal(w.data(prefix + 'new').size, files.length)
    broken = false
    await w.relate()
    assert.deepEqual(w.asked, [first, second, first])
    assert.deepEqual(names(w.data(extras)).sort(), relateFiles.toSorted())
  }
})
test('a new release keeps the Relate files it shares with the last and drops the rest', async () => {
  const [kept, missing] = relateFiles
  const w = fixture(false, { held: [kept, 'assets/relate/minds-11111111.js'] })
  await w.event('install')
  await w.event('activate')
  assert.ok(!w.stores.has(w.old))
  assert.deepEqual(names(w.data(extras)), [kept])
  await w.relate()
  assert.deepEqual(w.asked, [missing])
})
