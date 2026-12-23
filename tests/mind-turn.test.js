import test from 'node:test'
import assert from 'node:assert/strict'
import { assertBudget, rows } from '../scripts/relate/engine.mjs'
import { Heat } from '../src/heat.js'
import { course, engine, entries, lattice, lines, world } from './minds.js'
import { PRESENT } from './present-mind.js'
import { createMind, decide, freeMind, readTurn, resent, turnWindow } from '../src/relate/mind.js'
import { LAG, openMinds } from '../src/relate/minds.js'
import { forkLane, forkStation, missingSnow, sense } from '../src/relate/senses.js'
import { forkView } from '../src/relate/statements/senses.js'
import { loadBeliefs, turn } from '../src/relate/statements/mind.js'
import { snow } from '../src/relate/statements/course.js'
import { intentFrom } from '../src/relate/think.js'
import { execute } from '../src/rivals/intent.js'

test('a world lookup gives the same worst two visible cells as a direct query', async () => {
  assert.ok(world.hazards.length > 128)
  assertBudget(snow.name, () => rows(world.handle, snow), snow.budgetMs, { samples: 10, warmup: 2 })
  for (const d of [0, 85, 300, 603, 1120, course.length])
    for (const lateral of [-9, 0, 8])
      for (const skill of [0, 0.8]) {
        const race = { d, lateral }
        assert.deepEqual(
          await sense(engine, world, race, { skill }),
          await sense(engine, { handle: world.handle }, race, { skill }),
        )
      }
})

test('a rider sees only its own fork lanes, in the projection and a direct world read', async () => {
  const direct = { handle: world.handle }
  for (const line of course.glades) {
    for (const x of [-5, 0, 5]) {
      const race = { line, d: line.enter, x }
      const saw = await sense(engine, world, race, { skill: 1 })
      assert.deepEqual(saw, await sense(engine, direct, race, { skill: 1 }))
      assert.ok(saw.length > 0 && saw.length <= 2)
      for (const b of saw) {
        assert.equal(lattice.cells.find((c) => c.key === b.spot).line, line.i)
        assert.ok(Math.abs(b.lane - forkLane(line.i, x)) <= 2)
      }
    }
  }
  const line = course.glades[0]
  assert.equal(forkStation(line, line.enter), 19)
  assert.equal(forkStation(line, line.exit), 46)
  const params = { from: 19, to: 29, lo: 9, hi: 13 }
  assertBudget(forkView.name, () => rows(world.handle, forkView, params), forkView.budgetMs)
})

// How far across a rider comes onto the shortcut decides which ice it sees there first. On seed 4 a
// default mind has no route to put it on this lane.
for (const [who, mind, seed] of [
  ['', PRESENT, 4],
  [', by default too', {}, 1],
])
  test(
    'a normal Spruce Hollow run teaches the rider about unscouted ice on the shortcut' + who,
    async (t) => {
      const heat = new Heat(course, [{ ...entries()[6], lane: 0 }], { seed, rules: '2' })
      const field = await openMinds(engine, heat, {
        ...mind,
        lines,
        lattice,
        world: () => world,
        budgetMs: Infinity,
      })
      t.after(() => field.close())
      const [{ mind: rider }] = field.minds()
      const cell = lattice.cells.find((c) => c.station === 23 && c.lane === 11)
      const belief = async () => {
        const { beliefs } = await decide(engine, rider, { station: cell.station, run: rider.run })
        return beliefs.find((b) => b.st === cell.station && b.lane === cell.lane && b.kind === 'ice')
      }
      assert.equal(await belief(), undefined)
      const { race } = heat.riders[0]
      while (race.d < cell.d + 20 && heat.clock < 30) {
        field.frame()
        await field.settle()
        heat.update(1 / 60, new Set(), 0)
      }
      assert.equal(field.stats.errors, 0)
      assert.equal(race.line?.i, cell.line)
      const learned = await belief()
      assert.equal(learned.source, 'saw')
      assert.equal(learned.conf, cell.ice)
      for (const view of [world, { handle: world.handle }])
        assert.deepEqual(await missingSnow(engine, view, cell, [learned]), [])
    },
  )

