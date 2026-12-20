import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { natureLoader } from '../src/nature.js'
import { levels, skier, switchBand, switchDistances } from '../src/rider.js'
import { makeCourse } from '../src/geo.js'
import { suspension } from '../src/ski-contact.js'
import { grid } from './grid.js'
import { DRAWN_WITHIN, HOLD_SECONDS, SHADOW_WITHIN, rivalViews } from '../src/rivals/view.js'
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

// A real jump from a simulated heat, for a rider put in the air.
function jump() {
  const h = startHeat(logan, 7, { seed: 5, policy: rival, lines })
  for (let t = 0; t < 30; t += 1 / 60) {
    h.update(1 / 60, new Set(), 0)
    const air = rivals(h).find((r) => r.race.air)?.race.air
    if (air) return air
  }
  throw new Error('No rider jumped')
}

// The cards need only the atlas's textures, which a test can leave empty.
const atlas = { colour: { texture: null }, mask: { texture: null } }
const balanced = { full: 3, shadows: 2, contact: 1, scale: 1 }
const ultra = { full: 7, shadows: 7, contact: 1, scale: 1.25 }
const IMPOSTOR = levels.length

test('each rival is one clone of the rig holding every level on one skeleton, with its own livery', async () => {
  const source = await rig()
  const h = heat(3, 20)
  const rest = []
  source.traverse((m) => m.isBone && rest.push([m, m.quaternion.clone()]))
  const parent = new Group()
  const views = rivalViews(parent, null, source, rivals(h), flat)
  views.update(h.player.race, camera(h.player.race.d), ultra, views.live)
  const names = []
  source.traverse((m) => m.isSkinnedMesh && names.push(m.name))
  const geometries = new Set()
  source.traverse((m) => m.isSkinnedMesh && geometries.add(m.geometry))
  const liveries = new Set()
  for (const { view } of views.views) {
    assert.deepEqual(view.meshes.map((m) => m.name).sort(), names.sort())
    assert.ok(view.meshes.every((m) => m.skeleton === view.skeleton))
    assert.ok(view.meshes.every((m) => geometries.has(m.geometry)))
    assert.deepEqual(
      view.byLevel.map((meshes) => meshes.length),
      [names.length - 2, 1, 1],
    )
    // The jacket of the full skier and the single material of each lower level take the livery.
    for (const m of view.meshes)
      if (m.material.name === 'Shell' || levels.includes(m.name)) liveries.add(m.material)
    assert.ok(view.meshes.some((m) => m.material.name === 'Canvas'))
  }
  assert.equal(liveries.size, 3 * 2)
  // The source stays in its rest pose for the next rider.
  assert.ok(views.views.some((v) => v.root.visible))
  for (const [bone, q] of rest) assert.ok(bone.quaternion.equals(q), bone.name)
})

test('a rival is posed exactly as the player rig would be in the same race state', async () => {
  const source = await rig()
  const h = heat(2, 30)
  const [a] = rivals(h)
  const parent = new Group()
  const views = rivalViews(parent, null, source, [a], flat)
  views.update(h.player.race, camera(a.race.d - 8), ultra, views.live)
  const reference = skier(null, await rig())
  flat(reference.root, a.race)
  reference.pose(a.race, a.race.elapsed + 3, null)
  const v = views.views[0]
  assert.equal(v.level, 0)
  for (const name of ['BootL', 'BootR', 'GripL', 'GripR', 'Head']) {
    v.root.updateMatrixWorld(true)
    reference.root.updateMatrixWorld(true)
    const got = v.root.getObjectByName(name).getWorldPosition(new Vector3())
    const want = reference.root.getObjectByName(name).getWorldPosition(new Vector3())
    assert.ok(got.distanceTo(want) < 1e-6, `${name} ${got.distanceTo(want)}`)
  }
})

// Spreads seven riders ahead of a camera at 100 m, one behind it.
async function spread(ahead, withAtlas) {
  const source = await rig()
  const field = rivals(heat(7, 0))
  field.forEach((r, i) => {
    r.race.d = 100 + ahead[i]
    r.race.x = 0
  })
  const views = rivalViews(new Group(), null, source, field, flat, withAtlas ? atlas : null)
  let now = 0
  const viewer = { d: 100, lateral: 30 }
  const draw = (budget, reset = true) => {
    views.update(viewer, camera(100), budget, views.live, { reset, now: (now += 1) })
    return views.views.map((v) => v.level)
  }
  return { views, draw }
}

