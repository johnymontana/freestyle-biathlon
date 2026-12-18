import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { lines, makeCourse } from '../src/geo.js'
import { centre, decodeLayer, sceneryBase } from '../src/scenery-data.js'
import { reliefHeight, reliefLight } from '../src/scenery-relief.js'
import { regions } from '../src/surface-regions.js'
import { elevation, unpack } from '../src/terrain.js'
import { quantize, taper } from '../scripts/scenery-relief.mjs'
import diagnostic from './fixtures/scenery-relief.json' with { type: 'json' }

function inflate(path) {
  const data = gunzipSync(readFileSync(new URL('../src/assets/' + path + '.bin', import.meta.url)))
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.length)
}
const base = unpack(inflate('geo/glacier'))
const terrain = (layers, x, z) => reliefHeight(layers, x, z, elevation(base, x, z))
function load(region, layer) {
  return decodeLayer(inflate('scenery/' + region + '-' + layer), region, layer)
}
const broad = Object.fromEntries(
  Object.keys(regions).map((region) => [region, { relief: load(region, 'relief') }]),
)

test('all regional grids cover their own course neighborhoods and fade into GLA1', () => {
  let stations = 0
  for (const [region, layers] of Object.entries(broad)) {
    const tile = layers.relief
    assert.equal(tile.base, sceneryBase)
    assert.equal(tile.step, 4)
    assert.deepEqual(tile.channels, {
      deltaDm: 'i16',
      nx: 'i8',
      nz: 'i8',
      slope: 'u8',
      curvature: 'i8',
      sky: 'u8',
      direct: 'u8',
    })
    for (const line of lines.filter((line) => line.region === region)) {
      for (const { x, z, dx, dz } of makeCourse(base, line.id).pts) {
        stations++
        for (const offset of [-100, 0, 100]) {
          const u = x - dz * offset,
            v = z + dx * offset
          assert.equal(reliefLight(layers, u, v)?.weight, 1, line.id)
          assert.ok(Number.isFinite(terrain(layers, u, v)))
        }
      }
    }
    let edges = 0
    for (let k = 0; k < tile.valid.length; k++) {
      if (tile.valid[k] !== 1) continue
      const [x, z] = centre(tile, k % tile.w, Math.floor(k / tile.w))
      assert.equal(terrain(layers, x, z), elevation(base, x, z))
      assert.equal(reliefLight(layers, x, z), null)
      edges++
    }
    assert.ok(edges > 0)
    assert.equal(terrain(layers, tile.x - 20, tile.z), elevation(base, tile.x - 20, tile.z))
  }
  assert.equal(stations, 14931)
})

test('691 independently regenerated 1 m overlap pairs retain both projects at 2 m stations', () => {
  assert.equal(diagnostic.maxCutDelta, 0.2384)
  for (const [id, length, start, peak] of [
    ['hidden-lake', 314, 950, 1.6479],
    ['garden-wall', 377, 818, 1.5387],
  ]) {
    const course = makeCourse(base, id)
    const pairs = diagnostic[id]
    assert.equal(pairs.length, length)
    let max = 0
    const sample = ([d]) => {
      const { x, z } = course.at(d)
      return terrain(broad.divide, x, z)
    }
    for (const [i, [d, p2, p3, chosen]] of pairs.entries()) {
      assert.equal(d, start + 2 * i)
      max = Math.max(max, Math.abs(p2 - p3))
      if (id === 'hidden-lake' || d < 1396) assert.equal(chosen, p2)
      else if (d > 1396) assert.equal(chosen, p3)
      assert.ok(Math.abs(sample([d]) - chosen) < 3)
    }
    assert.ok(Math.abs(max - peak) < 0.0001)
    assert.deepEqual(pairs.map(sample), pairs.toReversed().map(sample).reverse())
  }
})

