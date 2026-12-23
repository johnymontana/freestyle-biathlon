import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, rows } from '../scripts/relate/engine.mjs'
import { Heat, human } from '../src/heat.js'
import { startGate } from '../src/relate/gossip.js'
import { beliefHistory } from '../src/relate/history.js'
import { round } from '../src/relate/lattice.js'
import { beliefKey, createMind, decide, disprove, freeMind, observe, readTurn } from '../src/relate/mind.js'
import { openMinds } from '../src/relate/minds.js'
import { ask, claimKey } from '../src/relate/paddock.js'
import { approach, shortcuts, whatIf } from '../src/relate/shortcut.js'
import { failedTips, heard, listen, loadBeliefs } from '../src/relate/statements/mind.js'
import { course, engine, entries, lattice, lines } from './minds.js'

const ice = (station, lane = 4) => {
  const spot = 'r' + lattice.meta.run + ':s' + station + ':l' + lane
  return { key: beliefKey('ice', spot), kind: 'ice', spot, station, lane, conf: 0.9 }
}
const tips = Array.from({ length: 5 }, (_, i) => ice(50 + i))
const received = (mind) => engine.call(mind.handle, heard)

// Isolate what one scout tells, with no unrelated tips on the return trip.
async function field(n, fn) {
  const riders = entries(n)
  riders[0].persona = { ...riders[0].persona, aggression: 0.9 }
  const heat = new Heat(course, riders, { rules: '2', seed: 17 })
  const minds = []
  for (const [i, r] of riders.entries()) {
    const rivals = riders
      .map(({ id, name }, j) => ({
        id,
        name,
        respect: j === 1 ? 0.8 : 0.5,
        grudge: i !== 0 || j === 3 ? 0.7 : j === 4 ? 0.9 : 0,
      }))
      .filter((other) => other.id !== r.id)
    minds.push(await createMind(engine, r.persona, { rivals, lattice, lines, scouting: 0, seed: i }))
  }
  const gate = startGate(engine, minds, heat)
  try {
    for (const [i, tip] of tips.entries())
      await observe(engine, minds[0], { ...tip, t: 5 - i, source: 'saw' })
    return await fn(gate, minds, heat)
  } finally {
    await gate.close()
    for (const mind of minds) await freeMind(engine, mind)
  }
}

async function finish(gate) {
  for (let frame = 0; !gate.done; frame++) {
    assert.ok(frame < 100)
    await gate.frame()
  }
  assert.ok(gate.paddock)
}

test('a friend hears five, a neutral rider two, a rival none, and a feud gets a repeatable lie', async () => {
  const run = () =>
    field(5, async (gate, [scout, friend, neutral, rival, enemy]) => {
      await finish(gate)
      const first = await received(friend)
      assert.deepEqual(
        first,
        tips.map((f) => ({ ...f, conf: f.conf * 0.6, teller: scout.id })),
      )
      assert.deepEqual(await received(neutral), first.slice(0, 2))
      assert.deepEqual(await received(rival), [])
      const lies = await received(enemy)
      assert.equal(lies.length, 1)
      const [lie] = lies
      assert.equal(lie.teller, scout.id)
      assert.equal(lie.station, tips[0].station)
      assert.equal(Math.abs(lie.lane - tips[0].lane), 2)
      assert.equal(lie.key, ice(lie.station, lie.lane).key)
      const { paddock } = gate
      const who = await ask(engine, paddock, 'whoKnows', { spot: first[0].spot })
      assert.deepEqual(
        who.filter((r) => r.told).map((r) => r.id),
        [friend.id, neutral.id],
      )
      for (const [mind, tip] of [
        [friend, first[0]],
        [enemy, lie],
      ]) {
        const key = claimKey(mind.id, tip.kind, tip.spot)
        const chain = await ask(engine, paddock, 'tipChain', { key })
        assert.equal(chain.length, 1)
        assert.equal(chain[0].origin, scout.id)
        assert.deepEqual(chain[0].chain, [mind.id, scout.id])
        const [change] = await beliefHistory(engine, mind, tip.key)
        assert.equal(change.cause, 'told')
        assert.equal(change.rival, scout.id)
      }
      return { first, who, lie }
    })
  assert.deepEqual(await run(), await run())
})

