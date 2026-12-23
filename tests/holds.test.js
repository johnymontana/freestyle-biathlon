// Holds: decisions that last until a place on the course, what a mind makes them from, and the
// stand-in that supplies its rows in a comparison.
import assert from 'node:assert/strict'
import test from 'node:test'
import { Heat } from '../src/heat.js'
import { HOLDS, heldSteer, hold, isPast, keep } from '../src/rivals/holds.js'
import { intent, onlyHolds } from '../src/rivals/intent.js'
import { HORIZON, carrying, holdsFor, intentFrom } from '../src/relate/think.js'
import { heatSetup } from '../scripts/relate/heat-runner.mjs'
import { grid } from './grid.js'
import { makeCourse } from '../src/geo.js'
import { course, dt, entries, finishes, lines, mindHeat } from './minds.js'

const { tapedMinds } = await import('../src/relate/minds.js')
const { brain, minded } = await import('../src/rivals/minded.js')
const { comparisonArms } = await import('../scripts/relate/comparison-plan.mjs')
const { entranceRows, strikeOf, trunkMemory } = await import('../scripts/relate/stand-in.mjs')
const { treeFalls } = await import('../scripts/relate/mind-measures.mjs')

const follower = { gain: 1, damping: 0.35, margin: 0.9 }
const race = (over = {}) => ({
  phase: 'ski',
  d: 100,
  x: 0,
  v: 0,
  speed: 25,
  line: null,
  air: null,
  down: null,
  runIn: false,
  items: [],
  ...over,
})
const trunk = (over = {}) => hold({ kind: 'avoid', d: 130, x: 0.5, ...over })
const band = (over = {}) => hold({ kind: 'band', from: 90, to: 200, hi: -6.5, ...over })

test('a rider steers round a held trunk only when its own steer would pass too near', () => {
  const ask = (over, steer = 0, holds = [trunk()]) => heldSteer(race(over), steer, holds, follower)
  // Heading for the trunk from either side, it passes on the cheaper one.
  assert.ok(ask({ x: 0 }) < 0)
  assert.ok(ask({ x: 1 }) > 0)
  // Clear on either side, it is left alone, even beside a trunk that names the other side.
  for (const x of [-3, 3]) {
    assert.equal(ask({ x }), null)
    assert.equal(ask({ x }, 0, [trunk({ side: x < 0 ? 1 : -1 })]), null)
  }
  // From well clear, its own steer can still take it there.
  assert.notEqual(ask({ x: 5 }, -0.6), null)
  assert.ok(ask({ x: 0 }, 0, [trunk({ side: 1 })]) > 0)
  // Out of range, past it, down, in a run-in or on a fork, the hold asks nothing.
  assert.equal(ask({ d: 130 - HOLDS.before - 1 }), null)
  assert.equal(ask({ d: 130 + HOLDS.past + 0.1 }), null)
  assert.equal(ask({ down: { t: 0 } }), null)
  assert.equal(ask({ runIn: true }), null)
  assert.equal(ask({ line: { i: 0 } }), null)
  assert.notEqual(ask({ line: { i: 0 } }, 0, [trunk({ line: 0 })]), null)
  // In the air Race takes a steer the follower never gives.
  assert.ok(ask({ air: {} }) < 0)
})

test('no aim round a trunk lies beyond the edge, and each of several trunks counts', () => {
  const by = (x, side) => heldSteer(race({ x }), 0, [trunk({ x: 8, side })], follower)
  assert.ok(by(8.5) < 0 && by(8.5, 1) < 0)
  const two = [trunk({ d: 130, x: 6 }), trunk({ d: 145, x: 0 })]
  assert.ok(heldSteer(race({ x: 0.2 }), 0, two, follower) > 0)
  assert.ok(heldSteer(race({ x: 6.2 }), 0, two, follower) > 0)
  // One just passed does not hide the next.
  const next = [trunk({ d: 98, x: -0.5 }), trunk({ d: 110, x: 0.5 })]
  assert.ok(heldSteer(race({ x: 0 }), 0, next, follower) < 0)
})

test('a band draws the rider in and keeps it in, but not past a gate or into a trunk', () => {
  const ask = (over, steer = 0, holds = [band()]) => heldSteer(race(over), steer, holds, follower)
  assert.ok(ask({ x: 0 }) < 0)
  assert.equal(ask({ x: -7 }), null)
  assert.ok(ask({ x: -7 }, 0.5) < 0.5)
  assert.equal(ask({ x: 0, d: 80 }), null)
  assert.equal(ask({ x: 0, d: 201 }), null)
  const gate = { kind: 'gate', d: 120, x: 0, width: 2.7, line: null }
  // Already where the gate and the band agree best, the rider holds that line until it is through.
  assert.ok(Math.abs(ask({ x: -1.8, items: [gate] })) < 1e-9)
  assert.ok(ask({ x: -1.8, items: [{ ...gate, done: true }] }) < 0)
  assert.ok(ask({ x: -7 }, 0, [trunk({ x: -7.2 }), band()]) > 0)
})