test('a balance fall remembers the local fork lane or the absolute piste lane, even without sight', async () => {
  for (const [station, lane] of [
    [22, 10],
    [1, 5],
  ]) {
    const cell = lattice.cells.find((c) => c.station === station && c.lane === lane)
    const heat = new Heat(course, [entries()[1]], { seed: 4, rules: '2' })
    const field = await openMinds(engine, heat, { lines, lattice, budgetMs: Infinity })
    try {
      const [{ mind }] = field.minds()
      const line = course.glades[cell.line] ?? null
      const x = cell.x - (line?.offset(cell.d) ?? 0)
      const { race } = heat.riders[0]
      Object.assign(race, { line, d: cell.d, x, phase: 'ski', speed: 16 })
      assert.ok(race.fall('balance'))
      assert.equal(heat.events.find((e) => e.kind === 'fall').line, cell.line)
      for (let i = 0; i < 15; i++) {
        field.frame()
        await field.settle()
        heat.update(1 / 60, new Set(), 0)
      }
      assert.equal(field.stats.errors, 0)
      assert.equal(field.stats.crashes, 1)
      const { beliefs } = await decide(engine, mind, { station, run: mind.run })
      const hit = beliefs.find((b) => b.st === station && b.lane === lane && b.kind === 'ice')
      assert.equal(hit.source, 'crashed')
      assert.equal(hit.conf, 1)
    } finally {
      await field.close()
    }
  }
})

test('the racing read agrees with the private plan, hazard beliefs and feelings for current traffic', async () => {
  const [self, ...rivals] = entries()
  const mind = await createMind(engine, self.persona, { lattice, lines, rivals, seed: 8 })
  const near = rivals.slice(0, 4).map(({ id }, i) => ({ id, along: i, across: 1 }))
  const ids = near.map((n) => n.id)
  try {
    await resent(engine, mind, ids[1], 0.9)
    // A remembered hazard from a different course at the same station
    // must not influence this decision, even at full confidence.
    const other = {
      spot: 'run1:60:2',
      station: 60,
      lane: 2,
      run: 1,
      kind: 'ice',
      conf: 1,
      t: 0,
      source: 'saw',
    }
    await engine.call(mind.handle, loadBeliefs, { beliefs: [{ ...other, key: 'ice@' + other.spot }] })
    assert.ok(
      rows(mind.handle, turn, turnWindow(60, 1, ids))[0].beliefs.some((b) => b.conf === 1 && b.st === 60),
    )
    for (const station of [0, 43, 60, 121, lattice.meta.stations - 1]) {
      const row = await readTurn(engine, mind, station, near)
      const full = await decide(engine, mind, { station, run: mind.run, near: ids })
      const order = (a, b) => a.st - b.st || a.lane - b.lane || a.kind.localeCompare(b.kind)
      assert.deepEqual(
        row.beliefs.sort(order),
        full.beliefs
          .filter((b) => b.st < station + 4 && ['ice', 'well'].includes(b.kind))
          .map(({ st, lane, kind, conf }) => ({ st, lane, kind, conf }))
          .sort(order),
      )
      assert.deepEqual(
        row.steps.sort((a, b) => a.st - b.st),
        full.steps.slice(0, 4).map(({ st, lane }) => ({ st, lane })),
      )
      assert.deepEqual(
        row.near,
        full.feelings.map((f) => ({ ...near.find((n) => n.id === f.id), ...f })),
      )
    }
    assertBudget(turn.name, () => rows(mind.handle, turn, turnWindow(60, 13, ids)), turn.budgetMs)
  } finally {
    await freeMind(engine, mind)
  }
})

