import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { loadEngine } from '../scripts/relate/engine.mjs'
import { watchMoves } from '../scripts/relate/mind-measures.mjs'
import { courseWorld } from '../scripts/relate/minds-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { canonical, courseLattice } from '../src/relate/lattice.js'
import { learn } from '../src/relate/learn.js'
import { createMind, freeMind, observe } from '../src/relate/mind.js'
import { brainsOf, openMinds, tapedMinds } from '../src/relate/minds.js'
import { approach, shortcuts, whatIf } from '../src/relate/shortcut.js'
import { allEdges, allNodes, conditions, stagedPrices, tryLine } from '../src/relate/statements/shortcut.js'
import { shortest, trialRoute } from '../src/relate/statements/map.js'
import { loadBeliefs } from '../src/relate/statements/mind.js'
import { minded } from '../src/rivals/minded.js'
import { cast } from '../src/rivals/personas.js'
import { grid } from './grid.js'
import { PRESENT } from './present-mind.js'
import { engine, course, lattice, lines, fork, persona, options, proposal, trialMind } from './shortcut.js'

const checksum = async (mind) => {
  const hash = createHash('sha256')
  for (const statement of [allNodes, allEdges]) {
    const rows = await engine.call(mind.handle, statement)
    assert.ok(rows.length > 500)
    hash.update(canonical(rows))
  }
  return hash.digest('hex')
}

async function icy(mind) {
  for (const c of lattice.cells.filter((c) => c.lane === fork.lane).slice(0, 6))
    await observe(engine, mind, { ...c, kind: 'ice', spot: c.key, t: 0, source: 'saw', conf: 1 })
}

test('a short patch costs less than treating each icy cell as a separate fall', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const p = proposal(mind)
  const dry = await whatIf(engine, mind, p, persona.risk)
  const patch = lattice.cells.filter((c) => c.lane === fork.lane && c.ice > 0.3)
  assert.equal(patch.length, 2)
  assert.equal(patch[1].station, patch[0].station + 1)
  for (const c of patch)
    await observe(engine, mind, { ...c, kind: 'ice', spot: c.key, t: 0, source: 'saw', conf: c.ice })

  const brief = await whatIf(engine, mind, p, persona.risk)
  assert.ok(brief.cost > dry.cost)
  assert.equal(brief.take, true)
  // The private price depends on the time crossing a bad patch. Doubling
  // the exposure, with the same dry route and evidence, doubles its penalty.
  const longer = await whatIf(engine, mind, { ...p, step: p.step * 2 }, persona.risk)
  assert.ok(Math.abs(longer.cost - dry.cost - 2 * (brief.cost - dry.cost)) < 1e-9)
  assert.equal(longer.take, false)
  const repeated = await whatIf(engine, mind, p, persona.risk)
  assert.deepEqual(repeated, brief)
  t.diagnostic(JSON.stringify({ dry, brief, longer }))
})

test('only a hazard on this run and inside the shortcut window changes the trial', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const p = proposal(mind)
  const trial = () => whatIf(engine, mind, p, persona.risk)
  const clear = await trial()
  function belief(kind, run, station, lane) {
    const spot = `r${run}:s${station}:l${lane}`
    return { kind, run, station, lane, spot, key: kind + '@' + spot, conf: 1, t: 0, source: 'scouted' }
  }
  const { run } = mind
  const lane = fork.lane
  await engine.call(mind.handle, loadBeliefs, {
    beliefs: [
      belief('ice', run + 1, p.first, lane),
      belief('ice', run, p.first - 1, lane),
      belief('well', run, p.last + 1, lane),
      belief('ice', run, p.first, 4),
      belief('powder', run, p.first, lane),
    ],
  })
  assert.deepEqual(await trial(), clear)
  await engine.call(mind.handle, loadBeliefs, {
    beliefs: [belief('well', run, p.first, lane), belief('ice', run, p.last, lane)],
  })
  const [facts] = await engine.call(mind.handle, conditions, { ...p, runs: [run] })
  assert.equal(facts.ice, 2)
  assert.ok((await trial()).cost > clear.cost)
})

