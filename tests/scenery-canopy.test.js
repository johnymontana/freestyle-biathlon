import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Scene, Vector3 } from 'three'
import { lines, makeCourse } from '../src/geo.js'
import { cover, unpack } from '../src/terrain.js'
import { regions } from '../src/surface-regions.js'
import { cellIndex, decodeLayer, local } from '../src/scenery-data.js'
import { canopyMask, distantStands, forestGap, forestTypes, population } from '../src/botany.js'
import { forest } from '../src/forest.js'
import { plantLibrary } from '../src/flora.js'
import { library } from './nature.js'

const inflate = (path) => gunzipSync(readFileSync(new URL('../src/assets/' + path, import.meta.url))).buffer
const grid = unpack(inflate('geo/glacier.bin'))
const layers = Object.fromEntries(
  Object.keys(regions).map((region) => [
    region,
    decodeLayer(inflate('scenery/' + region + '-canopy.bin'), region, 'canopy'),
  ]),
)

test('8 m lidar cells distinguish measured crown tops and clearings from coarse forest', () => {
  for (const [tile, e, n, height, density] of [
    [layers.bowman, 267024.259, 5417736.262, 40.25, 0.95],
    [layers.mcdonald, 289293.644, 5387963.272, 25.25, 0.93],
    [layers.mcdonald, 289322.882, 5388115.884, 0, 0],
    [layers.mcdonald, 289338.885, 5388116.176, 0, 0],
  ]) {
    const [x, z] = local(e, n)
    const i = cellIndex(tile, x, z)
    assert.equal(tile.valid[i], 2)
    assert.equal(tile.bands.heightQ[i] / 4, height)
    assert.equal(canopyMask(tile, x, z, 1), density)
  }
  assert.equal(cover(grid, ...local(289322.882, 5388115.884)), 1)
})

test('regional stands use bounded channels and keep narrower NAIP edges, lakes and gaps distinct', () => {
  for (const [region, tile] of Object.entries(layers)) {
    const { heightQ, occupancy, community, openings } = tile.bands
    assert.deepEqual([tile.w, tile.h, tile.step], [1280, 1280, 8])
    assert.ok(tile.valid.includes(1) && tile.valid.includes(3))
    assert.equal(tile.valid.includes(2), region === 'bowman' || region === 'mcdonald')
    assert.ok(
      tile.valid.every(
        (v, i) =>
          v <= 3 &&
          occupancy[i] <= 100 &&
          heightQ[i] <= 240 &&
          !!occupancy[i] === !!heightQ[i] &&
          community[i] <= forestTypes.length &&
          openings[i] < 16 &&
          (v === 1 || v === 2 || occupancy[i] === 0),
      ),
    )
  }
  const { many, divide, mcdonald } = layers
  // Low-confidence 30 m estimate, with openings in both northern quadrants.
  const i = cellIndex(many, 81780, 34984)
  assert.equal(many.valid[i], 1)
  assert.equal(many.bands.heightQ[i] / 4, 10)
  assert.equal(canopyMask(many, 81778, 34982, 1), 0)
  assert.equal(canopyMask(many, 81778, 34986, 1), 0.12)
  assert.equal(canopyMask(mcdonald, 64312, 53988, 1), 0)
  assert.equal(canopyMask(divide, 75404, 47504, 0.7), 0.7)
  assert.equal(canopyMask(null, 0, 0, 1), 1)
})

test('course and distant trees share clearings without moving seeds, lanes, obstacles or wells', () => {
  for (const { id, region } of lines) {
    const c = makeCourse(grid, id)
    const tile = layers[region]
    const hazards = c.snow?.trees ?? []
    const obstacles = () =>
      hazards.map((t) => [t.x, t.d, t.wx, t.wz, t.h, t.radius, c.snow.sample(t.d, t.x).well])
    const before = obstacles()
    const original = new Map(population(c).map((p) => [p.wx, p]))
    const plants = population(c, tile)
    assert.ok(plants.some((p) => !p.low && p.d > 12 && p.d < c.length - 35))
    for (const p of plants) {
      const old = original.get(p.wx)
      assert.equal(p.wz, old.wz)
      assert.equal(p.variant, old.variant)
      assert.ok(cover(grid, p.wx, p.wz) < 2 && tile.valid[cellIndex(tile, p.wx, p.wz)] !== 3)
      if (p.low) continue
      assert.ok(canopyMask(tile, p.wx, p.wz, 1) > 0)
      assert.ok(p.h > 0 && p.h <= 60 && forestTypes.includes(p.type))
      assert.ok(Math.abs(p.x) >= 13 && forestGap(c, p.x, p.d) >= 9.3)
      assert.ok(hazards.every((t) => Math.hypot(p.wx - t.wx, p.wz - t.wz) > t.radius))
    }
    for (const { trees } of distantStands(c, tile))
      for (const tree of trees) {
        assert.equal(cover(grid, tree.x, tree.z), 1)
        assert.ok(canopyMask(tile, tree.x, tree.z, 1) > 0)
        assert.ok(tree.h > 0 && tree.h <= 60 && forestTypes.includes(tree.type))
      }
    assert.deepEqual(obstacles(), before)
  }
})

