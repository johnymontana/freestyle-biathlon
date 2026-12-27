import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { Box3, Group, PerspectiveCamera, Vector3 } from 'three'
import { natureLoader } from '../src/nature.js'
import { levels, skier } from '../src/rider.js'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'
import { HIDE_BEYOND, POSED_WITHIN, SHADOW_WITHIN, rivalViews } from '../src/rivals/view.js'
import { STYLES, wear } from '../src/outfit.js'
import { SLOTS } from '../src/tailoring.js'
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

// How each rival is drawn: 0 as a full skier, 1 or 2 as a stand-in, null when it is not.
const drawn = (views) => views.views.map((v) => (v.view.root.visible ? v.level : null))
// The meshes of a rival that the renderer would draw.
const seen = (v) => {
  const out = []
  if (v.view.root.visible) v.view.root.traverse((m) => m.isMesh && m.visible && out.push(m))
  return out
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
  // A rival at full detail draws the full skier's meshes, with its parts folded in (#165), and
  // hides the lower levels (#171).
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
      view.meshes(0).map((m) => m.name),
      names,
    )
    for (const level of [0, 1, 2]) assert.ok(view.meshes(level).every((m) => m.skeleton === view.skeleton))
    // A mesh without parts keeps the model's geometry; one with parts shares its vertices
    // with every rider and indexes the parts its rider wears.
    for (const m of [0, 1, 2].flatMap(view.meshes)) {
      if (!positions.has(m.name)) positions.set(m.name, m.geometry.attributes.position)
      assert.equal(m.geometry.attributes.position, positions.get(m.name), m.name)
    }
    assert.ok(view.meshes(0).some((m) => geometries.has(m.geometry)))
    const shell = view.meshes(0).filter((m) => m.material.name === 'Shell')
    assert.ok(shell.length > 0)
    for (const m of shell) jackets.add(m.material)
    assert.ok(view.meshes(0).some((m) => m.material.name === 'Canvas'))
  }
  // Each rival wears its persona's palette (#164).
  for (const { rider, view } of views.views)
    for (const m of view.meshes(0)) {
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
  // The cloth shapes of the full skier move too, though the rider also holds levels without any.
  const cloth = (s) => s.meshes(0).map((m) => [m.name, m.morphTargetInfluences])
  assert.ok(cloth(reference).some(([, weights]) => weights?.some((w) => w > 0)))
  assert.deepEqual(cloth(view), cloth(reference))
})

test('the nearest riders in sight up to the profile cap are full skiers; the rest are stand-ins', async () => {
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
    return drawn(views)
  }
  assert.deepEqual(shown({ posed: 3, shadows: true }), [0, 0, 0, 1, 2, 2, null])
  // Stand-ins throw spray and leave tracks as full skiers do, from the pose they are drawn in.
  const effects = views.effects(false)
  assert.deepEqual(
    effects.map((e) => e.key),
    field.slice(0, 6).map((r) => r.id),
  )
  assert.ok(effects.every((e, i) => e.pose && e.pose === views.views[i].frame))
  assert.deepEqual(shown({ posed: 7, shadows: true }), [0, 0, 0, 0, 0, 2, null])
  assert.ok(ahead[4] <= POSED_WITHIN && ahead[5] > POSED_WITHIN)
  // Shadows within SHADOW_WITHIN only, and never where the profile turns them off or from a
  // stand-in.
  const casts = () => views.views.map((v) => seen(v).some((m) => m.castShadow))
  shown({ posed: 7, shadows: true })
  assert.deepEqual(
    casts().slice(0, 5),
    ahead.slice(0, 5).map((a) => Math.hypot(a, 2) <= SHADOW_WITHIN),
  )
  shown({ posed: 1, shadows: true })
  assert.deepEqual(casts().slice(0, 3), [true, false, false])
  shown({ posed: 2, shadows: false })
  assert.ok(casts().every((c) => !c))
  // Past the last distance nothing is drawn, and in replay a tape without rivals hides them all.
  field[5].race.d = 100 + HIDE_BEYOND + 1
  assert.equal(shown({ posed: 7, shadows: true })[5], null)
  views.update(viewer, camera(100), { posed: 7, shadows: true }, [])
  assert.deepEqual(drawn(views), Array(7).fill(null))
})