for (const [who, mind] of [
  ['', PRESENT],
  [', by default', {}],
])
  test(
    'a decision is ready by tick twelve with eleven ticks a frame and paced writes still pending' + who,
    async () => {
      let clock = 0
      const slow = {
        ...engine,
        elapsed: () => clock,
        call: (...args) => {
          clock += 1.1
          return engine.call(...args)
        },
      }
      const heat = new Heat(course, entries(), { seed: 4, rules: '2' })
      const field = await openMinds(slow, heat, { ...mind, lines, lattice, world: () => world, callMs: 1 })
      try {
        for (let frame = 0; frame < 650; frame++) {
          field.frame()
          for (let tick = 0; tick < LAG - 1; tick++) heat.update(1 / 90, new Set(), 0)
          await new Promise((resolve) => setImmediate(resolve))
        }
        assert.ok(field.stats.turns > 10)
        assert.equal(field.stats.late, 0)
        assert.equal(field.stats.errors, 0)
        assert.equal(
          heat.intents.some((e) => e.reason === 'hazard'),
          !!mind.hazards,
        )
        // Without trees learned the read is always the narrow one.
        const wider = field.stats.calls['mind.turnAhead']?.length ?? 0
        if (mind.knows === 'none') assert.equal(wider, 0)
        assert.equal(field.stats.calls[turn.name].length + wider, field.stats.turns)
        assert.equal(field.stats.calls['senses.inView'], undefined)
      } finally {
        await field.close()
      }
    },
  )

test('a paced local read can recover on the next draw without changing the twelve-tick deadline', async (t) => {
  const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
  heat.riders[0].race.phase = 'ski'
  const reads = []
  const slow = {
    ...engine,
    async call(db, statement, params, samples) {
      if (statement === turn) {
        reads.push({ tick: heat.ticks, params })
        if (reads.length === 1) throw new Error('mind.turn: query timed out after 8ms')
      }
      return engine.call(db, statement, params, samples)
    },
  }
  const field = await openMinds(slow, heat, { lines, lattice, callMs: 1, budgetMs: Infinity })
  t.after(() => field.close())
  // stepRace runs a draw's substeps synchronously, then posts the
  // snapshot to the worker. Replies can only run between draws.
  const draw = async (ticks) => {
    for (let i = 0; i < ticks; i++) heat.update(1 / 90, new Set(), 0)
    field.frame()
    await new Promise((resolve) => setImmediate(resolve))
  }
  await draw(11)
  assert.equal(reads.length, 1)
  const start = heat.ticks
  assert.equal(field.dueNext(start + 11), false)
  assert.equal(field.dueNext(start + 12), true)
  await draw(11)
  assert.deepEqual(
    reads.map((r) => r.tick),
    [start, start + 11],
  )
  assert.equal(reads[0].params, reads[1].params)
  assert.equal(field.dueNext(start + 12), true)
  await draw(1)
  assert.equal(field.dueNext(start + 12), false)
  assert.equal(field.stats.retries, 1)
  assert.equal(field.stats.late, 0)
  assert.equal(field.stats.missed, 0)
  assert.equal(field.stats.errors, 0)
})

test('a worker retries only the decision read before the next draw and charges both attempts', async (t) => {
  const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
  heat.riders[0].race.phase = 'ski'
  const reads = []
  const writes = []
  let time = 0
  const worker = {
    ...engine,
    pageTime: () => 0,
    elapsed: () => time,
    async call(db, statement, params, samples) {
      if (statement === turn) {
        reads.push(params)
        time += 8
        if (reads.length === 1) throw new Error('mind.turn: query timed out after 8ms')
      } else if (reads.length) writes.push(statement.name)
      return engine.call(db, statement, params, samples)
    },
  }
  const field = await openMinds(worker, heat, { lines, lattice, callMs: 1 })
  t.after(() => field.close())
  field.frame()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(reads.length, 2)
  assert.equal(reads[0], reads[1])
  assert.equal(field.stats.elapsed(), 16)
  assert.equal(field.stats.retries, 1)
  assert.equal(field.stats.turns, 1)
  assert.deepEqual(writes, [])
  for (let i = 0; i < LAG; i++) heat.update(1 / 90, new Set(), 0)
  assert.equal(field.stats.late, 0)
  assert.equal(field.stats.missed, 0)
})

