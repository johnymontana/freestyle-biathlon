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
import { course, dt, engine, entries, finishes, lattice, lines, mindHeat, world } from './minds.js'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'

const { tapedMinds } = await import('../src/relate/minds.js')
const { brain, minded } = await import('../src/rivals/minded.js')
const { comparisonArms } = await import('../scripts/relate/comparison-plan.mjs')
const { KNOWS, TEACH, entranceRows, strikeOf, trunkMemory } = await import('../scripts/relate/stand-in.mjs')
const { inForce, lineObserver, treeFalls } = await import('../scripts/relate/mind-measures.mjs')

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

// Events of a made-up heat, and what one rider's store holds of them.
const event = (seq, kind, rider, d, over) => ({ seq, kind, rider, d, ax: 1, line: -1, t: seq, ...over })
const a = { id: 'a' }

test('a mark is learned on the turn it comes into view, and not from afar or from a fork', () => {
  const heat = { events: [event(0, 'tree', 'b', 500), event(1, 'fall', 'b', 500, { cause: 'tree' })] }
  const fork = { i: 0 }
  const memory = trunkMemory(heat, { knows: 'marks' })
  for (const at of [{ d: 419.9 }, { d: 450, line: fork }, { d: 450, next: 1 }]) {
    assert.deepEqual(memory.rows(a, { line: null, next: 2, ...at }), [])
    memory.observe(a, { from: 0, to: 2, seen: [], at })
  }
  assert.deepEqual(memory.learned(), [])
  const row = { d: 500, x: 1, hits: 1, source: 'mark', rider: 'b', t: 1 }
  assert.deepEqual(memory.rows(a, { d: 420, line: null, next: 2 }), [row])
  assert.deepEqual(memory.rows(a, { d: 499, line: null, next: 2 }), [row])
  // It stays known out of sight. A mark behind a rider teaches nobody.
  assert.equal(memory.rows(a, { d: 430, line: fork, next: 2 }).length, 1)
  assert.deepEqual(memory.rows({ id: 'c' }, { d: 501, line: null, next: 2 }), [])
  assert.deepEqual(
    memory.learned().map(({ knower, since }) => [knower, since]),
    [['a', 2]],
  )
  // A turn that also saw the fall makes it one it saw, and the same strike counts once.
  memory.observe(a, { from: 0, to: 2, seen: [{ seq: 1, rider: 'b' }], at: { d: 430 } })
  assert.deepEqual(memory.rows(a, { d: 430 }), [{ ...row, source: 'saw' }])
})

test('what is told is known on the first turn after the strike, wherever the rider is', () => {
  const heat = { events: [event(0, 'fall', 'b', 90, { cause: 'balance' })] }
  const memory = trunkMemory(heat, { knows: 'heard', teach: 'strikes' })
  assert.deepEqual(memory.rows(a, { d: 320, line: null, next: 1 }), [])
  heat.events.push(event(1, 'tree', 'b', 500))
  assert.deepEqual(memory.rows(a, { d: 320, line: { i: 0 }, next: 1 }), [])
  assert.deepEqual(memory.rows(a, { d: 320, line: { i: 0 }, next: 2 }), [
    { d: 500, x: 1, hits: 1, source: 'told', rider: 'b', t: 1 },
  ])
  memory.rows({ id: 'c' }, { d: 10, line: null, next: 2 })
  assert.equal(memory.learned().length, 2)
})