test('riders take a level by distance, with the full skier capped by the profile', async () => {
  const ahead = [5, 20, 28, 60, 120, 200, -30]
  const { views, draw } = await spread(ahead, true)
  assert.deepEqual(draw(balanced), [0, 0, 1, 1, 2, IMPOSTOR, null])
  assert.deepEqual(draw({ ...balanced, full: 1 }), [0, 1, 1, 1, 2, IMPOSTOR, null])
  // A larger scale holds each level further out.
  assert.deepEqual(draw(ultra), [0, 0, 0, 1, 2, IMPOSTOR, null])
  // Only the drawn level's meshes show; a card stands in for the skier past the last switch.
  draw(balanced)
  for (const v of views.views.slice(0, 6)) {
    v.view.byLevel.forEach((meshes, l) => assert.ok(meshes.every((m) => m.visible === (l === v.level))))
    assert.equal(v.view.root.visible, v.level < IMPOSTOR)
    assert.equal(v.card.root.visible, v.level === IMPOSTOR)
  }
  // The markers' capsules show only for riders not drawn, here the one behind the camera.
  assert.deepEqual(
    views.markers.views.map((m) => m.g.visible && m.mesh.visible),
    [false, false, false, false, false, false, true],
  )
})

test('without an atlas the farthest riders keep the lowest level, out to DRAWN_WITHIN', async () => {
  const ahead = [5, 20, 35, 60, 120, DRAWN_WITHIN - 10, DRAWN_WITHIN + 20]
  const { draw } = await spread(ahead, false)
  assert.deepEqual(draw(balanced), [0, 0, 1, 1, 2, 2, null])
})

test('the nearest riders cast real shadows up to the cap; the rest stand on a blob', async () => {
  const ahead = [5, 20, 28, 60, 120, 200, -30]
  const { views, draw } = await spread(ahead, true)
  // A rider casts from its shadow-only copy of level 1 when full, else from the level drawn, and
  // never from both or from another level.
  const casters = (v) => [v.view.proxy, ...v.view.meshes].filter((m) => m.castShadow && m.visible)
  const casts = (v) => {
    const on = casters(v)
    if (v.level === 0 && v.view.proxy.visible) assert.deepEqual(on, [v.view.proxy])
    else {
      assert.equal(v.view.proxy.visible, false)
      assert.ok(on.every((m) => v.view.byLevel[v.level]?.includes(m)))
    }
    return on.length > 0
  }
  const shadows = () => views.views.slice(0, 6).map((v) => [casts(v), v.blob.visible])
  draw(balanced)
  // The full skiers' own meshes cast nothing: their shadow is level 1's.
  for (const v of views.views.filter((v) => v.level === 0)) {
    assert.ok(v.view.meshes.every((m) => !m.castShadow))
    const { proxy } = v.view
    const level1 = v.view.byLevel[1][0].geometry
    assert.ok(proxy.visible && proxy.castShadow)
    assert.equal(proxy.skeleton, v.view.skeleton)
    const [lower] = v.view.byLevel[1]
    assert.ok(proxy.bindMatrix.equals(lower.bindMatrix) && proxy.bindMode === lower.bindMode)
    assert.ok(proxy.boundingSphere.equals(lower.boundingSphere))
    // It shares level 1's buffers, and draws them only in the shadow pass.
    assert.equal(proxy.geometry.index, level1.index)
    for (const [name, attribute] of Object.entries(level1.attributes))
      assert.equal(proxy.geometry.attributes[name], attribute)
    assert.equal(proxy.geometry.drawRange.count, 0)
    // Every rider shares one, so none piles up between heats.
    assert.equal(proxy.geometry, views.views[0].view.proxy.geometry)
    proxy.onBeforeShadow()
    assert.equal(proxy.geometry.drawRange.count, Infinity)
    proxy.onAfterShadow()
    assert.equal(proxy.geometry.drawRange.count, 0)
  }
  assert.deepEqual(shadows(), [
    [true, false],
    [true, false],
    [false, true],
    [false, true],
    [false, true],
    // A card stands on no blob.
    [false, false],
  ])
  assert.ok(Math.hypot(ahead[2], 2) <= SHADOW_WITHIN, 'the third rider is in reach but past the cap')
  draw(ultra)
  assert.deepEqual(
    shadows().map(([cast]) => cast),
    ahead.slice(0, 6).map((a) => Math.hypot(a, 2) <= SHADOW_WITHIN),
  )
  draw({ ...balanced, shadows: 0 })
  assert.deepEqual(shadows(), [...Array(5).fill([false, true]), [false, false]])
  // Without a cut, a full skier that drops to level 1 and back keeps one caster on the same
  // buffers and bones, so its shadow is the same on either side of the switch.
  draw(balanced)
  const second = views.views[1]
  const geometry = (v) =>
    casters(v).map((m) => [m.geometry.index, m.geometry.attributes.position, m.skeleton])
  const before = geometry(second)
  assert.equal(second.level, 0)
  second.race.d = 100 + 40
  draw(balanced, false)
  draw(balanced, false)
  assert.equal(second.level, 1)
  assert.ok(casts(second))
  assert.deepEqual(geometry(second), before)
  second.race.d = 100 + ahead[1]
  draw(balanced, false)
  assert.equal(second.level, 0)
  assert.ok(casts(second))
  assert.deepEqual(geometry(second), before)
  // A rider that leaves the view casts nothing.
  second.race.d = 100 - 30
  draw(balanced, false)
  draw(balanced)
  assert.equal(second.level, null)
  assert.ok(casters(second).every((m) => !m.parent.visible || !second.view.root.visible))
  second.race.d = 100 + ahead[1]
  draw(balanced)
  // The blob lies on the snow surface, above the powder the skis sink into.
  // A rider on a course with snow, its skis sunk 15 cm.
  const contact = suspension()
  contact.sink = 0.15
  views.views[2].rider.race.contact = contact
  draw(balanced)
  assert.ok(Math.abs(views.views[2].blob.position.y - 0.17) < 1e-9)
  // A rider in the air has no blob under it.
  views.views[3].rider.race.air = jump()
  draw(balanced)
  assert.equal(views.views[3].blob.visible, false)
})

