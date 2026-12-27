// The perceive, decide and act loop (#59): minds in a headless heat through the Node engine.
import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, rows, run } from '../scripts/relate/engine.mjs'
import { STEP } from '../src/terrain.js'
import { LANES } from '../src/relate/lattice.js'
import { FRAME_BUDGET_MS, QUIET_COUNT, breather, rateFor, scheduler } from '../src/relate/scheduler.js'
import { intentFrom, treeSight } from '../src/relate/think.js'
import { laneAt, sightOf } from '../src/relate/senses.js'
import * as catalog from '../src/relate/statements/mind.js'
import { inView } from '../src/relate/statements/senses.js'
import { ReplayTape } from '../src/replay.js'
import { readTape, writeTape } from '../src/replay/file.js'
import { sampleRival } from '../src/replay/rivals.js'
import { read } from './count.js'
import { course, engine, entries, finishes, lattice, lines, mindHeat, world } from './minds.js'
import { PRESENT } from './present-mind.js'
import { Heat } from '../src/heat.js'
import { openMinds, tapedMinds } from '../src/relate/minds.js'

const { createMind, freeMind, observe, profileOf } = await import('../src/relate/mind.js')

const env = { mode: 1, seconds: 12, drift: 15 }

test('work of many parts gives way to the page once a task has taken its time, and not before', async () => {
  let at = 0
  const between = breather(50, () => at)
  assert.equal(between(), null)
  at = 49
  assert.equal(between(), null)
  at = 50
  const rest = between()
  let rested = false
  rest.then(() => (rested = true))
  await null
  assert.equal(rested, false)
  await rest
  at = 99
  assert.equal(between(), null)
  at = 100
  assert.ok(between())
})

test('the scheduler gives one rider a frame, each at most `rate` a second, and none when it must not', () => {
  assert.deepEqual([rateFor(0), rateFor(1), rateFor(2)], [2, 5, 5])
  const s = scheduler(3, { rate: 5 })
  const picks = []
  for (let f = 0; f < 60; f++) picks.push(s.pick({ clock: f / 60 }))
  // In rotation, one a frame, and each rider again only 0.2 s later.
  assert.deepEqual(picks.slice(0, 4), [0, 1, 2, null])
  for (const i of [0, 1, 2]) assert.equal(picks.filter((p) => p === i).length, 5, `rider ${i} in one second`)
  const quiet = scheduler(2)
  assert.equal(quiet.pick({ clock: 0, paused: true }), null)
  assert.equal(quiet.pick({ clock: 0, replay: true }), null)
  assert.equal(quiet.pick({ clock: 0, spent: FRAME_BUDGET_MS + 0.1 }), null)
  assert.equal(quiet.pick({ clock: 0, spent: FRAME_BUDGET_MS }), null)
  assert.equal(quiet.pick({ clock: 0, spent: FRAME_BUDGET_MS, due: () => false }), null)
  assert.equal(quiet.skipped, 2)
  assert.equal(quiet.pick({ clock: 0, count: QUIET_COUNT - 0.1 }), null)
  assert.equal(quiet.pick({ clock: 0, count: 2 }), 0)
  assert.equal(quiet.pick({ clock: 0, due: () => false }), null)
})

test('a queued worker request costs at most one eligible draw and never changes rider order', () => {
  const plan = scheduler(2)
  const busy = () => true
  assert.equal(plan.pick({ clock: 1, busy }), null)
  assert.equal(plan.pick({ clock: 1.1, busy, spent: FRAME_BUDGET_MS }), null)
  assert.equal(plan.pick({ clock: 1.2, busy }), 0)
  assert.equal(plan.pick({ clock: 1.3, busy }), null)
  assert.equal(plan.pick({ clock: 1.4 }), 1)
  assert.equal(plan.skipped, 3)
  assert.equal(plan.queueSkips, 2)
})

test('a deferred write skips the queue check only for the rider resuming it', () => {
  const plan = scheduler(2)
  assert.equal(plan.pick({ clock: 1 }), 0)
  const resuming = 0
  const busy = (i) => i !== resuming
  assert.equal(plan.pick({ clock: 1.3, busy }), null)
  assert.equal(plan.pick({ clock: 1.4, busy }), 1)
  assert.equal(plan.pick({ clock: 1.5, busy }), resuming)
  assert.equal(plan.queueSkips, 1)
})

