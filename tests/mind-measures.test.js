import { rangeTactics, tactics } from '../src/rivals/tactics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  decisions,
  finishTimes,
  learnedFrom,
  lineObserver,
  pairedMoves,
  treeFalls,
  trunksIn,
  watchMoves,
  moveSummary,
} from '../scripts/relate/mind-measures.mjs'
import { brain } from '../src/rivals/minded.js'
import { mind as graphViewMind } from '../src/relate/statements/graph-view.js'
import { dueIntent, LAG, tapedMinds } from '../src/relate/minds.js'
import { intentFrom } from '../src/relate/think.js'

test('a received route holds across sparse turns until replaced or cleared on the tape', () => {
  for (const hz of [60, 90]) {
    const rider = { id: 'a', race: { d: 100, lateral: -5 } }
    const heat = { riders: [rider] }
    const brainA = brain()
    const route = [
      { st: 10, lane: 2 },
      { st: 11, lane: 1 },
    ]
    // Slower than the usual turn cadence and longer than an ordinary
    // intent. Recording can block new turns for several dozen draws.
    const renew = 68 + 2 * hz
    const log = [68, renew].map((tick, i) => {
      const t = tick / hz
      const at = { clock: (tick - LAG) / hz, station: 10, lane: i ? 1 : 2, held: i ? 1 : null }
      const result = intentFrom({ route, beliefs: [], near: [] }, {}, at)
      const pending = { result, due: tick }
      assert.equal(result.lane, -7.5)
      assert.equal(dueIntent(pending, { ticks: tick + hz, clock: t + 1 }), result)
      // A late reply may still be fresh. The age limit never changes
      // which turn counts as late.
      const fresh = dueIntent(pending, { ticks: tick + 1, clock: t + 1 / hz })
      assert.ok(fresh.expiry > t + 2)
      const applied = dueIntent(pending, { ticks: tick, clock: t })
      return { rider: rider.id, tick, t, ...applied }
    })
    const clear = { tick: renew + hz, t: (renew + hz) / hz, rider: rider.id, tactic: null, reason: 'rule' }
    const tape = JSON.parse(JSON.stringify([...log, clear]))
    assert.ok(tape.slice(0, 2).every((entry) => Number.isFinite(entry.expiry)))
    tapedMinds(heat, tape, new Map([[rider.id, brainA]]))
    for (let ticks = 68; ticks <= renew; ticks++) {
      Object.assign(heat, { ticks, clock: ticks / hz })
      brainA.due(rider, heat)
      assert.equal(brainA.lane(rider, heat), -7.5, `tick ${ticks} at ${hz} Hz`)
      rider.race.lateral = -7.5
    }
    assert.deepEqual(heat.intents, log)
    // An arriving rival can interrupt a renewed lane while the intent is live.
    const other = { phase: 'ski', d: 101, lateral: -6.5 }
    heat.riders.push({ id: 'b', race: other })
    assert.equal(brainA.lane(rider, heat), null)
    other.d = 106
    assert.equal(brainA.lane(rider, heat), null)
    other.d = 140
    assert.equal(brainA.lane(rider, heat), -7.5)
    Object.assign(heat, { ticks: clear.tick, clock: clear.t })
    brainA.due(rider, heat)
    assert.equal(brainA.lane(rider, heat), null)
    assert.deepEqual(heat.intents, tape)
  }
})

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
  assert.equal('mapLaneChanges' in out, false)
  assert.equal(out.payoffTacticChanges, 0)
  assert.equal(out.movesShare, 0.4)
  assert.equal(out.lateShare, 0.2)
  assert.equal(out.skipped, 1)
  assert.deepEqual(moveSummary(null), Object.fromEntries(Object.keys(out).map((key) => [key, null])))
})

test('executor diagnostics exclude unused routes, rule matches and infeasible tactics', () => {
  const rider = { id: 'a', race: { lateral: 0, d: 0 } }
  const rival = { id: 'b', race: { phase: 'ski', lateral: 5, d: 0 } }
  const heat = { riders: [rider, rival], ticks: 1, clock: 0 }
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
  assert.equal(out.laneChanges, 1)
  assert.equal(out.payoffTacticChanges, 1)
  assert.equal(out.laneChangesShare, 0.125)
  assert.equal(out.payoffTacticChangesShare, 0.125)
  assert.equal(out.moves, 2)
})

