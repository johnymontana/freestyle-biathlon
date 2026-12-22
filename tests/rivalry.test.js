import assert from 'node:assert/strict'
import test from 'node:test'
import { circuitFeelings } from '../src/relate/feelings.js'
import { circuitStances, stance, webGraph, readStances, readRivals } from '../src/relate/rivalry.js'
import { Storyteller, caption } from '../src/relate/stories.js'

test('a stance references only the cause of this rider’s grudge against the player', async () => {
  const rows = {
    'memory.feelings': [{ id: 'player', respect: 0.5, grudge: 0.8 }],
    'mind.grudges': [
      { rider: 'a', target: 'player', victim: 'b', kind: 'shove' },
      { rider: 'a', target: 'b', victim: 'a', kind: 'shove' },
    ],
  }
  const engine = { call: async (_, s) => rows[s.name] }
  const field = { minds: () => [{ id: 'a', mind: {} }] }
  const stances = await readStances(engine, field, 'player')
  assert.equal(stances.get('a'), 'You shoved a teammate')
  assert.equal(stance({ grudge: 0.8 }, { rider: 'a', victim: 'a', kind: 'shove' }), 'Remembers your shove')
  assert.equal(stance({ grudge: 0.1, respect: 0.5 }), null)
})

test('the next Circuit card remembers a shove only in its event and until it fades', () => {
  const event = {}
  const riders = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  const first = circuitFeelings(event)
  const shove = { rider: 'player', other: 'a', kind: 'shove', heat: 1, respect: 0, anger: 0.3 }
  first.finish(riders.slice(0, 2).map(({ id }) => ({ id, social: { causes: [], fresh: [shove] } })))
  assert.deepEqual(circuitStances(event, riders), ['Remembers your shove', 'You shoved a teammate', null])
  assert.deepEqual(circuitStances({}, riders), [null, null, null])
  for (let heat = 0; heat < 4; heat++) circuitFeelings(event).finish([])
  assert.deepEqual(circuitStances(event, riders), [null, null, null])
})

test('the rivalry web projects only published rows and keeps distinct riders in the same crew', () => {
  const web = webGraph({
    riders: [
      { id: 'a', name: 'Wren', crew: 'first', private: true },
      { id: 'b', name: 'Tobin', crew: 'first' },
      { id: 'player', name: 'You', player: true },
    ],
    shows: [{ from: 'a', to: 'player', grudge: 0.8, respect: 0.4 }],
    tips: [{ from: 'a', to: 'b', n: 2 }],
  })
  assert.equal(web.nodes.length, 4)
  assert.deepEqual(
    web.edges.map((x) => x.type),
    ['CREW', 'CREW', 'SHOWS', 'SHARED_WITH'],
  )
  assert.ok(web.edges.every((e) => [e.from, e.to].every((id) => web.nodes.some((n) => n.id === id))))
  assert.equal(web.edges.at(-1).props.n, 2)
  assert.equal(web.nodes[0].props.private, undefined)
})

test('a missing paddock leaves a rider report available without any public links', async () => {
  const engine = {
    transaction: async (_, fn) => fn({ call: async () => [{ hazards: 1, steps: 7, skill: 0.7 }] }),
  }
  const field = { minds: () => [{ id: 'a', mind: { handle: 10 } }] }
  const report = await readRivals(engine, field, { riders: [{ id: 'a', name: 'Wren' }] })
  assert.equal(report.cards.get('a').length, 3)
  assert.equal(report.web, undefined)
})

test('independent reports start together and keep the field order after a late reply', async () => {
  const first = Promise.withResolvers()
  const reads = []
  const engine = {
    readSnapshot(handle) {
      reads.push(handle)
      const rows = [{ hazards: handle, skill: 0.7 }]
      return handle === 1 ? first.promise : [rows]
    },
  }
  const field = {
    minds: () => [
      { id: 'a', mind: { handle: 1 } },
      { id: 'b', mind: { handle: 2 } },
    ],
  }
  const pending = readRivals(engine, field, { riders: [] })
  assert.deepEqual(reads, [1, 2])
  first.resolve([[{ hazards: 1, skill: 0.5 }]])
  const { cards } = await pending
  assert.deepEqual([...cards.keys()], ['a', 'b'])
  assert.equal(cards.get('b')[0].row, 2)
})

test('the false-tip caption keeps the origin, reports once and shares the story polling interval', async () => {
  const player = { id: 'player', name: 'You', race: { elapsed: 0 } }
  const heat = {
    player,
    riders: [player, { id: 'a', name: 'Wren' }, { id: 'b', name: 'Tobin' }],
    course: { ranges: [] },
    events: [],
    clock: 5,
    seed: 123,
    standings: () => [player],
  }
  const stories = new Storyteller(heat)
  let checks = 0
  stories.tips = async () => {
    checks++
    return [{ kind: 'falseTip', t: 5, rider: 'b', other: 'a', seq: 3, chain: ['b', 'c', 'a'] }]
  }
  assert.equal(stories.tick(), null)
  await new Promise((resolve) => setImmediate(resolve))
  const tip = stories.tick()
  assert.equal(caption(tip, heat), 'Tobin fell on a bad tip from Wren')
  assert.equal(checks, 1)
  heat.clock += 0.5
  stories.tick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(checks, 2)
  assert.equal(stories.pending.length, 0)
})

test('one public snapshot supplies both ends of a trade across the whole field', async () => {
  const requests = []
  const trade = { kind: 'ice', spot: 'r13:s10:l4', from: 'a', to: 'b', chain: null }
  const web = { riders: [], tips: [], shows: [] }
  const engine = {
    readSnapshot(handle, steps) {
      requests.push([handle, steps.map(([statement]) => statement.name)])
      return handle === 0
        ? [[web], ['a', 'b'].map((rider) => ({ rider, ...trade }))]
        : [[{ hazards: 2, steps: 5, skill: 0.5 }]]
    },
  }
  const field = {
    paddock: { handle: 0, round: 1 },
    minds: () => ['a', 'b', 'c'].map((id, i) => ({ id, mind: { id, handle: i + 1 } })),
  }
  assert.equal(await readRivals(null, field, { riders: [] }), null)
  const report = await readRivals(engine, field, { riders: [] })
  assert.deepEqual(requests, [
    [0, ['paddock.web', 'paddock.tradeChains']],
    [1, ['mind.dossier']],
    [2, ['mind.dossier']],
    [3, ['mind.dossier']],
  ])
  assert.deepEqual(report.web, web)
  for (const id of ['a', 'b']) {
    const [line] = report.cards.get(id)
    assert.equal(line.kind, 'tip')
    assert.deepEqual(line.row.chain, ['b', 'a'])
  }
  assert.equal(report.cards.get('c')[0].kind, 'hazards')
})
