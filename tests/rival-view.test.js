import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { natureLoader } from '../src/nature.js'
import { skier } from '../src/rider.js'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'
import { POSED_WITHIN, SHADOW_WITHIN, rivalViews } from '../src/rivals/view.js'
import { armHeat, rivals, startHeat, updateHeat } from '../src/rivals/field.js'
import { rival } from '../src/rivals/policy.js'

// Name tags draw on a canvas; Node has none, so give them a blank one.
globalThis.document ??= {
  createElement: () => ({
    getContext: () => new Proxy({}, { get: () => () => {} }),
  }),
}

async function rig() {
  const bytes = await readFile(new URL('../src/assets/models/skier.glb', import.meta.url))
  const { scene } = await natureLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  return scene
}

const logan = makeCourse(grid, 'logan-pass')
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))

function heat(n, seconds = 20) {
  const h = startHeat(logan, n, { seed: 5 })
  armHeat(h, lines, rival)
  for (let t = 0; t < seconds; t += 1 / 60) updateHeat(h, 1 / 60, new Set(), 0)
  return h
}

// Puts a rider on a straight line down -z by distance, with its lateral offset in x.
const flat = (g, r) => {
  g.position.set(r.x, 0, -r.d)
  g.rotation.set(0, 0, 0)
  return null
}

function camera(at) {
  const c = new PerspectiveCamera(60, 1.5, 0.1, 2000)
  c.position.set(0, 2, -at)
  c.lookAt(0, 2, -at - 10)
  c.updateMatrixWorld()
  return c
}

test('each rival is a clone of the rig with one skeleton, shared geometry and its own jacket', async () => {
  const source = await rig()
  const h = heat(3, 20)
  const rest = []
  source.traverse((m) => m.isBone && rest.push([m, m.quaternion.clone()]))
  const parent = new Group()
  const views = rivalViews(parent, null, source, rivals(h), flat)
  views.update(h.player.race, camera(h.player.race.d), { posed: 7, shadows: true })
  const names = []
  source.traverse((m) => m.isSkinnedMesh && names.push(m.name))
  const geometries = new Set()
  source.traverse((m) => m.isSkinnedMesh && geometries.add(m.geometry))
  const jackets = new Set()
  for (const { view } of views.views) {
    assert.deepEqual(
      view.meshes.map((m) => m.name),
      names,
    )
    assert.ok(view.meshes.every((m) => m.skeleton === view.skeleton))
    assert.ok(view.meshes.every((m) => geometries.has(m.geometry)))
    const shell = view.meshes.filter((m) => m.material.name === 'Shell')
    assert.ok(shell.length > 0)
    for (const m of shell) jackets.add(m.material)
    assert.ok(view.meshes.some((m) => m.material.name === 'Canvas'))
  }
  // One livery per rider, none shared with another rider.
  assert.equal(jackets.size, 3)
  // The source stays in its rest pose for the next rider.
  assert.ok(views.views.some((v) => v.view.root.visible))
  for (const [bone, q] of rest) assert.ok(bone.quaternion.equals(q), bone.name)
})

test('a rival is posed exactly as the player rig would be in the same race state', async () => {
  const source = await rig()
  const h = heat(2, 30)
  const [a] = rivals(h)
  const parent = new Group()
  const views = rivalViews(parent, null, source, [a], flat)
  views.update(h.player.race, camera(a.race.d - 8), { posed: 7, shadows: true })
  const reference = skier(null, await rig())
  flat(reference.root, a.race)
  reference.pose(a.race, a.race.elapsed + 3, null)
  const view = views.views[0].view
  assert.ok(view.root.visible)
  for (const name of ['BootL', 'BootR', 'GripL', 'GripR', 'Head']) {
    view.root.updateMatrixWorld(true)
    reference.root.updateMatrixWorld(true)
    const got = view.root.getObjectByName(name).getWorldPosition(new Vector3())
    const want = reference.root.getObjectByName(name).getWorldPosition(new Vector3())
    assert.ok(got.distanceTo(want) < 1e-6, `${name} ${got.distanceTo(want)}`)
  }
})