test('a station counts once and equal hazards choose the lower lane for weaving', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const p = proposal(mind)
  const [left, centre, right] = fork.lanes
  async function see(station, lane) {
    const cell = lattice.cells.find((c) => c.station === station && c.lane === lane)
    await observe(engine, mind, { ...cell, spot: cell.key, kind: 'ice', source: 'saw', t: 0, conf: 0.55 })
  }
  await see(22, centre)
  await see(23, centre)
  await see(33, right)
  const clear = await whatIf(engine, mind, p, persona.risk)
  await see(22, left)
  const [facts] = await engine.call(mind.handle, conditions, { ...p, runs: [mind.run] })
  assert.equal(facts.ice, 3 * 0.55)
  const weave = await whatIf(engine, mind, p, persona.risk)
  assert.ok(Math.abs(weave.cost - clear.cost - 4.5 * (1 - persona.risk)) < 1e-9)
})

test('only a rival in the approach and a scar near the entrance raise this price', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const p = proposal(mind)
  const before = await whatIf(engine, mind, p, persona.risk)
  const busy = proposal(mind, [
    { along: 20, across: p.x },
    { along: 30, across: -p.x },
    { along: -10, across: p.x },
  ])
  assert.equal(busy.traffic, 1)
  const after = await whatIf(engine, mind, busy, persona.risk)
  assert.equal(after.cost, before.cost + 0.5)
  await learn(engine, mind, {
    target: null,
    key: 'fork',
    context: 'approach',
    tactic: 'conserve',
    gain: -1,
    scars: [
      { d: p.d, x: p.x },
      { d: p.d - 80, x: p.x },
    ],
  })
  const hurt = await whatIf(engine, mind, p, persona.risk)
  assert.equal(hurt.cost, before.cost + 4.5 * (1 - persona.risk))
})

test('a rider pays for crossing a scarred gate once even after repeated incidents there', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const p = proposal(mind)
  const trial = () => whatIf(engine, mind, p, persona.risk)
  const incident = (d) =>
    learn(engine, mind, {
      target: null,
      key: 'fork',
      context: 'approach',
      tactic: 'conserve',
      gain: -1,
      scars: [{ d, x: p.x }],
    })
  const dry = await trial()
  await incident(p.d)
  const once = await trial()
  assert.equal(once.cost, dry.cost + 4.5 * (1 - persona.risk))
  assert.equal(dry.take, true)
  assert.equal(once.take, false)
  for (let offset = 1; offset < 30; offset++) await incident(p.d + offset)
  assert.deepEqual(await trial(), once)
  await icy(mind)
  const frozen = await trial()
  assert.ok(frozen.cost > once.cost)
  assert.equal(frozen.take, false)
})

test('traffic covers the whole signed entrance on both sides, excluding riders clearing it', () => {
  const mind = { map: { lanes: [0, 2, 4, 6, 8], stride: 2 } }
  for (const side of [-1, 1]) {
    const snap = { d: 110, lateral: 1 }
    const count = (x) =>
      approach({ ...fork, side }, { mind }, snap, { lane: 4 }, [
        { along: 30, across: side * x - snap.lateral },
      ]).traffic
    assert.equal(count(8.5), 1)
    assert.equal(count(4.7), 1)
    assert.equal(count(3.2), 0)
    assert.equal(count(-8.5), 0)
  }
})

