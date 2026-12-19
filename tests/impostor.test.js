import test from 'node:test'
import assert from 'node:assert/strict'
import { detailAt, switchDistances } from '../src/rider.js'
import { poseCell, poses } from '../src/impostor.js'

test('each rider state picks the atlas cell drawn nearest its turn and tuck', () => {
  const cell = (state) => poses[poseCell(state)].state
  assert.deepEqual(cell({ turn: 0, tuck: 0 }), { turn: 0, v: 0, tuck: 0 })
  assert.equal(cell({ turn: -0.3, tuck: 0 }).turn, -0.45)
  assert.equal(cell({ turn: 0.8, tuck: 1 }).turn, 0.9)
  assert.equal(cell({ turn: 0.8, tuck: 1 }).tuck, 1)
  assert.equal(cell({ turn: 3 }).turn, 0.9)
  assert.equal(poseCell({ turn: 0, air: {} }), poses.length - 1)
  assert.ok(poses[poses.length - 1].state.air)
})

test('detail falls with distance and pixels, and a rider in the air keeps geometry', () => {
  const [one, two, card] = switchDistances
  assert.equal(detailAt(one - 0.1, 60, 1080), 0)
  assert.equal(detailAt(one, 60, 1080), 1)
  assert.equal(detailAt(two, 60, 1080), 2)
  assert.equal(detailAt(card, 60, 1080), 3)
  assert.equal(detailAt(card * 2, 60, 1080, true), 2)
  // Half the pixels or a wider view shows the same outline from nearer.
  assert.equal(detailAt(one / 2, 60, 540), 1)
  assert.equal(detailAt(two * 0.8, 72, 1080), 2)
  assert.equal(detailAt(two * 0.8, 50, 1080), 1)
})