test('a turn timeout delivered after the next draw can still finish before tick twelve', async (t) => {
  const heat = new Heat(course, entries(1), { seed: 4, rules: '2' })
  heat.riders[0].race.phase = 'ski'
  const reads = []
  let interrupt
  const slow = {
    ...engine,
    async call(db, statement, params, samples) {
      if (statement === turn) {
        reads.push({ tick: heat.ticks, params })
        if (reads.length === 1) return new Promise((_, reject) => (interrupt = reject))
      }
      return engine.call(db, statement, params, samples)
    },
  }
  const field = await openMinds(slow, heat, { lines, lattice, callMs: 1 })
  t.after(() => field.close())
  field.frame()
  const start = heat.ticks
  for (let i = 0; i < LAG - 1; i++) heat.update(1 / 90, new Set(), 0)
  field.frame()
  assert.equal(reads.length, 1)
  interrupt(new Error('mind.turn: query timed out after 8ms'))
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(
    reads.map((r) => r.tick),
    [start, start + 11],
  )
  assert.equal(reads[0].params, reads[1].params)
  assert.equal(field.dueNext(start + 12), true)
  heat.update(1 / 90, new Set(), 0)
  assert.equal(field.dueNext(start + 12), false)
  assert.equal(field.stats.late, 0)
  assert.equal(field.stats.missed, 0)
  assert.equal(field.stats.retries, 1)
})

test('do not turn through traffic, jump two lanes or keep recovering on stable snow', () => {
  const persona = { risk: 0.1 }
  const at = { clock: 10, station: 50, lane: 4, lateral: 0, balance: 1 }
  const ice = (lane) => ({ kind: 'ice', lane, st: 52, conf: 1 })
  const decision = { beliefs: [ice(4)], steps: [{ st: 52, lane: 4 }], near: [] }
  const clear = intentFrom(decision, persona, at)
  assert.equal(clear.lane, -2.5)
  assert.ok(clear.expiry <= at.clock + 0.5)
  // Starting just right of centre, the smaller correction takes the other side.
  assert.equal(intentFrom(decision, persona, { ...at, lateral: 0.8 }).lane, 2.5)
  const occupied = { ...decision, near: [{ along: 4, across: -1 }] }
  assert.equal(intentFrom(occupied, persona, at), null)
  const blocked = { ...decision, beliefs: [ice(3), ice(4), ice(5)] }
  assert.equal(intentFrom(blocked, persona, at), null)
  const recover = intentFrom(decision, persona, { ...at, balance: 0.2 })
  assert.equal(recover.reason, 'recover')
  assert.equal(execute(recover, { down: false, balance: 1 }, {}), null)
  assert.equal(intentFrom({ ...decision, beliefs: [] }, persona, { ...at, balance: 0.2 }), null)
})

test('a rider in tow holds its line, but a trailing rider losing ground leaves room to escape known ice', () => {
  const at = { clock: 10, station: 50, lane: 4, lateral: 0, balance: 1 }
  const attempt = (near, conf = 1) =>
    intentFrom(
      {
        beliefs: [{ kind: 'ice', lane: 4, st: 50, conf }],
        steps: [{ st: 50, lane: 4 }],
        near: [{ across: -1, ...near }],
      },
      { risk: 0.1 },
      at,
    )
  assert.equal(attempt({ along: 14, tow: true }), null)
  assert.equal(attempt({ along: -4, closing: 1 }), null)
  assert.equal(attempt({ along: -1, closing: -1 }), null)
  assert.equal(attempt({ along: -4, closing: -1 }, 0.8), null)
  assert.equal(attempt({ along: -4, closing: -1 }).lane, -2.5)
})

test('a private path selects the other clear side and stays inside the safety checks', () => {
  const at = { clock: 3, station: 10, lane: 4, lateral: 0, balance: 1 }
  const persona = { risk: 0.2 }
  const danger = {
    beliefs: [{ kind: 'ice', lane: 4, st: 12, conf: 1 }],
    steps: [{ st: 12, lane: 4 }],
    near: [],
  }
  const plan = {
    ...danger,
    route: [
      { st: 10, lane: 4 },
      { st: 12, lane: 6 },
    ],
  }
  assert.equal(intentFrom(danger, persona, at).lane, -2.5)
  assert.deepEqual(intentFrom(plan, persona, at), {
    reason: 'map',
    tactic: 'settle',
    target: null,
    lane: 2.5,
    expiry: 3.3,
  })
  assert.equal(intentFrom({ ...plan, near: [{ along: 2, across: 2 }] }, persona, at), null)
  assert.equal(intentFrom(plan, persona, at, new Set(['11:5'])).lane, -2.5)
  const clear = { ...plan, beliefs: [] }
  assert.deepEqual(intentFrom(clear, persona, at), intentFrom(plan, persona, at))
  assert.equal(intentFrom(clear, persona, at, new Set(['11:5'])), null)
  const arrived = { ...at, lane: 6, lateral: 5 }
  assert.equal(intentFrom(clear, persona, arrived), null)
  assert.equal(intentFrom(clear, persona, { ...arrived, held: 6 }).lane, 5)
  assert.equal(intentFrom(plan, persona, { ...at, station: 12 }).reason, 'hazard')
})