test('an eight-rider minds heat on Rising Wolf finishes, with at most one rider thinking a frame', async () => {
  let turns = 0
  let most = 0
  const { heat, field } = await mindHeat({
    ...PRESENT,
    each: (h, f) => {
      most = Math.max(most, f.stats.turns - turns)
      turns = f.stats.turns
    },
  })
  assert.ok(heat.done)
  assert.equal(heat.riders.filter((r) => r.finishedAt === null).length, 0)
  assert.equal(most, 1)
  assert.ok(field.stats.turns > 1000, `${field.stats.turns} turns`)
  assert.deepEqual([field.stats.errors, field.stats.missed], [0, 0])
  // Every rider took up intents of its own, hazards among them.
  for (const r of heat.riders) assert.ok(heat.intents.some((e) => e.rider === r.id))
  assert.ok(heat.intents.some((e) => e.reason === 'hazard'))
  assert.ok(heat.intents.some((e) => e.reason === 'map'))
  assert.ok(field.stats.calls['map.reprice'].length > 0)
  assert.ok(field.stats.calls['map.replan'].length <= heat.riders.length * Math.ceil(heat.clock))
  assert.ok(field.stats.calls['mind.report'].length > 0)
  assert.ok(field.stats.calls['mind.rank'].length > 0)
  const revised = field.minds().filter(({ mind }) => mind.revisionSeq > 0)
  assert.ok(revised.length >= 3, `${revised.length} of eight riders revised a belief`)
})

test('so does one of default minds, with one read a turn and nothing else that a map or payoffs ask', async () => {
  let turns = 0
  let most = 0
  const { heat, field } = await mindHeat({
    each: (h, f) => {
      most = Math.max(most, f.stats.turns - turns)
      turns = f.stats.turns
    },
  })
  assert.ok(heat.done)
  assert.equal(heat.riders.filter((r) => r.finishedAt === null).length, 0)
  assert.equal(most, 1)
  assert.ok(field.stats.turns > 1000, `${field.stats.turns} turns`)
  assert.deepEqual([field.stats.errors, field.stats.missed], [0, 0])
  const { calls } = field.stats
  for (const name of ['map.reprice', 'map.replan', 'mind.rank', 'mind.shortcut'])
    assert.equal(calls[name], undefined, name)
  assert.equal(calls['mind.turn'].length + calls['mind.turnAhead'].length, field.stats.turns)
  assert.ok(calls['mind.report'].length > 0)
  assert.ok(heat.intents.some((e) => e.reason === 'held'))
  // The snow it sees still changes what it believes.
  const revised = field.minds().filter(({ mind }) => mind.revisionSeq > 0)
  assert.ok(revised.length >= 3, `${revised.length} of eight riders revised a belief`)
})

test('a heat is the same whether each turn resolves in its own frame or just before it takes effect', async () => {
  for (const mind of [PRESENT, {}]) {
    const now = await mindHeat({ ...mind, seed: 6 })
    const late = await mindHeat({ ...mind, seed: 6, wait: 'due' })
    assert.deepEqual(finishes(late.heat), finishes(now.heat))
    assert.deepEqual(late.heat.intents, now.heat.intents)
    // Each intent took effect a fixed number of ticks after its turn started.
    assert.ok(now.heat.intents.every((e) => Number.isInteger(e.tick)))
  }
})