test('the Reynolds Creek break survives reconstruction near 1971 m', () => {
  const { x, z } = makeCourse(base, 'reynolds-creek').at(480)
  const layers = { ...broad.divide, 'relief-close': load('divide', 'relief-close') }
  assert.equal(diagnostic.reynolds.ground, 1971.2444)
  assert.equal(diagnostic.reynolds.native, 1971.3927)
  assert.ok(Math.abs(terrain(layers, x, z) - diagnostic.reynolds.ground) < 0.4)
  assert.ok(terrain(layers, x, z) - elevation(base, x, z) > 10)
})

for (const region of ['divide', 'two']) {
  test(region + ' pilot geometry and lighting are independent and meet the broad field', () => {
    const close = load(region, 'relief-close'),
      light = load(region, 'relief-light')
    const layers = { ...broad[region], 'relief-close': close, 'relief-light': light }
    assert.equal(close.step, 2)
    assert.equal(light.step, 1)
    assert.deepEqual(light.bounds, close.bounds)
    assert.deepEqual(close.channels, { deltaDm: 'i16' })
    assert.equal(light.bands.deltaDm, undefined)
    for (const tile of [close, light]) {
      for (let i = 0; i < tile.w; i++) {
        for (const [x, z] of [
          centre(tile, i, 0),
          centre(tile, i, tile.h - 1),
          centre(tile, 0, i),
          centre(tile, tile.w - 1, i),
        ]) {
          if (tile === close) assert.equal(terrain(layers, x, z), terrain(broad[region], x, z))
          else assert.deepEqual(reliefLight(layers, x, z), reliefLight(broad[region], x, z))
        }
      }
    }
    // Positive gradients toward east and south require negative normal
    // components. Compare the measured normals to independent height taps.
    let dot = 0,
      n = 0
    for (let i = 20; i < close.w - 20; i += 3)
      for (let j = 20; j < close.h - 20; j += 3) {
        const [x, z] = centre(close, i, j)
        const { nx, ny, nz, slope, direct, sky } = reliefLight(layers, x, z)
        assert.ok(ny > 0 && Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-6)
        assert.ok(slope >= 0 && slope <= Math.PI / 2 && direct >= 0 && direct <= 1 && sky >= 0 && sky <= 1)
        const dx = (terrain(layers, x + 2, z) - terrain(layers, x - 2, z)) / 4
        const dz = (terrain(layers, x, z + 2) - terrain(layers, x, z - 2)) / 4
        dot += (ny - nx * dx - nz * dz) / Math.hypot(1, dx, dz)
        n++
      }
    assert.ok(dot / n > 0.95)
    assert.ok(light.bands.direct.includes(0) && light.bands.direct.includes(63))
    assert.ok(light.bands.curvature.some((c) => c < 0) && light.bands.curvature.some((c) => c > 0))
  })
}

test('signed decimetres round trip and masked taps never contribute', () => {
  const w = 41,
    h = 41,
    step = 4,
    mid = 20 + 20 * w
  const valid = new Uint8Array(w * h).fill(255)
  const deltaDm = new Int16Array(w * h)
  const tile = { w, h, x: 0, z: 0, step, valid, bands: { deltaDm } }
  const layers = { relief: tile }
  const [x, z] = centre(tile, 20, 20)
  for (const value of [-33.74, -0.13, 0, 0.16, 46.28]) {
    deltaDm.fill(quantize(value))
    assert.ok(Math.abs(reliefHeight(layers, x, z, 1800) - 1800 - value) <= 0.05)
  }
  assert.throws(() => quantize(4000))
  assert.throws(() => quantize(NaN))
  valid[mid] = 0
  taper(tile, valid)
  assert.equal(reliefHeight(layers, x, z, 1800), 1800)
  assert.equal(reliefHeight(layers, x - 0.1, z + 0.1, 1800), 1800)
  assert.equal(reliefHeight(layers, x + 4, z, 1800), 1800)
  assert.equal(valid[mid + 9], 255)
  assert.ok(reliefHeight(layers, x + 12, z, 1800) > 1800 && reliefHeight(layers, x + 12, z, 1800) < 1846)
  assert.equal(reliefHeight(null, x, z, 1800), 1800)
  assert.equal(reliefHeight({}, x, z, 1800), 1800)
  tile.valid = null
  assert.equal(reliefHeight(layers, x, z, 1800), 1800)
})
