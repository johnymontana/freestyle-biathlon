import test from 'node:test'
import assert from 'node:assert/strict'
import { skier, levels } from '../src/rider.js'
import { natureLoader, wildlifeLibrary } from '../src/nature.js'
import { guardHairs, limbFur } from '../src/pelt.js'
import { library } from './nature.js'
import { species, raptors } from '../src/wildlife.js'
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, Vector3, Vector4 } from 'three'
import { readFile } from 'node:fs/promises'
import { moves, flight } from '../src/freestyle.js'
import { BLEND, FALLS, STANCE, STILLS, acts, bones, motion, still } from '../src/motion.js'
import { spawnSync } from 'node:child_process'
import { capture, restore, skierFields } from '../src/replay/frames.js'
import { markRange, rangeClocks, rangeMarks } from '../src/replay/rivals.js'
import { LOOP, exitHold, proneExit } from '../src/race.js'
import { MAT } from '../src/marksmanship.js'
import { rangePosture } from '../src/range-posture.js'

const wildlife = wildlifeLibrary(await library('wildlife'))

function checkModel(root) {
  root.updateMatrixWorld(true)
  root.traverse((obj) => {
    assert.ok(obj.matrixWorld.elements.every(Number.isFinite))
    if (obj.isMesh) {
      const geometry = obj.geometry
      for (const attr of ['position', 'normal']) {
        const buffer = geometry.attributes[attr]
        if (buffer.version || !geometry.boundingSphere) assert.ok(buffer.array.every(Number.isFinite))
      }
      if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    }
  })
}
async function loadSkier(level = 0) {
  const bytes = await readFile(new URL('../src/assets/models/skier.glb', import.meta.url))
  const { scene, animations } = await natureLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  assert.equal(animations.length, 0, 'the live pose solver drives the exported rig')
  return skier(null, scene, level)
}
const each = levels.map((name, level) => [level, name ?? 'full'])

function checkSkin(root) {
  const weights = new Vector4()
  root.traverse((obj) => {
    if (!obj.isMesh) return
    assert.ok(obj.isSkinnedMesh, obj.name)
    const { position, color, skinWeight } = obj.geometry.attributes
    assert.ok(obj.material.vertexColors && color.count === position.count, obj.name)
    for (let i = 0; i < position.count; i++) {
      weights.fromBufferAttribute(skinWeight, i)
      assert.ok(Math.abs(weights.manhattanLength() - 1) < 1e-5, obj.name)
    }
  })
}

test('each lower level is one painted skinned mesh on the full skeleton, within its budget', async () => {
  const full = await loadSkier()
  const bones = []
  full.root.traverse((obj) => obj.isBone && bones.push(obj.name))
  for (const [level, budget] of [
    [1, 20000],
    [2, 5000],
  ]) {
    const { root } = await loadSkier(level)
    const meshes = []
    root.traverse((obj) => obj.isMesh && meshes.push(obj))
    assert.equal(meshes.length, 1, 'one draw for ' + levels[level])
    const [mesh] = meshes
    assert.equal(mesh.name, levels[level])
    assert.ok(mesh.geometry.index.count / 3 <= budget)
    assert.ok(mesh.geometry.index.count / 3 > budget * 0.7)
    assert.deepEqual(mesh.skeleton.bones.map((b) => b.name).sort(), [...bones].sort())
    assert.equal(mesh.geometry.morphAttributes.position, undefined)
    checkSkin(root)
  }
  let named = 0
  full.root.traverse((obj) => (named += levels.includes(obj.name) ? 1 : 0))
  assert.equal(named, 0, 'the full skier draws none of the lower levels')
})

test('the skier export preserves the material names, vertex paint and skin weights', async () => {
  const { root } = await loadSkier()
  checkSkin(root)
  const materials = new Set()
  const weights = new Vector4()
  root.traverse((obj) => {
    if (!obj.isMesh) return
    assert.ok(obj.isSkinnedMesh, obj.name)
    const { material, geometry } = obj
    materials.add(material.name)
    const { position, color, uv, skinWeight } = geometry.attributes
    assert.ok(material.vertexColors && color.count === position.count, obj.name)
    for (const normals of geometry.morphAttributes.normal ?? []) assert.equal(normals.count, position.count)
    if (geometry.morphAttributes.position)
      assert.equal(geometry.morphAttributes.normal.length, geometry.morphAttributes.position.length, obj.name)
    if (material.name === 'Shell' || material.name === 'Canvas') {
      assert.equal(uv.count, position.count)
      assert.ok(material.bumpMap && material.roughnessMap)
    }
    for (let i = 0; i < position.count; i++) {
      weights.fromBufferAttribute(skinWeight, i)
      assert.ok(Math.abs(weights.manhattanLength() - 1) < 1e-5, obj.name)
    }
  })
  assert.deepEqual(materials, new Set(['Shell', 'Canvas', 'Hardware', 'Visor', 'Trim']))
  const shell = root.getObjectByName('Anorak').material
  const canvas = root.getObjectByName('TrouserL').material
  assert.ok(canvas.roughness > shell.roughness)
  assert.notEqual(shell.bumpMap, canvas.bumpMap)
})

test('clothing responds to tuck, turn and landing and returns to the same folds after a seek', async () => {
  const rider = await loadSkier()
  function sample(state) {
    rider.pose({ speed: 30, turn: 0, tuck: 0, ...state }, 0)
    rider.root.updateMatrixWorld(true)
    const weight = (name, key) => {
      const mesh = rider.root.getObjectByName(name)
      return mesh.morphTargetInfluences[mesh.morphTargetDictionary[key]]
    }
    const hem = rider.root.getObjectByName('Anorak')
    return {
      fold: weight('Anorak', 'Crouch'),
      turn: weight('Anorak', 'Turn'),
      elbow: weight('SleeveL', 'Compress'),
      knee: weight('TrouserL', 'Compress'),
      surface: hem.getVertexPosition(0, new Vector3()),
    }
  }
  const glide = sample({})
  const tuck = sample({ tuck: 1 })
  const left = sample({ turn: -1 })
  const right = sample({ turn: 1 })
  const landing = sample({ impact: { t: 0.14, speed: 19, stomp: true } })
  assert.ok(tuck.fold > glide.fold + 0.5)
  assert.ok(tuck.elbow > glide.elbow + 0.2)
  assert.ok(landing.knee > glide.knee + 0.2)
  assert.ok(left.turn < 0 && right.turn > 0 && left.knee > right.knee)
  assert.deepEqual(sample({ tuck: 1 }), tuck)
})

