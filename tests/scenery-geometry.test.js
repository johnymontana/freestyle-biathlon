import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { Scene, Vector2 } from 'three'
import { mountainHeight, unpackCrests } from '../src/crests.js'
import { lines, makeCourse } from '../src/geo.js'
import { profiles } from '../src/graphics.js'
import { landscape } from '../src/mountains.js'
import { decodeLayer } from '../src/scenery-data.js'
import { courseSurface } from '../src/scenery-geometry.js'
import { lakeSample } from '../src/scenery-lakes.js'
import { reliefLight } from '../src/scenery-relief.js'
import { regions } from '../src/surface-regions.js'
import { cover, elevation, unpack } from '../src/terrain.js'
import { checkEdges } from './scenery-edges.js'

function inflate(path) {
  const data = gunzipSync(readFileSync(new URL('../src/assets/' + path + '.bin', import.meta.url)))
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.length)
}
const grid = unpack(inflate('geo/glacier'))
function load(region) {
  const layers = {}
  const names = ['relief', 'lakes']
  if (region === 'divide' || region === 'two') names.push('relief-light', 'relief-close')
  for (const name of names)
    layers[name] = decodeLayer(inflate('scenery/' + region + '-' + name), region, name)
  return layers
}
function build(course, layers, survey = false, compact = false) {
  const scene = new Scene()
  const profile = profiles[compact ? 1 : 2]
  const origin = new Vector2(...regions[course.region]).subScalar(5120)
  const crests = unpackCrests(inflate('geo/crests/' + course.id), compact)
  landscape(scene, course, { origin, profile, crests, layers }, survey)
  const patches = scene.children.filter((m) => m.userData.dem)
  const shelves = scene.children.find((m) => m.userData.cornices)
  const triangles = patches.reduce((n, p) => n + p.geometry.index.count / 3, 0)
  return { height: mountainHeight(scene), triangles, patches, shelves }
}

// Every open edge on a non-indexed cornice must end beneath an actual top
// triangle. Independent face normals leave duplicated positions along folds.
function checkShelves({ height, shelves }, layers, sample) {
  const { position, normal, ledge } = shelves.geometry.attributes
  const boundary = new Map()
  let snow = 0,
    undercut = 0
  const point = (i) => [position.getX(i), position.getY(i), position.getZ(i)]
  for (let i = 0; i < position.count; i++) {
    const a = point(i),
      b = point(i % 3 === 2 ? i - 2 : i + 1)
    if (!boundary.delete(b + ':' + a)) boundary.set(a + ':' + b, a)
    assert.ok(sample(a[0], a[2]).weight > 0)
    if (ledge.getX(i) === 1 && normal.getY(i) > 0.5) snow++
    if (ledge.getX(i) === -1 && normal.getY(i) < -0.25) undercut++
  }
  assert.ok(boundary.size && snow && undercut)
  for (const [x, y, z] of boundary.values()) assert.ok(y < height(x, z))
  for (const { x, z } of shelves.userData.cornices) {
    assert.equal(cover(grid, x, z), 2)
    const light = reliefLight(layers, x, z)
    assert.ok(light.slope > Math.PI / 4 && light.curvature < 0)
    assert.equal(sample(x, z).weight, 1)
  }
}

for (const { id, region } of lines) {
  test(id + ' retains the entire graded surface, both forks and the runout', (t) => {
    const course = makeCourse(grid, id)
    const layers = load(region)
    const { sample } = courseSurface(course, layers)
    const base = build(course)
    const active = build(course, layers)
    let changed = 0,
      water = 0
    function protectedPoint(p, side) {
      const x = p.x - side * p.dz,
        z = p.z + side * p.dx
      const surface = sample(x, z)
      assert.equal(surface.weight, 0)
      const y = active.height(x, z)
      assert.equal(y, base.height(x, z))
      if (lakeSample(layers, x, z)?.level) water++
      return y
    }
    // Include sharp bends, decks, jump landings and every outer bank row
    // through the last complete strip, even underneath the sunken runout.
    const end = Math.floor((course.length + 240) / 100) * 100 + 20
    for (let d = -80; d <= end; d++) {
      const p = course.at(d)
      for (const side of [-94, -86, -70, -48, -10, 10, 48, 70, 86, 94]) protectedPoint(p, side)
      const y = protectedPoint(p, 0)
      if (d >= 0 && d <= course.length) assert.ok(y < p.y)
      if (d % 10 === 0)
        for (const side of [-142, 142]) {
          const x = p.x - side * p.dz,
            z = p.z + side * p.dx
          if (Math.abs(active.height(x, z) - base.height(x, z)) > 0.1) changed++
        }
    }
    for (const fork of course.glades)
      for (let d = fork.enter; d <= fork.exit; d++) {
        const p = course.at(d)
        for (const sign of [-1, 1])
          for (const margin of [-8, 0, 8]) protectedPoint(p, sign * fork.offset(d) + margin)
      }
    for (const { d, x } of course.snow?.trees ?? []) protectedPoint(course.at(d), x)
    if (['hidden-lake', 'bowman-lake', 'josephine-bowl'].includes(id)) assert.ok(water > 0)
    assert.ok(changed > 0)
    if (active.shelves) checkShelves(active, layers, sample)
    if (id === 'rising-wolf' || id === 'reynolds-creek') {
      assert.ok(active.shelves)
      checkEdges(active.patches)
    }
    const extra = active.triangles - base.triangles
    assert.ok(extra > 0 && extra < 40000)
    t.diagnostic(extra + ' added faces, shelf count ' + (active.shelves?.userData.cornices.length ?? 0))
  })
}

test('scout is uncut, shoreline elevations blend and islands stay dry', () => {
  const course = makeCourse(grid, 'hidden-lake')
  const layers = load(course.region)
  const { sample } = courseSurface(course, layers, true)
  const { height, patches } = build(course, layers, true, true)
  checkEdges(patches)
  const p = course.at(0)
  assert.ok(Math.abs(height(p.x, p.z) - p.alt) < 5)
  assert.ok(Math.abs(height(73902.5, 49042.5) - (1951 - 0.45)) < 0.001)
  assert.equal(sample(73660, 48490).kind, 0)
  const shore = sample(73792.5, 49042.5, 1971)
  assert.ok(shore.height > 1951 && shore.height < 1971)
  assert.equal(sample(73787.5, 49042.5, 1971).height, 1971)
})

test('bad or missing geometry leaves GLA1 intact and continuity survives the mask', () => {
  const course = makeCourse(grid, 'reynolds-creek')
  const { x, z } = course.at(480)
  const base = elevation(grid, x, z)
  for (const layers of [{}, { relief: { valid: null }, lakes: { valid: null } }]) {
    const { sample } = courseSurface(course, layers, true)
    assert.equal(sample(x, z).height, base)
  }
  const { sample } = courseSurface(course, load(course.region))
  const p = course.at(1400)
  const weight = (a) => sample(p.x - p.dz * a, p.z + p.dx * a).weight
  assert.equal(weight(94), 0)
  assert.equal(weight(148), 1)
  for (let i = 95; i <= 148; i++) assert.ok(Math.abs(weight(i) - weight(i - 1)) < 0.07)
})