test('the trial prices entrance traffic and each icy glide, even if interrupted', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const p = proposal(mind, [{ along: 20, across: -6 }])
  const safe = await engine.call(mind.handle, shortest, p)
  const patch = lattice.cells.filter((c) => c.lane === fork.lane && c.ice > 0.3)
  for (const c of patch)
    await observe(engine, mind, { ...c, kind: 'ice', spot: c.key, t: 0, source: 'saw', conf: c.ice })
  // With dry piste prices the empty fork narrowly wins. Paying for
  // one skier at the gate is enough to reverse that decision.
  const empty = await whatIf(engine, mind, proposal(mind), persona.risk)
  assert.ok(empty.take && empty.weight < safe[0].weight)
  const original = await engine.call(mind.handle, allEdges)
  let outside
  const cancelled = {
    ...engine,
    transaction(handle, fn, opts) {
      assert.equal(opts.rollback, true)
      return engine.transaction(
        handle,
        async (tx) => {
          const inside = await fn(tx)
          const staged = await tx.call(allEdges)
          const changed = []
          assert.equal(staged.length, original.length)
          for (const [i, edge] of staged.entries()) {
            if (edge.props.cost !== original[i].props.cost) {
              changed.push(edge.kind)
              if (edge.kind === 'MCUT') {
                assert.equal(original[i].props.cost, undefined)
                delete edge.props.cost
              } else {
                assert.equal(original[i].props.cost, p.unit)
                edge.props.cost = p.unit
              }
            }
          }
          assert.deepEqual(staged, original)
          assert.deepEqual(changed.sort(), ['MCUT', 'MGLIDE', 'MGLIDE'])
          const prices = await tx.call(stagedPrices, p)
          assert.deepEqual(
            prices.map((r) => r.kind),
            ['MCUT', 'MGLIDE', 'MGLIDE'],
          )
          assert.deepEqual(
            prices.slice(1).map((r) => r.station),
            patch.map((c) => c.station),
          )
          assert.ok(prices[1].cost > prices[2].cost)
          assert.equal(prices[0].cost, p.unit + 0.5)
          assert.deepEqual(await tx.call(shortest, p), safe)
          assert.equal(inside.take, false)
          assert.equal(inside.weight, safe[0].weight)
          assert.ok(Math.abs(inside.cost - empty.cost - 0.5) < 1e-9)
          outside = engine.call(mind.handle, stagedPrices, p)
          throw new Error('cancel trial')
        },
        opts,
      )
    },
  }
  await assert.rejects(whatIf(cancelled, mind, p, persona.risk), /cancel trial/)
  assert.deepEqual(await outside, [])
  assert.deepEqual(await engine.call(mind.handle, trialRoute, p), [{ weight: safe[0].weight, hops: p.hops }])
  assert.deepEqual(await engine.call(mind.handle, shortest, p), safe)
})

test('a thousand shortcut trials roll back the complete private graph', async (t) => {
  const mind = await trialMind(t)
  const p = proposal(mind)
  const before = await checksum(mind)
  const safe = (await engine.call(mind.handle, shortest, p))[0].weight
  const clean = await whatIf(engine, mind, p, persona.risk)
  assert.ok(clean.take && clean.weight < safe, JSON.stringify({ clean, safe, p }))
  const { memory } = await loadEngine()
  const start = memory.buffer.byteLength
  for (let i = 0; i < 1000; i++) assert.deepEqual(await whatIf(engine, mind, p, persona.risk), clean)
  const growth = (memory.buffer.byteLength - start) / 1048576
  const after = await checksum(mind)
  assert.equal(before, after)
  t.diagnostic(JSON.stringify({ before, after, growth, safe, clean }))
  await icy(mind)
  const avoid = await whatIf(engine, mind, p, persona.risk)
  assert.equal(avoid.take, false)
  assert.equal(avoid.weight, safe)
  assert.ok((await whatIf(engine, mind, p, 0.99)).take)
})

// Ride through Spruce Hollow on the same seeds with and without the sighting.
// Replay with a fresh drive and no open mind checks the recorded choice.
function start(seed, persona = cast[4]) {
  const { id, name } = persona
  return new Heat(course, [{ id, name, persona, drive: minded(persona, lines) }], { seed, rules: '2' })
}

async function ride(seed, snow) {
  const heat = start(seed)
  const moves = watchMoves(brainsOf(heat))
  const field = await openMinds(engine, heat, { ...PRESENT, lines, lattice, budgetMs: Infinity })
  try {
    if (snow) await icy(field.minds()[0].mind)
    while (heat.riders[0].race.d < fork.enter + 10 && heat.clock < 25) {
      field.frame()
      await field.settle()
      heat.update(1 / 60, new Set(), 0)
    }
    assert.ok(heat.riders[0].race.d >= fork.enter + 10)
    assert.equal(field.stats.calls[tryLine.name]?.length, 1)
    assert.equal(field.stats.errors, 0)
    if (snow) assert.ok(heat.intents.some((it) => it.reason === 'piste'))
    const replay = start(seed)
    tapedMinds(replay, heat.intents)
    while (replay.ticks < heat.ticks) replay.update(1 / 60, new Set(), 0)
    assert.deepEqual(replay.events, heat.events)
    const { turns, pisteVetoes } = moves(heat, field.stats)
    return {
      took: Number(heat.events.some((e) => e.kind === 'fork')),
      turns,
      vetoes: pisteVetoes,
      intent: heat.intents.find((it) => it.reason === 'piste'),
    }
  } finally {
    await field.close()
  }
}