test('a rider that believes in ice on its lane ahead rides another lane there', async () => {
  // The first rider of the field with a risk low enough for a sure ice belief to steer it, past
  // Rising Wolf's first range (629 m) and before the next fork (802 m).
  const i = entries().findIndex((e) => e.persona.risk <= 0.6)
  const from = 66
  const passing = async (ice = []) => {
    const lanes = []
    await mindHeat({
      ...PRESENT,
      onOpen: async (f) => {
        const { mind } = f.minds()[i]
        for (const [k, lane] of ice.entries()) {
          const cell = lattice.cells.find((c) => c.station === from + k && c.lane === lane && c.line === -1)
          const belief = {
            kind: 'ice',
            spot: cell.key,
            station: cell.station,
            lane,
            conf: 1,
            t: 0,
            source: 'saw',
          }
          await observe(engine, mind, belief)
        }
      },
      each: (h) => {
        const r = h.riders[i].race
        const k = Math.floor(r.d / STEP) - from
        if (k >= 0 && k < 6 && lanes[k] === undefined && r.phase === 'ski') lanes[k] = laneAt(r.lateral)
      },
    })
    return lanes
  }
  // Ice wherever the rider rode without the belief, on the same seed, over six stations: the rider
  // sees four ahead, and its intent takes effect LAG ticks after its turn.
  const without = await passing()
  const withIce = await passing(without)
  assert.equal(without.length, 6)
  assert.ok(
    withIce.some((lane, k) => lane !== without[k]),
    `lanes ${without} without the belief and ${withIce} with it`,
  )
})

test('a race worker is asked for every mind at once, and one it cannot open closes them all', async () => {
  for (const [name, answer, opens] of [
    ['all of them', (i) => i + 1, true],
    ['a worker that stops', (i) => (i < 2 ? i + 1 : null), false],
    ['a seed that fails', (i) => (i === 1 ? Promise.reject(new Error('no memory')) : i + 1), false],
  ]) {
    const heat = new Heat(course, entries(), { seed: 4, rules: '2' })
    const seeds = []
    const freed = []
    const worker = {
      onFailure: () => () => {},
      elapsed: () => 0,
      pageTime: () => 0,
      spent: () => 0,
      create: async () => null,
      call: async () => [],
      transaction: async () => null,
      seed: () => new Promise((resolve) => seeds.push(resolve)),
      free: async (handle) => freed.push(handle),
    }
    const opening = openMinds(worker, heat, { lines, lattice })
    const all = heat.riders.map((_, i) => i + 1)
    assert.equal(seeds.length, all.length, name)
    seeds.forEach((resolve, i) => resolve(answer(i)))
    if (name === 'a seed that fails') await assert.rejects(opening, /no memory/)
    else {
      const field = await opening
      assert.equal(!!field, opens, name)
      if (field) assert.equal(field.size, all.length)
      await field?.close()
    }
    const open = { 'a worker that stops': [1, 2], 'a seed that fails': all.filter((h) => h !== 2) }
    assert.deepEqual(freed.toSorted(), open[name] ?? all, name)
  }
})

test('on the page engine no mind opens once the heat has gone on without them', async () => {
  const opened = []
  const freed = []
  const late = new AbortController()
  // The start gives up while the second mind opens.
  const slow = Object.create(engine, {
    create: {
      value: async (options) => {
        const db = await engine.create(options)
        if (opened.push(db) === 2) late.abort()
        return db
      },
    },
    free: { value: async (db) => (freed.push(db), engine.free(db)) },
  })
  const heat = new Heat(course, entries(), { seed: 4, rules: '2' })
  assert.ok(heat.riders.length > 2)
  assert.equal(await openMinds(slow, heat, { lines, lattice, signal: late.signal }), null)
  assert.equal(opened.length, 2)
  assert.deepEqual(new Set(freed), new Set(opened))
})