test('real shortcut tips change the private fork choice and count each station once', async (t) => {
  const [mentor, , , learner] = entries(4)
  const heat = new Heat(course, [mentor, learner], { rules: '2', seed: 1 })
  const minds = []
  for (const [i, rider] of heat.riders.entries()) {
    const other = heat.riders[1 - i]
    const mind = await createMind(engine, rider.persona, {
      lattice,
      lines,
      rivals: [{ id: other.id, name: other.name, respect: 0.68 }],
      seed: 1,
      scouting: i ? 0 : 1,
      map: i === 1,
    })
    t.after(() => freeMind(engine, mind))
    minds.push(mind)
  }
  const [scout, listener] = minds
  const fork = shortcuts(lattice).get(0)
  const proposal = approach(fork, { mind: listener }, { d: 110, lateral: 0 }, { lane: 4 }, [])
  const choose = () => whatIf(engine, listener, proposal, learner.persona.risk)
  const before = await choose()
  assert.ok(before.take)
  const gate = startGate(engine, minds, heat)
  t.after(() => gate.close())
  await finish(gate)
  const tips = await received(listener)
  assert.equal(tips.length, 5)
  const warnings = tips.filter((tip) => fork.lanes.includes(tip.lane))
  const stations = new Set(warnings.map((tip) => tip.station))
  const ice = lattice.cells.filter((c) => fork.lanes.includes(c.lane) && c.ice > 0.5)
  assert.deepEqual(stations, new Set(ice.map((c) => c.station)))
  assert.equal(warnings.length, stations.size)
  for (const tip of warnings) {
    const c = ice.find((c) => c.key === tip.spot)
    assert.ok(c)
    assert.equal(tip.teller, scout.id)
    assert.equal(tip.conf, round(c.ice * (0.6 + 0.4 * mentor.persona.skill), 3) * 0.6)
    const key = claimKey(listener.id, tip.kind, tip.spot)
    const [chain] = await ask(engine, gate.paddock, 'tipChain', { key })
    assert.equal(chain.origin, scout.id)
  }
  const told = await choose()
  assert.equal(told.take, false)
  const adjacent = ice.find((c) => !warnings.some((tip) => tip.spot === c.key))
  const same = warnings.find((tip) => tip.station === adjacent.station)
  await observe(engine, listener, {
    ...adjacent,
    spot: adjacent.key,
    kind: 'ice',
    conf: same.conf / 2,
    t: 2,
    source: 'saw',
  })
  assert.deepEqual(await choose(), told)
})

test('one clear straight line removes the extra risk of weaving across the shortcut', async (t) => {
  const learner = entries(4)[3]
  const fork = shortcuts(lattice).get(0)
  const ride = async (lanes, risk = learner.persona.risk) => {
    const mind = await createMind(engine, learner.persona, {
      lattice,
      lines,
      scouting: 0,
      map: true,
      seed: 1,
    })
    t.after(() => freeMind(engine, mind))
    for (const [i, lane] of lanes.entries()) {
      const station = [22, 23, 33][i]
      await observe(engine, mind, { ...ice(station, lane), conf: 0.55, source: 'saw', t: i })
    }
    const p = approach(fork, { mind }, { d: 110, lateral: 0 }, { lane: 4 }, [])
    return whatIf(engine, mind, p, risk)
  }
  const [left, middle, right] = fork.lanes
  const clear = await ride([middle, right, middle])
  const weave = await ride([middle, right, left])
  assert.ok(weave.cost > clear.cost)
  assert.equal(clear.take, true)
  assert.equal(weave.take, false)
  // The extra recovery fades to zero. Snow still costs time at neutral risk.
  const dry = await ride([], 0.5)
  const straight = await ride([middle, right, middle], 0.5)
  const neutral = await ride([middle, right, left], 0.5)
  assert.ok(neutral.cost > dry.cost)
  assert.equal(neutral.cost, straight.cost)
  const between = await ride([middle, right, left], 0.45)
  const open = await ride([middle, right, middle], 0.45)
  assert.ok(
    Math.abs((between.cost - open.cost) / 0.55 - (weave.cost - clear.cost) / (1 - learner.persona.risk) / 2) <
      1e-9,
  )
})

test('a tip cannot overrule a sighting, and a failed tip costs trust', async () => {
  await field(2, async (gate, [scout, friend]) => {
    await observe(engine, friend, { ...tips[0], conf: 0.25, t: 1, source: 'saw' })
    const bad = ice(42)
    await engine.call(friend.handle, listen, {
      run: friend.run,
      from: scout.id,
      trust: 0.6,
      facts: [bad],
      t: 1,
    })
    await disprove(engine, friend, { ...bad, t: 2 })
    assert.deepEqual(await engine.call(friend.handle, failedTips), [{ id: scout.id, failed: 1 }])
    await finish(gate)
    const { beliefs } = await decide(engine, friend, { station: 50, run: friend.run })
    const own = beliefs.find((b) => b.kind === 'ice' && b.st === 50)
    assert.equal(own.conf, 0.25)
    assert.equal(own.source, 'saw')
    const tipsHeard = await received(friend)
    assert.deepEqual(
      tipsHeard.map((f) => f.key),
      [bad, ...tips.slice(1)].map((f) => f.key),
    )
    assert.equal(tipsHeard[0].conf, 0.1)
    assert.equal(tipsHeard[1].conf, tips[1].conf * 0.5)
    // The racing index includes observed and heard ice. Read the live
    // confidence even after the rider has disproved a claim.
    const snow = async (station) => {
      const { beliefs } = await readTurn(engine, friend, station, [])
      return beliefs.find((b) => b.kind === 'ice' && b.st === station && b.lane === 4)
    }
    assert.equal((await snow(50)).conf, own.conf)
    assert.equal((await snow(42)).conf, tipsHeard[0].conf)
    assert.equal((await snow(51)).conf, tipsHeard[1].conf)
  })
})

