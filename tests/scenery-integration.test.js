import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { Scene, Texture, Vector2 } from 'three'
import { skylineP95 } from '../scripts/skyline.mjs'
import { canopyMask } from '../src/botany.js'
import { unpackCrests } from '../src/crests.js'
import { lines, makeCourse } from '../src/geo.js'
import { Graphics, profiles } from '../src/graphics.js'
import { landscape } from '../src/mountains.js'
import { bounds, decodeLayer, loadLayers, releaseLayers } from '../src/scenery-data.js'
import { courseSurface } from '../src/scenery-geometry.js'
import { regions } from '../src/surface-regions.js'
import { Survey } from '../src/survey.js'
import { unpack } from '../src/terrain.js'
import reference from './fixtures/skyline.json' with { type: 'json' }
import { inflate } from './scenery-assets.js'

const grid = unpack(inflate('geo/glacier'))
const directory = new URL('../src/assets/scenery/', import.meta.url)
const files = {}
for (const name of readdirSync(directory)) {
  if (!name.endsWith('.bin') || name.endsWith('-relief-close.bin')) continue
  files['./assets/scenery/' + name] = async () => new URL(name, directory)
}
const request = async (url) => new Response(readFileSync(url))

test('an incompatible layer falls back without losing a valid sibling', async () => {
  const stone = readFileSync(new URL('divide-stone.bin', directory))
  for (const [layer, change] of [
    [
      'canopy',
      ({ channels }) => {
        channels.openingz = channels.openings
        delete channels.openings
      },
    ],
    ['winter', ({ channels }) => (channels.confidence = 'i8')],
    ['texture-fine', (header) => Object.assign(header, { w: 250, h: 360 })],
    ['texture-reynolds', (header) => header.x++],
    ['relief', (header) => (header.step = 2)],
  ]) {
    // Keep the production payload, cell count, byte offsets and UTM bounds consistent.
    const raw = Buffer.from(inflate('scenery/divide-' + layer))
    const length = raw.readUInt32LE(4)
    const header = JSON.parse(raw.subarray(8, 8 + length))
    const cells = header.w * header.h
    change(header)
    header.bounds = bounds(header)
    assert.equal(header.w * header.h, cells)
    const json = JSON.stringify(header)
    assert.equal(Buffer.byteLength(json), length)
    raw.write(json, 8)
    assert.throws(() => decodeLayer(raw.buffer, 'divide', layer), /Incompatible scenery/)

    const pair = {
      ['./assets/scenery/divide-' + layer + '.bin']: async () => gzipSync(raw),
      './assets/scenery/divide-stone.bin': async () => stone,
    }
    const layers = await loadLayers(
      'divide',
      profiles[2],
      undefined,
      pair,
      async (data) => new Response(data),
    )
    assert.deepEqual(Object.keys(layers), ['stone'], layer)
    assert.equal(layers.stone.bands.east[0], -28)
    if (layer === 'canopy') assert.equal(canopyMask(layers.canopy, ...regions.divide, 1), 1)
    releaseLayers(layers)
  }
})

test('profile limits apply before requests, independent of adaptive frame timing', async () => {
  for (const [level, profile] of profiles.entries()) {
    const requested = []
    const layers = await loadLayers('divide', profile, undefined, files, (url) => {
      requested.push(url.pathname.split('/').at(-1))
      return request(url)
    })
    const names = ['canopy', 'stone', 'winter', 'lakes', 'relief']
    if (level > 0) names.push('texture')
    if (level === 2) names.push('relief-light', 'texture-fine', 'texture-reynolds')
    assert.deepEqual(requested.sort(), names.map((key) => 'divide-' + key + '.bin').sort())
    assert.deepEqual(Object.keys(layers).sort(), names.sort())
    releaseLayers(layers)
  }
  const graphics = new Graphics(2, true)
  for (let i = 0; i < 100; i++) graphics.sample(1 / 24)
  assert.equal(graphics.detail.scenery, 0)
  for (let i = 0; i < 800; i++) graphics.sample(1 / 60)
  assert.equal(graphics.detail.scenery, 2)
})

test('the bank joins the natural shader inside the wider displacement guard', () => {
  const course = makeCourse(grid, 'rising-wolf')
  const { sample } = courseSurface(course, {})
  const p = course.at(0)
  for (const side of [-1, 1]) {
    const at = (x) => sample(p.x - p.dz * x * side, p.z + p.dx * x * side)
    assert.equal(at(12).prepared, 1)
    assert.ok(at(60).prepared > 0 && at(60).prepared < 1)
    assert.equal(at(94).prepared, 0)
    assert.equal(at(94).weight, 0)
  }
  const end = course.at(course.length + 90)
  const runout = sample(end.x, end.z)
  assert.equal(runout.prepared, 0)
  assert.equal(runout.weight, 0)
})

const cliff = new Texture()
cliff.addEventListener('dispose', () => assert.fail('shared scan disposed'))

for (const { id, region } of lines) {
  test(id + ' binds its regional maps and releases its scene', async (t) => {
    const course = makeCourse(grid, id)
    const profile = profiles[2]
    const scene = new Scene()
    const layers = await loadLayers(region, profile, undefined, files, request)
    const expected = ['relief', 'stone', 'canopy', 'texture', 'winter', 'lakes', 'texture-fine']
    if (region === 'divide' || region === 'two') expected.push('relief-light')
    if (region === 'divide') expected.push('texture-reynolds')
    for (const key of expected) {
      assert.equal(layers[key]?.region, region)
    }
    const assets = {
      layers,
      profile,
      fine: true,
      cliff,
      crests: unpackCrests(inflate('geo/crests/' + id)),
      origin: new Vector2(...regions[region]).subScalar(5120),
      release: () => releaseLayers(layers),
    }
    const { sky, height } = landscape(scene, course, assets, true)
    const patches = scene.children.filter((m) => m.userData.dem)
    assert.equal(patches[0].material.uniforms, assets.terrain)
    assert.equal(assets.terrain.reliefMap.value.image.width, layers.relief.w)
    assert.equal(assets.terrain.cliffMap.value, cliff)
    assert.equal(assets.terrain.fineDetail.value, true)
    if (reference[id]) {
      const p95 = skylineP95(scene, course, reference[id])
      t.diagnostic('Integrated skyline P95 ' + p95.toFixed(5) + '°')
      // All five original P95 errors exceeded 0.23°.
      assert.ok(p95 < 0.11)
    }
    const released = new Set()
    const owned = [
      ...scene.children.map((m) => m.geometry),
      ...['classes', 'seasons', 'families', 'shores', 'reliefMap', 'closeTexture', 'closeLight'].map(
        (k) => assets.terrain[k].value,
      ),
    ]
    for (const resource of owned) resource.addEventListener('dispose', () => released.add(resource))
    const survey = Object.assign(Object.create(Survey.prototype), {
      scene,
      sky,
      height,
      renderer: { renderLists: { dispose() {} } },
    })
    survey.clear()
    assert.equal(survey.sky, null)
    assert.equal(survey.height, null)
    assert.equal(survey.scene, null)
    assert.equal(released.size, owned.length)
    assert.ok(Object.values(layers).every((tile) => !tile.valid && !tile.bands))
  })
}