test('a strike without a fall teaches only when strikes do, by the same view as a fall', () => {
  const events = [
    event(0, 'tree', 'b', 500),
    event(1, 'tree', 'a', 520),
    event(2, 'tree', 'b', 540, { line: 0 }),
    event(3, 'tree', 'b', 600),
    event(4, 'fall', 'b', 605, { cause: 'tree' }),
  ]
  const known = (teach, at, seen = []) => {
    const memory = trunkMemory({ events }, { teach })
    memory.observe(a, { from: 0, to: 5, seen, at })
    return memory.learned().map((r) => [r.d, r.source])
  }
  const fell = [{ seq: 4, rider: 'b' }]
  assert.deepEqual(known('falls', { d: 520 }), [])
  assert.deepEqual(known('strikes', { d: 520, line: null }), [
    [500, 'saw'],
    [520, 'crashed'],
    [600, 'saw'],
  ])
  assert.deepEqual(known('strikes', { d: 521, line: null }), [
    [520, 'crashed'],
    [600, 'saw'],
  ])
  assert.deepEqual(known('strikes', { d: 520, line: { i: 0 } }), [[520, 'crashed']])
  // The fall came into view and the strike did not.
  assert.deepEqual(known('strikes', { d: 622, line: null }, fell), [
    [520, 'crashed'],
    [600, 'saw'],
  ])
  assert.throws(() => trunkMemory({ events }, { knows: 'all' }), /knows trunks by/)
  assert.throws(() => trunkMemory({ events }, { teach: 'all' }), /taught by/)
})

const learner = comparisonArms({
  learning: 'off',
  map: 'on',
  candidate: 'on',
  knows: 'marks',
  teach: 'strikes',
})

test('each way of knowing knows what the last did, never reads the trees, and replays from a tape', async () => {
  const own = makeCourse(grid, 'rising-wolf')
  // Any read of the course's trees from inside a store throws.
  let inside = false
  for (const key of ['trees', 'bins']) {
    const value = own.snow[key]
    Object.defineProperty(own.snow, key, {
      get() {
        if (inside) throw new Error('a store read the trees')
        return value
      },
    })
  }
  const within = (fn) => {
    inside = true
    try {
      return fn()
    } finally {
      inside = false
    }
  }
  assert.throws(() => within(() => own.snow.trees), /read the trees/)
  assert.throws(() => within(() => own.snow.bins), /read the trees/)
  // The heat races on marks and strikes. The other stores learn beside it and steer nobody.
  const stores = {}
  const trunks = (heat) => {
    for (const teach of TEACH)
      for (const knows of KNOWS) stores[knows + ' ' + teach] = trunkMemory(heat, { knows, teach })
    const each = (fn) => within(() => Object.fromEntries(Object.entries(stores).map(([k, s]) => [k, fn(s)])))
    return {
      observe: (rider, witnessed) => each((s) => s.observe(rider, witnessed)),
      rows: (rider, at) => {
        const rows = each((s) => s.rows(rider, at))
        // A rider is past the trunk it struck, so its own strikes alone never come up again.
        for (const teach of TEACH) assert.deepEqual(rows['own ' + teach], [])
        return rows['marks strikes']
      },
    }
  }
  const options = { ...learner.mind, trunks }
  const { heat } = await runMindHeat(own, entries(), {
    seed: 4,
    rules: '2',
    engine,
    world,
    lines,
    lattice,
    ...options,
  })
  const { heat: plainly } = await mindHeat(learner.mind)
  assert.deepEqual(plainly.events, heat.events)
  assert.deepEqual(plainly.intents, heat.intents)

  const strikes = (name) =>
    new Set(stores[name].learned().flatMap((r) => [...r.strikes].map((s) => r.knower + '@' + s)))
  const subset = (few, many) =>
    assert.deepEqual(
      [...strikes(few)].filter((s) => !strikes(many).has(s)),
      [],
    )
  for (const teach of TEACH)
    for (const [i, knows] of KNOWS.slice(1).entries()) subset(`${KNOWS[i]} ${teach}`, `${knows} ${teach}`)
  for (const knows of KNOWS) subset(knows + ' falls', knows + ' strikes')
  // And each adds something in this heat.
  const sizes = KNOWS.map((knows) => strikes(knows + ' strikes').size)
  assert.ok(
    sizes.every((n, i) => n > (sizes[i - 1] ?? 0)),
    sizes.join(),
  )
  assert.ok(strikes('heard falls').size < strikes('heard strikes').size)

  const again = new Heat(course, entries(), { seed: 4, rules: '2' })
  tapedMinds(again, JSON.parse(JSON.stringify(heat.intents)))
  while (!again.done) again.update(dt, new Set(), 0)
  assert.ok(kindsOf(heat).has('avoid'))
  assert.deepEqual(again.events, heat.events)
  assert.deepEqual(finishes(again), finishes(heat))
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
  const none = {
    knownTreeFalls: null,
    knownInTimeTreeFalls: null,
    knownNotice: null,
    trunksKnown: null,
  }
  assert.deepEqual(treeFalls(events, trees), { treeFalls: 4, repeatTreeFalls: 1, ...none })
  // a knew the trunk before its second strike there. b learned its trunk only by striking it.
  const learned = [
    { knower: 'a', d: 500, x: 1.6, source: 'crashed', since: 2 },
    { knower: 'b', d: 514, x: 1.6, source: 'crashed', since: 4 },
    { knower: 'b', d: 500, x: 1.6, source: 'saw', since: 2 },
  ]
  assert.deepEqual(treeFalls(events, trees, learned), {
    treeFalls: 4,
    repeatTreeFalls: 1,
    knownTreeFalls: 1,
    knownInTimeTreeFalls: null,
    knownNotice: null,
    trunksKnown: { crashed: 2, saw: 1, mark: 0, told: 0 },
  })
})