test('only the nearest skiers on the snow, up to the cap, stand on the terrain mesh', async () => {
  const source = await rig()
  const field = rivals(heat(7, 0))
  const ahead = [30, 6, 12, 60, 120, 200, -30]
  field.forEach((r, i) => {
    r.race.d = 100 + ahead[i]
    r.race.x = 0
  })
  const meshed = new Set()
  const place = (g, r, orient, mesh) => {
    if (orient && mesh) meshed.add(r)
    return flat(g, r)
  }
  const views = rivalViews(new Group(), null, source, field, place, atlas)
  const draw = (budget) => {
    meshed.clear()
    views.update({ d: 100, lateral: 30 }, camera(100), budget, views.live, { now: 0 })
    return field.map((r) => meshed.has(r.race))
  }
  assert.deepEqual(draw(balanced), [false, true, false, false, false, false, false])
  assert.deepEqual(draw({ ...balanced, contact: 0 }), Array(7).fill(false))
  // A rider in the air takes no ground query; the next nearest does.
  field[1].race.air = jump()
  assert.deepEqual(draw(balanced), [false, false, true, false, false, false, false])
})

test('a rider near a switch or the cap keeps its level within the band', async () => {
  const source = await rig()
  const [a, b] = rivals(heat(2, 0))
  const views = rivalViews(new Group(), null, source, [a, b], flat, atlas)
  const viewer = { d: 0, lateral: 30 }
  a.race.x = b.race.x = 0
  let now = 0
  // A second between frames, so only the distance band holds a level.
  const draw = (budget = balanced) => {
    views.update(viewer, camera(0), budget, views.live, { now: (now += 1) })
    return views.views.map((v) => v.level)
  }
  const at = (seen) => Math.sqrt(seen ** 2 - 4)
  b.race.d = 500
  for (const [i, s] of switchDistances.entries()) {
    a.race.d = at(s * 0.97)
    assert.equal(draw()[0], i)
    a.race.d = at(s * (1 + switchBand * 0.8))
    assert.equal(draw()[0], i, 'held just past switch ' + i)
    a.race.d = at(s * (1 + switchBand * 1.2))
    assert.equal(draw()[0], i + 1)
    a.race.d = at(s * 0.97)
    assert.equal(draw()[0], i + 1, 'held just inside switch ' + i)
    a.race.d = at((s / (1 + switchBand)) * 0.97)
    assert.equal(draw()[0], i)
  }
  // Two riders a metre apart at 10 m, with room for one full skier: the first drawn keeps it.
  a.race.d = 10
  b.race.d = 11
  const one = { ...balanced, full: 1 }
  assert.deepEqual(draw(one), [0, 1])
  a.race.d = 12
  assert.deepEqual(draw(one), [0, 1])
  a.race.d = 11 + 13
  assert.deepEqual(draw(one).slice(0, 2), [1, 0])
})