test('a rider that crashes on ice it knew nothing of holds a crashed belief afterwards', async (t) => {
  const heat = new Heat(course, entries(), { seed: 4, rules: '2' })
  const field = await openMinds(engine, heat, { lines, lattice, world: () => world, budgetMs: Infinity })
  t.after(() => field.close())
  const step = async () => {
    field.frame()
    await field.settle()
    heat.update(1 / 60, new Set(), 0)
  }
  // Let the whole field exchange its warnings. Which hazards are still
  // unknown depends on the tips, so choose the fall site after the start.
  const rider = heat.riders[2]
  const { race } = rider
  while (race.phase === 'count' && heat.ticks < 600) await step()
  assert.equal(race.phase, 'ski')
  const { mind } = field.minds().find(({ id }) => id === rider.id)
  const known = new Set(read(mind.handle, 'MATCH (b:Belief) RETURN b.key AS key').map((r) => r.key))
  const cell = lattice.cells.find(
    (c) =>
      c.line === -1 && c.d > 300 && c.d < course.ranges[0] - 50 && c.ice > 0.3 && !known.has('ice@' + c.key),
  )
  assert.ok(cell, 'a real ice patch still unknown after tips')
  Object.assign(race, { d: cell.d, x: cell.x, speed: 16 })
  assert.equal(laneAt(race.lateral), cell.lane)
  assert.ok(race.fall('balance'))
  for (let i = 0; i < 180; i++) await step()
  assert.equal(field.stats.errors, 0)
  const after = read(
    mind.handle,
    "MATCH (b:Belief)-[:ABOUT]->(s:Spot) WHERE s.key = $spot AND b.kind = 'ice' RETURN b.kind AS kind, b.source AS source, b.conf AS conf",
    { spot: cell.key },
  )
  // Written at full confidence. Another sighting may average it towards the reading.
  assert.deepEqual(
    after.map(({ kind, source }) => ({ kind, source })),
    [{ kind: 'ice', source: 'crashed' }],
  )
  assert.ok(after[0].conf > 0.9, `conf ${after[0].conf}`)
})

test('with an engine that fails mid-heat, every rider still finishes on policy v2', async () => {
  let calls = 0
  let listeners = []
  let failed = false
  const failing = {
    ...engine,
    call(handle, statement, params) {
      if (failed) return Promise.resolve(null)
      if (++calls === 400) {
        failed = true
        for (const l of listeners) l(new WebAssembly.RuntimeError('unreachable'))
        return Promise.resolve(null)
      }
      return engine.call(handle, statement, params)
    },
    onFailure: (l) => (listeners.push(l), () => {}),
  }
  const { heat, field } = await mindHeat({ engine: failing })
  assert.ok(failed && field.failed)
  assert.ok(heat.done)
  assert.equal(heat.riders.filter((r) => r.finishedAt === null).length, 0)
  listeners = []
  // The intents dropped at the failure are logged, so a re-race from the log is the same heat.
  const again = new Heat(course, entries(), { seed: 4, rules: '2' })
  tapedMinds(again, heat.intents)
  while (!again.done) again.update(1 / 60, new Set(), 0)
  assert.deepEqual(finishes(again), finishes(heat))
  assert.deepEqual(again.events, heat.events)
})

test('a minds heat replays from its tape with the engine’s call throwing', async () => {
  let tape = null
  const { heat } = await mindHeat({
    onOpen: (f, h) => {
      tape = new ReplayTape(h.riders[0].race, h)
    },
    each: (h) => tape.record(h.riders[0].race, 1 / 60, env),
  })
  const call = engine.call
  engine.call = () => {
    throw new Error('Relate called during replay')
  }
  try {
    const played = readTape(writeTape(tape), heat.riders[0].race)
    for (const track of played.rivals)
      for (const t of [5, 30, played.duration - 1])
        assert.ok(Number.isFinite(sampleRival(played, track, t).d))
    assert.ok(played.intents.length > 0)
  } finally {
    engine.call = call
  }
})

