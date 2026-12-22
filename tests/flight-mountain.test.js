import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import * as T from 'three'
import { loadGround } from '../scripts/flight/pilot.mjs'
import { stripShaderComments } from '../scripts/shader-comments.mjs'
import { createAir } from '../src/flight-air.js'
import { flightGround } from '../src/flight-ground.js'
import { flightLandscape } from '../src/flight-landscape.js'
import { PATCHES, grow, paint, windRidges } from '../src/flight-mountain.js'
import { siteById } from '../src/flight-sites.js'
import { plantLibrary } from '../src/flora.js'
import { profiles } from '../src/graphics.js'
import { terrainMaterial } from '../src/mountains.js'
import { grid } from './grid.js'
import { library } from './nature.js'

// The mountain from the air under flight rules 2 (#361).
const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')
const ground = loadGround(2)
const plant = grow(ground)
// Every forest cell within `r` metres of a point, with its tree or null.
function cells({ x, z }, r = 300) {
  const found = []
  const cx = Math.floor(x / 10) * 10 + 5,
    cz = Math.floor(z / 10) * 10 + 5
  for (let a = cx - r; a <= cx + r; a += 10)
    for (let b = cz - r; b <= cz + r; b += 10)
      if (ground.land(a, b) === 1 && !ground.clear(a, b)) found.push({ a, b, tree: plant(a, b) })
  return found
}
const groves = ['west-glacier', 'drop-bowman-lake', 'drop-numa-woods', 'pickup-lake-mcdonald'].map(siteById)

