import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { unpack, cover } from '../src/terrain.js'
import { lines, makeCourse } from '../src/geo.js'
import { population, distantStands, forestGap, species, habitat, forestTypes } from '../src/botany.js'
import { plantLibrary } from '../src/flora.js'
import { library } from './nature.js'

const plantGeometry = plantLibrary(await library('forest'))

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
const courses = lines.toSorted((a, b) => a.run - b.run).map(({ id }) => makeCourse(grid, id))
const corridors = courses.map(population)

test('winter planting stays off the race lines, rock, water and ice on every course', () => {
  for (const [id, course] of courses.entries()) {
    const plants = corridors[id]
    assert.ok(plants.length > 0)
    for (const p of plants) {
      assert.ok(p.d >= p.start && p.d < p.start + 100)
      assert.ok(Math.abs(p.x) >= (p.low ? 11 : 13) && Math.abs(p.x) < 94)
      assert.ok(forestGap(course, p.x, p.d) >= (p.low ? 7.6 : 9.3))
      assert.ok(cover(grid, p.wx, p.wz) < 2)
      assert.ok(p.h > 0 && p.h < 36 && p.wind > 0)
      assert.equal(!p.low, forestTypes.includes(p.type))
    }
    for (const { trees } of distantStands(course)) {
      for (const tree of trees) {
        assert.equal(cover(grid, tree.x, tree.z), 1)
        assert.ok(forestTypes.includes(tree.type))
        assert.ok(Number.isFinite(tree.y))
      }
    }
  }
})

test('the DEM selects open alpine scrub and taller valley forests with repeatable stands', () => {
  const [logan, hidden, , , , bowman, mcdonald] = corridors
  assert.deepEqual(population(courses[0]), logan)
  const forms = (plants) => new Set(plants.map((p) => p.type))
  assert.deepEqual(forms(corridors.flat()), new Set(Object.keys(species)))
  for (const key of ['cedar', 'larch', 'maple']) {
    assert.ok(forms(bowman).has(key) && forms(mcdonald).has(key))
    assert.ok(!forms(logan).has(key))
  }
  const upper = hidden.filter((p) => p.d < 300 && !p.low)
  const lower = hidden.filter((p) => p.d > 1300 && !p.low)
  const mean = (plants, key) => plants.reduce((n, p) => n + p[key], 0) / plants.length
  assert.ok(forms(upper).has('krummholz') && forms(logan).has('sedge'))
  assert.ok(mean(upper, 'h') < mean(lower, 'h') / 2)
  assert.ok(mean(upper, 'wind') > mean(lower, 'wind'))
  for (const [id, plants] of corridors.entries()) {
    for (const p of plants)
      if (p.type === 'cedar' || p.type === 'larch') {
        const site = habitat(courses[id], p.wx, p.wz)
        assert.ok(site.west && site.montane > 0)
      }
  }
})

test('plant meshes have stationary roots, flexible tips and intact branch and snow surfaces', () => {
  for (const type of Object.keys(species)) {
    for (const variant of [0, 1])
      for (const detail of [true, false]) {
        const geo = plantGeometry(type, variant, detail)
        assert.equal(geo, plantGeometry(type, variant, detail))
        assert.notEqual(geo, plantGeometry(type, 1 - variant, detail))
        const { position, uv, flex } = geo.attributes
        for (const attr of Object.values(geo.attributes)) {
          assert.equal(attr.count, position.count)
          assert.ok(attr.array.every(Number.isFinite))
        }
        assert.ok(geo.index.array.every((i) => i < position.count))
        let root = false,
          tip = false,
          snow = false,
          needles = false
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) <= 0) {
            root = true
            assert.equal(flex.getX(i), 0)
            assert.equal(flex.getY(i), 0)
          }
          if (flex.getX(i) > 0.3) tip = true
          if (uv.getY(i) < -1.5) snow = true
          if (uv.getY(i) > 0) needles = true
        }
        assert.ok(root && tip, type)
        assert.equal(needles, !['larch', 'maple', 'sedge'].includes(type))
        if (needles || type === 'larch') assert.ok(snow, type)
        if (!detail)
          assert.ok(position.count < plantGeometry(type, variant, true).attributes.position.count, type)
        geo.dispose()
      }
  }
})