test('a hold is replaced or dropped only by one that names the same place', () => {
  const a = trunk()
  const b = trunk({ d: 145 })
  assert.deepEqual(keep([a], [b]), [a, b])
  assert.deepEqual(keep([a, b], [trunk({ side: 1 })]), [b, trunk({ side: 1 })])
  assert.deepEqual(keep([a, b], [trunk({ drop: true })]), [b])
  assert.deepEqual(keep([a], [band()]), [a, band()])
  assert.ok(isPast(a, 135.1) && !isPast(a, 135))
  assert.throws(() => hold({ kind: 'avoid', d: 1 }), /place of its trunk/)
  assert.throws(() => hold({ kind: 'band', from: 5, to: 5 }), /stretch/)
  assert.throws(() => hold({ kind: 'stop' }), /unknown hold/)
})

test('rows ahead become holds with their cause, once each, on the turn’s intent or on one of their own', () => {
  const near = { d: 250, x: 2, hits: 1, source: 'saw', rider: 'r2', t: 31 }
  const rows = {
    trunks: [near, { ...near, d: 99 }, { ...near, d: 100 + HORIZON + 1 }],
    entries: [{ from: 80, to: 255, side: -1, across: 6.5 }],
  }
  const holds = holdsFor(rows, 100)
  assert.deepEqual(holds, [
    hold({ kind: 'avoid', d: 250, x: 2, cause: { kind: 'trunk', rider: 'r2', t: 31 } }),
    hold({ kind: 'band', from: 80, to: 255, hi: -6.5, cause: { kind: 'entry' } }),
  ])
  assert.deepEqual(holdsFor(rows, 100, holds), [])
  assert.equal(carrying(null, [], 3), null)
  assert.ok(onlyHolds(carrying(null, holds, 3)))
  const it = intent({ tactic: 'block', target: 'r2', expiry: 4, reason: 'grudge' })
  assert.equal(carrying(it, [], 3), it)
  assert.deepEqual(carrying(it, holds, 3), { ...it, holds })
  assert.ok(!onlyHolds(carrying(it, holds, 3)))
})

test('with hazards off a rider takes no lane round ice, and still recovers on it', () => {
  const decision = { beliefs: [{ kind: 'ice', st: 5, lane: 4, conf: 1 }], steps: [], near: [] }
  const persona = { risk: 0.2, aggression: 0.5 }
  const at = { clock: 1, station: 5, lane: 4, lateral: 0, balance: 1, held: null }
  assert.equal(intentFrom(decision, persona, at).reason, 'hazard')
  assert.equal(intentFrom(decision, persona, at, undefined, { hazards: false }), null)
  const unsteady = { ...at, balance: 0.1 }
  assert.equal(intentFrom(decision, persona, unsteady, undefined, { hazards: false }).tactic, 'recover')
})

test('a hold outlives its intent’s expiry, a null and other intents, and ends past its place', () => {
  const rider = entries(1)[0]
  const heat = new Heat(course, [{ ...rider, drive: minded(rider.persona, lines, brain()) }], {
    seed: 1,
    rules: '2',
  })
  const [r] = heat.riders
  const entry = (tick, it) => ({ tick, t: 0, rider: r.id, ...it })
  const kept = trunk({ d: 40, x: 0 })
  const field = tapedMinds(heat, [
    entry(1, carrying(null, [kept], 0)),
    entry(2, { tactic: null, reason: 'rule' }),
    entry(3, intent({ tactic: 'conserve', expiry: 1, reason: 'map' })),
    entry(4, carrying(null, [trunk({ d: 60 })], 0)),
    entry(5, carrying(null, [trunk({ d: 60, drop: true })], 0)),
  ])
  for (const [tick, want] of [
    [1, [kept]],
    [2, [kept]],
    [3, [kept]],
    [4, [kept, trunk({ d: 60 })]],
    [5, [kept]],
  ]) {
    heat.ticks = tick
    field.due(r, heat)
    assert.deepEqual(field.holds(r), want, `tick ${tick}`)
  }
  heat.clock = 500
  assert.deepEqual(field.holds(r), [kept])
  r.race.d = 45.1
  assert.equal(field.holds(r), null)
})

const candidate = comparisonArms({ ablate: 'trunks', learning: 'off', map: 'on', candidate: 'on' })
const kindsOf = (heat) => new Set(heat.intents.flatMap((e) => e.holds ?? []).map((h) => h.kind))

