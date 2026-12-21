import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { loadEngine } from '../scripts/relate/engine.mjs'
import { watchMoves } from '../scripts/relate/mind-measures.mjs'
import { sampleStats } from '../scripts/relate/measure.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { canonical, courseLattice } from '../src/relate/lattice.js'
import { learn } from '../src/relate/learn.js'
import { createMind, freeMind, observe } from '../src/relate/mind.js'
import { brainsOf, openMinds, tapedMinds } from '../src/relate/minds.js'
import { approach, shortcuts, whatIf } from '../src/relate/shortcut.js'
import { allEdges, allNodes, conditions, tryLine } from '../src/relate/statements/shortcut.js'
import { shortest, trialRoute } from '../src/relate/statements/map.js'
import { minded } from '../src/rivals/minded.js'
import { cast } from '../src/rivals/personas.js'
import { grid } from './grid.js'

const engine = await mindEngine()
const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
const fork = shortcuts(lattice).get(0)
const persona = cast[4]
const options = { seed: 4, lattice, lines, map: true, scouting: 0 }

const proposal = (mind, near = []) => approach(fork, { mind }, { d: 110, lateral: 0 }, { lane: 4 }, near)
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

test('an interrupted trial rolls back its price before an outside read', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const p = proposal(mind)
  const safe = await engine.call(mind.handle, shortest, p)
  let outside
  await assert.rejects(
    engine.transaction(
      mind.handle,
      async (tx) => {
        await tx.call(tryLine, { trial: { cost: 0.1 } })
        const inside = await tx.call(trialRoute, p)
        assert.deepEqual(await tx.call(shortest, p), safe)
        assert.ok(inside[0].weight < safe[0].weight)
        outside = engine.call(mind.handle, trialRoute, p)
        throw new Error('cancel trial')
      },
      { rollback: true },
    ),
    /cancel trial/,
  )
  assert.deepEqual(await outside, [])
  assert.deepEqual(await engine.call(mind.handle, shortest, p), safe)
})

test('a thousand shortcut trials roll back the complete private graph', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const samples = {}
  const timed = {
    ...engine,
    transaction(handle, fn, opts) {
      return engine.transaction(
        handle,
        (tx) =>
          fn({
            call(statement, params) {
              return tx.call(statement, params, (samples[statement.name] ??= []))
            },
          }),
        opts,
      )
    },
  }
  const p = proposal(mind)
  const before = await checksum(mind)
  const safe = (await engine.call(mind.handle, shortest, p))[0].weight
  const clean = await whatIf(engine, mind, p, persona.risk)
  assert.ok(clean.take && clean.weight < safe, JSON.stringify({ clean, safe, p }))
  const { memory } = await loadEngine()
  const start = memory.buffer.byteLength
  const times = []
  for (let i = 0; i < 1000; i++) {
    const t0 = performance.now()
    const choice = await whatIf(timed, mind, p, persona.risk)
    times.push(performance.now() - t0)
    assert.deepEqual(choice, clean)
  }
  const growth = (memory.buffer.byteLength - start) / 1048576
  const after = await checksum(mind)
  assert.equal(before, after)
  const { median, p95 } = sampleStats(times)
  t.diagnostic(JSON.stringify({ before, after, growth, median, p95, desktopTargetMs: 1.5, safe, clean }))
  for (const statement of [conditions, tryLine, trialRoute]) {
    const series = samples[statement.name]
    assert.equal(series.length, 1000)
    t.diagnostic(JSON.stringify({ statement: statement.name, ...sampleStats(series) }))
  }
  await icy(mind)
  const avoid = await whatIf(engine, mind, p, persona.risk)
  assert.equal(avoid.take, false)
  assert.equal(avoid.weight, safe)
  assert.ok((await whatIf(engine, mind, p, 0.99)).take)
})

// Ride through Spruce Hollow on the same seeds with and without the sighting.
// Replay with a fresh drive and no open mind checks the recorded choice.
function start(seed) {
  const { id, name } = persona
  return new Heat(course, [{ id, name, persona, drive: minded(persona, lines) }], { seed, rules: '2' })
}

async function ride(seed, snow) {
  const heat = start(seed)
  const moves = watchMoves(brainsOf(heat))
  const field = await openMinds(engine, heat, { lines, lattice, budgetMs: Infinity })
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
    const { turns, pisteTacticChanges } = moves(heat, field.stats)
    return {
      took: Number(heat.events.some((e) => e.kind === 'fork')),
      turns,
      changed: pisteTacticChanges,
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
    changed = 0,
    first
  for (let seed = 1; seed <= seeds; seed++) {
    dry += (await ride(seed, false)).took
    const after = await ride(seed, true)
    ice += after.took
    turns += after.turns
    changed += after.changed
    first ??= after.intent
  }
  t.diagnostic(JSON.stringify({ seeds, dry, ice, turns, changed, first }))
  assert.ok(changed > 0)
  assert.ok(dry > 0 && ice <= dry / 2)
})

test('a busy turn skips the trial and never retries the same fork', async (t) => {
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
  const field = await openMinds(slow, heat, { lattice, lines, callMs: 1 })
  t.after(() => field.close())
  for (const d of [110, 120, 138, 150]) {
    rider.race.d = d
    field.frame()
    await field.settle()
    heat.clock += 0.25
    heat.ticks += 15
    field.due(rider, heat)
  }
  assert.ok(field.stats.turns > 1)
  assert.equal(field.stats.errors, 0)
  assert.equal(field.stats.calls[conditions.name], undefined)
  assert.ok(!heat.intents.some((e) => e.reason === 'piste'))
})

test('closing a mind waiting to test a tentative price rolls back before free', async () => {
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
  const field = await openMinds(slow, heat, { lattice, lines, callMs: 1 })
  field.frame()
  await new Promise((resolve) => setImmediate(resolve))
  assert.ok(field.busy)
  assert.equal(field.stats.calls[tryLine.name].length, 1)
  await field.close()
  await field.settle()
  assert.equal(field.stats.errors, 0)
  assert.equal(field.minds()[0].mind.closed, true)
})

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
      const cheap = await whatIf(engine, mind, { ...p, base: 0.1 }, 0)
      assert.ok(cheap.take && cheap.weight < safe.weight)
      const dear = await whatIf(engine, mind, { ...p, base: safe.weight }, 0)
      assert.equal(dear.take, false)
      assert.equal(dear.weight, safe.weight)
      assert.deepEqual(await engine.call(mind.handle, trialRoute, p), [])
      assert.deepEqual(await engine.call(mind.handle, shortest, p), [safe])
    }
  }
})