test('the shortcut comparison counts a veto only when it changes fork permission', () => {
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
    for (let i = 0; i < 3; i++) {
      const own = b.inputs(rider, { balance: 1, mode: 'conserve' }, heat, choice)
      if (choice === 'conserve') assert.equal(own, null)
      else assert.deepEqual(own, { name: 'settle', inputs: { forks: false } })
    }
    heat.ticks++
  }
  const out = moveSummary([moves(heat, { turns: 4, skipped: 0, late: 0, errors: 0 })])
  assert.equal(out['intent.piste'], 2)
  assert.equal(out.pisteVetoes, 1)
  assert.equal(out.pisteVetoesShare, 0.25)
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
  const records = { committed: 3, failed: 1, empty: 2, unread: 1, dropped: 4 }
  const stats = { turns: 8, skipped: 0, late: 0, errors: 0, finished: 7, records }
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
  // Every finished turn is in one of the four counts, so a reader can check the commit share.
  assert.equal(out.recordsCommitted + out.recordsFailed + out.recordsEmpty + out.recordsUnread, out.finished)
  assert.equal(out.recordsUnread, 2)
  assert.equal(out.observationsDropped, 8)
  assert.equal(out.commitShare, 0.75)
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
  const inputs = () => b.inputs(rider, { balance: 1, beside: [{ side: -1 }] }, heat, 'shove')
  b.due(rider, heat)
  assert.deepEqual(inputs(), { name: 'shove', inputs: { shove: -1, forks: false } })
  race.d = fork.enter
  assert.equal(inputs(), null, 'a held veto ends at the gate')
  heat.ticks++
  race.d++
  assert.equal(b.due(rider, heat), true)
  assert.equal(inputs(), null, 'a delayed decision cannot suppress a shove')
  assert.equal(moves(heat, { turns: 2 }).pisteVetoes, 1)
})

test('paired moves track ridden lanes once per rider and shared station, independent of reason labels', () => {
  const on = lineObserver()
  const off = lineObserver()
  const skier = (id, d, lateral, line = null) => ({ id, race: { phase: 'ski', d, lateral, line } })
  const a = skier('a', 0, 0)
  const b = skier('b', 0, -10)
  on.each({ riders: [a, b] })
  off.each({ riders: [b, a] })
  on.each({ riders: [skier('b', 1, 5)] }) // same station, later tick
  on.each({ riders: [skier('b', 10, -10), skier('a', 10, 0)] })
  off.each({ riders: [skier('a', 10, 5, { i: 3 }), skier('b', 10, -5)] })
  on.each({ riders: [skier('b', 20, 5)] })
  off.each({ riders: [skier('b', 20, 0)] })
  const all = { ridden: on.ridden, winner: 'b', shortcuts: [], reasons: { map: 0 } }
  const other = { ridden: off.ridden, winner: 'a', shortcuts: ['a@3'] }
  // JSON round trip mimics reading the saved all-on observations.
  const paired = pairedMoves([
    { seed: 7, on: JSON.parse(JSON.stringify(all)), off: other },
    { seed: 3, on: { ...all, reasons: { map: 12 } }, off: all },
  ])
  assert.deepEqual(paired, {
    matchedStations: 9,
    differentLanes: 2,
    differentRiders: 1,
    differentHeats: 1,
    differentShortcuts: 1,
    differentWinners: 1,
    firstLane: { seed: 7, rider: 'b', station: 1, on: 0, off: 2 },
    firstShortcut: { seed: 7, fork: 'a@3', takenWithFeature: false },
  })
})