test('projecting an odd lane onto a coarse map does not itself order a left turn', () => {
  const at = { clock: 3, station: 10, lane: 3, lateral: -2.5, balance: 1 }
  const straight = {
    beliefs: [],
    steps: [],
    near: [],
    routeOrigin: 3,
    route: [
      { st: 10, lane: 2 },
      { st: 12, lane: 2 },
    ],
  }
  assert.equal(intentFrom(straight, {}, at), null)
  straight.route[1].lane = 4
  assert.equal(intentFrom(straight, {}, at).lane, 0)
})

test('a tow blocks a map crossing but leaves a learned tactic available on clear snow', () => {
  const at = { clock: 3, station: 10, lane: 4, lateral: 0, balance: 1, roll: 0.4 }
  const persona = { risk: 0.2 }
  const plan = {
    beliefs: [],
    steps: [],
    near: [{ id: 'b', along: 5, across: 0, tow: true }],
    route: [{ st: 11, lane: 5 }],
    learn: {
      target: 'b',
      rule: 'slingshot',
      choices: ['slingshot', 'draft'],
      rows: [{ tactic: 'draft', n: 3, expected: 1 }],
    },
  }
  assert.equal(intentFrom(plan, persona, at).tactic, 'draft')
  const beliefs = [{ kind: 'ice', lane: 4, st: 10, conf: 1 }]
  assert.equal(intentFrom({ ...plan, beliefs }, persona, at), null)
})

test('a timed out payoff write is retried once on the next turn', async (t) => {
  const heat = new Heat(course, entries(2), { seed: 4, rules: '2' })
  const [rider, other] = heat.riders
  rider.race.phase = 'ski'
  const reports = []
  const interrupted = {
    ...engine,
    call(handle, statement, params) {
      if (statement.name === 'mind.report' && params.tactic === 'shove') {
        reports.push(params)
        if (reports.length === 1) throw new Error('test write timeout')
      }
      return engine.call(handle, statement, params)
    },
  }
  const field = await openMinds(interrupted, heat, { lines, lattice, budgetMs: Infinity, map: false })
  t.after(() => field.close())
  async function take() {
    field.frame()
    await field.settle()
    heat.ticks += LAG
    heat.clock += 0.25
    field.due(rider, heat)
  }
  await take()
  heat.log(rider, 'shove', '', { victim: other.id })
  for (let i = 0; i < 4; i++) await take()
  assert.equal(field.stats.errors, 1)
  assert.equal(reports.length, 2)
  assert.equal(reports[0].target, other.id)
  assert.deepEqual(reports[0], reports[1])
})

test('a paced turn stops on failure or on a worker reply after the last frame', async () => {
  for (const [closing, mind] of [
    [true, PRESENT],
    [false, PRESENT],
    [true, {}],
    [false, {}],
  ]) {
    const heat = new Heat(course, entries().slice(0, 1), { seed: 4, rules: '2' })
    heat.riders[0].race.phase = 'ski'
    let clock = 0,
      fail
    const reply = Promise.withResolvers()
    const calls = []
    const slow = {
      ...engine,
      elapsed: () => clock,
      onFailure(listener) {
        fail = listener
        return () => {}
      },
      async call(handle, statement, params) {
        calls.push(statement.name)
        const result = await engine.call(handle, statement, params)
        if (closing) await reply.promise
        clock += 1.1
        return result
      },
    }
    const field = await openMinds(slow, heat, { ...mind, lines, lattice, map: false, callMs: 1 })
    // By default the first turn has only its traffic to write, for a debug view.
    if (!mind.routes) field.watch()
    field.frame()
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(field.busy, true)
    if (closing) {
      await field.close()
      reply.resolve()
    } else fail()
    await field.settle()
    assert.equal(field.busy, false)
    assert.deepEqual(calls, [turn.name])
    await field.close()
  }
})
