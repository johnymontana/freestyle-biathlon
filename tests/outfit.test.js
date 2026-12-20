import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { natureLoader } from '../src/nature.js'
import { levels, skier } from '../src/rider.js'
import { CARRY, PLAIN, STYLES, swell, wear } from '../src/outfit.js'
import { SILHOUETTES, cast } from '../src/rivals/personas.js'

async function model() {
  const bytes = await readFile(new URL('../src/assets/models/skier.glb', import.meta.url))
  const { scene } = await natureLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  return scene
}

const triangles = (root) => {
  let n = 0
  root.traverse((m) => m.isMesh && (n += m.geometry.index.count / 3))
  return n
}

test('every outline the cast can choose is one the model and wear() can dress', () => {
  for (const kind of ['build', 'headwear', 'pack'])
    assert.deepEqual(Object.keys(STYLES[kind]).sort(), [...SILHOUETTES[kind]].sort(), kind)
  assert.deepEqual(Object.keys(CARRY).sort(), [...SILHOUETTES.pack].sort())
  const outlines = new Set(cast.map((p) => JSON.stringify(p.silhouette)))
  assert.equal(outlines.size, cast.length, 'twelve riders, twelve outlines')
})

test('each level of the model carries every part', async () => {
  const scene = await model()
  const names = new Set()
  scene.traverse((m) => m.isSkinnedMesh && names.add(m.name))
  const every = new Set(Object.values({ ...STYLES.headwear, ...STYLES.pack }).flat())
  for (const level of levels) {
    const found = new Set()
    for (const name of names) {
      const [base, part] = name.split('-')
      if (part && (level === null ? !levels.includes(base) : base === level)) found.add(part)
    }
    assert.deepEqual([...found].sort(), [...every].sort(), String(level))
  }
})

test('each rider wears its own parts at every level, within the full skier budget', async () => {
  const scene = await model()
  const plain = triangles(skier(null, clone(scene), 0).root)
  // #165: no rider costs more than the skier before outlines, 74,862 triangles up close.
  assert.equal(plain, 74862)
  for (const p of cast) {
    for (const level of [0, 1, 2]) {
      const rider = skier(null, clone(scene), level, p.silhouette)
      const count = triangles(rider.root)
      if (level === 0) assert.ok(count <= plain, `${p.id} ${count}`)
      // No part mesh is left beside its base, and the base indexes only what this rider wears.
      rider.root.traverse((m) => assert.ok(!m.isMesh || !m.name.includes('-'), m.name))
      const bare = skier(null, clone(scene), level, { ...p.silhouette, headwear: 'helmet', pack: 'none' })
      const helmet = skier(null, clone(scene), level, { ...p.silhouette, pack: 'none' })
      if (p.silhouette.headwear !== 'helmet')
        assert.notEqual(triangles(helmet.root), triangles(bare.root), `${p.id} level ${level} headwear`)
      if (p.silhouette.pack !== 'none')
        assert.ok(count > triangles(helmet.root), `${p.id} level ${level} pack`)
    }
  }
})

test('wear() redresses a skier, sets its build and carries the rifle with its back', async () => {
  const scene = await model()
  const rider = skier(null, clone(scene))
  const rifle = rider.root.getObjectByName('Rifle')
  const rest = rifle.position.clone()
  const builds = () => {
    const values = new Set()
    rider.root.traverse(
      (m) => m.material?.userData?.livery && values.add(m.material.userData.livery.build.value),
    )
    return [...values]
  }
  assert.deepEqual(builds(), [0])
  const juno = cast.find((p) => p.silhouette.pack === 'hip' && p.silhouette.build === 'lean')
  wear(rider.root, juno.silhouette)
  assert.deepEqual(builds(), [STYLES.build.lean])
  assert.ok(triangles(rider.root) < 74862)
  // Without the vest the rifle sits closer to the back.
  assert.ok(rifle.position.distanceTo(rest) > 0.05)
  wear(rider.root, PLAIN)
  assert.equal(triangles(rider.root), 74862)
  assert.ok(rifle.position.distanceTo(rest) < 1e-9)
  assert.deepEqual(builds(), [0])
})

test('the build widens the trunk and limbs, and leaves the neck, hands and boots', async () => {
  const scene = await model()
  const rider = skier(null, clone(scene))
  let mesh = null
  rider.root.traverse((m) => m.isSkinnedMesh && (mesh ??= m))
  const { bones, boneInverses } = mesh.skeleton
  const at = (name) => {
    const i = bones.findIndex((b) => b.name === name)
    const rest = boneInverses[i].clone().invert().premultiply(mesh.bindMatrixInverse)
    return [i, new Vector3().setFromMatrixPosition(rest)]
  }
  const [torso, chest] = at('Torso')
  const [, head] = at('Head')
  // A point on the side of the chest moves out for a broad rider and in for a lean one.
  const side = chest
    .clone()
    .lerp(head, 0.3)
    .add(new Vector3(0.17, 0, 0))
  assert.ok(swell(torso, side, 1).x > 0.01)
  assert.ok(swell(torso, side, -0.8).x < -0.01)
  // The neck keeps its fit.
  assert.ok(swell(torso, head.clone().add(new Vector3(0.06, 0, 0)), 1).length() < 1e-6)
  for (const [bone, end] of [
    ['ShinL', 'BootL'],
    ['ForearmL', 'GripL'],
  ]) {
    const [i] = at(bone)
    const [, tip] = at(end)
    assert.ok(swell(i, tip.clone().add(new Vector3(0, 0, 0.05)), 1).length() < 1e-6, bone)
  }
})