// A valid glTF can still have the wrong rest lengths, bone roll or axis conversion.
function checkPose(rider, state, t) {
  const frame = rider.pose(state, t)
  checkModel(rider.root)
  for (const [i, suffix] of ['L', 'R'].entries()) {
    const p = frame.limbs[i]
    const foot = rider.sides[i].foot
    const body = foot.parent
    const bone = (name) => rider.root.getObjectByName(name + suffix)
    const targets = {
      Thigh: p.hip,
      Knee: p.knee,
      Shin: p.knee,
      Boot: p.ankle,
      Arm: p.shoulder,
      Elbow: p.elbow,
      Forearm: p.elbow,
      Grip: p.palm,
    }
    for (const [name, target] of Object.entries(targets)) {
      const point = body.worldToLocal(bone(name).getWorldPosition(new Vector3()))
      assert.ok(point.distanceTo(target) < 1e-5, name + suffix)
    }
    const pole = body.worldToLocal(bone('Grip').localToWorld(new Vector3(0, 1, 0))).sub(p.palm)
    assert.ok(pole.distanceTo(new Vector3(0, -1, 0).applyQuaternion(p.grip)) < 1e-5)
    assert.deepEqual(foot.position, p.ski)
    assert.ok(foot.quaternion.equals(p.tip))
  }
}

test('Blender joints follow the solver through carves, tricks and landings at every level', async () => {
  for (const [level] of each) await joints(await loadSkier(level))
})

async function joints(rider) {
  const state = { speed: 30, turn: -0.9, tuck: 1, landing: 0, air: null }
  checkPose(rider, state, 0)
  for (const [type, m] of Object.entries(moves)) {
    for (const side of [-1, 1]) {
      const a = (state.air = flight(30, { large: true }, true, 4.5, 180))
      a.rot.push({ type, t: 1, end: 1 + m.duration, side })
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        a.t = 1 + f * m.duration
        checkPose(rider, state, a.t)
      }
    }
  }
  state.air = null
  state.landing = 1
  state.impact = { speed: 17, t: 0.14, stomp: true }
  checkPose(rider, state, 6)
}

test('skinned skis stay on the bindings, bend under pressure and reset on seek', async () => {
  const rider = await loadSkier()
  const ski = rider.root.getObjectByName('SkiL')
  const foot = rider.sides[0].foot
  const positions = ski.geometry.attributes.position
  const sample = (turn) => {
    rider.pose({ speed: 30, turn, tuck: 0, landing: 0, air: null }, 1)
    rider.root.updateMatrixWorld(true)
    const points = []
    for (let i = 0; i < positions.count; i++) {
      points.push(foot.worldToLocal(ski.localToWorld(ski.getVertexPosition(i, new Vector3()))))
    }
    return points
  }
  const left = sample(-1)
  const right = sample(1)
  const center = left.findIndex((v) => Math.abs(v.z) < 0.01)
  const tip = left.findIndex((v) => v.z < -1)
  assert.ok(center >= 0 && tip >= 0)
  assert.ok(left[center].distanceTo(right[center]) < 1e-5)
  assert.ok(Math.abs(left[tip].x - right[tip].x) > 0.02)
  assert.ok(Math.abs(left[tip].y - right[tip].y) > 0.001)
  assert.deepEqual(sample(-1), left)
})

test('the visible Blender legs reach their moving paws and hooves', () => {
  for (const name of [...species, 'Mountain goat']) {
    const animal = wildlife(name)
    for (const time of [0, 0.25, 0.5, 0.75]) {
      animal.walk(time)
      checkModel(animal.root)
      for (const { front, side, foot } of animal.legs) {
        const part = 'leg' + (front ? 'Front' : 'Back') + (side === -1 ? 'L' : 'R')
        const skin = animal.root.getObjectByProperty('name', animal.root.name + '_' + part)
        const { position } = skin.geometry.attributes
        const n = skin.userData.segments
        // Average the last ring, leaving out the duplicate seam vertex.
        const center = new Vector3()
        for (let i = position.count - n - 1; i < position.count - 1; i++) {
          center.add(new Vector3().fromBufferAttribute(position, i))
        }
        center.divideScalar(n)
        assert.ok(center.distanceTo(foot.position) < 0.06, skin.name + ' detached from foot')
      }
    }
  }
})

test('guard hairs take their dye from the painted point under the root', () => {
  const surface = new BufferGeometry()
  surface.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3))
  surface.setAttribute('color', new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1], 3))
  surface.setIndex([0, 1, 2])
  surface.computeVertexNormals()
  const hide = new Mesh(surface)
  new Group().add(hide)
  const hair = guardHairs(hide, hide.material, new Vector3(1, 0, 0), 2, 0.02, () => 0.25)
  const { color } = hair.geometry.attributes
  assert.equal(color.count, 3)
  // The root is halfway red and one quarter each green and blue. Shading
  // can brighten the tip but cannot change the underlying pigment ratio.
  for (let i = 0; i < color.count; i++) {
    assert.ok(color.getX(i) > 0)
    assert.equal(color.getX(i), 2 * color.getY(i))
    assert.equal(color.getY(i), color.getZ(i))
  }
})

