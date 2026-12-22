import test from 'node:test'
import assert from 'node:assert/strict'
import { polygonClasses } from '../scripts/scenery-data.mjs'
import { lakeField, lakeLevels } from '../scripts/scenery-lakes.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { cellIndex, centre, decodeLayer, utm } from '../src/scenery-data.js'
import { lakeSample, lakeSurface } from '../src/scenery-lakes.js'
import { cover, elevation, unpack } from '../src/terrain.js'
import { inflate } from './scenery-assets.js'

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

test('shared horizontal and vertical centre ties belong to the polygon south and east', () => {
  const tile = { x: 140, z: 20, step: 10, w: 3, h: 3 }
  const heights = [1501, 1502, 1600, 1503, 1504, 1600, 1600, 1600, 1600]
  const base = [{ ...tile, heights, land: new Uint8Array(9).fill(3) }]
  // Each square contains exactly one DEM centre, at its northwest corner.
  const squares = [
    rect(145, 25, 155, 35),
    rect(155, 25, 165, 35),
    rect(145, 35, 155, 45),
    rect(155, 35, 165, 45),
  ].map((ring, i) => ({
    geometry: { type: 'Polygon', coordinates: [ring] },
    properties: { TYPE: 'per', OBJECTID: i + 1 },
  }))
  for (const features of [squares, squares.toReversed()]) {
    const classes = polygonClasses(features, tile, (p) => p.OBJECTID)
    const { bands } = lakeField(tile, lakeLevels(features, base))
    assert.deepEqual([...classes], [1, 2, 0, 3, 4, 0, 0, 0, 0])
    assert.deepEqual([...bands.level], [1501, 1502, 0, 1503, 1504, 0, 0, 0, 0])
    assert.deepEqual([...bands.shore], [1, 1, -1, 1, 1, -1, -1, -1, -1])
  }
})

test('ring holes and independent island features both leave dry land', () => {
  const water = feature([rect(10, 10, 280, 190), rect(50, 20, 190, 165)])
  const island = feature([rect(220, 40, 250, 140)], 'island')
  // The winter packer classifies islands last. The lake packer handles either order.
  const classes = polygonClasses([water, island], grid, (p) => Number(p.TYPE === 'per'))
  for (const features of [
    [water, island],
    [island, water],
  ]) {
    const layers = { lakes: lakeField(grid, lakeLevels(features, terrain)) }
    assert.ok(classes.every((v, i) => v === Number(layers.lakes.bands.level[i] > 0)))
    const sample = (x) => lakeSample(layers, x, 92.5)
    assert.deepEqual(sample(72.5), { shore: -22.5, level: null })
    assert.deepEqual(sample(122.5), { shore: -63.5, level: null })
    assert.deepEqual(sample(232.5), { shore: -12.5, level: null })
    assert.deepEqual(sample(192.5), { shore: 2.5, level: 1500 })
    assert.deepEqual(sample(7.5), { shore: -2.5, level: null })
    assert.deepEqual(lakeSurface(layers, 232.5, 92.5, 1513, 3), { height: 1513, kind: 0, shore: -12.5 })
  }
})

test('clipping multipart water preserves both shores and one interior level across tiles', () => {
  const lake = feature([[rect(0, 0, 120, 180)], [rect(170, 0, 300, 180)]], 'per', 'MultiPolygon')
  const levels = lakeLevels([lake], terrain)
  const full = { lakes: lakeField(grid, levels) }
  const crop = { ...grid, x: 50, z: 30, w: 35, h: 24 }
  const cut = { lakes: lakeField(crop, levels) }
  const classes = polygonClasses([lake], grid, () => 1)
  const clipped = polygonClasses([lake], crop, () => 1)
  for (let j = 0; j < crop.h; j++)
    for (let i = 0; i < crop.w; i++) {
      const [x, z] = centre(crop, i, j)
      const wet = x < 120 || x >= 170
      const sample = lakeSample(cut, x, z)
      assert.equal(clipped[j * crop.w + i], Number(wet))
      assert.equal(classes[cellIndex(full.lakes, x, z)], Number(wet))
      assert.deepEqual(sample, lakeSample(full, x, z))
      assert.equal(sample.level, wet ? 1500 : null)
      assert.equal(sample.shore > 0, wet)
    }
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

const base = unpack(inflate('geo/glacier'))

// Independent interior and adjacent bank/water cells, in local metres.
for (const [region, name, level, x, z, dry, wet] of [
  ['divide', 'Hidden', 1951, 73902.5, 49042.5, 73787.5, 73792.5],
  ['many', 'Swiftcurrent', 1488, 80532.5, 36002.5, 80407.5, 80412.5],
  ['two', 'Two Medicine', 1575, 99657.5, 71677.5, 99557.5, 99562.5],
  ['bowman', 'Bowman', 1229, 44582.5, 26347.5, 43697.5, 43702.5],
  ['mcdonald', 'McDonald', 961, 60242.5, 58582.5, 62212.5, 62207.5],
  ['iceberg', 'Iceberg', 1855, 74352.5, 33602.5, 73912.5, 73917.5],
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
