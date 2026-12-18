// Vercel caches everything under /assets for a year. Mutable files belong outside it.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { regions } from '../src/surface-regions.js'

const assets = readdirSync('dist/assets')
for (const name of assets) {
  assert.match(name, /-[\w-]{8}\.[a-z0-9]+$/i, 'Expected a content hash in dist/assets/' + name)
}

const html = readFileSync('dist/index.html', 'utf8')
assert.ok(html.includes('type="module"'), 'Missing game entry module')
for (const [, name] of html.matchAll(/(?:href|src)="\.\/assets\/([^"]+)"/g)) {
  assert.ok(assets.includes(name), 'Missing entry asset: ' + name)
}

// Vite can expand a texture glob successfully even if a region is missing.
// Verify the files required by every course, including the original gzip bytes.
const required = [
  'geo/glacier.bin',
  'geo/trails.json',
  'models/skier.glb',
  'models/forest.glb',
  'models/wildlife.glb',
]
for (const region of Object.keys(regions)) {
  required.push('surfaces/' + region + '.webp', 'surfaces/' + region + '-light.webp')
}
for (const file of required) {
  const source = readFileSync('src/assets/' + file)
  const base = file.split('/').pop()
  const found = assets.some(
    (name) => name.replace(/-[\w-]{8}\./, '.') === base && readFileSync('dist/assets/' + name).equals(source),
  )
  assert.ok(found, 'Missing or changed game data: ' + file)
}
console.log(
  'Verified ' + assets.length + ' versioned assets and ' + Object.keys(regions).length + ' terrain regions.',
)

// A release cache must include deferred regions and radio tracks as well as the entry shell.
const read = (file) => readFileSync('dist/' + file, 'utf8')
const manifest = JSON.parse(read('manifest.webmanifest'))
assert.equal(manifest.start_url, './')
assert.equal(manifest.scope, './')
assert.match(html, /rel="manifest" href="\.\/manifest.webmanifest"/)
const files = JSON.parse(
  read('sw.js')
    .split('\n', 1)[0]
    .match(/FILES=(\[.+\]);/)[1],
)
assert.deepEqual(
  files,
  [
    ...assets.map((name) => 'assets/' + name),
    'index.html',
    'manifest.webmanifest',
    'glacier-180.png',
    'credits.txt',
    'LICENSE',
    ...manifest.icons.map((icon) => icon.src.replace(/^\.\//, '')),
  ].sort(),
)
assert.equal(read('LICENSE'), readFileSync('LICENSE', 'utf8'))
assert.equal(read('credits.txt'), readFileSync('public/credits.txt', 'utf8'))
