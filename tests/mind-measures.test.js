import test from 'node:test'
import assert from 'node:assert/strict'
import { watchMoves, moveSummary } from '../scripts/relate/mind-measures.mjs'
import { brain } from '../src/rivals/minded.js'
import { tapedMinds } from '../src/relate/minds.js'

test('only used overrides count, once per turn, with shares over all turns', () => {
  const rider = { id: 'a', race: { lateral: 0 } }
  const heat = { riders: [rider], ticks: 1, clock: 0 }
  const b = brain()
  const brains = new Map([[rider.id, b]])
  const moves = watchMoves(brains)
  const hazard = {
    target: null,
    rider: 'a',
    tick: 1,
    t: 0,
    reason: 'hazard',
    tactic: 'settle',
    lane: 3,
    expiry: 1,
  }
  const recover = {
    target: null,
    lane: null,
    rider: 'a',
    tick: 3,
    t: 0,
    reason: 'recover',
    tactic: 'recover',
    expiry: 1,
  }
  tapedMinds(heat, [hazard, { ...hazard, tick: 2 }, recover, { ...recover, tick: 4 }], brains)
  b.due(rider, heat)
  assert.equal(b.inputs(rider, { lateral: 0 }, heat, 'settle'), null)
  for (let i = 0; i < 10; i++) assert.equal(b.lane(rider, heat), 3)
  heat.ticks++
  b.due(rider, heat) // an aim masks this lane, so the follower never asks for it
  heat.ticks++
  b.due(rider, heat)
  b.inputs(rider, { lateral: 0 }, heat, 'recover')
  heat.ticks++
  b.due(rider, heat)
  b.inputs(rider, { lateral: 0 }, heat, 'settle')
  const out = moveSummary([moves(heat, { turns: 5, skipped: 1, late: 1, errors: 0 })])
  assert.equal(out['intent.hazard'], 2)
  assert.equal(out['intent.hazardShare'], 0.4)
  assert.equal(out.laneChanges, 1)
  assert.equal(out.tacticChanges, 1)
  assert.equal(out.movesShare, 0.4)
  assert.equal(out.lateShare, 0.2)
  assert.equal(out.skipped, 1)
  assert.deepEqual(moveSummary(null), Object.fromEntries(Object.keys(out).map((key) => [key, null])))
})
