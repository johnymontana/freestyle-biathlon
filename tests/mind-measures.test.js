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
  assert.equal(out.mapLaneChanges, 0)
  assert.equal(out.payoffTacticChanges, 0)
  assert.equal(out.movesShare, 0.4)
  assert.equal(out.lateShare, 0.2)
  assert.equal(out.skipped, 1)
  assert.deepEqual(moveSummary(null), Object.fromEntries(Object.keys(out).map((key) => [key, null])))
})

test('map and payoff changes exclude unused routes, rule matches and infeasible tactics', () => {
  const rider = { id: 'a', race: { lateral: 0 } }
  const heat = { riders: [rider, { id: 'b' }], ticks: 1, clock: 0 }
  const b = brain()
  const brains = new Map([[rider.id, b]])
  const moves = watchMoves(brains)
  const route = { rider: 'a', t: 0, target: null, tactic: 'settle', lane: 2.5, expiry: 1, reason: 'map' }
  const learned = { ...route, target: 'b', lane: null, reason: 'payoff' }
  const log = [route, route, { ...route, lane: 0 }, learned, learned, learned].map((it, i) => ({
    ...it,
    tick: i + 1,
  }))
  tapedMinds(heat, log, brains)
  for (const { tick } of log) {
    heat.ticks = tick
    b.due(rider, heat)
    const rule = tick === 4 || tick === 6 ? 'shove' : 'settle'
    const view = { balance: 1, canShove: tick !== 6, beside: [{ i: 1 }] }
    for (let i = 0; i < 3; i++) {
      b.inputs(rider, view, heat, rule)
      if (tick !== 2) b.lane(rider, heat) // the rule's own aim masks the second route
    }
  }
  const out = moveSummary([moves(heat, { turns: 8, skipped: 0, late: 0, errors: 0 })])
  assert.equal(out['intent.map'], 3)
  assert.equal(out['intent.payoff'], 3)
  assert.equal(out.mapLaneChanges, 1)
  assert.equal(out.payoffTacticChanges, 1)
  assert.equal(out.mapLaneChangesShare, 0.125)
  assert.equal(out.payoffTacticChangesShare, 0.125)
  assert.equal(out.moves, 2)
})

test('the shortcut comparison counts a piste decision once, only if it changed the tactic', () => {
  const race = { course: { glades: [{ type: 'shortcut', enter: 100 }] }, d: 90, next: 0 }
  const rider = { id: 'a', race }
  const heat = { riders: [rider], ticks: 1, clock: 0 }
  const b = brain()
  const brains = new Map([[rider.id, b]])
  const moves = watchMoves(brains)
  const it = { rider: 'a', t: 0, target: null, tactic: 'conserve', lane: null, expiry: 1, reason: 'piste' }
  tapedMinds(
    heat,
    [
      { ...it, tick: 1 },
      { ...it, tick: 2 },
    ],
    brains,
  )
  for (const choice of ['settle', 'conserve']) {
    b.due(rider, heat)
    for (let i = 0; i < 3; i++)
      assert.equal(b.inputs(rider, { balance: 1 }, heat, choice).inputs.forks, false)
    heat.ticks++
  }
  const out = moveSummary([moves(heat, { turns: 4, skipped: 0, late: 0, errors: 0 })])
  assert.equal(out['intent.piste'], 2)
  assert.equal(out.pisteTacticChanges, 1)
  assert.equal(out.pisteTacticChangesShare, 0.25)
})

test('grudge and respect count executed changes once, including standing down for a teammate', () => {
  const rider = { id: 'a' }
  const heat = { riders: [rider, { id: 'b' }, { id: 'c' }], ticks: 1, clock: 0 }
  const b = brain()
  const brains = new Map([[rider.id, b]])
  const moves = watchMoves(brains)
  const behind = { i: 1, gap: 6 }
  const ahead = { i: 1, gap: 10, across: 0.5 }
  const beside = [{ i: 1, side: 1 }]
  const cases = [
    ['grudge', 'block', 'settle', { behind }],
    ['grudge', 'shove', 'shove', { canShove: true, beside }],
    ['grudge', 'block', 'settle', { behind: { ...behind, i: 2 } }],
    ['respect', 'draft', 'settle', { ahead }],
    ['respect', 'draft', 'draft', { ahead }],
    ['respect', 'settle', 'shove', { canShove: true, beside }],
    ['respect', 'settle', 'block', { behind, hold: { i: 2 } }],
  ]
  const log = cases.map(([reason, tactic], i) => ({
    tick: i + 1,
    t: 0,
    rider: rider.id,
    target: 'b',
    lane: null,
    expiry: 1,
    reason,
    tactic,
  }))
  tapedMinds(heat, log, brains)
  for (const [, , rule, view] of cases) {
    b.due(rider, heat)
    for (let i = 0; i < 3; i++) b.inputs(rider, { balance: 1, ...view }, heat, rule)
    heat.ticks++
  }
  const stats = { turns: 8, skipped: 0, late: 0, errors: 0 }
  const sample = moves(heat, stats)
  assert.equal(sample.grudgeTacticChanges, 1)
  assert.equal(sample.respectTacticChanges, 2)
  assert.equal(sample.tacticChanges, 3)
  const silent = watchMoves(new Map())({ intents: [] }, stats)
  const out = moveSummary([sample, silent])
  assert.equal(out['intent.grudge'], 3)
  assert.equal(out['intent.respect'], 4)
  assert.equal(out.grudgeTacticChangesShare, 1 / 16)
  assert.equal(out.respectTacticChangesShare, 2 / 16)
  assert.equal(out.moves, 3)
})

test('tape replay drops a shortcut veto that reaches the rider too late', () => {
  const fork = { type: 'shortcut', enter: 100 }
  const race = { course: { glades: [fork] }, d: 99, next: 0 }
  const rider = { id: 'a', race }
  const heat = { riders: [rider], ticks: 12, clock: 0.2 }
  const b = brain()
  const brains = new Map([[rider.id, b]])
  const moves = watchMoves(brains)
  const veto = {
    rider: 'a',
    t: 0.2,
    target: null,
    tactic: 'conserve',
    lane: null,
    expiry: 1,
    reason: 'piste',
  }
  tapedMinds(
    heat,
    [
      { ...veto, tick: 12 },
      { ...veto, tick: 13 },
    ],
    brains,
  )
  const inputs = () => b.inputs(rider, { balance: 1 }, heat, 'shove')
  b.due(rider, heat)
  assert.equal(inputs().inputs.forks, false)
  race.d = fork.enter
  assert.equal(inputs(), null, 'a held veto ends at the gate')
  heat.ticks++
  race.d++
  assert.equal(b.due(rider, heat), true)
  assert.equal(inputs(), null, 'a delayed decision cannot suppress a shove')
  assert.equal(moves(heat, { turns: 2 }).pisteTacticChanges, 1)
})
