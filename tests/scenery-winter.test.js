import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { cellIndex, decodeLayer, local } from '../src/scenery-data.js'
import { encodeLayer, gridWindow, manifest, polygonClasses, rasterWindow } from '../scripts/scenery-data.mjs'
import {
  snowObservation,
  snowSummary,
  stoneClass,
  textureMask,
  winterLayers,
} from '../scripts/scenery-winter.mjs'

const packed = (region, layer) =>
  readFileSync(new URL('../src/assets/scenery/' + region + '-' + layer + '.bin', import.meta.url))
const read = (region, layer) =>
  decodeLayer(Uint8Array.from(gunzipSync(packed(region, layer))).buffer, region, layer)
const total = (values) => values.reduce((n, v) => n + v, 0)

test('bedrock preserves shared edges, holes and missing classes', () => {
  const grid = { x: 0, z: 0, w: 4, h: 3, step: 160 }
  function ring(l, t, r, b) {
    return [
      [l, t],
      [r, t],
      [r, b],
      [l, b],
      [l, t],
    ].map(([x, z]) => [224000 + 160 * x, 5444000 - 160 * z])
  }
  const polygon = (unit, rings) => ({
    geometry: { type: 'MultiPolygon', coordinates: [rings] },
    properties: { Unit_Symbol: unit },
  })
  const left = polygon('Ygl', [ring(0, 0, 2.5, 3), ring(1, 1, 2, 2)])
  const right = polygon('Ye', [ring(2.5, 0, 4, 3)])
  for (const polygons of [
    [left, right],
    [right, left],
  ])
    assert.deepEqual([...polygonClasses(polygons, grid, stoneClass)], [1, 1, 2, 2, 1, 0, 2, 2, 1, 1, 2, 2])
  for (const symbol of ['Qc', 'Qg', 'Qls', 'Qal', 'water', 'unknown'])
    assert.equal(stoneClass({ Unit_Symbol: symbol }), 0)
})

test('aerial contrast suppresses exposure steps and isolated shadow while retaining NIR response', () => {
  const grid = { w: 5, h: 5 }
  const mask = (grey, ir = grey) => textureMask(grid, [grey, grey, grey, ir], new Uint8Array(25))
  const seam = Uint8Array.from({ length: 25 }, (_, i) => (i % 5 < 2 ? 80 : 120))
  assert.equal(total(mask(seam).bands.roughness), 0)
  seam[12] = 90
  const mid = mask(
    seam,
    seam.map((v) => v + 30),
  )
  assert.ok(mid.bands.roughness[12] > 0)
  assert.ok(mid.bands.vegetation[12] > 0)
  assert.deepEqual(mask(seam), mask(seam.map((v) => v * 2)))
  for (const bad of [0, 21, 255]) {
    seam[12] = bad
    assert.equal(mask(seam).valid[12], 0)
  }
})

test('C1 snow classification requires aligned, positive and agreeing NDSI and SCL', () => {
  assert.equal(snowObservation(11, 5715, 1755), 1)
  assert.equal(snowObservation(5, 5715, 1755), -1)
  assert.equal(snowObservation(11, 3000, 2100), -1)
  for (const scl of [4, 5]) assert.equal(snowObservation(scl, 3000, 2100), 0)
  for (const scl of [0, 1, 2, 3, 6, 7, 8, 9, 10]) assert.equal(snowObservation(scl, 5715, 1755), -1)
  for (const dn of [0, 999, 1000, NaN]) {
    assert.equal(snowObservation(11, 5715, dn), -1)
    assert.equal(snowObservation(4, dn, 1755), -1)
  }
})

test('valid dates determine the denominator, canopy reduces confidence and historical ice stays separate', () => {
  const observations = [
    { year: 2024, values: [1, 1, 1, 1, 1, 1, 1, 1] },
    { year: 2024, values: [0, 0, 0, 0, 0, 0, 0, 0] },
    { year: 2025, values: [1, 1, 1, 1, 1, 1, -1, 1] },
    { year: 2025, values: [0, 0, 0, 0, 0, 0, -1, -1] },
  ]
  const evc = [31, 150, 170, 11, 31, 12, 31, 31],
    water = [0, 0, 0, 0, 1, 0, 0, 0],
    glacier = [0, 0, 0, 0, 0, 3, 0, 0]
  const { valid, bands } = snowSummary(observations, evc, water, glacier)
  assert.deepEqual([...valid], [1, 1, 0, 0, 0, 1, 1, 1])
  assert.deepEqual([...bands.count], [4, 4, 0, 0, 0, 0, 2, 3])
  assert.deepEqual([...bands.retention], [128, 128, 0, 0, 0, 0, 128, 170])
  assert.deepEqual([...bands.confidence], [255, 128, 0, 0, 0, 0, 0, 191])
  assert.equal(total(snowSummary([], evc, water, new Uint8Array(8)).valid), 0)
})

