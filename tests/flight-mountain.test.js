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

test('a shader that has lost a line is left alone, and says so once (#361)', (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const [, [lost]] = PATCHES
  const material = terrainMaterial({})
  const changed = (material.fragmentShader = material.fragmentShader.replace(lost, ''))
  for (let i = 0; i < 2; i++) {
    paint(material)
    assert.equal(material.fragmentShader, changed)
  }
  assert.equal(warn.mock.callCount(), 1)
  assert.ok(warn.mock.calls[0].arguments[0].includes(lost))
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

// The forest cells the scenery asks for round a point at the widest view, and how many of them
// were planted for it. A tree is planted by one look at its cell's own height.
function forester() {
  let planted = 0
  const height = (x, z) => {
    if (x % 10 === 5 && z % 10 === 5) planted++
    return ground.height(x, z)
  }
  const tree = grow({ ...ground, height })
  return (x, z) => {
    planted = 0
    const seen = new Map()
    const cx = Math.floor(x / 10) * 10 + 5,
      cz = Math.floor(z / 10) * 10 + 5
    for (let a = cx - 360; a <= cx + 360; a += 10)
      for (let b = cz - 360; b <= cz + 360; b += 10)
        if (Math.hypot(a - cx, b - cz) <= 360) seen.set(a + ',' + b, tree(a, b))
    return { seen, planted }
  }
}

test('a flight plants only the trees that come into view, never the forest again (#361)', () => {
  const { x, z } = siteById('drop-bowman-lake')
  const look = forester()
  const all = look(x, z)
  assert.equal(all.planted, all.seen.size)
  // 4 km in 10 m steps, then back over it.
  const forest = new Map()
  for (let i = 1; i <= 800; i++) {
    const { seen, planted } = look(x + 10 * (i <= 400 ? i : 800 - i), z)
    // The new edge of the view is 73 cells.
    assert.ok(planted <= 73, i + ': ' + planted)
    for (const [key, tree] of seen) {
      if (forest.has(key)) assert.deepEqual(tree, forest.get(key))
      forest.set(key, tree)
    }
  }
  // Round and round over the same trees, where the oldest are always in view.
  const circle = forester()
  let last = circle(x + 300, z).seen
  for (let i = 1; i <= 600; i++) {
    const t = i / 30
    const { seen, planted } = circle(x + 300 * Math.cos(t), z + 300 * Math.sin(t))
    const fresh = [...seen.keys()].filter((key) => !last.has(key)).length
    assert.ok(planted <= fresh, i + ': ' + planted)
    last = seen
  }
})

test('the same forest stands whichever way it is reached (#361)', () => {
  const { x, z } = siteById('drop-bowman-lake')
  const ends = [
    [-2000, 0],
    [2000, 0],
    [0, -2000],
    [1400, 1400],
  ].map(([dx, dz]) => {
    const look = forester()
    for (let i = 0; i < 50; i++) look(x + dx * (1 - i / 50), z + dz * (1 - i / 50))
    return look(x, z).seen
  })
  for (const seen of ends.slice(1)) assert.deepEqual(seen, ends[0])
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