test('empty samples leave both seed streams untouched', () => {
  const course = makeCourse(grid, 'bowman-lake')
  const empty = { ...layers.bowman, valid: new Uint8Array(layers.bowman.valid.length) }
  assert.deepEqual(population(course, empty), population(course))
  assert.deepEqual(distantStands(course, empty), distantStands(course))
})

test('only distant stands tilt with the mountain, corridor roots stay on prepared ground', async () => {
  const course = makeCourse(grid, 'rising-wolf')
  const canopy = layers[course.region]
  const scene = new Scene()
  const plants = population(course, canopy)
  const stands = distantStands(course, canopy).flatMap((s) => s.trees)
  const hazards = []
  const ground = (p) => {
    if (p.hazard) hazards.push([p.wx, p.wz])
    return new Vector3(p.wx, p.hazard ? course.at(p.d).y : 1700, p.wz)
  }
  let samples = 0
  function distantGround(x, z) {
    const tree = stands[samples++]
    assert.equal(x, tree.x)
    assert.equal(z, tree.z)
    // Only the first candidate is on a face too steep for trees.
    const normal = tree === stands[0] ? new Vector3(0.8, 0.6, 0) : new Vector3(0.6, 0.8, 0)
    return { y: 1500, normal }
  }
  const textures = { needles: null, stands: null, plantGeometry: plantLibrary(await library('forest')) }
  const trees = forest(scene, course, textures, { footprint() {} }, ground, [], { canopy, distantGround })
  assert.equal(samples, stands.length)
  const groves = scene.children.filter((mesh) => mesh.userData.stand)
  assert.equal(
    groves.reduce((n, m) => n + m.count, 0),
    stands.length - 1,
  )
  const first = groves[0].instanceMatrix.array
  assert.equal(first[12], Math.fround(stands[1].x))
  assert.equal(first[14], Math.fround(stands[1].z))
  assert.equal(first[13], Math.fround(1500 - 0.013 * stands[1].h))
  assert.ok(first[4] > 0)
  assert.deepEqual(
    hazards,
    course.snow.trees.map((t) => [t.wx, t.wz]),
  )
  assert.ok(trees.guide.length > 0)
  function view(target, detail, distance = 52) {
    const eye = new Vector3(target.wx, 1700, target.wz + distance)
    trees.update(eye, target.d, 1, 1, 0, { dx: 0, dz: -1 }, null, detail)
    for (const mesh of scene.children) {
      if (mesh.userData.stand) continue
      for (let i = 0; i < mesh.count; i++) {
        const matrix = mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 16)
        if (matrix[12] !== Math.fround(target.wx) || matrix[14] !== Math.fround(target.wz)) continue
        return {
          card: mesh.geometry.type === 'PlaneGeometry',
          tile: Math.floor(mesh.instanceColor.getZ(i)),
          axis: [...matrix.slice(4, 7)],
          base: matrix[13],
        }
      }
    }
    assert.fail('missing tree at detail ' + detail)
  }
  const hazard = course.snow.trees[0]
  assert.equal(view(hazard, 1, 0).base, Math.fround(course.at(hazard.d).y - 0.013 * hazard.h))
  const low = plants.find((p) => p.low && p.d > 20)
  assert.equal(view(low, 1, 0).base, Math.fround(1700 - 0.035 * low.h))
  const target = plants.find((p) => !p.low && p.h > 10 && p.d > 20)
  const branches = view(target, 1),
    card = view(target, 0.4)
  assert.equal(branches.card, false)
  assert.equal(card.card, true)
  assert.equal(card.tile, forestTypes.indexOf(target.type))
  assert.equal(branches.base, Math.fround(1700 - 0.013 * target.h))
  assert.equal(card.base, branches.base)
  assert.deepEqual(branches.axis, [0, Math.fround(target.h), 0])
  assert.deepEqual(card.axis, branches.axis)
  assert.deepEqual(view(target, 1), branches)
})
