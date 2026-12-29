import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const production = 'freestyle-biathlon.vercel.app'
const file = '/assets/relate/relate_bg-Ab12_-9z.wasm'

// Reads the one rule as Vercel documents it: the path and every item of `has` must match.
const [rule] = config.routes
const denied = (path, referer, host = production) =>
  new RegExp('^' + rule.src + '$').test(path) &&
  rule.has.every(({ type, key, value }) => {
    if (type === 'host') return host === value.eq
    assert.equal(type + ':' + key, 'header:referer')
    return referer !== undefined && new RegExp(value.re, 'i').test(referer)
  })

test('Vercel keeps hashed assets for a year and no route rewrites a missing one', () => {
  assert.deepEqual(config.headers, [
    {
      source: '/assets/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    },
  ])
  assert.equal(config.rewrites, undefined)
  assert.equal(config.routes.length, 1)
  assert.deepEqual(Object.keys(rule).sort(), ['has', 'mitigate', 'src'])
  assert.deepEqual(rule.mitigate, { action: 'deny' })
  assert.deepEqual(
    rule.has.map(({ type }) => type),
    ['host', 'header'],
  )
})

test('the hotlink rule lets the game fetch its own files', () => {
  const own = [
    undefined,
    '',
    `https://${production}`,
    `https://${production}/`,
    `https://${production}/?run=13`,
    `https://${production}/sw.js`,
    `https://${production}/assets/relate/race-worker-Ab12_-9z.js`,
    `HTTPS://${production.toUpperCase()}/`,
    'https://freestyle-biathlon-git-main-someone.vercel.app/',
    'http://localhost:4173/',
    'http://127.0.0.1:5173/?run=1',
  ]
  for (const referer of own) assert.equal(denied(file, referer), false, String(referer))
})

test('the hotlink rule denies large files to pages on other sites', () => {
  const foreign = [
    'https://example.com/',
    'http://example.com',
    'https://other.vercel.app/',
    `https://${production}.example.com/`,
    `https://example.com/?from=https://${production}/`,
    'https://localhost.example.com/',
  ]
  for (const referer of foreign) assert.equal(denied(file, referer), true, referer)
  for (const type of ['wasm', 'bin', 'glb', 'gz', 'mp3', 'webp'])
    assert.equal(denied(`/assets/a-Ab12_-9z.${type}`, foreign[0]), true, type)
})

test('the hotlink rule leaves the page, the code and every other domain alone', () => {
  const foreign = 'https://example.com/'
  for (const path of ['/', '/index.html', '/sw.js', '/glacier-512.png', '/assets/index-Ab12_-9z.js'])
    assert.equal(denied(path, foreign), false, path)
  // A fork, a preview or a domain of the owner's own must not lose its files.
  assert.equal(denied(file, 'https://game.example/', 'game.example'), false)
})