test('moving fur follows both triangles of a bent ring and picks up shoulder shading', () => {
  const surface = new BufferGeometry()
  surface.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1], 3))
  const paint = new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1], 3)
  surface.setAttribute('color', paint)
  surface.setIndex([0, 1, 2, 2, 1, 3])
  surface.computeVertexNormals()
  for (const t of [0.25, 0.75]) {
    paint.setXYZ(1, 0, 1, 0)
    const sleeve = new Mesh(surface)
    const group = new Group().add(sleeve)
    const pose = limbFur(sleeve, sleeve.material, 1, 1, false, 1, () => t)
    const hairs = group.children[1]
    const { position, color } = hairs.geometry.attributes
    pose()
    const root = new Vector3()
      .fromBufferAttribute(position, 0)
      .lerp(new Vector3().fromBufferAttribute(position, 1), 0.5)
    assert.ok(root.distanceTo(new Vector3(t, t, t < 0.5 ? 0 : 0.5)) < 1e-6)
    const shade = 0.67 + 0.63 * t
    assert.ok(Math.abs(color.getY(0) - t * shade) < 1e-6)
    pose(false)
    assert.equal(hairs.visible, false)
    paint.setXYZ(1, 0, 0, 0)
    paint.needsUpdate = true
    pose()
    assert.ok(Math.abs(color.getY(0) - root.z * shade) < 1e-6)
  }
})

test('pack coats vary and posing a guide actor leaves the race mesh untouched', () => {
  const colors = new Set()
  for (let variant = 0; variant < 4; variant++) {
    const wolf = wildlife('Gray wolf', variant)
    const flank = wolf.root.getObjectByName(wolf.root.name + '_flank')
    colors.add(flank.geometry.attributes.color.getX(0))
    assert.ok(flank.material.bumpMap)
  }
  assert.equal(colors.size, 4)
  const live = wildlife('Gray wolf'),
    guide = wildlife('Gray wolf')
  const skin = (actor) => actor.root.getObjectByName('Graywolf_legFrontR').geometry.attributes.position.array
  const before = skin(live).slice()
  guide.walk(0.4)
  assert.notDeepEqual(skin(guide), before)
  assert.deepEqual(skin(live), before)
})

test('flight feathers follow articulated shoulders and wrists through a full wingbeat', () => {
  for (const name of raptors) {
    const rig = wildlife(name)
    const tips = []
    for (const phase of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      rig.pose({ clock: 0.2, flap: 1, phase })
      checkModel(rig.root)
      const pair = rig.wings.map(({ hand }) => hand.localToWorld(new Vector3(0, 0, 0.54)))
      assert.ok(pair[0].z < -0.58 && pair[1].z > 0.58)
      assert.ok(Math.abs(pair[0].y - pair[1].y) < 0.1)
      tips.push(pair[0])
    }
    assert.ok(tips[1].y - tips[3].y > 0.8)
    assert.ok(tips[0].distanceTo(tips[2]) > 0.23)
    rig.pose({ clock: 3, bank: 0.57, look: -0.32, climb: 0.38 })
    checkModel(rig.root)
    assert.ok(Math.abs(rig.skull.rotation.x + rig.body.rotation.x) < 0.2)
  }
})

// Each race pose (#166) at three phases: in, held and out. The rifle poses need a rig with a
// Rifle bone; the solver without one keeps the skiing pose at the range.
const ski = { speed: 0, turn: 0, tuck: 0, air: null, phase: 'ski', elapsed: 30 }
const racePoses = {
  ...Object.fromEntries(
    Object.keys(FALLS).map((cause) => [
      'fall ' + cause,
      [0.2, 0.9, 1.75].map((t) => ({ down: { cause, t, recovery: 2 } })),
    ]),
  ),
  ...Object.fromEntries(
    [-1, 1].flatMap((side) => [
      ['bump ' + side, [0.05, 0.1, 0.4].map((t) => ({ jostle: { t, side } }))],
      ['shove ' + side, [0.05, 0.2, 0.6].map((t) => ({ shove: { t, side } }))],
      ['look back ' + side, [0.15, 0.9, 1.75].map((t) => ({ glance: { t, side } }))],
    ]),
  ),
  start: [2.5, 1.5, 0.2].map((count) => ({ phase: 'count', count, elapsed: 0 })),
  push: [0.1, 0.5, 1.1].map((elapsed) => ({ elapsed, speed: 9 })),
  cheer: [0.1, 0.3, 2].map((after) => ({ phase: 'done', after, mood: 1 })),
  slump: [0.1, 0.3, 2].map((after) => ({ phase: 'done', after, mood: -1 })),
}
const rifleStates = {
  unsling: [15.8, 15.5, 15.3].map((clock) => ({ phase: 'range', clock, cooldown: 0 })),
  shoot: [0.2, 0.15, 0.02].map((cooldown) => ({ phase: 'range', clock: 12, cooldown })),
  sling: [0.7, 0.4, 0.05].map((clock) => ({ phase: 'leaving', clock })),
}
const angle = (a, b, c) => a.clone().sub(b).angleTo(c.clone().sub(b))
function checkLimits(frame, name) {
  for (const p of frame.limbs) {
    for (const [a, b, length] of [
      [p.hip, p.knee, bones.thigh],
      [p.knee, p.ankle, bones.shin],
      [p.shoulder, p.elbow, bones.upper],
      [p.elbow, p.palm, bones.fore],
    ])
      assert.ok(Math.abs(a.distanceTo(b) - length) < 1e-4, name)
    // Knees never hyperextend or fold past 150 degrees; elbows likewise past 165.
    const knee = angle(p.hip, p.knee, p.ankle)
    const elbow = angle(p.shoulder, p.elbow, p.palm)
    assert.ok(knee > Math.PI - (150 * Math.PI) / 180 - 1e-6 && knee <= Math.PI, name + ' knee')
    assert.ok(elbow > Math.PI - (165 * Math.PI) / 180 - 1e-6 && elbow <= Math.PI, name + ' elbow')
  }
  for (const v of [frame.hips, ...frame.limbs.flatMap((p) => [p.palm, p.ski])])
    assert.ok([v.x, v.y, v.z].every(Number.isFinite), name)
}