test("a stand-in is one mesh with skis, poles and a rifle, in the rider's colours and outline", async () => {
  const source = await rig()
  const field = rivals(heat(5, 12))
  const parent = new Group()
  const views = rivalViews(parent, null, source, field, flat)
  const bones = (m) => {
    const { skinIndex, skinWeight } = m.geometry.attributes
    const worn = new Set(m.geometry.index.array)
    const names = new Set()
    for (const v of worn) if (skinWeight.getX(v) > 0.5) names.add(m.skeleton.bones[skinIndex.getX(v)].name)
    return names
  }
  for (const [back, level] of [
    [8, 1],
    [100, 2],
  ]) {
    const model = skier(null, await rig(), level)
    for (const [i, { race }] of field.entries()) {
      views.update({ d: 0, x: 0, line: null }, camera(race.d - back), { posed: 0, shadows: true }, [
        ...field.map((r, k) => (k === i ? { ...r.race, x: 0, lateral: 60 } : null)),
      ])
      const v = views.views[i]
      const meshes = seen(v)
      assert.equal(meshes.length, 1, `${v.rider.id} is one draw`)
      const [m] = meshes
      assert.equal(m.name, levels[level])
      assert.equal(m.castShadow, false)
      const { palette, painted, build } = m.material.userData.livery
      assert.equal(painted.value, 1)
      // The outline: the persona's build, and the faces of the headwear and pack it wears.
      const { silhouette } = v.rider.persona
      assert.equal(build.value, STYLES.build[silhouette.build])
      wear(model.root, silhouette)
      assert.deepEqual(m.geometry.index.array, model.meshes(level)[0].geometry.index.array, v.rider.id)
      SLOTS.forEach((slot, k) =>
        assert.equal('#' + palette.value[k].getHexString(), v.rider.persona.palette[slot], slot),
      )
      // Every slot of the livery has faces on it, the skis among them, and the skis' feet, the
      // poles' grips and the rifle are in the mesh.
      const colour = m.geometry.attributes.color
      const slots = new Set([...m.geometry.index.array].map((n) => Math.round(colour.getW(n) * 8)))
      SLOTS.forEach((slot, k) => assert.ok(slots.has(k), slot))
      const held = bones(m)
      for (const name of ['BootL', 'BootR', 'GripL', 'GripR', 'Rifle']) assert.ok(held.has(name), name)
    }
  }
  views.dispose()
})