test('a repeated offer does not publish a private doubt that the listener kept back', async () => {
  await field(2, async (gate, [scout, friend]) => {
    const [tip] = tips
    await engine.call(friend.handle, listen, {
      from: scout.id,
      facts: [tip],
      run: friend.run,
      t: 1,
      trust: 0.6,
    })
    await disprove(engine, friend, { ...tip, t: 2 })
    // Forty newer doubts fill the listener's publication before this one.
    const beliefs = Array.from({ length: 40 }, (_, i) => ({
      ...ice(i),
      run: friend.run,
      t: i + 3,
      source: 'saw',
      conf: 0.1,
    }))
    await engine.call(friend.handle, loadBeliefs, { beliefs })
    await finish(gate)
    const who = await ask(engine, gate.paddock, 'whoKnows', { spot: tip.spot })
    assert.deepEqual(
      who.find((r) => r.id === friend.id),
      { id: friend.id, told: true, holds: false },
    )
    const key = claimKey(friend.id, tip.kind, tip.spot)
    assert.deepEqual(await ask(engine, gate.paddock, 'tipChain', { key }), [])
    assert.equal((await received(friend)).find((r) => r.key === tip.key).conf, 0.1)
  })
})

test('one pair per frame and no more after the first rider leaves', async () => {
  await field(3, async (gate, [, friend, neutral], heat) => {
    while (!gate.done && !gate.paddock) await gate.frame()
    const told = async () =>
      (await ask(engine, gate.paddock, 'whoKnows', { spot: tips[0].spot }))
        .filter((r) => r.told)
        .map((r) => r.id)
    assert.deepEqual(await told(), [])
    await Promise.all([gate.frame(), gate.frame()])
    assert.deepEqual(await told(), [friend.id])
    heat.riders[0].race.phase = 'ski'
    await gate.frame()
    assert.ok(gate.done)
    assert.deepEqual(await received(neutral), [])
    assert.deepEqual(await told(), [friend.id])
  })
})

test('live and headless fields advance the gate and include the human as a listener', async () => {
  const riders = entries(2)
  riders[1] = { id: 'player', name: 'Player', drive: human }
  const heat = new Heat(course, riders, { rules: '2', seed: 6 })
  const field = await openMinds(engine, heat, { lines, lattice, map: false })
  try {
    const mind = field.minds()[0].mind
    await observe(engine, mind, { ...tips[0], conf: 1, t: 1, source: 'saw' })
    field.frame({ paused: true })
    assert.equal(field.dueNext(0), false)
    field.frame()
    assert.equal(field.dueNext(0), true)
    await field.settle()
    for (let i = 0; i < 10 && !field.paddock; i++) {
      field.frame()
      if (field.dueNext(0)) await field.settle()
    }
    assert.ok(field.paddock)
    // A neutral listener hears two facts. Scouted shortcut hazards can
    // outrank even a recent sighting of ice on the piste.
    const pair = { from: riders[0].id, to: riders[1].id }
    const offers = await ask(engine, field.paddock, 'offers', pair)
    assert.equal(offers.length, 2)
    const knows = async (spot) =>
      (await ask(engine, field.paddock, 'whoKnows', { spot })).find((r) => r.id === pair.to)
    for (const { spot } of offers)
      assert.deepEqual(await knows(spot), { id: pair.to, holds: false, told: false })
    field.frame()
    await field.settle()
    assert.deepEqual(await received(mind), [])
    for (const { spot } of offers)
      assert.deepEqual(await knows(spot), { id: pair.to, holds: false, told: true })
    assert.equal(field.stats.gateMs.length, 5)
    const outstanding = await ask(engine, field.paddock, 'offers', pair)
    assert.deepEqual(outstanding, [])
  } finally {
    await field.close()
  }
  assert.equal(field.paddock.closed, true)
})

test('a single 500-fact statement keeps every source and a five-fact pair meets its budget', async (t) => {
  await field(2, async (_gate, [scout, friend]) => {
    const facts = Array.from({ length: 500 }, (_, i) => ice(Math.floor(i / 9), i % 9))
    const db = friend.handle
    const params = { facts, from: scout.id, trust: 0.6, run: friend.run, t: 1 }
    assert.equal(rows(db, listen, params).length, 500)
    assert.equal((await received(friend)).length, 500)
    params.facts = facts.slice(0, 5)
    for (const [statement, input] of [
      [listen, params],
      [failedTips, {}],
    ]) {
      const ms = assertBudget(statement.name, () => rows(db, statement, input), statement.budgetMs, {
        samples: 32,
        warmup: 5,
      })
      t.diagnostic(statement.name + ' ' + ms.toFixed(3) + ' ms')
    }
  })
})
