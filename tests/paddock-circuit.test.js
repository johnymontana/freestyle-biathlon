import assert from 'node:assert/strict'
import test from 'node:test'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { paddockSession, startGate } from '../src/relate/gossip.js'
import { createMind, disprove, freeMind, observe } from '../src/relate/mind.js'
import { ask, claimKey, paddockReport } from '../src/relate/paddock.js'
import { heard } from '../src/relate/statements/mind.js'
import { LANES } from '../src/relate/lattice.js'

const engine = await mindEngine()
const lattice = {
  meta: { run: 13, stations: 6 },
  cells: Array.from({ length: 6 }, (_, station) => ({ station, lane: 4, key: 'r13:s' + station + ':l4' })),
}
const lines = {
  run: 13,
  step: 10,
  latticeHash: 'test',
  lines: { fast: { lane: Array(6).fill(4), glade: Array(6).fill(-1), jumps: [] } },
}
const ice = (station) => ({
  kind: 'ice',
  station,
  lane: 4,
  spot: 'r13:s' + station + ':l4',
  conf: 0.9,
  t: 0,
  source: 'saw',
})

async function round(session, seed, ids, play, { finish = true } = {}) {
  const riders = ids.map((id) => ({
    id,
    name: id.toUpperCase(),
    race: { phase: 'count' },
    persona: {
      id,
      name: id.toUpperCase(),
      crew: 'red',
      risk: 0.5,
      skill: 0.5,
      flair: 0.5,
      accuracy: 0.5,
      aggression: id === 'd' ? 0.9 : 0.5,
    },
  }))
  const heat = { seed, riders, clock: 0, events: [] }
  const minds = []
  let gate
  try {
    for (const r of riders) {
      const friend = r.id === 'e' ? 'b' : ids.at(-1)
      const rivals = riders
        .filter((s) => s !== r)
        .map(({ id, name }) => ({
          id,
          name,
          respect: 0.8,
          grudge: r.id === 'd' && id === 'b' ? 0.95 : id === friend ? 0 : 0.7,
        }))
      const mind = await createMind(engine, r.persona, { seed, lattice, lines, rivals, scouting: 0 })
      minds.push(mind)
      if (['a', 'd', 'e'].includes(r.id)) await observe(engine, mind, ice(r.id === 'd' ? 3 : 2))
    }
    gate = startGate(engine, minds, heat, session)
    for (let i = 0; !gate.done; i++) {
      assert.ok(i < 30)
      await gate.frame()
    }
    assert.ok(gate.paddock)
    const listener = minds.at(-1)
    const tips = await engine.call(listener.handle, heard)
    const result = await play({ gate, heat, listener, tips })
    if (finish) await gate.finish()
    return result
  } finally {
    await gate?.close()
    await Promise.all(minds.map((m) => freeMind(engine, m)))
  }
}

async function miss({ gate, listener, heat }, tip) {
  assert.ok(await disprove(engine, listener, { ...tip, t: 8 }))
  gate.disproved(listener.id, tip.kind, tip.spot)
  heat.clock = 9
  const fall = {
    kind: 'fall',
    rider: listener.id,
    seq: 3,
    line: -1,
    t: 8.8,
    d: tip.station * 10,
    ax: LANES[tip.lane],
  }
  heat.events.push(fall, { ...fall, seq: 4, d: fall.d + 10 })
  assert.deepEqual(await gate.stories(7, 2), [])
  const stories = await gate.stories(7, 0)
  assert.equal(stories.length, 1)
  assert.equal(stories[0].seq, 3)
  assert.deepEqual(await gate.stories(7, 0), [])
  return stories[0]
}

test('one event preserves provenance through a new field, penalises wrong tips and frees its graph', async () => {
  const run = async () => {
    const session = paddockSession()
    try {
      const first = await round(session, 31, ['a', 'd', 'b'], async (state) => {
        const lie = state.tips.find((t) => t.teller === 'd')
        assert.equal(Math.abs(lie.lane - 4), 2)
        return miss(state, lie)
      })
      assert.deepEqual(first.chain, ['b', 'd'])
      const graph = session.paddock
      assert.equal(graph.closed, false)
      const second = await round(session, 32, ['b', 'c'], async (state) => {
        assert.equal(state.gate.paddock, graph)
        assert.equal(state.tips.length, 1)
        const [tip] = state.tips
        assert.equal(tip.teller, 'b')
        assert.equal(tip.conf, 0.9 * 0.6 * 0.6)
        const key = claimKey('c', tip.kind, tip.spot)
        const [chain] = await ask(engine, graph, 'tipChain', { key })
        assert.equal(chain.origin, 'a')
        assert.deepEqual(chain.chain, ['c', 'b', 'a'])
        const [trade] = await ask(engine, graph, 'tradedTip', { id: 'c' })
        assert.deepEqual(await ask(engine, graph, 'tipChain', { key: trade.key }), [chain])
        const [web] = await ask(engine, graph, 'web')
        const report = await paddockReport(engine, graph)
        assert.deepEqual(report.web, web)
        for (const id of ['b', 'c']) assert.deepEqual(report.tips.get(id), { ...trade, chain: chain.chain })
        assert.equal(report.tips.has('a'), false, 'previous rounds must not appear in this report')
        assert.deepEqual(
          web.riders.map((r) => r.id),
          ['b', 'c'],
        )
        assert.deepEqual(web.tips, [{ from: 'b', to: 'c', n: 1 }])
        assert.deepEqual(
          web.shows.map((s) => [s.from, s.to]),
          [['b', 'c']],
        )
        return miss(state, tip)
      })
      assert.deepEqual(second.chain, ['c', 'b', 'a'])
      const ranking = await ask(engine, graph, 'unreliable')
      assert.deepEqual(
        ranking.map(({ id, share }) => [id, share]),
        [
          ['a', 1],
          ['b', 1],
          ['d', 1],
        ],
      )
      const third = await round(session, 33, ['d', 'c'], ({ tips }) => {
        assert.equal(tips.length, 1)
        assert.ok(tips[0].conf < 0.9 * 0.6)
        return tips
      })
      await session.close()
      assert.ok(graph.closed)
      assert.equal(await ask(engine, graph, 'web'), null)
      return { first, second, ranking, third }
    } finally {
      await session.close()
    }
  }
  assert.deepEqual(await run(), await run())
})

