// The prototype marks on struck trees (#430, work 7), without a browser: which strikes give which
// trees, and that the picture depends on the set of trees shown and on nothing else.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three'
import { makeCourse } from '../src/geo.js'
import { unpack } from '../src/terrain.js'
import { forest } from '../src/forest.js'
import { plantLibrary } from '../src/flora.js'
import { strikeMarks, struckTrees } from '../src/relate/strike-marks.js'
import { library } from './nature.js'

const grid = unpack(
  gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url))).buffer,
)
const course = makeCourse(grid, 'rising-wolf')
const trees = course.snow.trees
const piste = trees.filter((t) => t.line === null)
const strike = (t, along = 0.4) => ({ kind: 'tree', d: t.d + along, ax: t.x, line: -1 })
const fakeWorld = () => ({ race: { course }, camera: new PerspectiveCamera(), raceObjects: new Group() })
const picture = (world) =>
  world.raceObjects.children.map((m) => ({
    count: m.count,
    places: [...m.instanceMatrix.array.slice(0, 16 * m.count)],
  }))

test('a strike gives its tree, once, and one in a fork or away from every tree gives none', () => {
  for (const t of piste) assert.deepEqual(struckTrees([strike(t), strike(t, -0.8)], trees).trees, [t])
  const some = [piste[9], piste[2], piste[5]]
  assert.deepEqual(
    struckTrees(
      some.map((t) => strike(t)),
      trees,
    ).trees,
    [piste[2], piste[5], piste[9]],
  )
  const fork = trees.find((t) => t.line)
  assert.ok(fork)
  assert.deepEqual(struckTrees([{ ...strike(fork), line: 1 }], trees), { trees: [], lost: [] })
  const away = strike(piste[0], 5)
  assert.deepEqual(struckTrees([away], trees), { trees: [], lost: [away] })
  assert.deepEqual(struckTrees([{ ...strike(piste[0]), kind: 'pass' }], trees), { trees: [], lost: [] })
})

test('show draws exactly the set it is given, whatever was shown before and in any order', async () => {
  for (const look of ['natural', 'patrol', 'both']) {
    const world = fakeWorld()
    const marks = await strikeMarks({ world, run: { heat: { events: [] } }, look })
    const a = [piste[3], piste[8]]
    marks.show(a)
    const first = picture(world)
    assert.equal(world.raceObjects.children.length, look === 'both' ? 2 : 1)
    assert.ok(first.every((m) => m.count > 0 && m.places.every(Number.isFinite)))
    marks.show([piste[1], piste[8], piste[12]])
    assert.notDeepEqual(picture(world), first)
    marks.show(a)
    assert.deepEqual(picture(world), first)
    marks.show(a.toReversed())
    assert.deepEqual(picture(world), first)
    marks.show([])
    assert.ok(picture(world).every((m) => m.count === 0))
    assert.ok(world.raceObjects.children.every((m) => !m.visible))
    marks.dispose()
    assert.equal(world.raceObjects.children.length, 0)
  }
})

test("follow shows the heat's strikes so far, and hold stops it", async () => {
  const run = { heat: { events: [] } }
  const marks = await strikeMarks({ world: fakeWorld(), run, look: 'patrol' })
  marks.follow()
  assert.deepEqual(marks.shown, [])
  run.heat.events.push(strike(piste[4]))
  marks.follow()
  assert.deepEqual(marks.shown, [piste[4]])
  marks.hold()
  run.heat.events.push(strike(piste[6]))
  marks.follow()
  assert.deepEqual(marks.shown, [piste[4]])
  marks.hold(false)
  marks.follow()
  assert.deepEqual(marks.shown, [piste[4], piste[6]])
})

test('shade darkens the drawn trees it is given and puts every other back', async () => {
  const build = async () => {
    const scene = new Scene()
    const textures = { needles: null, stands: null, plantGeometry: plantLibrary(await library('forest')) }
    const ground = (p) => new Vector3(p.wx, 1700, p.wz)
    return { scene, woods: forest(scene, course, textures, { footprint() {} }, ground) }
  }
  assert.equal((await build()).woods.shade, undefined)
  globalThis.__RELATE__ = true
  try {
    const { scene, woods } = await build()
    const tree = piste[3]
    // The tints of every tree a rider can hit, as the frame would draw them from beside this one.
    const tints = () => {
      woods.update(new Vector3(tree.wx, 1700, tree.wz + 10), tree.d - 10, 1, 1, 0, null, null, 1)
      const seen = new Map()
      for (const mesh of scene.children)
        for (let i = 0; i < mesh.count; i++) {
          const m = mesh.instanceMatrix.array.subarray(16 * i, 16 * i + 16)
          const t = trees.find((t) => Math.fround(t.wx) === m[12] && Math.fround(t.wz) === m[14])
          if (t) seen.set(t, mesh.instanceColor.getX(i))
        }
      return seen
    }
    const before = tints()
    assert.ok(before.size > 2)
    woods.shade([tree], 0.5)
    const after = tints()
    for (const [t, tint] of before)
      assert.equal(after.get(t), Math.fround(t.tint * (t === tree ? 0.5 : 1)), tint)
    woods.shade([tree], 0.5)
    assert.deepEqual(tints(), after)
    woods.shade([], 1)
    assert.deepEqual(tints(), before)
  } finally {
    delete globalThis.__RELATE__
  }
})