test('no rider changes level twice within HOLD_SECONDS', async () => {
  const source = await rig()
  const field = rivals(heat(7, 0))
  const views = rivalViews(new Group(), null, source, field, flat, atlas)
  const viewer = { d: 0, lateral: 30 }
  // Riders weaving across every switch, each faster than the hold, for ten seconds at 60 fps.
  const air = jump()
  const changes = field.map(() => [])
  const last = field.map(() => null)
  for (let frame = 0; frame < 600; frame++) {
    const t = frame / 60
    field.forEach((r, i) => {
      const s = switchDistances[i % 3]
      r.race.d = s * (1 + 0.4 * Math.sin(t * (9 + i) + i))
      r.race.x = (i - 3) * 0.5
      r.race.air = i === 6 && Math.sin(t * 7) > 0.5 ? air : null
    })
    views.update(viewer, camera(0), { ...balanced, full: 2 }, views.live, { now: t })
    // The hold never lets the full skiers past the cap.
    assert.ok(views.views.filter((v) => v.level === 0).length <= 2, 'full skiers at ' + t)
    views.views.forEach((v, i) => {
      if (v.level !== null && last[i] !== null && v.level !== last[i]) changes[i].push(t)
      last[i] = v.level ?? last[i]
    })
  }
  for (const [i, times] of changes.entries()) {
    assert.ok(times.length > 3, 'rider ' + i + ' changed level')
    for (let k = 1; k < times.length; k++)
      assert.ok(times[k] - times[k - 1] >= HOLD_SECONDS - 1e-9, `rider ${i} at ${times[k]}`)
  }
})

test('dispose removes every rival and frees only the liveries, cards and blob', async () => {
  const source = await rig()
  const h = heat(3, 0)
  const parent = new Group()
  const views = rivalViews(parent, null, source, rivals(h), flat, atlas)
  const freed = new Set()
  const geometries = []
  for (const v of views.views) {
    for (const m of v.view.meshes) {
      m.material.addEventListener('dispose', () => freed.add(m.material))
      m.geometry.addEventListener('dispose', () => geometries.push(m.geometry))
    }
    v.card.root.traverse((m) => m.material?.addEventListener('dispose', () => freed.add(m.material)))
  }
  views.dispose()
  assert.equal(parent.children.length, 0)
  // Two liveries and a card per rider.
  assert.equal(freed.size, 3 * 3)
  assert.ok([...freed].every((m) => m.name === 'Shell' || m.name === 'Rider' || m.isShaderMaterial))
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

test('in replay rivals come from the tape: a far one is a card or marker, a missing one hidden, and a seek starts afresh', async () => {
  const source = await rig()
  const h = heat(3, 0)
  const field = rivals(h)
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
  for (const withAtlas of [false, true]) {
    const views = rivalViews(new Group(), null, source, field, flat, withAtlas ? atlas : null)
    views.update(viewer, camera(100), ultra, states, { now: 0 })
    assert.deepEqual(
      views.views.map((v) => v.level),
      [0, withAtlas ? IMPOSTOR : null, null],
    )
    assert.deepEqual(
      views.markers.views.map((m) => m.g.visible),
      [true, true, false],
    )
    assert.equal(views.markers.views[1].mesh.visible, !withAtlas, 'a far rival without a card is a capsule')
  }
  const views = rivalViews(new Group(), null, source, field, flat)
  views.update(viewer, camera(100), ultra, [{ ...states[0], d: 101, x: 0.5, line: null }], { now: 0 })
  assert.equal(views.markers.views[0].g.visible, false, 'a rival on the replayed viewer is hidden')
  // Just past a switch: the level from the previous frame holds, unless the frame is a seek.
  const s = switchDistances[0] * ultra.scale
  const edge = [{ ...states[0], d: 100 + Math.sqrt((s * (1 + switchBand / 2)) ** 2 - 4) }]
  views.update(viewer, camera(100), ultra, [{ ...states[0], d: 100 + s * 0.9 }], { now: 1 })
  views.update(viewer, camera(100), ultra, edge, { now: 2 })
  assert.equal(views.views[0].level, 0)
  views.update(viewer, camera(100), ultra, edge, { now: 3, reset: true })
  assert.equal(views.views[0].level, 1)
})
