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