test('a rider changes between full skier and stand-in without a jump in place, size or pose', async () => {
  const source = await rig()
  const field = rivals(heat(3, 12))
  // On a slope, which a skier is turned to only when it is drawn.
  const slope = (g, r, orient) => {
    flat(g, r)
    if (!orient) return null
    g.rotation.set(-0.3, 0, 0.1)
    return new Vector3(0.1, 0.95, 0.3).normalize()
  }
  const views = rivalViews(new Group(), null, source, field, slope)
  // The box around what is drawn, in metres, posed as the vertex shader poses it.
  const box = (v) => {
    const out = new Box3()
    const p = new Vector3()
    v.view.root.updateMatrixWorld(true)
    v.view.skeleton.update()
    for (const m of seen(v))
      for (const n of new Set(m.geometry.index.array))
        out.expandByPoint(m.getVertexPosition(n, p).applyMatrix4(m.matrixWorld))
    return out
  }
  // At the start, carving, in the air and at the range.
  const { race } = field[0]
  const states = [
    { phase: 'count', count: 1, speed: 0 },
    { phase: 'ski', elapsed: 20, turn: 0.7, tuck: 1, speed: 24, air: null, down: null },
    {
      phase: 'ski',
      elapsed: 20,
      turn: -0.4,
      tuck: 0,
      speed: 20,
      air: null,
      down: { cause: 'balance', t: 1, recovery: 3 },
    },
    { phase: 'range', clock: 10, clockStart: 16, speed: 0, turn: 0, tuck: 0, air: null, down: null },
  ].map((s) =>
    Object.assign(Object.create(race), { d: 40, x: 0, line: null, contact: null, impact: null }, s),
  )
  for (const state of states) {
    const at = (posed) => {
      views.update({ d: 0, x: 0, line: null }, camera(30), { posed, shadows: true }, [state])
      const v = views.views[0]
      return { level: v.level, box: box(v), bones: v.view.skeleton.bones.map((b) => b.matrixWorld.clone()) }
    }
    // The stand-in first: after a full skier it would find the bones posed already.
    const standIn = at(0)
    const full = at(1)
    assert.deepEqual([full.level, standIn.level], [0, 1])
    // The same bones in the same places, so skis, hands and head cannot move.
    full.bones.forEach((m, i) => assert.deepEqual(m.elements, standIn.bones[i].elements))
    // The coarser mesh fills the same space, to the 4 cm its outline may differ by.
    for (const side of ['min', 'max'])
      assert.ok(
        full.box[side].distanceTo(standIn.box[side]) < 0.04,
        `${state.phase} ${side} ${full.box[side].distanceTo(standIn.box[side])}`,
      )
  }
  views.dispose()
})

test("dispose removes every rival and frees only the rivals' own materials and bones", async () => {
  const source = await rig()
  const h = heat(3, 0)
  const parent = new Group()
  const views = rivalViews(parent, null, source, rivals(h), flat)
  const freed = new Set()
  const geometries = []
  let bones = 0
  for (const { view } of views.views) view.skeleton.dispose = () => bones++
  for (const { view } of views.views)
    for (const m of [0, 1, 2].flatMap(view.meshes)) {
      m.material.addEventListener('dispose', () => freed.add(m.material))
      m.geometry.addEventListener('dispose', () => geometries.push(m.geometry))
    }
  const sourceMaterials = new Set()
  source.traverse((m) => m.isMesh && sourceMaterials.add(m.material))
  const owned = new Set(views.views.flatMap(({ view }) => view.materials))
  views.dispose()
  assert.equal(parent.children.length, 0)
  assert.deepEqual(freed, owned)
  assert.ok(
    views.views.every(({ view }) => [0, 1, 2].flatMap(view.meshes).every((m) => freed.has(m.material))),
  )
  assert.equal(bones, 3, "each rider's bone texture is freed")
  assert.ok([...freed].every((m) => !sourceMaterials.has(m)))
  assert.equal(geometries.length, 0)
})

test('rivals share the textile tiles and leave the source materials unpatched', async () => {
  const source = await rig()
  const field = () => rivalViews(new Group(), null, source, rivals(heat(3, 0)), flat)
  const tiles = (views) => {
    const maps = new Set()
    for (const { view } of views.views)
      for (const m of view.meshes(0)) if (m.material.bumpMap) maps.add(m.material.bumpMap)
    return maps
  }
  const first = tiles(field())
  // One tile for the jacket fabric, one for the trouser canvas, for every rider of every field.
  assert.equal(first.size, 2)
  assert.deepEqual(tiles(field()), first)
  source.traverse((m) => m.isMesh && assert.equal(m.material.userData.livery, undefined, m.name))
})