test('a belief in ice at Spruce Hollow cuts the actual shortcut take rate by half or more', async (t) => {
  let dry = 0,
    ice = 0
  const seeds = 8
  let turns = 0,
    vetoes = 0,
    first
  for (let seed = 1; seed <= seeds; seed++) {
    dry += (await ride(seed, false)).took
    const after = await ride(seed, true)
    ice += after.took
    turns += after.turns
    vetoes += after.vetoes
    first ??= after.intent
  }
  t.diagnostic(JSON.stringify({ seeds, dry, ice, turns, vetoes, first }))
  assert.ok(vetoes > 0)
  assert.ok(dry > 0 && ice <= dry / 2)
})

test('real scouting at Spruce Hollow changes a fork entry to a piste veto', async (t) => {
  const world = await courseWorld(engine, course)
  t.after(() => world.free())
  const rider = cast[7]
  const seed = 3
  async function race(trials) {
    const heat = start(seed, rider)
    const field = await openMinds(engine, heat, {
      ...PRESENT,
      lines,
      lattice,
      world: () => world,
      trials,
      budgetMs: Infinity,
    })
    try {
      while (heat.riders[0].race.d < fork.enter + 10 && heat.clock < 25) {
        field.frame()
        await field.settle()
        heat.update(1 / 60, new Set(), 0)
      }
      assert.ok(heat.riders[0].race.d >= fork.enter + 10)
      assert.equal(field.stats.errors, 0)
      assert.equal(field.stats.calls[tryLine.name]?.length ?? 0, Number(trials))
      const { mind } = field.minds()[0]
      const [facts] = await engine.call(mind.handle, conditions, { ...proposal(mind), runs: [mind.run] })
      assert.ok(facts.ice > 0)
      return {
        took: heat.events.some((e) => e.kind === 'fork'),
        veto: heat.intents.some((it) => it.reason === 'piste'),
      }
    } finally {
      await field.close()
    }
  }
  assert.deepEqual(await race(false), { took: true, veto: false })
  assert.deepEqual(await race(true), { took: false, veto: true })
})

for (const [who, options] of [
  ['with trials off', { trials: false }],
  ['by default', {}],
])
  test(`${who} a rider sends no trial of a fork in the race and never refuses one, whatever ice it believes in`, () =>
    neverRefuses(options))

async function neverRefuses(options) {
  for (let seed = 1; seed <= 4; seed++) {
    const rides = []
    for (const snow of [false, true]) {
      const heat = start(seed)
      const field = await openMinds(engine, heat, { ...options, lines, lattice, budgetMs: Infinity })
      try {
        assert.equal(field.stats.ways.tried, options.trials === false ? 0 : 1)
        if (snow) await icy(field.minds()[0].mind)
        while (heat.riders[0].race.d < fork.enter + 10 && heat.clock < 25) {
          field.frame()
          await field.settle()
          heat.update(1 / 60, new Set(), 0)
        }
        assert.ok(heat.riders[0].race.d >= fork.enter + 10)
        assert.equal(field.stats.errors, 0)
        for (const { name } of [tryLine, conditions, trialRoute, shortest])
          assert.equal(field.stats.calls[name], undefined, name)
      } finally {
        await field.close()
      }
      assert.ok(!heat.intents.some((it) => it.reason === 'piste'))
      rides.push(heat.events)
    }
    assert.deepEqual(rides[1], rides[0])
  }
}