test('the worker receives both finish reads before the first reply, after disproofs commit', async () => {
  const written = Promise.withResolvers()
  const ranking = Promise.withResolvers()
  const reads = []
  const remote = {
    seed: async () => 1,
    free: async () => {},
    transaction: async (_, fn) =>
      fn({
        call({ name }) {
          if (name === 'paddock.discredit') return written.promise
          reads.push(name)
          return name === 'paddock.unreliable' ? ranking.promise : [{ chain: ['b', 'a'] }]
        },
      }),
  }
  const session = paddockSession()
  try {
    const graph = await session.begin(remote, [])
    const finished = session.settle(remote, graph, ['a|ice@spot'])
    assert.deepEqual(reads, [])
    written.resolve([])
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(reads, ['paddock.unreliable', 'paddock.relay'])
    assert.deepEqual(session.tips, [])
    ranking.resolve([{ id: 'a', share: 0.5 }])
    await finished
    assert.equal(session.trust.get('a'), 0.5)
    assert.deepEqual(session.tips, [{ chain: ['b', 'a'] }])
  } finally {
    written.resolve([])
    ranking.resolve([])
    await session.close()
  }
})

test('turning off retelling leaves the next listener with no second-hand tip', async () => {
  const session = paddockSession({ retelling: false })
  try {
    await round(session, 31, ['a', 'b'], ({ tips }) => assert.equal(tips.length, 1))
    await round(session, 32, ['b', 'c'], ({ tips }) => assert.deepEqual(tips, []))
  } finally {
    await session.close()
  }
})

test('a retry keeps completed rounds but discards deliveries from the abandoned heat', async () => {
  const session = paddockSession()
  try {
    await round(session, 31, ['a', 'b'], () => {})
    await round(session, 32, ['d', 'b'], ({ tips }) => assert.equal(tips.length, 1), { finish: false })
    await round(session, 32, ['b', 'c'], ({ tips }) => assert.equal(tips[0].teller, 'b'))
    assert.deepEqual([...session.trust.keys()], ['a', 'b'])
    assert.deepEqual(
      session.tips.map((t) => t.chain),
      [['b', 'a']],
    )
  } finally {
    await session.close()
  }
})

for (const ids of [
  ['b', 'e', 'c'],
  ['e', 'b', 'c'],
]) {
  test('an incoming tip cannot rewrite a relay when ' + ids[0] + ' speaks first', async () => {
    const session = paddockSession()
    try {
      await round(session, 31, ['a', 'b'], () => {})
      // B repeats A's report to C. E tells only B about the very same cell.
      // Both offers are fixed before either listener can change their mind.
      await round(session, 32, ids, async (state) => {
        const { gate, tips } = state
        assert.equal(tips.length, 1)
        assert.equal(tips[0].conf, 0.9 * 0.6 * 0.6)
        for (const chain of [
          ['b', 'e'],
          ['c', 'b', 'a'],
        ]) {
          const key = claimKey(chain[0], 'ice', tips[0].spot)
          const [tip] = await ask(engine, gate.paddock, 'tipChain', { key })
          assert.deepEqual(tip.chain, chain)
        }
        const { tips: reports } = await paddockReport(engine, gate.paddock)
        assert.deepEqual(reports.get('e').chain, ['b', 'e'])
        assert.deepEqual(reports.get('c').chain, ['c', 'b', 'a'])
        for (const id of ids) {
          const [trade] = await ask(engine, gate.paddock, 'tradedTip', { id })
          assert.equal(reports.get(id).key, trade.key)
        }
        assert.deepEqual((await miss(state, tips[0])).chain, ['c', 'b', 'a'])
      })
      assert.deepEqual(
        session.tips.map((t) => t.chain),
        [['e']],
      )
      assert.equal(session.trust.get('e'), 0.6)
      assert.ok(session.trust.get('a') < 0.6 && session.trust.get('b') < 0.6)
    } finally {
      await session.close()
    }
  })
}

test('a final disproof reaches the trust read before a fast restart rotates the paddock', async (t) => {
  const session = paddockSession()
  t.after(() => session.close())
  await round(session, 31, ['a', 'b'], async ({ gate, tips, heat }) => {
    assert.equal(tips.length, 1)
    const last = Promise.withResolvers()
    const finish = gate.finish(last.promise)
    const restart = session.begin(engine, heat.riders)
    try {
      await new Promise((resolve) => setImmediate(resolve))
      assert.equal(gate.paddock.round, 1)
      gate.disproved('b', tips[0].kind, tips[0].spot)
    } finally {
      last.resolve()
    }
    await finish
    assert.equal((await restart).round, 2)
    assert.ok(session.trust.get('a') < 0.6)
    assert.deepEqual(session.tips, [])
  })
})