// Measured controls. UTM easting and northing, [count,retention,confidence]
// at that cell, cells with nonzero confidence, historical glacier footprint,
// footprint with two late-summer detections, known broad bedrock cells.
const controls = {
  divide: [298300, 5396380, [4, 255, 255], 226596, 610, 274, 2512],
  many: [304000, 5408700, [4, 0, 255], 228268, 0, 0, 2992],
  two: [322500, 5373400, [2, 0, 128], 202187, 0, 0, 3150],
  bowman: [266300, 5417900, [3, 0, 86], 214817, 190, 80, 1319],
  mcdonald: [289800, 5388900, [4, 0, 145], 195561, 0, 0, 1366],
  iceberg: [298600, 5411100, [3, 170, 191], 228503, 1825, 1287, 2896],
}
for (const region of Object.keys(manifest.regions)) {
  test(region + ' matches the pinned snow, stone and aerial footprints', () => {
    const [e, n, probe, supported, history, both, known] = controls[region]
    const winter = read(region, 'winter')
    assert.deepEqual(winter.bounds, manifest.regions[region].bounds)
    assert.equal(winter.step, 20)
    const { count, retention, confidence, glacier } = winter.bands
    const k = cellIndex(winter, ...local(e, n))
    assert.deepEqual([count[k], retention[k], confidence[k]], probe)
    assert.equal(confidence.filter(Boolean).length, supported)
    assert.equal(glacier.filter(Boolean).length, history)
    assert.equal(glacier.filter((v) => v === 3).length, both)
    assert.ok(
      count.every(
        (v, i) => v <= 4 && (!glacier[i] || v === 0) && (!confidence[i] || (winter.valid[i] && v >= 2)),
      ),
    )
    const stone = read(region, 'stone')
    assert.deepEqual(stone.bounds, winter.bounds)
    assert.equal(stone.step, 160)
    assert.equal(total(stone.valid), known)
    assert.ok(stone.bands.family.every((v, i) => v <= 4 && !!v === !!stone.valid[i]))
    for (const key of ['east', 'south']) assert.equal(new Set(stone.bands[key]).size, 1)
    const kinds = region === 'divide' ? ['regional', 'fine', 'reynolds'] : ['regional', 'fine']
    for (const kind of kinds) {
      const coarse = kind === 'regional'
      const texture = read(region, coarse ? 'texture' : 'texture-' + kind)
      const input = manifest.sources['naip-2025-' + region + '-' + kind + '.tif']
      assert.equal(input.step, coarse ? 4 : 0.3)
      assert.deepEqual(texture.bounds, input.bounds)
      assert.equal(texture.step, coarse ? 10 : 2)
      assert.ok(total(texture.valid) > 0.8 * texture.valid.length)
      for (const key of ['roughness', 'vegetation']) assert.ok(new Set(texture.bands[key]).size >= 10)
    }
  })
}

test('Two Medicine excludes the May 25 partial scene and retains the supported June 9 pixels', () => {
  const may = 'S2C_T12UUU_20250525T184347_L2A',
    june = 'S2B_T12UUU_20250609T184724_L2A'
  const { scenes } = manifest.regions.two
  assert.ok(!scenes.includes(may) && scenes.includes(june))
  const { bands } = read('two', 'winter')
  assert.equal(bands.count.filter((v) => v === 4).length, 70917)
  if (process.env.SCENERY_CACHE) {
    const study = gridWindow('two', 20, [321500, 5372400, 323500, 5374400])
    const scl = (id, grid) => rasterWindow(id + '-SCL.tif', grid).values
    assert.equal(scl(may, study).filter((v) => !v).length, 5735)
    assert.equal(scl(june, study).filter((v) => !v).length, 0)
    const full = scl(june, gridWindow('two', 20))
    assert.equal(full.filter((v) => !v).length, 68390)
    assert.ok(full.every((v, i) => v || bands.count[i] < 4))
  }
})

// CI needs no GIS installation. With a verified cache, rebuild in memory and
// compare the actual integer planes, independent of gzip library versions.
if (process.env.SCENERY_CACHE)
  test('verified source windows reproduce every winter layer', () => {
    for (const region of Object.keys(manifest.regions))
      for (const { grid, layer, bands, valid } of winterLayers(region)) {
        const rebuilt = encodeLayer(grid, layer, bands, valid)
        assert.ok(gunzipSync(rebuilt).equals(gunzipSync(packed(region, layer))), region + ' ' + layer)
      }
  })