test('a decision row turns into one intent: recover, a feeling, a hazard lane or nothing', () => {
  const persona = { risk: 0.2, aggression: 0.8 }
  const at = { clock: 10, station: 50, lane: 4, down: false, balance: 1 }
  const none = {
    beliefs: [],
    steps: [50, 51, 52, 53].map((st) => ({ i: st, st, lane: 4 })),
    feelings: [],
    near: [],
  }
  assert.equal(intentFrom(none, persona, at), null)
  assert.equal(intentFrom(none, persona, { ...at, down: true }).tactic, 'recover')
  const ice = { ...none, beliefs: [{ st: 52, lane: 4, kind: 'ice', conf: 0.9 }] }
  const avoid = intentFrom(ice, persona, at)
  assert.deepEqual([avoid.tactic, avoid.reason], ['settle', 'hazard'])
  assert.ok([LANES[3], LANES[5]].includes(avoid.lane))
  // A tree in lane 3 ahead: the rider goes right, since going left would cross it.
  assert.equal(intentFrom(ice, persona, at, new Set(['51:3'])).lane, LANES[5])
  // Trees on both sides: no lane is clear, so the rider keeps its plan rather than cross a tree.
  assert.equal(intentFrom(ice, persona, at, new Set(['51:3', '52:5'])), null)
  // Lattice trees mark cells only on the piste of a course that has them.
  const visible = treeSight(lattice)({ station: 0, lane: 4 }, { skill: 1 })
  const all = new Set()
  const see = treeSight(lattice)
  for (const { station, lane } of lattice.cells)
    for (const key of see({ station, lane }, persona)) all.add(key)
  assert.ok(all.size > visible.size)
  assert.ok([...all].every((k) => lattice.cells.some((c) => c.line === -1 && c.station + ':' + c.lane === k)))
  // A bold rider shrugs off the same belief.
  assert.equal(intentFrom(ice, { risk: 0.9 }, at), null)
  const grudge = { ...none, near: [{ id: 'r9', along: -6, across: 0.5, grudge: 0.8, respect: 0.5 }] }
  assert.deepEqual(
    { ...intentFrom(grudge, persona, at) },
    { tactic: 'block', target: 'r9', lane: null, expiry: 11, reason: 'grudge' },
  )
  const respect = { ...none, near: [{ id: 'r3', along: 8, across: 0.5, grudge: 0, respect: 0.9 }] }
  assert.equal(intentFrom(respect, persona, at).tactic, 'draft')
  // Out of reach, a feeling does nothing.
  assert.equal(intentFrom({ ...none, near: [{ ...grudge.near[0], along: -60 }] }, persona, at), null)
})

test('a rider sees further and wider with skill', () => {
  assert.deepEqual(sightOf({ skill: 0 }), { span: 4, width: 1 })
  assert.deepEqual(sightOf({ skill: 1 }), { span: 10, width: 2 })
  assert.equal(laneAt(0), LANES.indexOf(0))
  assert.equal(laneAt(-9), 0)
})

test('the loop statements keep within their budgets on a seeded Rising Wolf mind', async () => {
  const p = { id: 'r0', name: 'R0', skill: 0.9, risk: 0.5, aggression: 0.5, accuracy: 0.8, flair: 0.4 }
  const rivals = Array.from({ length: 7 }, (_, k) => ({ id: 'r' + (k + 1), name: 'R' + (k + 1) }))
  const mind = await createMind(engine, p, { lattice, lines, rivals, seed: 5 })
  const db = mind.handle
  db.setStatementTimeout(0)
  world.handle.setStatementTimeout(0)
  try {
    const near = [1, 2, 3, 4].map((k) => ({
      id: 'r' + k,
      along: k * 5 - 12,
      across: 1,
      closing: 0.5,
      tow: k > 2,
    }))
    const situation = {
      place: 3,
      gapAhead: 0.4,
      gapBehind: 0.6,
      boost: 30,
      balance: 1,
      chain: 2,
      toRange: 400,
      toFinish: 2000,
      view: 100,
    }
    let seq = 0
    const seen = () => [{ seq: seq++, kind: 'overtake', rider: 'r1', other: 'r2', d: 600, t: 30 }]
    const saw = [
      {
        key: 'ice@r13:s60:l3',
        spot: 'r13:s60:l3',
        run: 13,
        station: 60,
        lane: 3,
        kind: 'ice',
        conf: 0.8,
        t: 30,
      },
    ]
    for (const [statement, params] of [
      [catalog.situation, () => ({ s: situation, t: 30 })],
      [
        catalog.perceive,
        () => ({
          s: situation,
          t: 30,
          ids: near.map((n) => n.id),
          changes: Object.fromEntries(near.map(({ id, ...changes }) => [id, changes])),
        }),
      ],
      [catalog.witness, () => ({ seen: seen() })],
      [catalog.sawSnow, () => ({ saw })],
      [catalog.decide, () => ({ s: 60, run: 13, near: ['r1', 'r2'] })],
      [
        catalog.intends,
        () => ({ tactic: 'draft', target: 'r2', lane: null, expiry: 31, reason: 'respect', t: 30 }),
      ],
    ])
      assertBudget(statement.name, () => run(db, statement, params()), statement.budgetMs)
    assertBudget(
      inView.name,
      () => run(world.handle, inView, { from: 60, to: 70, lo: 2, hi: 6, lanes: 9 }),
      inView.budgetMs,
    )
    assert.equal(rows(db, catalog.intended).length, 1)
    assert.equal(read(db, 'MATCH (s:Seen) RETURN count(s) AS n')[0].n, 32)
    assert.equal(read(db, 'MATCH (:Self)-[n:NEAR]->() RETURN count(n) AS n')[0].n, 4)
  } finally {
    await freeMind(engine, mind)
  }
})