test('every race pose holds the rig, its limb lengths and joint limits at three phases', async () => {
  const rider = await loadSkier()
  assert.equal(rider.rig.rifle, true)
  // rider.pose fills one frame in place, so keep copies.
  const pose = rider.pose(ski, 1)
  const still = { hips: pose.hips.clone(), torso: pose.torso.clone() }
  for (const [name, states] of Object.entries(racePoses)) {
    const frames = states.map((state, i) => {
      checkPose(rider, { ...ski, ...state }, 1 + i)
      const frame = motion({ ...ski, ...state }, 1 + i)
      checkLimits(frame, name)
      return frame
    })
    // The held phase differs from plain skiing.
    assert.ok(frames[1].hips.distanceTo(still.hips) > 0.01 || !frames[1].torso.equals(still.torso), name)
  }
  // Lying down rolls the body over and lowers it onto the snow, then the rider stands.
  for (const cause of Object.keys(FALLS)) {
    const lying = motion({ ...ski, down: { cause, t: 1, recovery: 2 } }, 1)
    assert.ok(lying.sink > 0.5 && lying.act.lie > 0.99, cause)
    const up = motion({ ...ski, down: { cause, t: 2, recovery: 2 } }, 1)
    assert.ok(up.sink < 1e-9 && up.act.lie < 1e-9, cause)
  }
  for (const [name, states] of Object.entries(rifleStates))
    for (const [i, state] of states.entries()) {
      checkPose(rider, { ...ski, ...state }, 1 + i)
      const frame = motion({ ...ski, ...state }, 1 + i, null, undefined, { rifle: true })
      checkLimits(frame, name)
      // Without a Rifle bone the rig keeps its skiing pose at the range.
      const bare = motion({ ...ski, ...state }, 1 + i)
      assert.equal(bare.act.sling + bare.act.aim + bare.act.recoil, 0)
    }
  const aimed = motion({ ...ski, phase: 'range', clock: 12, cooldown: 0 }, 1, null, undefined, {
    rifle: true,
  })
  assert.ok(aimed.act.aim === 1 && aimed.act.sling === 1)
  const shot = motion({ ...ski, phase: 'range', clock: 12, cooldown: 0.17 }, 1, null, undefined, {
    rifle: true,
  })
  assert.ok(shot.act.recoil > 0.5)
})

// The rifle's vertices, and the head's, where this frame's pose puts them in the skier's frame.
function skinned(rider, bone) {
  const body = rider.sides[0].foot.parent
  const out = []
  rider.root.updateMatrixWorld(true)
  rider.root.traverse((m) => {
    if (!m.isSkinnedMesh) return
    const i = m.skeleton.bones.findIndex((b) => b.name === bone)
    const { skinIndex, skinWeight, position } = m.geometry.attributes
    const used = new Set(m.geometry.index.array)
    for (const k of used)
      if (skinIndex.getX(k) === i && skinWeight.getX(k) > 0.99) {
        const p = new Vector3().fromBufferAttribute(position, k)
        out.push(body.worldToLocal(m.localToWorld(m.applyBoneTransform(k, p))))
      }
  })
  return out
}
const nearest = (points, p) => Math.min(...points.map((q) => q.distanceTo(p)))

test('at the range the rifle leaves the back for the hands, clears the head and goes back', async () => {
  const rider = await loadSkier()
  const bone = rider.root.getObjectByName('Rifle')
  const carried = { position: bone.position.clone(), quaternion: bone.quaternion.clone() }
  // Aimed, the grip and the fore-end are in the palms.
  const aim = rider.pose({ ...ski, phase: 'range', clock: 12, cooldown: 0 }, 1)
  const rifle = skinned(rider, 'Rifle')
  for (const hand of aim.limbs) assert.ok(nearest(rifle, hand.palm) < 0.03, 'a palm on the rifle')
  // On its way off the back and on again it never passes through the head.
  const states = [
    ...Array.from({ length: 36 }, (_, j) => ({ phase: 'range', clock: 16 - j / 50, cooldown: 0 })),
    ...Array.from({ length: 36 }, (_, j) => ({ phase: 'leaving', clock: 0.8 - j / 50 })),
  ]
  for (const state of states) {
    rider.pose({ ...ski, ...state }, 1)
    const head = skinned(rider, 'Head').filter((_, i) => i % 4 === 0)
    const clear = Math.min(
      ...skinned(rider, 'Rifle')
        .filter((_, i) => i % 3 === 0)
        .map((p) => nearest(head, p)),
    )
    assert.ok(clear > 0.05, JSON.stringify(state) + ' ' + clear)
  }
  // Out of the range it rides on the back exactly as worn.
  rider.pose(ski, 1)
  assert.ok(bone.position.equals(carried.position) && bone.quaternion.equals(carried.quaternion))
  // The rifle's pose is one frame's: after any other pose, the same state places it the same.
  const half = { ...ski, phase: 'range', clock: 15.6, cooldown: 0 }
  rider.pose(half, 1)
  const once = bone.matrix.clone().compose(bone.position, bone.quaternion, bone.scale)
  rider.pose({ ...ski, phase: 'range', clock: 12, cooldown: 0.1 }, 2)
  rider.pose(half, 1)
  const again = bone.matrix.clone().compose(bone.position, bone.quaternion, bone.scale)
  assert.ok(once.equals(again))
})

test('race poses blend in and out without a jump', () => {
  const step = 1 / 240
  for (const [name, at] of [
    ['fall', (t) => ({ down: { cause: 'landing', t, recovery: 2 } })],
    ['bump', (t) => ({ jostle: { t, side: 1 } })],
    ['look back', (t) => ({ glance: { t, side: -1 } })],
    ['cheer', (t) => ({ phase: 'done', after: t })],
  ]) {
    let last = null
    for (let t = 0; t < 2; t += step) {
      const frame = motion({ ...ski, ...at(t) }, 1)
      if (last) {
        const at = name + ' at ' + t.toFixed(3)
        assert.ok(frame.hips.distanceTo(last.hips) < 0.03, at)
        assert.ok(Math.abs(frame.sink - last.sink) < 0.03, at)
        // A tumble turns fast, never backwards, and a whole turn ends where it began.
        assert.ok(frame.pivot.angleTo(last.pivot) < 0.12, at)
        for (const i of [0, 1]) assert.ok(frame.limbs[i].palm.distanceTo(last.limbs[i].palm) < 0.05, at)
      }
      last = frame
    }
  }
  // A countdown crouch hands over to the push at Go.
  const crouched = motion({ ...ski, phase: 'count', count: 0, elapsed: 0 }, 1)
  const pushing = motion({ ...ski, elapsed: 0 }, 1)
  assert.ok(crouched.hips.distanceTo(pushing.hips) < 0.02)
  for (const i of [0, 1]) assert.ok(crouched.limbs[i].palm.distanceTo(pushing.limbs[i].palm) < 0.02)
  // A look back turns the head towards the rider on that side: +1 is the right, +x.
  const forward = new Vector3()
  for (const side of [-1, 1]) {
    const f = motion({ ...ski, glance: { t: 0.8, side } }, 1)
    forward.set(0, 0, -1).applyQuaternion(f.torso.clone().multiply(f.head))
    assert.ok(Math.sign(forward.x) === side && Math.abs(forward.x) > 0.5)
  }
  assert.equal(acts({ ...ski }).push, 0)
  assert.ok(BLEND.fall < 2)
})