test('a rider near the cap or the 150 m limit does not flicker between full skier and stand-in', async () => {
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
    return views.views.map((v) => v.level === 0)
  }
  assert.deepEqual(shown(), [true, false])
  a.race.d = 52
  assert.deepEqual(shown(), [true, false])
  a.race.d = 51 + 13
  assert.deepEqual(shown(), [false, true])
  // Around POSED_WITHIN a full skier stays one for a few metres past it.
  b.race.d = 500
  a.race.d = POSED_WITHIN - 2
  assert.deepEqual(shown(), [true, false])
  a.race.d = POSED_WITHIN + 5
  assert.deepEqual(shown(), [true, false])
  a.race.d = POSED_WITHIN + 20
  assert.deepEqual(shown(), [false, false])
  // A stand-in does not change level frame by frame around the switch to the lowest level.
  const level = (d) => {
    a.race.d = d
    views.update(viewer, camera(0), { posed: 0, shadows: true }, views.live)
    return views.views[0].level
  }
  assert.deepEqual([60, 71, 73, 71, 67, 64, 71].map(level), [1, 1, 2, 2, 2, 1, 1])
  // The switch is where the rider's size in pixels says: later in a tall buffer or a narrow view.
  const sized = (d, height, fov) => {
    a.race.d = d
    const c = camera(0)
    c.fov = fov
    c.updateProjectionMatrix()
    views.update(viewer, c, { posed: 0, shadows: true }, views.live, true, { height })
    return views.views[0].level
  }
  assert.deepEqual([sized(100, 1080, 60), sized(100, 2160, 60), sized(100, 1080, 30)], [2, 1, 1])
  assert.deepEqual([sized(50, 1080, 60), sized(50, 540, 60), sized(50, 1080, 90)], [1, 2, 2])
})

test('a rider just ahead takes the full skier from riders further down the course', async () => {
  // Reynolds Creek, seed 10, 7.3 s after the start (#451): three full skiers at 10 to 13 m kept a
  // rider at 9 m, and then one at 6 m, from being one while the slack was 12 m whatever the distance.
  const field = rivals(heat(5, 0))
  const views = rivalViews(new Group(), null, await rig(), field, flat)
  const viewer = { d: 4.6, lateral: 30 }
  const shown = (...d) => {
    field.forEach(({ race }, i) => Object.assign(race, { d: d[i], x: 0 }))
    views.update(viewer, camera(0), { posed: 3, shadows: true }, views.live)
    return views.views.map((v) => v.level === 0)
  }
  assert.deepEqual(shown(-9, 13, 10.5, 12, -6), [false, true, true, true, false])
  assert.deepEqual(shown(9.1, 13, 10.5, 12, -6), [true, false, true, true, false])
  assert.deepEqual(shown(9.1, 13, 10.5, 12, 6.3), [true, false, true, false, true])
})

test('no rider in view changes between full skier and stand-in twice within half a second', async () => {
  const [a, b] = rivals(heat(2, 0))
  const views = rivalViews(new Group(), null, await rig(), [a, b], flat)
  Object.assign(a.race, { d: 10, x: 0 })
  Object.assign(b.race, { d: 30, x: 0 })
  const viewer = { d: 0, x: 0, lateral: 0 }
  const shown = (t, reset = false, posed = 1) => {
    views.update(viewer, camera(-6), { posed, shadows: true }, views.live, reset, { t })
    return views.views.map((v) => v.level === 0)
  }
  assert.deepEqual(shown(1), [true, false])
  // The nearer rider slips onto the viewer, where it is not drawn, and out again.
  a.race.d = 3
  assert.deepEqual(shown(1.1), [false, true])
  a.race.d = 5
  for (const t of [1.2, 1.4, 1.59]) assert.deepEqual(shown(t), [false, true], `at ${t} s`)
  assert.deepEqual(shown(1.61), [true, false])
  // A seek chooses afresh, and a clock that ran back holds nothing.
  b.race.d = 1
  b.race.x = 2
  assert.deepEqual(shown(1.7, true), [false, true])
  a.race.d = b.race.d = 20
  a.race.x = 0
  Object.assign(a.race, { d: 5 })
  assert.deepEqual(shown(0.4), [true, false])
  // A rider that was out of sight comes back with no change to wait for: here the first, made a
  // stand-in at 5.1 s and hidden at 5.2 s, gives way to a nearer rider at 5.4 s.
  a.race.d = 20
  b.race.d = HIDE_BEYOND + 100
  assert.deepEqual(shown(5), [true, false])
  assert.deepEqual(shown(5.1, false, 0), [false, false])
  a.race.d = HIDE_BEYOND + 100
  assert.deepEqual(shown(5.2), [false, false])
  a.race.d = 20
  assert.deepEqual(shown(5.3), [true, false])
  b.race.d = 5
  assert.deepEqual(shown(5.4), [false, true])
})