test('paced, a turn’s calls spread over frames and only one turn is in flight', async () => {
  // Each call costs 0.8 ms on the engine's clock: a frame lets one call through, and a second
  // while the first took under callMs.
  let clock = 0
  const slow = Object.create(engine, {
    call: { value: (...args) => ((clock += 0.8), engine.call(...args)) },
    elapsed: { value: () => clock },
  })
  const heat = new Heat(course, entries(), { seed: 4, rules: '2' })
  const field = await openMinds(slow, heat, {
    lines,
    lattice,
    world: () => world,
    callMs: 1,
    budgetMs: Infinity,
  })
  const perFrame = []
  for (let k = 0; k < 900 && !heat.done; k++) {
    const before = clock
    field.frame()
    // Let every call this frame allows run before the frame's ticks.
    for (let m = 0; m < 20; m++) await Promise.resolve()
    perFrame.push(Math.round((clock - before) / 0.8))
    heat.update(1 / 60, new Set(), 0)
  }
  await field.close()
  assert.ok(field.stats.turns > 20, `${field.stats.turns} turns`)
  assert.ok(Math.max(...perFrame) <= 2, `calls in a frame: ${Math.max(...perFrame)}`)
  assert.ok(perFrame.filter((n) => n > 0).length > field.stats.turns, 'turns took more than a frame each')
})

test('a rider revises a scouted patch after clear snow, then a crash there', async () => {
  const { beliefHistory, changedMind } = await import('../src/relate/history.js')
  async function race(duringRead) {
    const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
    const sight = { hazards: [] }
    const field = await openMinds(engine, heat, {
      lines,
      lattice,
      map: false,
      world: () => sight,
      budgetMs: Infinity,
    })
    try {
      const [{ mind }] = field.minds()
      const [{ key, spot, conf }] = read(
        mind.handle,
        `MATCH (b:Belief)-[:ABOUT]->(s:Spot)
         WHERE b.kind = 'ice' AND b.conf > 0.5 AND b.source = 'scouted' AND s.lane < 9 AND s.station < 50
         RETURN b.key AS key, s.key AS spot, b.conf AS conf ORDER BY key LIMIT 1`,
      )
      const cell = lattice.cells.find((c) => c.key === spot)
      const r = heat.riders[0].race
      Object.assign(r, { phase: 'ski', d: cell.d, x: cell.x })
      field.frame()
      if (!duringRead) await field.settle()
      // A frame can log and queue a crash before the first worker reply.
      // Only the next turn has both this crash and its witnessed event.
      assert.ok(r.fall('balance'))
      const event = heat.events.find((e) => e.kind === 'fall')
      if (duringRead) {
        field.frame()
        await field.settle()
      }
      sight.hazards = world.hazards
      for (let i = 0; i < 15; i++) {
        heat.update(1 / 60, new Set(), 0)
        field.frame()
        await field.settle()
      }
      assert.equal(field.stats.errors, 0)
      const chain = await beliefHistory(engine, mind, key)
      assert.deepEqual(
        chain.map((row) => [row.cause, row.from, row.conf]),
        [
          ['nothing-there', conf, 0.1],
          ['crashed', 0.1, 1],
        ],
      )
      assert.deepEqual(
        (await changedMind(engine, mind)).map((row) => row.cause),
        ['nothing-there', 'crashed'],
      )
      assert.deepEqual(
        read(mind.handle, 'MATCH (r:Revision)-[:BECAUSE]->(s:Seen) RETURN s.seq AS seq, s.kind AS kind'),
        [{ seq: event.seq, kind: 'fall' }],
      )
      return chain
    } finally {
      await field.close()
    }
  }
  assert.deepEqual(await race(false), await race(true))
})