test('seeking back to a race pose gives the same pose', async () => {
  const rider = await loadSkier()
  const sample = (state) => {
    const frame = rider.pose({ ...ski, ...state }, 1)
    rider.root.updateMatrixWorld(true)
    return [frame.hips.clone(), rider.root.getObjectByName('GripR').getWorldPosition(new Vector3())]
  }
  for (const states of Object.values(racePoses)) {
    const first = sample(states[1])
    sample(states[2])
    sample(states[0])
    const again = sample(states[1])
    assert.ok(first[0].equals(again[0]) && first[1].equals(again[1]))
  }
})

// The issue's start budget: motion() allocates no more per call than 15.7 KB, in any pose.
test('motion allocates under 15.7 KB per call in every race pose', () => {
  const script = `
    import { motion, motionFrame } from ${JSON.stringify(new URL('../src/motion.js', import.meta.url).href)}
    const out = motionFrame()
    const rig = { rifle: true }
    const states = ${JSON.stringify([ski, ...[...Object.values(racePoses), ...Object.values(rifleStates)].map((s) => ({ ...ski, ...s[1] }))])}
    let worst = 0
    for (const state of states) {
      for (let i = 0; i < 300; i++) motion(state, i / 60, null, out, rig)
      globalThis.gc()
      const before = process.memoryUsage().heapUsed
      for (let i = 0; i < 300; i++) motion(state, i / 60, null, out, rig)
      worst = Math.max(worst, (process.memoryUsage().heapUsed - before) / 300)
    }
    console.log(worst)`
  const run = spawnSync(
    process.execPath,
    ['--expose-gc', '--max-semi-space-size=64', '--input-type=module', '-e', script],
    { encoding: 'utf8' },
  )
  assert.equal(run.status, 0, run.stderr)
  const bytes = Number(run.stdout.trim())
  assert.ok(bytes > 0 && bytes < 15.7 * 1024, bytes + ' bytes per call')
})

test('a tape restores each pose input as it runs on between frames', () => {
  const live = {
    ...Object.fromEntries(skierFields.map((k) => [k, 0])),
    ...ski,
    weight: { value: 0, velocity: 0 },
    contact: null,
    impact: null,
    ruleset: { falls: true },
    clock: 15.6,
    cooldown: 0.2,
    jostle: { t: 0.05, side: -1 },
    glance: { t: 0.3, side: 1 },
    shove: { t: 0.1, side: 1 },
    after: 0,
    mood: -1,
  }
  for (const phase of ['range', 'leaving', 'done']) {
    const frame = { t: 4, ...capture({ ...live, phase }, null, 4) }
    for (const dt of [0, 0.1, 0.35]) {
      const state = restore(frame, frame, 0, 4 + dt)
      const running = phase === 'range' || phase === 'leaving'
      const expected = {
        ...live,
        phase,
        clock: live.clock - (running ? dt : 0),
        cooldown: Math.max(0, live.cooldown - dt),
        jostle: { ...live.jostle, t: live.jostle.t + dt },
        glance: { ...live.glance, t: live.glance.t + dt },
        shove: { ...live.shove, t: live.shove.t + dt },
        after: phase === 'done' ? dt : 0,
      }
      for (const rifle of [false, true]) {
        const got = acts(state, rifle)
        for (const [k, v] of Object.entries(acts(expected, rifle)))
          assert.ok(Math.abs(got[k] - v) < 1e-9, phase + ' ' + dt + ' ' + k)
      }
    }
  }
  // A rules 2 frame keeps a shove only while it lasts.
  const still = capture({ ...live, phase: 'ski', shove: null }, null, 4)
  assert.ok(!('shove' in still))
  assert.equal(restore({ t: 4, ...still }, { t: 4, ...still }, 0, 4.1).shove, null)
  // Rules 1 frames carry none of these; the tape keeps the range's clocks, which place the rifle,
  // as marks beside its frames.
  const plain = { ...live, ruleset: { falls: false } }
  for (const phase of ['ski', 'range', 'leaving']) {
    const frame = capture({ ...plain, phase }, null, 4)
    for (const k of ['clock', 'cooldown', 'jostle', 'glance', 'shove', 'after', 'mood'])
      assert.ok(!(k in frame), k)
  }
  for (const phase of ['range', 'leaving']) {
    const marks = rangeMarks()
    markRange(marks, { ...plain, phase }, 4, false)
    for (const dt of [0, 0.1, 0.35]) {
      const frame = { t: 4, ...capture({ ...plain, phase }, null, 4) }
      const got = acts({ ...restore(frame, frame, 0, 4 + dt), ...rangeClocks(marks, 4 + dt, phase) }, true)
      const expected = acts(
        {
          ...ski,
          phase,
          clock: live.clock - dt,
          cooldown: phase === 'range' ? Math.max(0, live.cooldown - dt) : live.cooldown,
        },
        true,
      )
      for (const k of ['sling', 'aim', 'recoil']) assert.ok(Math.abs(got[k] - expected[k]) < 1e-9, phase + k)
    }
  }
})
test('every skinned mesh stays inside its bounds through carves, landings and all eight tricks', async () => {
  for (const [level] of each) await bounded(await loadSkier(level))
})