test('a busy turn skips the trial, then the next turn tries that fork exactly once', async (t) => {
  const heat = start(1)
  const rider = heat.riders[0]
  rider.race.phase = 'ski'
  rider.race.d = 110
  let clock = 0
  const slow = {
    ...engine,
    elapsed: () => clock,
    call(handle, statement, ...args) {
      if (statement === shortest) clock += 2
      return engine.call(handle, statement, ...args)
    },
  }
  const field = await openMinds(slow, heat, { ...PRESENT, lattice, lines, callMs: 1 })
  t.after(() => field.close())
  for (const d of [110, 115, 120, 125, 130]) {
    rider.race.d = d
    field.frame()
    await field.settle()
    heat.clock += 0.25
    heat.ticks += 15
    field.due(rider, heat)
    // The frame after spending 2 ms may itself be skipped by the scheduler.
    const attempts = field.stats.turns > 1 ? 1 : 0
    assert.equal(field.stats.calls[conditions.name]?.length ?? 0, attempts)
    assert.equal(field.stats.calls[trialRoute.name]?.length ?? 0, attempts)
  }
  assert.ok(field.stats.turns >= 3)
  assert.equal(field.stats.errors, 0)
  assert.ok(!heat.intents.some((e) => e.reason === 'piste'))
})

async function suspendedTrial(t, finish) {
  let clock = 0
  const heat = start(1)
  const rider = heat.riders[0]
  rider.race.phase = 'ski'
  rider.race.d = 110
  const slow = {
    ...engine,
    elapsed: () => clock,
    transaction(handle, fn, options) {
      if (!options?.rollback) return engine.transaction(handle, fn)
      return engine.transaction(
        handle,
        (tx) =>
          fn({
            call(statement, ...args) {
              if (statement === tryLine) clock += 1
              return tx.call(statement, ...args)
            },
          }),
        options,
      )
    },
  }
  const field = await openMinds(slow, heat, { ...PRESENT, lattice, lines, callMs: 1 })
  field.frame()
  await new Promise((resolve) => setImmediate(resolve))
  assert.ok(field.busy)
  assert.equal(field.stats.calls[tryLine.name].length, 1)
  t.after(() => field.close())
  if (finish) field.stopTurns()
  else await field.close()
  await field.settle()
  assert.equal(field.stats.errors, 0)
  const [{ mind }] = field.minds()
  assert.equal(mind.closed, !finish)
  if (finish) {
    assert.deepEqual(await engine.call(mind.handle, stagedPrices, proposal(mind)), [])
    field.frame()
    assert.equal(field.busy, false)
  }
}

test('closing a mind waiting to test a tentative price rolls back before free', (t) =>
  suspendedTrial(t, false))
test('the last draw releases a trial for the results snapshot without freeing the graph', (t) =>
  suspendedTrial(t, true))

test('each Hidden Lake fork uses its own approach and leaves ordinary routes alone', async (t) => {
  const lattice = courseLattice(makeCourse(grid, 'hidden-lake'))
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/hidden-lake.json', import.meta.url)))
  const forks = shortcuts(lattice)
  assert.equal(forks.size, 2)
  for (const skill of [0.3, 0.9]) {
    const mind = await createMind(engine, { ...persona, skill }, { ...options, lattice, lines })
    t.after(() => freeMind(engine, mind))
    for (const fork of forks.values()) {
      const p = approach(fork, { mind }, { d: fork.enter - 70, lateral: 0 }, { lane: 4 }, [])
      const [safe] = await engine.call(mind.handle, shortest, p)
      assert.equal(safe.lanes.length, p.hops + 1)
      const cheap = await whatIf(engine, mind, p, 0)
      assert.ok(cheap.take && cheap.weight < safe.weight)
      await learn(engine, mind, {
        target: null,
        key: 'fork',
        context: 'approach',
        tactic: 'conserve',
        gain: -1,
        scars: Array.from({ length: Math.ceil(safe.weight / 4.5) }, () => ({ d: p.d, x: p.x })),
      })
      const dear = await whatIf(engine, mind, p, 0)
      assert.equal(dear.take, false)
      assert.equal(dear.weight, safe.weight)
      assert.deepEqual(await engine.call(mind.handle, trialRoute, p), [{ weight: safe.weight, hops: p.hops }])
      assert.deepEqual(await engine.call(mind.handle, shortest, p), [safe])
    }
  }
})
