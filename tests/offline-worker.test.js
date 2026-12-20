import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const worker = readFileSync(new URL('../src/offline-worker.js', import.meta.url), 'utf8')
const scope = 'https://example.test/games/rush/'
const prefix = 'glacier-rush:' + scope + ':'
const files = ['index.html', 'assets/radio.mp3', 'LICENSE']

function fixture(fail = false) {
  const handlers = {}
  const data = new Map()
  const old = prefix + 'previous'
  const unrelated = 'glacier-rush:https://example.test/other/:x'
  const stores = new Set([old, unrelated])
  const caches = {
    async keys() {
      return [...stores]
    },
    async delete(key) {
      stores.delete(key)
    },
    async open(key) {
      stores.add(key)
      return {
        async addAll(requests) {
          if (fail) throw new Error('network offline')
          for (const { url } of requests) data.set(url, 'abcdefghij')
        },
        async match(url) {
          if (data.has(url)) return new Response(data.get(url))
        },
      }
    },
  }
  runInNewContext(worker, {
    self: {
      registration: { scope },
      addEventListener: (kind, fn) => {
        handlers[kind] = fn
      },
    },
    BUILD_ID: 'new',
    FILES: files,
    caches,
    Request,
    Response,
    URL,
  })
  const event = (type, request) => {
    let result
    const accept = (p) => {
      result = p
    }
    handlers[type]({ request, waitUntil: accept, respondWith: accept })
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
  return { get, event, handlers, data, stores, old, unrelated }
}
test('install preserves existing release, activation only retires older caches within this scope', async () => {
  const { data, stores, old, unrelated, event, get } = fixture()
  await event('install')
  assert.deepEqual(
    [...data.keys()],
    files.map((f) => scope + f),
  )
  assert.ok(stores.has(old))
  await event('activate')
  assert.deepEqual(stores, new Set([unrelated, prefix + 'new']))
  assert.equal((await get('?run=rising-wolf')).status, 200)
  assert.equal((await get('index.html?run=13')).status, 200)
  assert.equal(get('missing.bin'), undefined)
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