async function bounded({ root, pose }) {
  const meshes = []
  root.traverse((obj) => obj.isSkinnedMesh && meshes.push(obj))
  assert.ok(meshes.length > 0)
  const ski = { turn: 0, tuck: 0, landing: 0, speed: 27, v: 0 }
  const states = [
    [{ ...ski, turn: 1, v: 13 }, 1],
    [{ ...ski, turn: -1, tuck: 1, v: -13 }, 1],
    [{ ...ski, braking: 1 }, 1],
    [{ ...ski, impact: { t: 0.12, speed: 30 } }, 2],
  ]
  for (const [type, move] of Object.entries(moves))
    for (const side of [-1, 1]) {
      const air = flight(30, { large: true }, true, 4.5, 180)
      air.rot.push({ type, t: 0.7, end: 0.7 + move.duration, side })
      for (let j = 0; j <= 8; j++) {
        const t = 0.7 + (move.duration * j) / 8
        states.push([{ ...ski, air: { ...air, t } }, t])
      }
    }
  // The race poses (#166): falls roll and lower the body, cheers raise the arms.
  for (const poses of Object.values(racePoses))
    for (const state of poses) states.push([{ ...ski, phase: 'ski', elapsed: 30, ...state }, 1])
  // The rifle swings up beside the head on its way into the hands.
  for (let j = 0; j <= 12; j++)
    states.push([{ ...ski, elapsed: 30, phase: 'range', clock: 16 - j / 20, cooldown: 0 }, 1])
  // The graded range's positions (#321): getting down, lying or standing to shoot, getting up.
  for (const stage of ['prone', 'standing'])
    for (const state of gradedBout(stage).filter((_, i) => i % 6 === 0))
      states.push([{ ...ski, ...state }, 1])
  const vertex = new Vector3()
  const up = new Vector3(0.3, 1, -0.4).normalize()
  for (const [r, t] of states)
    for (const slope of [null, up]) {
      pose(r, t, slope)
      root.updateMatrixWorld(true)
      for (const mesh of meshes) {
        mesh.skeleton.update()
        const bounds = mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld)
        const position = mesh.geometry.attributes.position
        for (let i = 0; i < position.count; i += 3) {
          mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld)
          assert.ok(
            bounds.containsPoint(vertex),
            `${mesh.name} leaves its bounds in ${r.air?.rot[0].type ?? 'a ground pose'}`,
          )
        }
      }
    }
}

// A graded range bout (#321), as one stage's frames of race state: getting into position, held,
// a shot's recoil and bolt, a spare loaded by hand, the top and bottom of a breath, and leaving.
const exitFor = (stage) => exitHold + (stage === 'prone' ? proneExit : 0)
function gradedBout(stage, step = 1 / 40, breaths = true) {
  const pose = (over) => ({ stage, start: 26, exit: 0, bolt: 0.5, breath: 0, load: 0, ...over })
  const at = (phase, clock, extra = {}, over = {}) => ({
    speed: 0,
    turn: 0,
    tuck: 0,
    air: null,
    elapsed: 30,
    phase,
    clock,
    cooldown: 0,
    ...extra,
    rangePose: pose(over),
  })
  const exit = exitFor(stage)
  return [
    ...Array.from({ length: Math.ceil(MAT[stage] / step) + 4 }, (_, j) => at('range', 26 - j * step)),
    ...Array.from({ length: Math.ceil(0.5 / step) }, (_, j) => at('range', 20, { cooldown: 0.5 - j * step })),
    ...Array.from({ length: Math.ceil(1 / step) }, (_, j) => at('range', 19, {}, { load: 1 - j * step })),
    ...(breaths ? [at('range', 18, {}, { breath: 1 }), at('range', 18, {}, { breath: -1 })] : []),
    ...Array.from({ length: Math.ceil(exit / step) + 1 }, (_, j) =>
      at('leaving', exit - j * step, {}, { exit, stay: exit }),
    ),
  ]
}
const aimedAt = (stage) => ({
  ...gradedBout(stage).at(-1),
  phase: 'range',
  clock: 20,
  rangePose: { ...gradedBout(stage)[0].rangePose },
})
// Points of a frame in the skier's turned frame, where the snow is y = 0 at a range.
const turned = (frame, v) => v.clone().applyQuaternion(frame.pivot)

test('a rider lies level on the mat exactly as far as it is in position (#327)', () => {
  for (const stage of ['prone', 'standing'])
    for (const state of gradedBout(stage)) {
      const a = acts(state, true)
      assert.ok(
        Math.abs(rangePosture(state) - a.prone - a.stand) < 1e-9,
        `${stage} ${state.phase} ${state.clock}`,
      )
    }
  assert.equal(rangePosture({ phase: 'ski' }), 0)
})

