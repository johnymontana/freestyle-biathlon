import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { lakeField, lakeLevels } from '../scripts/scenery-lakes.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { decodeLayer, utm } from '../src/scenery-data.js'
import { lakeSample, lakeSurface } from '../src/scenery-lakes.js'
import { cover, elevation, unpack } from '../src/terrain.js'

const grid = { x: 0, z: 0, step: 5, w: 60, h: 40 }
const rect = (a, b, c, d) => [utm(a, b), utm(c, b), utm(c, d), utm(a, d), utm(a, b)]
const feature = (coordinates, TYPE = 'per', type = 'Polygon') => ({
  geometry: { type, coordinates },
  properties: { TYPE },
})
// The two halves disagree. Only the western one has WorldCover water.
const terrain = [
  {
    ...grid,
    step: 10,
    w: 30,
    h: 20,
    heights: Int16Array.from({ length: 600 }, (_, k) => (k % 30 < 15 ? 1500 : 1510)),
    land: Uint8Array.from({ length: 600 }, (_, k) => (k % 30 < 15 ? 3 : 0)),
  },
]

test('ring holes and independent island features both leave dry land', () => {
  const water = feature([rect(10, 10, 280, 190), rect(50, 40, 100, 140)])
  const island = feature([rect(140, 40, 170, 140)], 'island')
  for (const features of [
    [water, island],
    [island, water],
  ]) {
    const layers = { lakes: lakeField(grid, lakeLevels(features, terrain)) }
    const sample = (x) => lakeSample(layers, x, 92.5)
    assert.deepEqual(sample(72.5), { shore: -22.5, level: null })
    assert.deepEqual(sample(152.5), { shore: -12.5, level: null })
    assert.deepEqual(sample(102.5), { shore: 2.5, level: 1500 })
    assert.deepEqual(sample(7.5), { shore: -2.5, level: null })
    assert.deepEqual(lakeSurface(layers, 152.5, 92.5, 1513, 3), { height: 1513, kind: 0, shore: -12.5 })
  }
})

test('clipping multipart water preserves both shores and one interior level across tiles', () => {
  const lake = feature([[rect(0, 0, 120, 180)], [rect(170, 0, 300, 180)]], 'per', 'MultiPolygon')
  const levels = lakeLevels([lake], terrain)
  const full = { lakes: lakeField(grid, levels) }
  const cut = { lakes: lakeField({ ...grid, x: 50, w: 35 }, levels) }
  for (let x = 52.5; x < 225; x += 5) assert.deepEqual(lakeSample(cut, x, 92.5), lakeSample(full, x, 92.5))
  for (const x of [52.5, 222.5])
    assert.deepEqual(lakeSurface(cut, x, 92.5, 1510, 1), { height: 1500, kind: 3, shore: 52.5 })
  assert.equal(lakeSample(cut, 142.5, 92.5).shore, -22.5)
})

test('unsupported cells retain the input DEM and classes, including unmapped water', () => {
  // The tiny western polygon misses every 10 m DEM sample.
  const levels = lakeLevels([feature([rect(200, 20, 230, 60)]), feature([rect(11, 31, 14, 34)])], terrain)
  const lakes = lakeField(grid, levels)
  // No WorldCover water under this pond. Use its own DEM median.
  assert.equal(lakeSample({ lakes }, 212.5, 32.5).level, 1510)
  for (const layers of [null, {}, { lakes }, { lakes: { ...lakes, valid: null, bands: null } }]) {
    for (const x of [-10, 12.5, 300]) {
      assert.equal(lakeSample(layers, x, 32.5), null)
      assert.deepEqual(lakeSurface(layers, x, 32.5, 1653, 3), { height: 1653, kind: 3, shore: null })
    }
  }
})

function inflate(path) {
  const raw = gunzipSync(readFileSync(new URL('../src/assets/' + path + '.bin', import.meta.url)))
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)
}
const base = unpack(inflate('geo/glacier'))

// Independent interior and adjacent bank/water cells, in local metres.
for (const [region, name, level, x, z, dry, wet] of [
  ['divide', 'Hidden', 1951, 73902.5, 49042.5, 73787.5, 73792.5],
  ['many', 'Swiftcurrent', 1488, 80532.5, 36002.5, 80407.5, 80412.5],
  ['two', 'Two Medicine', 1575, 99657.5, 71677.5, 99557.5, 99562.5],
  ['bowman', 'Bowman', 1229, 44582.5, 26347.5, 43697.5, 43702.5],
  ['mcdonald', 'McDonald', 961, 60242.5, 58582.5, 62212.5, 62207.5],
]) {
  test(name + ' has level water, a signed bank and protected finishes', () => {
    const lakes = decodeLayer(inflate('scenery/' + region + '-lakes'), region, 'lakes')
    const layers = { lakes }
    assert.equal(lakes.step, 5)
    assert.equal(elevation(base, x, z), level)
    assert.equal(cover(base, x, z), 3)
    assert.deepEqual(lakeSample(layers, x, z), { shore: 63.5, level })
    const bank = lakeSample(layers, dry, z),
      water = lakeSample(layers, wet, z)
    assert.ok(bank.shore < 0 && bank.shore >= -5 && bank.level === null)
    assert.ok(water.shore > 0 && water.shore <= 5 && water.level === level)
    if (region === 'mcdonald') {
      assert.deepEqual(lakeSample(layers, lakes.x, z), { shore: 63.5, level })
      assert.equal(lakeSample(layers, lakes.x - 1, z), null)
    }
    if (region === 'divide') {
      assert.equal(cover(base, 73660, 48490), 3)
      assert.deepEqual(lakeSample(layers, 73660, 48490), { shore: -12.5, level: null })
    }
    for (const line of lines.filter((l) => l.region === region)) {
      const course = makeCourse(base, line.id)
      for (const p of course.pts) assert.ok(!lakeSample(layers, p.x, p.z)?.level, line.id)
      // The prepared banks overlap mapped water at two runouts.
      if (line.id === 'hidden-lake' || line.id === 'bowman-lake') {
        const [d, side] = line.id === 'hidden-lake' ? [8, -10] : [4, 12]
        const p = course.at(course.length + d),
          u = p.x - p.dz * side,
          v = p.z + p.dx * side
        assert.equal(lakeSample(layers, u, v).level, level)
        assert.deepEqual(lakeSurface(layers, u, v, p.y, 0, true), { height: p.y, kind: 0, shore: null })
      }
    }
  })
}