test('each shader change finds its line once, also with the comments the build drops (#361)', () => {
  const path = (name) => root + '/src/' + name
  const built = ['winter-shader.js', 'atmosphere.js'].map((name) => {
    const code = readFileSync(path(name), 'utf8')
    return stripShaderComments(code, path(name), root) ?? code
  })
  const material = terrainMaterial({})
  const before = material.fragmentShader
  for (const [text] of PATCHES) {
    assert.equal(before.split(text).length, 2, text)
    assert.equal(built.join('\n').split(text).length, 2, text)
  }
  const { ridges, reach } = paint(material)
  assert.equal(material.uniforms.ridges, ridges)
  assert.equal(material.uniforms.reach, reach)
  for (const [, now] of PATCHES) assert.ok(material.fragmentShader.includes(now))
  // No more than two texture samples over the race's shader, and that one is untouched.
  const samples = (s) => (s.match(/texture2D\(|valueNoise\(|fbm\(/g) ?? []).length
  assert.ok(samples(material.fragmentShader) - samples(before) <= 2)
  assert.equal(terrainMaterial({}).fragmentShader, before)
  material.dispose()
})

test('trees leave the grid only inside a forest and stay under the obstacle envelope (#361)', () => {
  let strayed = 0
  for (const site of groves) {
    const found = cells(site)
    assert.ok(found.length > 100, site.id)
    for (const { a, b, tree } of found) {
      if (!tree) continue
      const { x, z, ceiling } = tree
      const off = Math.max(Math.abs(x - a), Math.abs(z - b))
      assert.ok(off <= 3.7)
      const edge = [-10, 0, 10].some((i) =>
        [-10, 0, 10].some((j) => ground.land(a + i, b + j) !== 1 || ground.clear(a + i, b + j)),
      )
      if (edge) assert.ok(off <= 0.8, 'an edge tree keeps its place')
      if (off > 1.5) strayed++
      const y = ground.height(x, z)
      const top = y + Math.min(tree.tall, ceiling - y - 5)
      for (let i = 0; i < 8; i++) {
        const t = (Math.PI * i) / 4
        const under = ground.obstacle(x + 3.7 * Math.sin(t), z + 3.7 * Math.cos(t))
        assert.ok(top < under, site.id)
      }
      assert.ok(tree.tall >= 8.3 && tree.tall <= 22.1)
      assert.ok(Math.abs(tree.tone - 0.98) <= 0.08 + 1e-9)
    }
  }
  assert.ok(strayed > 500)
})

test('the forest is the same every flight, of two kinds, and thins toward the treeline (#361)', () => {
  const again = grow(ground)
  const [low] = groves
  const near = cells(low)
  for (const { a, b, tree } of near) assert.deepEqual(again(a, b), tree)
  const kinds = new Set(near.map(({ tree }) => tree?.type))
  assert.ok(kinds.has('lodgepole') && kinds.has('spruce'))
  const kept = (list) => list.filter(({ tree }) => tree).length / list.length
  // The same forest, raised to its treeline.
  const raised = { ...ground, height: (x, z) => ground.height(x, z) + 1120 }
  const high = grow(raised)
  const up = near.map(({ a, b }) => ({ tree: high(a, b) }))
  assert.ok(kept(near) > 0.9 && kept(up) < 0.5 && kept(up) > 0.2)
  const tall = (list) => {
    const trees = list.flatMap(({ tree }) => tree ?? [])
    return trees.reduce((sum, { tall }) => sum + tall, 0) / trees.length
  }
  assert.ok(tall(up) < 0.8 * tall(near))
})

test('the wind ridges lie along the site wind and turn only once they have faded (#361)', () => {
  const air = createAir(ground)
  const ridges = { value: new T.Vector4() }
  const lie = windRidges(ridges, ground, air)
  const site = siteById('drop-garden-wall')
  lie(site)
  const { x, y, z, w } = ridges.value
  assert.deepEqual([x, y, w], [site.x, site.z, 1])
  assert.equal(z, air.surface(site, 0).from)
  let last = ridges.value.clone()
  const to = siteById('drop-mount-brown')
  for (let i = 0; i <= 4000; i++) {
    const k = i / 4000
    lie({ x: site.x + k * (to.x - site.x), z: site.z + k * (to.z - site.z) })
    const { value } = ridges
    if (value.x !== last.x || value.z !== last.z) assert.ok(last.w < 0.05)
    last = value.clone()
  }
  assert.equal(last.x, to.x)
})

test('one more batch carries the second kind, and rules 1 plants as it did (#361)', async () => {
  const plantGeometry = plantLibrary(await library('forest'))
  const plants = (g) => {
    const scene = new T.Scene()
    const land = flightLandscape(scene, g, {
      plantGeometry,
      needles: new T.Texture(),
      stands: new T.Texture(),
      loadRegion: () => Promise.reject(new Error('base cover only')),
    })
    const { x, z } = siteById('drop-bowman-lake')
    land.update({ x, z, y: g.height(x, z) + 60 }, profiles[2], 'bowman-lake')
    const meshes = scene.children[0].children.filter((mesh) => mesh.isInstancedMesh)
    return { land, meshes, scene }
  }
  const now = plants(ground)
  const old = plants(flightGround(grid))
  assert.equal(now.meshes.length, old.meshes.length + 1)
  const spruce = now.meshes.find((mesh) => mesh.geometry === plantGeometry('spruce', 0, false))
  const pine = now.meshes.find((mesh) => mesh.geometry === plantGeometry('lodgepole', 0, false))
  assert.ok(spruce.count > 0 && pine.count > 0)
  for (const mesh of now.meshes) assert.ok(mesh.count <= mesh.instanceMatrix.count)
  const rows = old.meshes.find((mesh) => mesh.geometry === plantGeometry('lodgepole', 0, false))
  const matrix = new T.Matrix4()
  for (let i = 0; i < rows.count; i++) {
    rows.getMatrixAt(i, matrix)
    for (const v of [matrix.elements[12], matrix.elements[14]]) assert.ok(Math.abs((v % 10) - 5) <= 0.81)
  }
  now.land.dispose()
  old.land.dispose()
  assert.equal(now.scene.children.length, 0)
})