test('a heat raced on holds repeats from its tape with Relate absent', async (t) => {
  const { heat } = await mindHeat(candidate.mind)
  assert.deepEqual([...kindsOf(heat)].sort(), ['avoid', 'band'])
  // Nothing steers on the prices every rider starts with, on believed snow, or refuses a fork.
  assert.ok(!heat.intents.some((e) => e.reason === 'hazard' || e.reason === 'piste'))
  assert.ok(heat.intents.every((e) => e.reason !== 'map' || onlyHolds(e)))
  const again = new Heat(course, entries(), { seed: 4, rules: '2' })
  tapedMinds(again, JSON.parse(JSON.stringify(heat.intents)))
  while (!again.done) again.update(dt, new Set(), 0)
  assert.deepEqual(finishes(again), finishes(heat))
  assert.deepEqual(again.events, heat.events)

  await t.test('and is the same as without trunk rows until a rider holds a trunk', async () => {
    const { heat: blind } = await mindHeat(candidate.trunks)
    assert.deepEqual([...kindsOf(blind)], ['band'])
    const first = heat.intents.find((e) => e.holds?.some((h) => h.kind === 'avoid'))
    const before = (list) => list.filter((e) => e.t < first.t)
    assert.ok(before(heat.events).length > 0)
    assert.deepEqual(before(blind.events), before(heat.events))
    assert.deepEqual(before(blind.intents), before(heat.intents))
    assert.notDeepEqual(blind.events, heat.events)
  })
  await t.test('and every trunk held was one that a fall the rider could know of had taught it', () => {
    for (const e of heat.intents)
      for (const { kind, d, cause } of e.holds ?? []) {
        if (kind !== 'avoid') continue
        const fall = heat.events.find((f) => f.kind === 'fall' && f.rider === cause.rider && f.t === cause.t)
        assert.equal(fall.cause, 'tree')
        assert.equal(strikeOf(heat.events, fall).d, d)
        // Learned in one turn, read a fifth of a second or more later in the next, and in force a
        // decision lag after that.
        assert.ok(e.t - cause.t > 0.39, `${e.t - cause.t} s`)
      }
  })
})

test('a rider knows a trunk from its own fall or one it saw, at the strike and not where it came down', () => {
  const at = (seq, kind, rider, d, over) => ({ seq, kind, rider, d, ax: 1, line: -1, t: seq, ...over })
  const events = [
    at(0, 'tree', 'b', 500),
    at(1, 'fall', 'b', 530, { cause: 'tree' }),
    at(2, 'fall', 'c', 505, { cause: 'balance' }),
    at(3, 'tree', 'a', 501),
    at(4, 'fall', 'a', 501, { cause: 'tree' }),
    at(5, 'tree', 'd', 600),
    at(6, 'fall', 'd', 600, { cause: 'tree' }),
  ]
  const [a, b] = [{ id: 'a' }, { id: 'b' }]
  for (const read of [true, false]) {
    const memory = trunkMemory({ events }, { read })
    assert.deepEqual(memory.rows(a, { d: 400 }), [])
    memory.observe(a, {
      from: 0,
      to: 3,
      seen: [
        { seq: 1, rider: 'b' },
        { seq: 2, rider: 'c' },
      ],
    })
    const saw = { d: 500, x: 1, hits: 1, source: 'saw', rider: 'b', t: 1 }
    assert.deepEqual(memory.rows(a, { d: 400 }), read ? [saw] : [])
    // Its own fall counts even when it slid out of view of the place. The fall of d went unseen.
    memory.observe(a, { from: 3, to: 7, seen: [] })
    assert.deepEqual(memory.rows(a, { d: 400 }), read ? [{ ...saw, hits: 2, source: 'crashed' }] : [])
    assert.deepEqual(memory.rows(a, { d: 501 }), [])
    assert.deepEqual(memory.rows(b, { d: 400 }), [])
  }
})

test('only forks whose jump lands a rider on their approach get an entry row', () => {
  const rows = (id, rules = '3') => {
    const c = makeCourse(grid, id)
    const setup = heatSetup(c, { seed: 1, riders: 8, rules, difficulty: 'normal', policy: 'v2' })
    const heat = new Heat(c, setup.make(), { seed: 1, rules, start: setup.start })
    return entranceRows(heat).map((r) => [heat.course.glades.findIndex((g) => g.enter === r.to), r.side])
  }
  assert.deepEqual(rows('logan-pass'), [[0, -1]])
  assert.deepEqual(rows('rising-wolf'), [[0, -1]])
  assert.deepEqual(rows('numa-woods'), [[1, 1]])
  assert.deepEqual(rows('lake-mcdonald'), [])
  assert.deepEqual(rows('garden-wall'), [])
})

test('a repeat tree fall is one at a trunk struck earlier in the heat, by anyone', () => {
  const trees = [
    { d: 500, x: 1, line: -1 },
    { d: 514, x: 1, line: -1 },
    { d: 500, x: 1, line: 0 },
  ]
  const hit = (seq, rider, d, line = -1) => [
    { seq, kind: 'tree', rider, d, ax: 1.6, line },
    { seq: seq + 1, kind: 'fall', cause: 'tree', rider, d: d + 9, ax: 1.6, line },
  ]
  const events = [...hit(0, 'a', 500), ...hit(2, 'b', 514), ...hit(4, 'a', 500, 0), ...hit(6, 'a', 500)]
  assert.deepEqual(treeFalls(events, trees), { treeFalls: 4, repeatTreeFalls: 1 })
})