test('a veto between policy choices preserves a held slingshot without aiming again', () => {
  const race = { course: { glades: [{ type: 'shortcut', enter: 100 }] }, d: 90, next: 0 }
  const rider = { id: 'a', race }
  const heat = { riders: [rider], ticks: 1, clock: 0 }
  const b = brain()
  const it = {
    rider: 'a',
    tick: 2,
    t: 0,
    target: null,
    tactic: 'conserve',
    lane: null,
    expiry: 1,
    reason: 'piste',
  }
  tapedMinds(heat, [it], new Map([['a', b]]))
  const view = { ahead: { i: 1, across: 1 }, lateral: 0, balance: 1 }
  assert.equal(b.inputs(rider, view, heat, 'slingshot'), null)
  heat.ticks++
  assert.ok(b.due(rider, heat))
  const own = b.inputs(rider, { balance: 1, ahead: null }, heat)
  assert.deepEqual(own, { name: 'slingshot', inputs: { ...tactics.slingshot(view), forks: false } })
  for (const choice of ['ease', 'charge']) {
    // An approach preempts the proposed move. A between-draw veto
    // can still change the fork without reviving the previous pass.
    assert.equal(b.inputs(rider, view, heat, choice), null)
    assert.deepEqual(b.inputs(rider, view, heat), {
      name: choice,
      inputs: { ...rangeTactics[choice](view), forks: false },
    })
  }
})

test('a second recovery between draws is compared with the held tactic', () => {
  const rider = { id: 'a', race: { lateral: 0 }, tactic: 'settle' }
  const heat = { riders: [rider], ticks: 1, clock: 0 }
  const b = brain()
  const brains = new Map([[rider.id, b]])
  const moves = watchMoves(brains)
  const it = { rider: 'a', t: 0, target: null, tactic: 'recover', lane: null, expiry: 1, reason: 'recover' }
  tapedMinds(
    heat,
    [
      { ...it, tick: 1 },
      { ...it, tick: 2 },
    ],
    brains,
  )
  for (; heat.ticks <= 2; heat.ticks++) {
    b.due(rider, heat)
    const held = b.inputs(rider, { down: true, lateral: 0 }, heat, heat.ticks === 1 ? 'settle' : undefined)
    rider.tactic = held.name
  }
  assert.equal(moves(heat, { turns: 2 }).tacticChanges, 1)
})

test('finish times are kept by rider to the millisecond, with null for one that did not finish', () => {
  const riders = [
    { id: 'b', finishedAt: 61.23456 },
    { id: 'a', finishedAt: 60 },
    { id: 'c', finishedAt: null },
  ]
  assert.deepEqual(finishTimes(riders), { b: 61.235, a: 60, c: null })
})

// A rider's graph as graph.mind returns one view of it: a trunk and its strikes, [seq, how, t learned].
const view = (trunks, over = {}) => {
  const nodes = [{ id: 1, labels: ['Self'], properties: { id: 'a' } }]
  const edges = []
  for (const { d, x, strikes } of trunks) {
    const place = nodes.push({
      id: nodes.length + 1,
      labels: ['Trunk'],
      properties: { key: d + ':' + x, d, x },
    })
    for (const [seq, how, t] of strikes) {
      const id = nodes.push({ id: nodes.length + 1, labels: ['Strike'], properties: { seq } })
      edges.push({ type: 'AT', start_node: id, end_node: place, properties: {} })
      edges.push({ type: 'LEARNED', start_node: 1, end_node: id, properties: { how, t } })
    }
  }
  return { nodes, edges, ...over }
}
const reading = (views) => {
  const asked = []
  return {
    asked,
    async call(handle, { name }, params) {
      asked.push([handle, name, params.s, params.last < 0])
      return [views[params.s] ?? view([])]
    },
  }
}
const rider = { id: 'a', mind: { handle: 7, stations: 20 } }

test('the trees a rider knew come from its graph, one view after another, the surest way first', async () => {
  const engine = reading({
    0: view([{ d: 40, x: 1, strikes: [[2, 'mark', 5]] }]),
    8: view([
      { d: 100, x: 4, strikes: [[9, 'saw', 8]] },
      {
        d: 90,
        x: 2,
        strikes: [
          [7, 'saw', 7.5],
          [3, 'mark', 6],
          [8, 'crashed', 9],
        ],
      },
    ]),
  })
  assert.deepEqual(await trunksIn(engine, rider), [
    { d: 40, x: 1, source: 'mark', at: 5, strikes: new Set([2]) },
    { d: 90, x: 2, source: 'crashed', at: 6, strikes: new Set([3, 7, 8]) },
    { d: 100, x: 4, source: 'saw', at: 8, strikes: new Set([9]) },
  ])
  assert.deepEqual(
    engine.asked,
    [0, 8, 16].map((s) => [7, 'graph.mind', s, true]),
  )
})