test('a full skier at the edge of the view does not lose its place frame by frame', async () => {
  const [a, b] = rivals(heat(2, 0))
  const views = rivalViews(new Group(), null, await rig(), [a, b], flat)
  Object.assign(b.race, { d: 60, x: 0 })
  a.race.d = 10
  const shown = (x) => {
    a.race.x = x
    views.update({ d: 0, lateral: 30 }, camera(0), { posed: 1, shadows: true }, views.live)
    return views.views.map((v) => v.level)
  }
  // The half width of the view 10 m ahead, and a skier's reach beyond it.
  const edge = 10 * Math.tan(Math.PI / 6) * 1.5
  let x = edge
  while (shown(x)[0] === 0) x += 0.05
  assert.deepEqual(shown(x), [null, 0])
  assert.deepEqual(shown(x - 0.1), [null, 0], 'it comes back only once well inside')
  assert.deepEqual(shown(edge), [0, 1])
  assert.deepEqual(shown(x - 0.1), [0, 1])
})

test('the named pass rival keeps a posed slot and a tag at contact, only in the highlight', async () => {
  const field = rivals(heat(3, 0))
  const views = rivalViews(new Group(), null, await rig(), field, flat)
  const viewer = { d: 100, x: 0, line: null }
  const states = field.map(({ race }, i) => ({ ...race, x: 0, line: null, d: [85, 90, 101][i] }))
  const visible = (pair) => {
    views.update(viewer, camera(80), { posed: 2, shadows: false }, states, false, { pair })
    return drawn(views)
  }
  // At contact the rider is on the viewer's own place, so without the highlight it is not drawn.
  assert.deepEqual(visible(), [0, 0, null])
  assert.deepEqual(visible(field[2].id), [0, 1, 0])
  assert.equal(views.views[2].post.visible, true)
  assert.deepEqual(visible(), [0, 0, null])
  assert.equal(views.views[2].post.visible, false)
  states[2].far = true
  assert.deepEqual(visible(field[2].id), [0, 0, 1])
  views.dispose()
})

test('in replay rivals come from the tape: a far one is a stand-in, a missing one hidden, and a seek starts afresh', async () => {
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
  assert.deepEqual(drawn(views), [0, 1, null])
  assert.deepEqual(
    views.views.map((v) => v.post.visible),
    [true, true, false],
  )
  views.update(viewer, camera(100), { posed: 7, shadows: true }, [
    { ...states[0], d: 101, x: 0.5, line: null },
  ])
  assert.deepEqual(drawn(views), [null, null, null], 'a rival on the replayed viewer is hidden')
  // Just past the posing range: a full skier from the previous frame holds on, unless the frame is a seek.
  const edge = [{ ...states[0], d: 100 + POSED_WITHIN + 5 }]
  views.update(viewer, camera(100), { posed: 7, shadows: true }, [
    { ...states[0], d: 100 + POSED_WITHIN - 5 },
  ])
  views.update(viewer, camera(100), { posed: 7, shadows: true }, edge)
  assert.equal(views.views[0].level, 0)
  views.update(viewer, camera(100), { posed: 7, shadows: true }, edge, true)
  assert.equal(views.views[0].level, 2)
})