test('a paced timeout retries just the interrupted statement on the next draw', async () => {
  const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
  let draw = 0
  const writes = []
  let reads = 0
  const slow = {
    ...engine,
    async call(db, statement, params, samples) {
      if (statement === catalog.turn) reads++
      if (statement === catalog.perceive) {
        writes.push({ draw, params })
        if (writes.length === 1) throw new Error('mind.perceive: query timed out after 8ms')
      }
      return engine.call(db, statement, params, samples)
    },
  }
  const field = await openMinds(slow, heat, { lines, lattice, callMs: 1000, budgetMs: Infinity })
  field.watch()
  try {
    while (writes.length < 2 && draw < 600) {
      draw++
      field.frame()
      await new Promise((resolve) => setImmediate(resolve))
      heat.update(1 / 60, new Set(), 0)
    }
    assert.equal(writes.length, 2)
    assert.equal(writes[1].draw, writes[0].draw + 1)
    assert.equal(writes[1].params, writes[0].params)
    assert.equal(reads, 1)
    assert.deepEqual([field.stats.retries, field.stats.errors], [1, 0])
    const { mind } = field.minds()[0]
    assert.deepEqual(mind.situation, writes[0].params.s)
  } finally {
    await field.close()
  }
})

test('a second write timeout yields to another rider before resuming exactly the interrupted snapshot', async () => {
  const heat = new Heat(course, entries(2), { seed: 4, rules: '2' })
  const calls = []
  const reads = []
  let first
  let failures = 0
  const slow = {
    ...engine,
    // A story is outstanding while the first rider waits to retry.
    hasPending: () => failures === 2,
    async call(db, statement, params, samples) {
      if (statement === catalog.turn) reads.push(db)
      if (statement === catalog.perceive) {
        first ??= db
        calls.push({ db, params })
        if (db === first && failures++ < 2) throw new Error('mind.perceive: query timed out after 8ms')
      }
      return engine.call(db, statement, params, samples)
    },
  }
  const field = await openMinds(slow, heat, { lines, lattice, callMs: 1000, budgetMs: Infinity })
  field.watch()
  try {
    for (let draw = 0; failures < 3 && draw < 600; draw++) {
      field.frame()
      await new Promise((resolve) => setImmediate(resolve))
      heat.update(1 / 60, new Set(), 0)
    }
    assert.equal(failures, 3)
    assert.equal(calls[1].db, first)
    assert.notEqual(calls[2].db, first)
    assert.equal(calls[3].db, first)
    assert.equal(calls[0].params, calls[3].params)
    assert.equal(reads.filter((db) => db === first).length, 1)
    assert.equal(field.stats.queueSkips, 1)
    const { retries, deferrals, waitingWrites, errors } = field.stats
    assert.deepEqual([retries, deferrals, waitingWrites, errors], [2, 1, 0, 0])
    assert.deepEqual(
      field.minds().find(({ mind }) => mind.handle === first).mind.situation,
      calls[0].params.s,
    )
  } finally {
    await field.close()
  }
})

test('closing with an interrupted write releases its suspended turn without another call', async () => {
  const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
  let attempts = 0
  const slow = {
    ...engine,
    async call(db, statement, params, samples) {
      if (statement === catalog.perceive) {
        attempts++
        throw new Error('mind.perceive: query timed out after 8ms')
      }
      return engine.call(db, statement, params, samples)
    },
  }
  const field = await openMinds(slow, heat, { lines, lattice, callMs: 1000, budgetMs: Infinity })
  field.watch()
  try {
    for (let draw = 0; !field.stats.waitingWrites && draw < 600; draw++) {
      field.frame()
      await new Promise((resolve) => setImmediate(resolve))
      heat.update(1 / 60, new Set(), 0)
    }
    assert.equal(field.stats.waitingWrites, 1)
  } finally {
    await field.close()
  }
  await field.settle()
  assert.equal(attempts, 2)
  assert.equal(field.stats.waitingWrites, 0)
  assert.equal(field.stats.cancelledDeferrals, 1)
  assert.equal(field.busy, false)
})

