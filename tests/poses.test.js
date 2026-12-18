import test from 'node:test'
import assert from 'node:assert/strict'
import { skier } from '../src/rider.js'
import { wildlife } from '../src/models.js'
import { species, raptors } from '../src/wildlife.js'
import { Vector3 } from 'three'
import { moves, flight } from '../src/freestyle.js'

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
test('all trick poses and transitions have finite transforms and garment geometry', () => {
  const rider = skier(null)
  const state = { speed: 30, turn: -0.9, tuck: 1, landing: 0, air: null }
  rider.pose(state, 0)
  checkModel(rider.root)
  for (const [type, m] of Object.entries(moves)) {
    const a = (state.air = flight(30, { large: true }, true, 4.5, 180))
    a.rot.push({ type, t: 1, end: 1 + m.duration, side: -1 })
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      a.t = 1 + f * m.duration
      rider.pose(state, a.t)
      checkModel(rider.root)
    }
  }
  state.air = null
  state.landing = 1
  rider.pose(state, 6)
  checkModel(rider.root)
})
test('each winter species has a valid animated gait in world space', () => {
  for (const name of species) {
    const animal = wildlife(name)
    for (const time of [0, 0.25, 0.5, 0.75]) {
      animal.walk(time)
      checkModel(animal.root)
    }
  }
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
