import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { regions } from '../src/surface-regions.js'
import {
  bounds,
  cellIndex,
  centre,
  decodeLayer,
  local,
  readLayer,
  sceneryBase,
  sceneryStore,
  utm,
} from '../src/scenery-data.js'
import { gridWindow, encodeLayer, manifest } from '../scripts/scenery-data.mjs'

test('every source is pinned and the active terrain matches the scenery base', () => {
  const base = readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url))
  assert.equal(createHash('sha256').update(base).digest('hex'), sceneryBase)
  for (const record of Object.values(manifest.sources)) {
    assert.ok(manifest.families[record.family].units)
    assert.match(record.sha256, /^[a-f0-9]{64}$/)
    assert.ok(record.bytes > 0)
    if (record.sampling) assert.equal(record.bounds.length, 4)
    if (['scl', 'landfire'].includes(record.family) && record.step) assert.equal(record.sampling, 'near')
  }
  assert.deepEqual(Object.keys(manifest.regions).sort(), Object.keys(regions).sort())
  for (const [region, [x, z]] of Object.entries(regions)) {
    const tile = gridWindow(region, 20)
    assert.deepEqual(bounds(tile), manifest.regions[region].bounds)
    assert.deepEqual(centre(tile, 0, 0), [x - 5110, z - 5110])
    assert.deepEqual(centre(tile, 511, 511), [x + 5110, z + 5110])
    assert.deepEqual(utm(x, z), [224000 + x, 5444000 - z])
    assert.deepEqual(local(...utm(x, z)), [x, z])
  }
})

test('adjacent cutouts snap to common cell centres through their halos', () => {
  const a = gridWindow('divide', 0.5, [300300.1, 5396890, 300420, 5397130], 2)
  const b = gridWindow('divide', 0.5, [300420, 5396890.2, 300539.99, 5397130], 2)
  assert.equal(a.w, 244)
  assert.deepEqual(bounds(a), [300299, 5396889, 300421, 5397131])
  for (let col = 0; col < 4; col++) assert.deepEqual(centre(a, a.w - 4 + col, 5), centre(b, col, 5))
  assert.deepEqual(utm(...centre(a, 2, 2)), [300300.25, 5397129.75])
})

const bands = { cover: Uint8Array.of(0, 5, 2), height: Int16Array.of(-10, 401, 28) }
const valid = Uint8Array.of(1, 0, 1)
const grid = (region) => ({ ...gridWindow(region, 2), w: 3, h: 1 })
const fixture = (region) => encodeLayer(grid(region), 'trees', bands, valid)
const inflate = (data) => Uint8Array.from(gunzipSync(data)).buffer

test('SCN1 channels are aligned, byte-repeatable, and distinguish measured zero from missing', async () => {
  const packed = fixture('divide')
  assert.deepEqual(packed, fixture('divide'))
  const tile = await readLayer(new Response(packed), 'divide', 'trees')
  assert.deepEqual(tile.bands, bands)
  assert.deepEqual(tile.valid, valid)
  assert.equal(cellIndex(tile, ...centre(tile, 0, 0)), 0)
  assert.equal(cellIndex(tile, ...centre(tile, 1, 0)), -1)
  assert.equal(cellIndex(tile, ...centre(tile, 2, 0)), 2)
  assert.equal(cellIndex(tile, tile.x + 2 * tile.step, tile.z), 2)
  assert.equal(cellIndex(tile, tile.x + 3 * tile.step, tile.z), -1)
  assert.equal(cellIndex(tile, tile.x, tile.z - 0.01), -1)
  assert.equal(cellIndex(null, 0, 0), -1)
})

test('reject inconsistent files, wrong identities and out-of-region footprints', () => {
  const raw = inflate(fixture('divide'))
  const decode = (buffer) => decodeLayer(buffer, 'divide', 'trees')
  assert.throws(() => decodeLayer(raw, 'two', 'trees'), /region/)
  assert.throws(() => decodeLayer(raw, 'divide', 'lakes'), /layer/)
  assert.throws(() => decode(raw.slice(0, -1)), /length/)
  const stale = Buffer.from(raw.slice(0))
  stale[stale.indexOf(sceneryBase)] ^= 1
  assert.throws(() => decode(stale.buffer), /base/)
  new Uint8Array(raw)[3] = 50
  assert.throws(() => decode(raw), /version/)
  assert.throws(() => encodeLayer({ ...grid('two'), x: 1 }, 'trees', bands, valid), /footprint/)
  assert.throws(() => encodeLayer(grid('two'), 'trees', bands, valid.slice(1)), /length/)
})

test('load only active URLs, fall back per layer and release on replacement', async () => {
  const visited = []
  const files = {}
  for (const name of ['divide-trees', 'two-trees', 'divide-invalid', 'divide-missing']) {
    files['./assets/scenery/' + name + '.bin'] = async () => {
      visited.push(name)
      return name
    }
  }
  const store = sceneryStore(files, async (name) => {
    if (name.endsWith('missing')) return new Response('', { status: 404 })
    if (name.endsWith('invalid')) return new Response('truncated')
    return new Response(fixture(name.split('-')[0]))
  })
  const first = await store.load('divide')
  assert.deepEqual(Object.keys(first), ['trees'])
  assert.deepEqual(visited, ['divide-trees', 'divide-invalid', 'divide-missing'])
  const second = await store.load('two')
  assert.equal(visited.at(-1), 'two-trees')
  assert.equal(second.trees.region, 'two')
  assert.equal(first.trees.bands, null)
  assert.equal(cellIndex(first.trees, first.trees.x, first.trees.z), -1)
  store.dispose()
  assert.equal(second.trees.valid, null)
})

test('a late load cannot restore a replaced region', async () => {
  const store = sceneryStore(
    { './assets/scenery/divide-trees.bin': async () => '' },
    async () => new Response(fixture('divide')),
  )
  const stale = store.load('divide')
  assert.deepEqual(await store.load('many'), {})
  assert.deepEqual(await stale, {})
})
