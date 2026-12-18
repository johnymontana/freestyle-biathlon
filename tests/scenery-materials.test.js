import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { canopyMask } from '../src/botany.js'
import { cellIndex, centre, decodeLayer } from '../src/scenery-data.js'
import { sceneryMaps } from '../src/scenery-materials.js'
import { regions } from '../src/surface-regions.js'

const origin = new T.Vector2(...regions.divide).subScalar(5120)
const grid = [{ x: origin.x, z: origin.y, step: 10, w: 2, h: 1, land: [1, 3] }]
const layers = {}
for (const name of [
  'canopy',
  'lakes',
  'stone',
  'winter',
  'texture',
  'texture-fine',
  'texture-reynolds',
  'relief-light',
]) {
  const file = new URL('../src/assets/scenery/divide-' + name + '.bin', import.meta.url)
  layers[name] = decodeLayer(Uint8Array.from(gunzipSync(readFileSync(file))).buffer, 'divide', name)
}
const maps = sceneryMaps(grid, { origin, layers, fine: true })
function rgba(uniform, i) {
  return Array.from(uniform.value.image.data.subarray(i * 4, i * 4 + 4))
}

test('linear mipmaps keep north-first canopy, water, roughness and vegetation in RGBA order', () => {
  for (const { value } of Object.values(maps)) {
    if (!value.isTexture) continue
    assert.equal(value.colorSpace, T.NoColorSpace)
    assert.equal(value.flipY, false)
    assert.equal(value.generateMipmaps, true)
    assert.equal(value.minFilter, T.LinearMipmapLinearFilter)
    assert.equal(value.magFilter, T.LinearFilter)
  }
  const tile = layers.texture
  const i = tile.valid.findIndex((v, i) => {
    if (!v || !tile.bands.roughness[i] || !tile.bands.vegetation[i]) return false
    const crown = canopyMask(layers.canopy, ...centre(tile, i % tile.w, Math.floor(i / tile.w)))
    return crown > 0 && crown < 1 && i % tile.w > 0
  })
  assert.ok(i >= 0)
  const site = centre(tile, i % tile.w, Math.floor(i / tile.w))
  assert.deepEqual(rgba(maps.classes, i), [
    Math.round(255 * canopyMask(layers.canopy, ...site)),
    255,
    tile.bands.roughness[i],
    tile.bands.vegetation[i],
  ])
  for (const [index, name] of ['texture-fine', 'texture-reynolds'].entries()) {
    const detail = layers[name]
    const k = detail.valid.findIndex(Boolean)
    assert.deepEqual(rgba(maps.closeTexture, index * detail.valid.length + k), [
      detail.bands.roughness[k],
      detail.bands.vegetation[k],
      255,
      0,
    ])
    assert.deepEqual(maps.closeFrames.value[index].toArray(), [detail.x, detail.z, 1 / 600, 1 / 600])
  }
})

test('four stone weights leave unknown rock available and share one world bedding plane', () => {
  // Two Medicine contains all four families as well as unmapped cells.
  const file = new URL('../src/assets/scenery/two-stone.bin', import.meta.url)
  const stone = decodeLayer(Uint8Array.from(gunzipSync(readFileSync(file))).buffer, 'two', 'stone')
  const two = sceneryMaps(grid, { origin: new T.Vector2(...regions.two).subScalar(5120), layers: { stone } })
  const seen = new Set()
  stone.bands.family.forEach((unit, i) => {
    const weights = rgba(two.families, i)
    assert.equal(
      weights.reduce((a, b) => a + b),
      unit ? 255 : 0,
    )
    if (unit) assert.equal(weights[unit - 1], 255)
    seen.add(unit)
  })
  assert.equal(seen.size, 5)
  assert.deepEqual(two.bedding.value.toArray(), [-0.169, 0.014])
  assert.deepEqual(maps.bedding.value.toArray(), [-0.028, 0.069])
})

test('persistence is premultiplied by confidence and never leaks into historical glacier ice', () => {
  const { retention, confidence, glacier } = layers.winter.bands
  for (const i of [
    retention.findIndex((v, k) => !v && confidence[k] === 255),
    retention.findIndex((v, k) => v > 0 && confidence[k] > 0 && confidence[k] < 255),
    glacier.indexOf(1),
    glacier.indexOf(3),
  ]) {
    assert.ok(i >= 0)
    assert.deepEqual(rgba(maps.seasons, i).slice(1), [
      Math.round((retention[i] * confidence[i]) / 255),
      confidence[i],
      glacier[i] * 85,
    ])
  }
})

test('sheltered hollows and exposed crests differ at equal slope, with weighted normals at the edge', () => {
  const tile = {
    x: 13,
    z: 27,
    w: 5,
    h: 1,
    step: 4,
    valid: [255, 255, 128, 1, 0],
    bands: {
      nx: [-36, 36, 0, 0, 0],
      nz: [-25, 25, 0, 0, 0],
      slope: [44, 44, 0, 0, 0],
      curvature: [-12, 12, 0, 0, 0],
      sky: [63, 21, 63, 63, 63],
      direct: [63, 0, 63, 63, 63],
    },
  }
  const { reliefFrame, reliefMap } = sceneryMaps(grid, { origin, layers: { relief: tile } })
  assert.deepEqual(reliefFrame.value.toArray(), [13, 27, 1 / 20, 1 / 4])
  const crest = rgba(reliefMap, 0),
    lee = rgba(reliefMap, 1)
  assert.equal(crest[1], lee[1])
  assert.ok(crest[0] < 128 && crest[2] < 128 && lee[0] > 128 && lee[2] > 128)
  const exposed = rgba(reliefMap, 5),
    sheltered = rgba(reliefMap, 6)
  assert.deepEqual(exposed.slice(0, 2), [255, 255])
  assert.deepEqual(sheltered.slice(0, 2), [85, 0])
  assert.ok(exposed[2] < 128 && sheltered[2] > 128)
  assert.deepEqual(rgba(reliefMap, 2), [64, 128, 64, 128])
  assert.deepEqual(rgba(reliefMap, 7), [128, 128, 64, 0])
  for (const i of [3, 4, 8, 9]) assert.deepEqual(rgba(reliefMap, i), [0, 0, 0, 0])
})

test('the Hidden Lake island and opposing shore cells use signed half-metres independent of level', () => {
  const data = maps.shores.value.image.data
  for (const [x, z, shore] of [
    [73660, 48490, -12.5],
    [73787.5, 49042.5, -4],
    [73792.5, 49042.5, 0.5],
    [73902.5, 49042.5, 63.5],
  ]) {
    const i = cellIndex(layers.lakes, x, z)
    assert.equal(data[i * 2 + 1], 255)
    assert.equal((data[i * 2] - 128) * 0.5, shore)
  }
})

test('missing or released maps retain coarse cover and zero detail weights without fine samplers', () => {
  const missing = { valid: null, bands: null }
  const base = sceneryMaps(grid, {
    origin,
    layers: { canopy: missing, relief: missing, lakes: missing, stone: missing },
  })
  assert.deepEqual(rgba(base.classes, 0), [255, 0, 0, 0])
  assert.deepEqual(rgba(base.classes, 1), [0, 255, 0, 0])
  assert.deepEqual(rgba(base.seasons, 0).slice(1), [0, 0, 0])
  for (const key of ['reliefMap', 'families', 'shores']) assert.ok(!base[key].value.image.data.some(Boolean))
  assert.equal(base.closeTexture, undefined)
  assert.equal(base.closeLight, undefined)
})