test('the nearest riders in sight up to the profile cap are skiers; the rest are markers', async () => {
  const source = await rig()
  const h = heat(7, 0)
  const field = rivals(h)
  // Spread the field ahead of the camera at known distances, one behind it.
  const ahead = [5, 20, 35, 60, 120, 200, -30]
  field.forEach((r, i) => {
    r.race.d = 100 + ahead[i]
    r.race.x = 0
  })
  const parent = new Group()
  const views = rivalViews(parent, null, source, field, flat)
  const viewer = { d: 100, lateral: 30 }
  const shown = (limits) => {
    views.update(viewer, camera(100), limits)
    return views.views.map((v) => v.view.root.visible)
  }
  assert.deepEqual(shown({ posed: 3, shadows: true }), [true, true, true, false, false, false, false])
  assert.deepEqual(shown({ posed: 7, shadows: true }), [true, true, true, true, true, false, false])
  assert.ok(ahead[4] <= POSED_WITHIN && ahead[5] > POSED_WITHIN)
  // Shadows within SHADOW_WITHIN only, and never where the profile turns them off.
  const casts = () => views.views.map((v) => v.view.meshes[0].castShadow)
  shown({ posed: 7, shadows: true })
  assert.deepEqual(
    casts().slice(0, 5),
    ahead.slice(0, 5).map((a) => Math.hypot(a, 2) <= SHADOW_WITHIN),
  )
  shown({ posed: 2, shadows: false })
  assert.ok(
    casts()
      .slice(0, 2)
      .every((c) => !c),
  )
  // Hidden in replay until #56.
  assert.ok(shown({ posed: 7, shadows: true }).some(Boolean))
  views.update(viewer, camera(100), { posed: 7, shadows: true }, false)
  assert.ok(views.views.every((v) => !v.view.root.visible))
})

test('dispose removes every rival and frees only the liveries', async () => {
  const source = await rig()
  const h = heat(3, 0)
  const parent = new Group()
  const views = rivalViews(parent, null, source, rivals(h), flat)
  const freed = new Set()
  const geometries = []
  for (const { view } of views.views)
    for (const m of view.meshes) {
      m.material.addEventListener('dispose', () => freed.add(m.material))
      m.geometry.addEventListener('dispose', () => geometries.push(m.geometry))
    }
  views.dispose()
  assert.equal(parent.children.length, 0)
  assert.equal(freed.size, 3)
  assert.ok([...freed].every((m) => m.name === 'Shell'))
  assert.equal(geometries.length, 0)
})

test('rivals share the textile textures and patch the shared materials only once', async () => {
  const source = await rig()
  const textures = () => {
    const maps = []
    source.traverse((m) => m.isSkinnedMesh && maps.push(m.material.bumpMap))
    return maps
  }
  const listeners = () => {
    let n = 0
    source.traverse((m) => m.isSkinnedMesh && (n += m.material._listeners?.dispose?.length ?? 0))
    return n
  }
  const first = rivalViews(new Group(), null, source, rivals(heat(3, 0)), flat)
  const maps = textures()
  const patched = listeners()
  for (const { view } of first.views) {
    for (const m of view.meshes)
      if (m.material.name === 'Shell' || m.material.name === 'Canvas')
        assert.ok(maps.includes(m.material.bumpMap))
  }
  // A second field from the same source makes no new textures and no new patches.
  rivalViews(new Group(), null, source, rivals(heat(3, 0)), flat)
  assert.deepEqual(textures(), maps)
  assert.equal(listeners(), patched)
})

test('a rider near the cap or the 150 m limit does not flicker between skier and marker', async () => {
  const source = await rig()
  const h = heat(2, 0)
  const [a, b] = rivals(h)
  const views = rivalViews(new Group(), null, source, [a, b], flat)
  const viewer = { d: 0, lateral: 30 }
  a.race.x = b.race.x = 0
  // Two riders a metre apart around 50 m, with room for one skier: the first drawn keeps it.
  a.race.d = 50
  b.race.d = 51
  const shown = () => {
    views.update(viewer, camera(0), { posed: 1, shadows: true })
    return views.views.map((v) => v.view.root.visible)
  }
  assert.deepEqual(shown(), [true, false])
  a.race.d = 52
  assert.deepEqual(shown(), [true, false])
  a.race.d = 51 + 13
  assert.deepEqual(shown(), [false, true])
  // Around POSED_WITHIN a skier stays a skier for a few metres past it.
  b.race.d = 500
  a.race.d = POSED_WITHIN - 2
  assert.deepEqual(shown(), [true, false])
  a.race.d = POSED_WITHIN + 5
  assert.deepEqual(shown(), [true, false])
  a.race.d = POSED_WITHIN + 20
  assert.deepEqual(shown(), [false, false])
})
