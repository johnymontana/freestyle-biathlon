import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { natureLoader } from '../src/nature.js'
import { levels, skier } from '../src/rider.js'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'
import { POSED_WITHIN, SHADOW_WITHIN, rivalViews } from '../src/rivals/view.js'
import { rivals, startHeat } from '../src/rivals/field.js'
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
  const h = startHeat(logan, n, { seed: 5, policy: rival, lines })
  for (let t = 0; t < seconds; t += 1 / 60) h.update(1 / 60, new Set(), 0)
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
  views.update(h.player.race, camera(h.player.race.d), { posed: 7, shadows: true }, views.live)
  // A rival at full detail keeps the full skier's meshes, with its parts folded in (#165), and
  // drops the lower levels (#171).
  const names = []
  source.traverse(
    (m) => m.isSkinnedMesh && !levels.includes(m.name) && !m.name.includes('-') && names.push(m.name),
  )
  const geometries = new Set()
  source.traverse((m) => m.isSkinnedMesh && geometries.add(m.geometry))
  const jackets = new Set()
  const positions = new Map()
  for (const { view } of views.views) {
    assert.deepEqual(
      view.meshes.map((m) => m.name),
      names,
    )
    assert.ok(view.meshes.every((m) => m.skeleton === view.skeleton))
    // A mesh without parts keeps the model's geometry; one with parts shares its vertices
    // with every rider and indexes the parts its rider wears.
    for (const m of view.meshes) {
      if (!positions.has(m.name)) positions.set(m.name, m.geometry.attributes.position)
      assert.equal(m.geometry.attributes.position, positions.get(m.name), m.name)
    }
    assert.ok(view.meshes.some((m) => geometries.has(m.geometry)))
    const shell = view.meshes.filter((m) => m.material.name === 'Shell')
    assert.ok(shell.length > 0)
    for (const m of shell) jackets.add(m.material)
    assert.ok(view.meshes.some((m) => m.material.name === 'Canvas'))
  }
  // Each rival wears its persona's palette (#164).
  for (const { rider, view } of views.views)
    for (const m of view.meshes) {
      const livery = m.material.userData.livery
      if (!livery) continue
      assert.equal(livery.painted.value, 1, m.name)
      assert.equal('#' + livery.palette.value[0].getHexString(), rider.persona.palette.jacket)
    }
  // Each rider owns its materials, none shared with another rider (#164).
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
  views.update(h.player.race, camera(a.race.d - 8), { posed: 7, shadows: true }, views.live)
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
    views.update(viewer, camera(100), limits, views.live)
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
  // In replay a tape without rivals hides them all.
  assert.ok(shown({ posed: 7, shadows: true }).some(Boolean))
  views.update(viewer, camera(100), { posed: 7, shadows: true }, [])
  assert.ok(views.views.every((v) => !v.view.root.visible))
})

test("dispose removes every rival and frees only the rivals' own materials", async () => {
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
  const sourceMaterials = new Set()
  source.traverse((m) => m.isMesh && sourceMaterials.add(m.material))
  const owned = new Set(views.views.flatMap(({ view }) => view.materials))
  views.dispose()
  assert.equal(parent.children.length, 0)
  assert.deepEqual(freed, owned)
  assert.ok(views.views.every(({ view }) => view.meshes.every((m) => freed.has(m.material))))
  assert.ok([...freed].every((m) => !sourceMaterials.has(m)))
  assert.equal(geometries.length, 0)
})

test('rivals share the textile tiles and leave the source materials unpatched', async () => {
  const source = await rig()
  const field = () => rivalViews(new Group(), null, source, rivals(heat(3, 0)), flat)
  const tiles = (views) => {
    const maps = new Set()
    for (const { view } of views.views)
      for (const m of view.meshes) if (m.material.bumpMap) maps.add(m.material.bumpMap)
    return maps
  }
  const first = tiles(field())
  // One tile for the jacket fabric, one for the trouser canvas, for every rider of every field.
  assert.equal(first.size, 2)
  assert.deepEqual(tiles(field()), first)
  source.traverse((m) => m.isMesh && assert.equal(m.material.userData.livery, undefined, m.name))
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
    views.update(viewer, camera(0), { posed: 1, shadows: true }, views.live)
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

test('the named pass rival keeps a posed slot and a tag at contact, only in the highlight', async () => {
  const field = rivals(heat(3, 0))
  const views = rivalViews(new Group(), null, await rig(), field, flat)
  const viewer = { d: 100, x: 0, line: null }
  const states = field.map(({ race }, i) => ({ ...race, x: 0, line: null, d: [85, 90, 101][i] }))
  const visible = (pair) => {
    views.update(viewer, camera(80), { posed: 2, shadows: false }, states, false, { pair })
    return views.views.map((v) => v.view.root.visible)
  }
  assert.deepEqual(visible(), [true, true, false])
  assert.deepEqual(visible(field[2].id), [true, false, true])
  assert.equal(views.markers.views[2].g.visible, true)
  assert.equal(views.markers.views[2].mesh.visible, false)
  assert.deepEqual(visible(), [true, true, false])
  states[2].far = true
  assert.deepEqual(visible(field[2].id), [true, true, false])
  views.dispose()
})

test('in replay rivals come from the tape: a far one is a marker, a missing one hidden, and a seek starts afresh', async () => {
  const source = await rig()
  const h = heat(3, 0)
  const field = rivals(h)
  const views = rivalViews(new Group(), null, source, field, flat)
  const states = field.map((r, i) => ({
    ...r.race,
    lateral: r.race.x,
    d: 100 + 10 * (i + 1),
    x: 0,
    phase: 'ski',
  }))
  states[1] = { ...states[1], far: true }
  states[2] = null
  // A replayed viewer has no lateral getter; one rival sits right on it.
  const viewer = { d: 100, x: 0, line: null }
  views.update(viewer, camera(100), { posed: 7, shadows: true }, states)
  const [skier, far, missing] = views.views.map((v) => v.view.root.visible)
  const marked = views.markers.views.map((m) => m.g.visible)
  assert.deepEqual([skier, far, missing], [true, false, false])
  assert.deepEqual(marked, [true, true, false])
  assert.equal(views.markers.views[1].mesh.visible, true, 'a far rival is a capsule')
  views.update(viewer, camera(100), { posed: 7, shadows: true }, [
    { ...states[0], d: 101, x: 0.5, line: null },
  ])
  assert.equal(views.markers.views[0].g.visible, false, 'a rival on the replayed viewer is hidden')
  // Just past the posing range: a skier from the previous frame holds on, unless the frame is a seek.
  const edge = [{ ...states[0], d: 100 + POSED_WITHIN + 5 }]
  views.update(viewer, camera(100), { posed: 7, shadows: true }, [
    { ...states[0], d: 100 + POSED_WITHIN - 5 },
  ])
  views.update(viewer, camera(100), { posed: 7, shadows: true }, edge)
  assert.equal(views.views[0].view.root.visible, true)
  views.update(viewer, camera(100), { posed: 7, shadows: true }, edge, true)
  assert.equal(views.views[0].view.root.visible, false)
})