test('a known tree fall counts as in time only when the rider had its whole dodge left', () => {
  const trees = [{ d: 500, x: 1, line: -1 }]
  const events = [
    { seq: 0, kind: 'tree', rider: 'a', d: 500, ax: 1, line: -1 },
    { seq: 1, kind: 'fall', cause: 'tree', rider: 'a', d: 500, ax: 1, line: -1 },
  ]
  // Half a metre a tick, from 0 at tick 0: the twelve ticks to an intent take 5.5 m by the tick it is due.
  const places = { a: Array.from({ length: 1001 }, (_, i) => i / 2) }
  const about = (read, since = 0) => {
    const row = { knower: 'a', d: 500, x: 1, source: 'mark', since, read }
    const m = treeFalls(events, trees, [row], places)
    return [m.knownTreeFalls, m.knownInTimeTreeFalls, m.knownNotice]
  }
  const at = (d, late = 0) => ({ d, tick: d * 2 + late })
  assert.deepEqual(about(at(434.5)), [1, 1, [60]])
  assert.deepEqual(about(at(435)), [1, 0, [59.5]])
  // The turn counts from when it began, and one that came back after its due tick from there.
  assert.deepEqual(about(at(434.5, 11)), [1, 1, [60]])
  assert.deepEqual(about(at(434.5, 13)), [1, 0, [59]])
  // Known, and never in force before the trunk.
  assert.deepEqual(about(at(496)), [1, 0, [0]])
  assert.deepEqual(about(null), [1, 0, [0]])
  assert.deepEqual(about(at(400), 1), [0, 0, []])
})

for (const fps of ['unpaced', '30'])
  test(`the place a known trunk comes into force is where the rider takes up its hold (${fps})`, async () => {
    const watch = lineObserver()
    let memory
    const trunks = (heat) => (memory = trunkMemory(heat, { knows: 'marks', teach: 'strikes' }))
    // On a simulated clock the paced heat repeats too, however busy the machine.
    let now = 0
    const own = await mindEngine({ worker: true, now: () => (now += 0.02) })
    const snow = await courseWorld(own, course)
    const { heat } = await mindHeat({
      ...learner.mind,
      trunks,
      fps,
      engine: own,
      world: snow,
      each: watch.each,
    })
    await snow.free()
    let held = 0
    for (const r of memory.learned()) {
      const taken = heat.intents.find(
        (e) => e.rider === r.knower && e.holds?.some((h) => h.kind === 'avoid' && h.d === r.d && h.x === r.x),
      )
      if (!taken) continue
      held++
      assert.equal(inForce(r.read, watch.places[r.knower]).tick, taken.tick)
    }
    assert.ok(held > 3, `${held} held`)
  })