test('graded range positions hold the rig, the joint limits and the snow in both stages', () => {
  for (const stage of ['prone', 'standing'])
    for (const state of gradedBout(stage)) {
      const name = stage + ' ' + state.phase + ' ' + state.clock.toFixed(3)
      const frame = motion(state, 1, null, undefined, { rifle: true })
      checkLimits(frame, name)
      for (const p of frame.limbs) {
        // Joint centres stay at least a limb's radius above the snow; the skis and pole baskets
        // rest on it, never below.
        for (const [v, radius] of [
          [p.knee, 0.045],
          [p.elbow, 0.04],
          [p.palm, 0.035],
          [p.hip, 0.08],
          [p.ankle, 0.08],
        ])
          assert.ok(turned(frame, v).y > radius - 1e-3, name + ' ' + turned(frame, v).y)
        assert.ok(turned(frame, p.ski).y > -1e-6, name)
        const basket = new Vector3(0, -1.32, 0).applyQuaternion(p.grip).add(p.palm)
        assert.ok(turned(frame, basket).y > -1e-3, name + ' basket')
      }
      // A rig without a rifle keeps its skiing pose at the range, as before.
      const bare = motion(state, 1)
      for (const k of ['sling', 'aim', 'recoil', 'graded', 'prone', 'stand', 'bolt', 'breath', 'reload'])
        assert.equal(bare.act[k], 0, k)
    }
  // Held, prone lies low on both elbows; standing stands tall, turned side on with the feet
  // across the line of fire; both aim down the range (-z), the head looking along the barrel.
  const lying = motion(aimedAt('prone'), 1, null, undefined, { rifle: true })
  assert.equal(lying.act.prone, 1)
  assert.ok(turned(lying, lying.hips).y < 0.2)
  for (const p of lying.limbs) assert.ok(turned(lying, p.elbow).y < 0.12, 'elbow down')
  for (const p of lying.limbs)
    assert.ok(turned(lying, p.ski).z > turned(lying, lying.hips).z + 0.6, 'skis behind')
  const standing = motion(aimedAt('standing'), 1, null, undefined, { rifle: true })
  assert.equal(standing.act.stand, 1)
  assert.ok(turned(standing, standing.hips).y > 0.95)
  const [l, r] = standing.limbs.map((p) => turned(standing, p.ski))
  assert.ok(Math.abs(l.x - r.x) < 0.1 && Math.abs(l.z - r.z) > 0.25, 'feet across the line of fire')
  const leftElbow = turned(standing, standing.limbs[0].elbow)
  const leftHip = turned(standing, standing.limbs[0].hip)
  assert.ok(leftElbow.y - leftHip.y < 0.3 && leftElbow.distanceTo(leftHip) < 0.35, 'left elbow on the hip')
  for (const frame of [lying, standing]) {
    const [left, right] = frame.limbs
    const barrel = turned(frame, left.palm.clone().sub(right.palm)).normalize()
    assert.ok(barrel.angleTo(new Vector3(0, 0, -1)) < 0.06, 'barrel down the range')
    const look = turned(
      frame,
      new Vector3(0, 0, -1).applyQuaternion(frame.torso.clone().multiply(frame.head)),
    )
    assert.ok(look.angleTo(new Vector3(0, 0, -1)) < 0.1, 'looking down the range')
  }
  // The breath lifts the chest; the bolt and a spare take the right hand off the grip and back.
  const breath = (b) =>
    motion(
      { ...aimedAt('prone'), rangePose: { ...aimedAt('prone').rangePose, breath: b } },
      1,
      null,
      undefined,
      { rifle: true },
    )
  assert.ok(
    turned(breath(1), breath(1).limbs[0].shoulder).y >
      turned(breath(-1), breath(-1).limbs[0].shoulder).y + 0.005,
  )
  const bolt = motion({ ...aimedAt('standing'), cooldown: 0.2 }, 1, null, undefined, { rifle: true })
  assert.ok(bolt.act.bolt > 0.5 && bolt.limbs[1].palm.distanceTo(standing.limbs[1].palm) > 0.04)
  const spare = motion(
    { ...aimedAt('standing'), rangePose: { ...aimedAt('standing').rangePose, load: 0.5 } },
    1,
    null,
    undefined,
    { rifle: true },
  )
  assert.ok(spare.act.reload > 0.99 && spare.limbs[1].palm.distanceTo(standing.limbs[1].palm) > 0.08)
  // In position by the end of the mat time (#313); up, and the rifle on the back, before the exit
  // hold ends, and up from prone before a held rider skates to the penalty loop (#317).
  for (const stage of ['prone', 'standing']) {
    const settled = { ...aimedAt(stage), clock: 26 - MAT[stage] }
    const a = acts(settled, true)
    assert.ok(a.sling === 1 && a.aim === 1 && a.prone + a.stand === 1, stage)
    const exit = exitFor(stage)
    const gone = acts(
      { ...settled, phase: 'leaving', clock: 0.15, rangePose: { ...settled.rangePose, exit, stay: exit } },
      true,
    )
    assert.ok(gone.sling === 0 && gone.prone + gone.stand === 0, stage)
    // Held for two misses, the rider skates to the loop once it has stayed exit - 2 skate seconds.
    const held = { ...settled.rangePose, exit: exit + 3, stay: exit - 2 * LOOP.skate }
    const skating = acts({ ...settled, phase: 'leaving', clock: 3 + 2 * LOOP.skate, rangePose: held }, true)
    assert.ok(skating.sling === 0 && skating.prone + skating.stand === 0, stage)
  }
  assert.ok(BLEND.getUp <= exitHold + proneExit - 2 * LOOP.skate + 1e-9, 'up from prone at its own pace')
})

test('graded range positions put both hands on the rifle, clear of the head, and repeat on a seek', async () => {
  const rider = await loadSkier()
  const bone = rider.root.getObjectByName('Rifle')
  for (const stage of ['prone', 'standing']) {
    const aimed = aimedAt(stage)
    const frame = rider.pose(aimed, 1)
    const rifle = skinned(rider, 'Rifle')
    for (const hand of frame.limbs)
      assert.ok(nearest(rifle, hand.palm) < 0.03, stage + ' a palm on the rifle')
    // The cheek rests on the stock: the rifle touches the side of the head, never its middle.
    const head = () => skinned(rider, 'Head')
    const centre = (points) => points.reduce((a, b) => a.add(b), new Vector3()).divideScalar(points.length)
    assert.ok(nearest(rifle, centre(head())) > 0.07 && nearest(head(), rifle[0]) < 1, stage)
    assert.ok(Math.min(...rifle.map((p) => nearest(head(), p))) < 0.04, stage + ' cheek on the stock')
    // Through getting down, the bolt, a spare and getting up it never passes through the head, and
    // swings well clear of it on the way off the back and on again.
    for (const state of gradedBout(stage).filter((_, i) => i % 3 === 0)) {
      const frame = rider.pose(state, 1)
      const points = head()
      const swing = skinned(rider, 'Rifle').filter((_, i) => i % 3 === 0)
      const name = stage + ' ' + state.phase + ' ' + state.clock.toFixed(3)
      assert.ok(nearest(swing, centre(points)) > 0.07, name)
      if (frame.act.sling > 0 && frame.act.sling < 0.9) {
        const clear = Math.min(
          ...swing.map((p) =>
            nearest(
              points.filter((_, i) => i % 4 === 0),
              p,
            ),
          ),
        )
        assert.ok(clear > 0.05, name + ' ' + clear)
      }
    }
    // One frame's state gives one pose, whatever was posed before: seeking back lands on it.
    const sample = (state) => {
      const f = rider.pose(state, 1)
      rider.root.updateMatrixWorld(true)
      return [
        f.hips.clone(),
        f.pivot.clone(),
        rider.root.getObjectByName('GripL').getWorldPosition(new Vector3()),
        rider.root.getObjectByName('GripR').getWorldPosition(new Vector3()),
        bone.getWorldPosition(new Vector3()),
      ]
    }
    const bout = gradedBout(stage)
    for (const k of [10, 40, 60, bout.length - 30]) {
      const first = sample(bout[k])
      sample(bout.at(-1))
      sample(bout[0])
      sample(bout[k + 7])
      const again = sample(bout[k])
      for (const [i, v] of first.entries()) assert.ok(v.equals(again[i]), stage + ' ' + k + ' ' + i)
    }
  }
})