for (const [who, mind] of [
  ['', PRESENT],
  [', by default', {}],
])
  test(
    'a permanently slow write cannot starve the next decision or keep a reader waiting' + who,
    async () => {
      const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
      let reads = 0
      const slow = {
        ...engine,
        async call(db, statement, params, samples) {
          if (statement === catalog.turn) reads++
          if (statement === catalog.perceive) throw new Error('mind.perceive: query timed out after 8ms')
          return engine.call(db, statement, params, samples)
        },
      }
      const field = await openMinds(slow, heat, { ...mind, lines, lattice, callMs: 1000, budgetMs: Infinity })
      field.watch()
      try {
        let read
        let settled = false
        for (let draw = 0; reads < 2 && draw < 600; draw++) {
          field.frame()
          await new Promise((resolve) => setImmediate(resolve))
          heat.update(1 / 60, new Set(), 0)
          if (field.stats.waitingWrites && !read) read = field.settle().then(() => (settled = true))
        }
        assert.equal(reads, 2)
        assert.equal(settled, true)
        assert.equal(field.stats.exhaustedWrites, 1)
        assert.equal(field.stats.errors, 1)
        assert.equal(field.stats.staleViews, 1)
        // A stale traffic snapshot must not swallow the whole turn.
        assert.equal(field.stats.recorded['map.replan'], mind.routes ? 1 : undefined)
        assert.equal(field.minds()[0].mind.situation, undefined)
      } finally {
        await field.close()
      }
    },
  )

for (const [what, mind] of [
  ['snow and the route survive', PRESENT],
  ['by default the snow survives', {}],
])
  test(what + ' an exhausted traffic write and the next view catches up', async (t) => {
    const heat = new Heat(course, entries(2), { seed: 4, rules: '2' })
    for (const { race } of heat.riders) race.phase = 'ski'
    const patch = world.hazards.find((h) => h.ice > 0.3 && h.lane === 4 && h.st > 4)
    for (const { race } of heat.riders) race.d = (patch.st - 1) * STEP
    let first
    const traffic = []
    const slow = {
      ...engine,
      async call(db, statement, params, samples) {
        if (statement === catalog.perceive) {
          first ??= db
          if (db === first) {
            traffic.push(params)
            if (traffic.length <= 3) throw new Error('mind.perceive: query timed out after 8ms')
          }
        }
        return engine.call(db, statement, params, samples)
      },
    }
    const field = await openMinds(slow, heat, {
      ...mind,
      lines,
      lattice,
      callMs: 1000,
      budgetMs: Infinity,
      world: () => ({ hazards: [patch] }),
    })
    field.watch()
    t.after(() => field.close())
    for (let i = 0; i < 100 && traffic.length < 4; i++) {
      field.frame()
      await new Promise((resolve) => setImmediate(resolve))
      heat.update(1 / 60, new Set(), 0)
    }
    assert.equal(traffic.length, 4)
    assert.ok(traffic[3].t > traffic[0].t)
    assert.equal(field.stats.errors, 1)
    assert.equal(field.stats.staleViews, 1)
    const rider = field.minds().find(({ mind }) => mind.handle === first).mind
    assert.deepEqual(rider.situation, traffic[3].s)
    assert.ok(rider.inView.length)
    if (mind.routes) assert.ok(field.stats.recorded['map.replan'] >= 2)
    else assert.equal(field.stats.recorded['map.replan'], undefined)
    assert.ok(field.stats.recorded['mind.sawSnow'] >= 2)
    assert.deepEqual(
      read(first, 'MATCH (b:Belief) WHERE b.key = $key RETURN b.source AS source', {
        key: 'ice@' + patch.key,
      }),
      [{ source: 'saw' }],
    )
  })

test('the clearance of a hidden tree cannot veto a step inside the current view', () => {
  const cells = [{ station: 13, lane: 4, line: -1, d: 130, x: 0 }]
  const trees = [{ d: 136, x: 0, radius: 3, line: -1 }]
  const see = treeSight({ cells, trees })
  const novice = { skill: 0 }
  assert.equal(see({ station: 10, lane: 4 }, novice).size, 0)
  assert.equal(see({ station: 11, lane: 2 }, novice).size, 0)
  assert.ok(see({ station: 11, lane: 4 }, novice).has('13:4'))
  assert.ok(see({ station: 10, lane: 2 }, { skill: 1 }).has('13:4'))
})
