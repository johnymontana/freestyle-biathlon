import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { assertBudget, loadEngine, rows, run, withDb } from '../scripts/relate/engine.mjs'
import { mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { cellId, courseLattice } from '../src/relate/lattice.js'
import { BLIND_MAP, buildMap, mapSteps, replan, reprice, repriceMany } from '../src/relate/map.js'
import { crashed, createMind, freeMind, perceive, readTurn } from '../src/relate/mind.js'
import { openMinds } from '../src/relate/minds.js'
import { laneAt } from '../src/relate/senses.js'
import { changeCost, loadEdges, shortest } from '../src/relate/statements/map.js'
import { minded } from '../src/rivals/minded.js'
import { STEP } from '../src/terrain.js'
import { count, read } from './count.js'
import { grid } from './grid.js'
import { PRESENT } from './present-mind.js'

const engine = await mindEngine()
const { RelateDb } = await loadEngine()
const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
const rider = { id: 'a', name: 'A', skill: 0.7, risk: 0.5, flair: 0.5, aggression: 0.5, accuracy: 0.75 }
const options = { seed: 1, lines, lattice, map: true, scouting: 0 }
const spot = { station: 10, lane: 4, spot: 'r13:s10:l4' }
const seen = { situation: {}, near: [], seen: [] }
const prices = (mind) =>
  read(
    mind.handle,
    'MATCH (c:MCell {id: $id})<-[e:MGLIDE]-(a:MCell) RETURN e.base AS base, e.cost AS cost ORDER BY a.id',
    { id: cellId(spot.station, spot.lane) },
  )

test('piste and shortcut prices use only public geometry, line speed and gates before scouting', () => {
  // Remove even the fast profile. It includes a powder penalty on both lines.
  const bare = {
    meta: lattice.meta,
    glades: lattice.glades,
    cells: lattice.cells.map(({ lane, station, d, x, wx, wz, grade }) => ({
      lane,
      station,
      d,
      x,
      wx,
      wz,
      grade,
    })),
    features: lattice.features.filter((f) => f.kind === 'gate'),
  }
  for (const skill of [0.3, 0.7, 1]) {
    const persona = { ...rider, skill }
    const initial = mapSteps(bare, persona)
    assert.deepEqual(mapSteps(lattice, persona), initial)
    const edges = initial.filter(([s]) => s === loadEdges).flatMap(([, p]) => p.edges)
    assert.ok(edges.every(([, , , price]) => Number.isFinite(price) && price > 0))
  }
  assert.notDeepEqual(mapSteps({ ...bare, features: [] }, rider), mapSteps(bare, rider))
})

test('blind route pricing keeps beliefs and the same reprice calls without applying their factors', async (t) => {
  const blind = await createMind(engine, rider, { ...options, map: BLIND_MAP, scouting: 1 })
  t.after(() => freeMind(engine, blind))
  const dry = await createMind(engine, rider, options)
  t.after(() => freeMind(engine, dry))
  const route = await replan(engine, dry, 0, lattice.meta.stations - 1)
  assert.ok(count(blind.handle, 'MATCH (b:Belief) RETURN count(b)') > 0)
  assert.equal(count(blind.handle, 'MATCH (c:MCell) WHERE c.goodLine IS NOT NULL RETURN count(c)'), 0)
  assert.deepEqual(await replan(engine, blind, 0, lattice.meta.stations - 1), route)
  let writes = 0
  const tracked = {
    call(handle, statement, params) {
      if (statement === changeCost) writes++
      return engine.call(handle, statement, params)
    },
  }
  await perceive(tracked, blind, seen, [{ ...spot, kind: 'ice', conf: 1 }], 1)
  assert.equal(writes, 1)
  const { beliefs } = await readTurn(engine, blind, spot.station, [])
  assert.ok(beliefs.some((b) => b.st === spot.station && b.lane === spot.lane && b.kind === 'ice'))
  assert.deepEqual(prices(blind), prices(dry))
  assert.deepEqual(await replan(engine, blind, 0, lattice.meta.stations - 1), route)
})

test('only the rider who sees ice takes a new lane on the same 200 m route', async (t) => {
  const a = await createMind(engine, rider, options)
  t.after(() => freeMind(engine, a))
  const b = await createMind(engine, { ...rider, id: 'b' }, options)
  t.after(() => freeMind(engine, b))
  const before = await replan(engine, a, 0)
  const atIce = (steps) => steps.find((s) => s.st === spot.station).lane
  assert.equal(before.at(-1).st, 20)
  assert.equal(atIce(before), spot.lane)
  assert.deepEqual(await replan(engine, b, 0), before)
  const initial = prices(a)
  assert.ok(initial.every(({ base, cost }) => base === null && cost > 0))
  const ice = { ...spot, kind: 'ice', conf: 1 }
  await perceive(engine, a, seen, [ice], 1)
  assert.notEqual(atIce(await replan(engine, a, 0)), spot.lane)
  assert.deepEqual(await replan(engine, b, 0), before)
  assert.equal(prices(a).length, 3)
  assert.deepEqual(prices(b), initial)
  assert.deepEqual(
    prices(a).map((e) => e.base),
    initial.map((e) => e.cost),
  )
  for (const { cost, base } of prices(a)) assert.equal(cost, base * 2)

  // The same sighting twice does not double the price twice. Then a new
  // reading averages with the old one and the price follows that belief.
  await perceive(engine, a, seen, [ice], 2)
  for (const { cost, base } of prices(a)) assert.equal(cost, base * 2)
  await perceive(engine, a, seen, [{ ...ice, conf: 0 }], 3)
  for (const { cost, base } of prices(a)) assert.equal(cost, base * 1.5)
  assert.equal(await crashed(engine, a, { ...spot, kind: 'well', t: 4 }), true)
  for (const { cost, base } of prices(a)) assert.equal(cost, base * 1.5 * 3)
  await freeMind(engine, a)
  assert.equal(await replan(engine, a, 0), null)
  assert.equal(await reprice(engine, a, spot, 'ice', 1), null)
})

test('a committed crash still changes the route after interrupted repricing', async (t) => {
  const mind = await createMind(engine, rider, options)
  t.after(() => freeMind(engine, mind))
  const hits = [{ ...spot, kind: 'ice', t: 1 }]
  const progress = { crashed: () => hits.shift(), witnessed() {} }
  let attempts = 0
  let heads = 0
  const slow = {
    async call(handle, statement, params) {
      if (statement.name === 'mind.crashed') heads++
      if (statement === changeCost && ++attempts <= 3)
        throw new Error('map.reprice: query timed out after 8ms')
      return engine.call(handle, statement, params)
    },
  }
  const initial = prices(mind)
  for (let t = 1; t <= 3; t++) {
    await assert.rejects(
      perceive(slow, mind, seen, [], t, [...hits], progress),
      /map.reprice: query timed out/,
    )
    assert.equal(hits.length, 0)
    assert.deepEqual(prices(mind), initial)
  }
  assert.ok(await perceive(slow, mind, seen, [], 4))
  assert.ok(await perceive(slow, mind, seen, [], 5))
  assert.equal(heads, 1)
  assert.equal(attempts, 4)
  const { beliefs } = await readTurn(engine, mind, spot.station, [])
  assert.deepEqual(beliefs, [{ st: spot.station, lane: spot.lane, conf: 1, kind: 'ice' }])
  for (const { cost, base } of prices(mind)) assert.equal(cost, base * 2)
  const route = await replan(engine, mind, 0)
  assert.notEqual(route.find((s) => s.st === spot.station).lane, spot.lane)
  assert.equal(count(mind.handle, "MATCH (r:Revision) WHERE r.cause = 'crashed' RETURN count(r)"), 1)
})

test('interrupted pricing cannot average the same sighting twice', async (t) => {
  const mind = await createMind(engine, rider, options)
  t.after(() => freeMind(engine, mind))
  const ice = { ...spot, kind: 'ice', conf: 1 }
  await perceive(engine, mind, seen, [ice], 1)
  const slow = {
    async call(handle, statement, params) {
      if (statement === changeCost) throw new Error('map.reprice: query timed out after 8ms')
      return engine.call(handle, statement, params)
    },
  }
  let observed = false
  const progress = { witnessed() {}, looked: () => (observed = true) }
  const sighting = [{ ...ice, conf: 0 }]
  await assert.rejects(perceive(slow, mind, seen, sighting, 2, [], progress), /map.reprice: query timed out/)
  assert.equal(observed, true)
  assert.ok(await perceive(engine, mind, seen, [], 3))
  const { beliefs } = await readTurn(engine, mind, spot.station, [])
  assert.deepEqual(beliefs, [{ st: spot.station, lane: spot.lane, conf: 0.5, kind: 'ice' }])
  for (const { cost, base } of prices(mind)) assert.equal(cost, base * 1.5)
  assert.deepEqual(read(mind.handle, "MATCH (r:Revision) WHERE r.cause = 'saw' RETURN r.conf AS conf"), [
    { conf: 0.5 },
  ])
})

test('a remembered good line pulls the rider right in a heat only with route steering', async () => {
  // This rider takes enough risk that even a certain hazard cannot trigger
  // the emergency dodge. Keep the same rider, seed and course in each heat.
  const persona = { ...rider, risk: 0.8 }
  const good = Array.from({ length: 12 }, (_, i) => {
    const { key, station, lane } = lattice.cells[cellId(i + 6, 6)]
    return { kind: 'goodLine', spot: key, station, lane, conf: 1 }
  })
  async function atSpot(routes, beliefs, map = true) {
    const entry = { id: rider.id, name: rider.name, lane: 0, persona, drive: minded(persona, lines) }
    const heat = new Heat(course, [entry], { seed: 7, rules: '2' })
    const field = await openMinds(engine, heat, {
      ...PRESENT,
      ...{ lines, lattice, map, routes, budgetMs: Infinity },
    })
    try {
      const { mind } = field.minds()[0]
      await perceive(engine, mind, seen, beliefs, 0)
      const { race } = heat.riders[0]
      while (heat.clock < 20 && race.d < spot.station * STEP) {
        field.frame()
        await field.settle()
        heat.update(1 / 60, new Set(), 0)
      }
      assert.ok(race.d >= spot.station * STEP)
      return laneAt(race.lateral)
    } finally {
      await field.close()
    }
  }
  const without = await atSpot(false, good)
  const scouted = await atSpot(true, [])
  const withLine = await atSpot(true, good)
  assert.equal(await atSpot(true, good, BLIND_MAP), without)
  assert.ok(withLine > without)
  assert.ok(withLine > scouted)
})

test('map resolution follows skill and includes a short last step', async () => {
  const last = lattice.meta.stations - 1
  for (const [skill, lanes, stride] of [
    [0.39, 4, 2],
    [0.4, 5, 2],
    [0.75, 5, 2],
    [0.76, 9, 1],
  ]) {
    const persona = { ...rider, skill }
    const mind = await createMind(engine, persona, { ...options, map: false })
    try {
      assert.equal(await buildMap(engine, mind, lattice, persona), true)
      assert.equal(
        count(mind.handle, 'MATCH (c:MCell) RETURN count(c)'),
        lanes * (Math.ceil(last / stride) + 1),
      )
      const plan = await replan(engine, mind, 0, last)
      assert.equal(plan.at(-1).st, last)
      assert.equal(plan[1].st, stride)
      const ahead = await replan(engine, mind, 3)
      assert.equal(ahead[0].st, stride === 1 ? 3 : 2)
      assert.equal(ahead.at(-1).st, stride === 1 ? 23 : 24)
      assert.equal(await replan(engine, mind, last), null)
      const glides = read(
        mind.handle,
        'MATCH (a:MCell)-[:MGLIDE]->(b:MCell) RETURN a.id AS start, b.id AS finish',
      )
      assert.ok(glides.length)
      for (const { start, finish } of glides) {
        const a = lattice.cells[start]
        const b = lattice.cells[finish]
        const span = b.station - a.station
        assert.ok(span > 0 && span <= stride)
        assert.ok(Math.abs(a.lane - b.lane) <= span)
      }
    } finally {
      await freeMind(engine, mind)
    }
  }
})

test('a coarse cell combines kinds and uses the strongest reading per kind in a batch', async (t) => {
  const mind = await createMind(engine, rider, options)
  t.after(() => freeMind(engine, mind))
  const changes = [
    { ...spot, kind: 'ice', conf: 0.8 },
    { ...spot, lane: 5, station: 9, kind: 'ice', conf: 0.2 },
    { ...spot, kind: 'powder', conf: 0.5 },
    { ...spot, kind: 'goodLine', conf: 1 },
  ]
  await repriceMany(engine, mind, changes)
  for (const { cost, base } of prices(mind)) assert.equal(cost, base * 1.8 * 1.15 * 0.7)
  const first = prices(mind)
  await repriceMany(engine, mind, changes.reverse())
  assert.deepEqual(prices(mind), first)
  await reprice(engine, mind, spot, 'ice', 0)
  for (const { cost, base } of prices(mind)) assert.equal(cost, base * 1.15 * 0.7)
})

test('the private edge load seeks mcell_id and inserts at least 1,200 glides in one call', () => {
  withDb(new RelateDb(), (db) => {
    const steps = mapSteps(lattice, { ...rider, skill: 1 })
    const index = steps.findIndex(([s]) => s === loadEdges)
    for (const [s, params] of steps.slice(0, index)) run(db, s, params)
    const params = steps[index][1]
    const plan = JSON.parse(db.classify(loadEdges.text, JSON.stringify(params))).plan
    assert.match(JSON.stringify(plan), /RANGE INDEX c:MCell\(id\)/)
    assert.ok(params.edges.length >= 1200)
    assert.equal(run(db, loadEdges, params).stats.relationships_created, params.edges.length)
  })
})

test('budgets on the five-lane Rising Wolf map', (t) => {
  // Include JS projection, graph writes and commit. Builds need a new handle.
  const build = () => {
    const db = new RelateDb()
    db.begin()
    for (const [s, params] of mapSteps(lattice, rider)) run(db, s, params)
    db.commit()
    return db
  }
  const seed = assertBudget('buildMap', () => build().free(), 40, { samples: 7, warmup: 2 })
  withDb(build(), (db) => {
    const update = assertBudget(
      'reprice',
      (i) => run(db, changeCost, { changes: [{ id: cellId(10, 4), factors: { ice: 1 + (i % 10) / 10 } }] }),
      changeCost.budgetMs,
    )
    const route = (s, end) => rows(db, shortest, { from: cellId(s, 4), to: cellId(end, 4) })
    const short = assertBudget(
      '200 m replan',
      (i) => route((i % 70) * 2, (i % 70) * 2 + 20),
      shortest.budgetMs,
    )
    const full = assertBudget('replan to finish', () => route(0, lattice.meta.stations - 1), 1.5)
    t.diagnostic(
      `median ms, build ${seed.toFixed(3)}, reprice ${update.toFixed(3)}, 200 m ${short.toFixed(3)}, full ${full.toFixed(3)}`,
    )
  })
})

async function heldRoute(t, finish) {
  const persona = { ...rider, risk: 0.8 }
  const drive = minded(persona, lines)
  const heat = new Heat(course, [{ ...rider, lane: 0, persona, drive }], { seed: 7, rules: '2' })
  let miss = false
  const db = {
    ...engine,
    call(handle, statement, ...args) {
      if (miss && statement.name === 'mind.turn') return null
      return engine.call(handle, statement, ...args)
    },
  }
  const field = await openMinds(db, heat, { ...PRESENT, lines, lattice, map: true, budgetMs: Infinity })
  t.after(() => field.close())
  const [{ mind }] = field.minds()
  await perceive(
    engine,
    mind,
    seen,
    Array.from({ length: 12 }, (_, i) => {
      const { key, station, lane } = lattice.cells[cellId(i + 6, 6)]
      return { kind: 'goodLine', spot: key, station, lane, conf: 1 }
    }),
    0,
  )
  const tick = () => heat.update(1 / 60, new Set(), 0)
  while (heat.clock < 20 && heat.intents.at(-1)?.reason !== 'map') {
    field.frame()
    await field.settle()
    tick()
  }
  const action = heat.intents.at(-1)
  assert.equal(action?.reason, 'map')
  for (let i = 0; i < 36; i++) tick()
  assert.equal(field.lane(heat.riders[0], heat), action.lane)
  miss = !finish
  field.frame()
  await field.settle()
  if (finish) field.stopTurns()
  const last = heat.ticks
  for (let i = 0; i < 24; i++) tick()
  assert.equal(field.stats.missed, finish ? 0 : 1)
  assert.equal(field.lane(heat.riders[0], heat), null)
  assert.equal(heat.intents.at(-1)?.reason, 'rule')
  if (finish) {
    assert.equal(heat.intents.at(-1).tick, last + 1)
    assert.equal(field.failed, false)
  }
}

test('sparse draws retain the route and a missed next read clears it on the tape', (t) => heldRoute(t, false))
test('after the last draw, runout drops a route on the next tick and ignores pending decisions', (t) =>
  heldRoute(t, true))

test('headless pacing changes the draws without changing the simulation step', async () => {
  for (const fps of ['unpaced', '60', '30']) {
    const draws = []
    let updates = 0
    const stop = new Error('sample complete')
    const entry = { id: rider.id, name: rider.name, lane: 0, persona: rider, drive: minded(rider, lines) }
    await assert.rejects(
      runMindHeat(course, [entry], {
        engine,
        seed: 1,
        lines,
        lattice,
        fps,
        onOpen(field) {
          const draw = field.frame
          field.frame = () => {
            draws.push(updates)
            draw()
          }
        },
        each() {
          if (++updates === 6) throw stop
        },
      }),
      (error) => error === stop,
    )
    assert.deepEqual(draws, fps === '30' ? [0, 2, 4] : [0, 1, 2, 3, 4, 5])
  }
})

test('a graded range replaces the pass before the mind can credit it', () => {
  let choice
  const persona = { ...rider, aggression: 1 }
  const brain = {
    due: () => false,
    inputs(rider, view, heat, rule) {
      choice = rule
      return null
    },
    lane: () => null,
  }
  const drive = minded(persona, lines, brain, { graded: true })
  const heat = new Heat(course, [{ ...rider, lane: 0, persona, drive }], { seed: 7, rules: '3' })
  const [skier] = heat.riders
  for (let i = 0; i < 60 * 180 && !heat.events.some((event) => event.kind === 'tactic'); i++)
    heat.update(1 / 60, new Set(), 0)
  assert.ok(['ease', 'charge'].includes(skier.tactic))
  assert.equal(choice, skier.tactic)
})