test('graded range positions blend without a jump', () => {
  for (const stage of ['prone', 'standing']) {
    let last = null
    for (const state of gradedBout(stage, 1 / 240, false)) {
      const frame = motion(state, 1, null, undefined, { rifle: true })
      if (last && state.phase === last.phase) {
        const at = stage + ' ' + state.phase + ' ' + state.clock.toFixed(3)
        assert.ok(frame.hips.distanceTo(last.hips) < 0.03, at)
        assert.ok(frame.pivot.angleTo(last.pivot) < 0.05, at)
        for (const i of [0, 1]) assert.ok(frame.limbs[i].palm.distanceTo(last.palms[i]) < 0.05, at)
      }
      last = {
        phase: state.phase,
        hips: frame.hips.clone(),
        pivot: frame.pivot.clone(),
        palms: frame.limbs.map((p) => p.palm.clone()),
      }
    }
  }
})

test('a graded tape restores the range pose inputs between frames (#321)', () => {
  // Its frames carry them, and acts() reads the same weights from a restored frame as live.
  const state = {
    ...Object.fromEntries(skierFields.map((k) => [k, 0])),
    ...ski,
    weight: { value: 0, velocity: 0 },
    contact: null,
    impact: null,
    ruleset: { falls: true },
    after: 0,
    mood: 1,
  }
  for (const bout of [gradedBout('prone'), gradedBout('standing')])
    for (const live of bout.filter((_, i) => i % 5 === 0)) {
      const a = { t: 4, ...capture({ ...state, ...live }, null, 4) }
      const b = {
        t: 4.1,
        ...capture(
          { ...state, ...live, rangePose: { ...live.rangePose, breath: live.rangePose.breath + 0.1 } },
          null,
          4.1,
        ),
      }
      const got = restore(a, b, 0.5, 4.05)
      assert.ok(Math.abs(got.rangePose.breath - live.rangePose.breath - 0.05) < 1e-9)
      const expected = acts(
        {
          ...live,
          clock: live.clock - 0.05,
          cooldown: Math.max(0, live.cooldown - 0.05),
          rangePose: got.rangePose,
        },
        true,
      )
      const restored = acts(got, true)
      for (const [k, v] of Object.entries(expected)) assert.ok(Math.abs(restored[k] - v) < 1e-9, k)
    }
  // Frames of other rules carry none.
  assert.ok(!('rangePose' in capture({ ...state, phase: 'range', clock: 12, cooldown: 0 }, null, 4)))
})

// The group's poses (#352): the joints reach what the pose asks for, and nothing passes through
// the bench, whose top is 0.49 m over the cabin floor, or the ground.
test('the seated and huddle poses keep joint reach and clear the bench and the ground', async () => {
  const rider = await loadSkier(2)
  for (const [kind, spec] of Object.entries(STILLS)) {
    const frame = rider.set(still(kind))
    checkModel(rider.root)
    for (const [i, suffix] of ['L', 'R'].entries()) {
      const p = frame.limbs[i]
      const bone = (name) => rider.root.getObjectByName(name + suffix).getWorldPosition(new Vector3())
      for (const [name, target] of Object.entries({
        Thigh: p.hip,
        Shin: p.knee,
        Boot: p.ankle,
        Arm: p.shoulder,
        Forearm: p.elbow,
        Grip: p.palm,
      }))
        assert.ok(bone(name).distanceTo(target) < 1e-5, kind + ' ' + name + suffix)
      // joint() pulls a target beyond reach in, so an ankle or palm that stayed put was reached.
      const mine = (v) => (Array.isArray(v[0]) ? v[i] : [(i ? 1 : -1) * v[0], v[1], v[2]])
      assert.ok(p.ankle.distanceTo(new Vector3(...mine(spec.ankle))) < 1e-9, kind + ' ankle')
      const palm = new Vector3(...mine(spec.palm)).add(frame.hips)
      assert.ok(p.palm.distanceTo(palm) < 1e-9, kind + ' palm')
      assert.ok(Math.abs(p.hip.distanceTo(p.knee) - bones.thigh) < 1e-6)
      assert.ok(Math.abs(p.knee.distanceTo(p.ankle) - bones.shin) < 1e-6)
      // Off the ground, but for the knees and toes a kneeler presses into the snow.
      assert.ok(p.knee.y > 0.04 && p.ankle.y > 0.15, kind)
      // Seated, the thighs lie on the bench and the shins hang in front of it.
      if (kind === 'seated' || kind === 'pilot') {
        assert.ok(frame.hips.y > 0.49 + 0.06 && p.knee.y > 0.49 + 0.06, kind)
        assert.ok(p.knee.z < -0.28 && p.ankle.z < -0.28, kind)
      }
    }
    const top = rider.root.getObjectByName('Head').getWorldPosition(new Vector3()).y + 0.17
    // Under the cabin roof seated; well under the blades outside.
    assert.ok(top < (kind === 'crouched' ? 1.5 : 1.42), kind + ' ' + top)
  }
})