test('a view that may hide a tree or a strike throws and does not undercount', async () => {
  const trees = (n, strikes) => Array.from({ length: n }, (_, i) => ({ d: i, x: 0, strikes: strikes(i) }))
  const reads = (it) => trunksIn(reading({ 8: it }), rider)
  assert.equal((await reads(view(trees(5, (i) => [[i, 'saw', 1]])))).length, 5)
  await assert.rejects(reads(view(trees(6, (i) => [[i, 'saw', 1]]))), /more in the graph of a at station 8/)
  const many = Array.from({ length: 11 }, (_, i) => [i, 'saw', 1])
  await assert.rejects(reads(view(trees(1, () => many))), /more in the graph/)
  await assert.rejects(reads(view([], { edges: Array(300).fill({ type: 'ON' }) })), /more in the graph/)
  const absent = { call: async () => null }
  await assert.rejects(trunksIn(absent, rider), /could not be read/)
})

// The statement's own bounds, so that a change of one is not missed here.
test('the bounds a view is checked against are those of its statement', () => {
  const { text } = graphViewMind
  assert.match(text, /range\(\$s, \$s \+ 7\)\s+RETURN p ORDER BY p\.d, p\.key LIMIT 6 /)
  assert.match(text, /RETURN k ORDER BY k\.seq DESC LIMIT 11 /)
  assert.match(text, /RETURN e LIMIT 300 /)
})

test('each hold for a tree is one decision, from the first intent that carried it', () => {
  const avoid = (d, how) => ({ kind: 'avoid', line: -1, d, x: 1, cause: { kind: 'trunk', how } })
  const band = { kind: 'band', from: 1, to: 2, cause: { kind: 'entry' } }
  const intents = [
    { tick: 10, t: 1, rider: 'a' },
    { tick: 20, t: 2, rider: 'a', holds: [avoid(50, 'saw'), band] },
    { tick: 30, t: 3, rider: 'b', holds: [avoid(50, 'mark')] },
    { tick: 40, t: 4, rider: 'a', holds: [avoid(50, 'saw'), avoid(70, 'saw')] },
  ]
  const taken = decisions(intents)
  assert.deepEqual(taken, [
    { rider: 'a', d: 50, x: 1, how: 'saw', t: 2, tick: 20 },
    { rider: 'b', d: 50, x: 1, how: 'mark', t: 3, tick: 30 },
    { rider: 'a', d: 70, x: 1, how: 'saw', t: 4, tick: 40 },
  ])

  // What a rider knew becomes a known fall's notice through the same decision: the place it was at as the
  // hold came into force.
  const strike = (seq, t) => ({ seq, t, kind: 'tree', rider: 'a', d: 50, ax: 1, line: -1 })
  const events = [
    { ...strike(0, 0.5), rider: 'b' },
    { ...strike(1, 5), d: 50 },
    { ...strike(2, 5), kind: 'fall', cause: 'tree' },
  ]
  const places = { a: Array.from({ length: 60 }, (_, i) => i / 2) }
  const trunk = (at) => ({ d: 50, x: 1, source: 'saw', at, strikes: new Set([0]) })
  const rows = (at, log = intents) => learnedFrom({ a: [trunk(at)] }, { events, intents: log }, places)
  assert.deepEqual(rows(0.5), [
    {
      ...{ knower: 'a', d: 50, x: 1, source: 'saw', strikes: new Set([0]) },
      ...{ since: 1, force: { tick: 20, d: 9.5 } },
    },
  ])
  const measured = (learned) => treeFalls(events, [{ d: 50, x: 1, line: -1 }], learned, places)
  const { knownTreeFalls, knownNotice, trunksKnown } = measured(rows(0.5))
  assert.deepEqual([knownTreeFalls, knownNotice], [1, [40.5]])
  assert.deepEqual(trunksKnown, { crashed: 0, saw: 1, mark: 0, told: 0 })
  // Learned after the strike, and learned but never acted on.
  assert.equal(measured(rows(5)).knownTreeFalls, 0)
  assert.equal(rows(9)[0].since, events.length)
  assert.deepEqual(measured(rows(0.5, [])).knownNotice, [0])
})
