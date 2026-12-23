// Holds: decisions that last until a place on the course, what a mind makes them from, and the
// stand-in that supplies its rows in a comparison.
import assert from 'node:assert/strict'
import test from 'node:test'
import { Heat, passMargin } from '../src/heat.js'
import { HOLDS, heldSteer, hold, isPast, keep } from '../src/rivals/holds.js'
import { intent, onlyHolds } from '../src/rivals/intent.js'
import { VIEW } from '../src/rivals/perceive.js'
import { HORIZON, carrying, holdsFor, intentFrom } from '../src/relate/think.js'
import { heatSetup } from '../scripts/relate/heat-runner.mjs'
import { grid } from './grid.js'
import { makeCourse } from '../src/geo.js'
import { course, dt, engine, entries, finishes, lattice, lines, mindHeat, world } from './minds.js'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEngine, rows } from '../scripts/relate/engine.mjs'
import { loadCapture, readIntents } from '../scripts/relate/load-capture.mjs'
import { captureFileName, captureHeat, captureText, readCapture } from '../src/heat-capture.js'
import { intentLog } from '../src/relate/statements/capture.js'

const { LAG, openMinds, tapedMinds } = await import('../src/relate/minds.js')
const { brain, minded } = await import('../src/rivals/minded.js')
const { comparisonArms } = await import('../scripts/relate/comparison-plan.mjs')
const { KNOWS, TEACH, entranceRows, entrances, strikeOf, trunkMemory } =
  await import('../scripts/relate/stand-in.mjs')
const { inForce, lineObserver, startFalls, treeFalls } = await import('../scripts/relate/mind-measures.mjs')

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

  await t.test('and from a capture file, straight or by way of the graph', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'holds-'))
    let file
    try {
      const path = join(dir, captureFileName(heat))
      writeFileSync(path, captureText(captureHeat(heat, { build: 'test' })))
      file = readCapture(readFileSync(path, 'utf8'))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
    const db = loadCapture(await loadEngine(), file)
    let read
    try {
      read = readIntents(rows(db, intentLog))
    } finally {
      db.free()
    }
    for (const intents of [file.intents, read]) {
      // No Relate from here on.
      const third = new Heat(course, entries(), { seed: 4, rules: '2' })
      tapedMinds(third, intents)
      while (!third.done) third.update(dt, new Set(), 0)
      assert.deepEqual(third.events, heat.events)
      assert.deepEqual(finishes(third), finishes(heat))
      const holds = (list) => list.map(({ tick, t, rider, holds }) => ({ tick, t, rider, holds }))
      assert.deepEqual(holds(third.intents), holds(heat.intents))
    }
  })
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

// The stand-in as --candidate on races it: with its rows as they were before a rider's graph gave them.
const asRaced = (heat, options) => trunkMemory(heat, { ...options, asRaced: true })

test('the stand-in gives the rows a rider’s graph gives, and those the experiments raced only when asked', () => {
  const at = (seq, d, over) => ({ seq, kind: 'tree', rider: 'b', d, ax: 1, line: -1, t: seq, ...over })
  // Within three metres of both others, the third strike is nearer the second.
  const events = [at(0, 500.0004), at(1, 504.0006), at(2, 502.5, { rider: 'c' }), at(3, 450)]
  const rowsOf = (make, over) => {
    const memory = make({ events }, { knows: 'marks', teach: 'strikes', ...over })
    const place = { d: 440, line: null, next: 4 }
    memory.observe(
      { id: 'a' },
      {
        ...{ from: 2, to: 4, seen: [], riders: [], at: place },
        places: [{ to: 4, d: 440, line: -1 }],
      },
    )
    return { ahead: memory.rows({ id: 'a' }, place), fork: memory.rows({ id: 'a' }, { ...place, line: {} }) }
  }
  const now = rowsOf(trunkMemory)
  assert.deepEqual(
    now.ahead.map(({ d, hits, source, why }) => [d, hits, source, why]),
    [
      [450, 1, 'saw', { how: 'saw', rider: 'b', t: 3, seq: 3 }],
      [500, 1, 'mark', { how: 'mark', rider: null, t: null, seq: 0 }],
      [504.001, 2, 'saw', { how: 'saw', rider: 'c', t: 2, seq: 2 }],
    ],
  )
  assert.deepEqual(now.fork, [])
  // The third strike came first, so the trunk is placed by it and takes the two others.
  const then = rowsOf(asRaced)
  assert.deepEqual(
    then.ahead.map(({ d, hits }) => [d, hits]),
    [
      [502.5, 3],
      [450, 1],
    ],
  )
  assert.deepEqual(then.fork, then.ahead)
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
    const memory = asRaced({ events }, { read })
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

// One turn of a rider with nothing new to see but what `over` adds. Its record is written after its
// decision: { now, next } are the rows of this turn and of one just after it.
function turnOf(memory, heat, rider, place, over = {}) {
  const at = { lateral: 0, line: null, next: heat.events.length, ...place }
  const witnessed = { from: at.next, to: at.next, seen: [], riders: [], at, ...over }
  const now = memory.rows(rider, at, witnessed)
  memory.observe(rider, witnessed)
  const later = { ...at, next: heat.events.length }
  const next = memory.rows(rider, later, { ...witnessed, riders: [], at: { ...later, d: -1e3 } })
  return { now, next }
}

test('a mark is learned on the turn it comes into view, and not from afar or from a fork', () => {
  const heat = { events: [event(0, 'tree', 'b', 500), event(1, 'fall', 'b', 500, { cause: 'tree' })] }
  const fork = { i: 0 }
  const memory = asRaced(heat, { knows: 'marks' })
  for (const at of [{ d: 419.9 }, { d: 450, line: fork }, { d: 450, next: 1 }])
    turnOf(memory, heat, a, at, { from: 0 })
  assert.deepEqual(memory.learned(), [])
  const row = { d: 500, x: 1, hits: 1, source: 'mark', rider: 'b', t: 1 }
  assert.deepEqual(turnOf(memory, heat, a, { d: 420 }), { now: [], next: [row] })
  assert.deepEqual(turnOf(memory, heat, a, { d: 499 }), { now: [row], next: [row] })
  // It stays known out of sight. A mark behind a rider teaches nobody.
  assert.equal(turnOf(memory, heat, a, { d: 430, line: fork }).now.length, 1)
  turnOf(memory, heat, { id: 'c' }, { d: 501 })
  assert.deepEqual(
    memory.learned().map(({ knower, since }) => [knower, since]),
    [['a', 2]],
  )
  // A turn that also saw the fall makes it one it saw, and the same strike counts once.
  const saw = turnOf(memory, heat, a, { d: 430 }, { from: 0, seen: [{ seq: 1, rider: 'b' }] })
  assert.deepEqual(saw.next, [{ ...row, source: 'saw' }])
})

// A heat in which b struck a trunk at 500 m in the air and lies at 510 m, for whatever cause.
const downAt = (cause, { strike = 'tree' } = {}) => ({
  events: [event(0, strike, 'b', 500), event(1, 'fall', 'b', 510, { cause })],
})
const lying = (over) => ({ riders: [{ id: 'b', d: 510, lateral: 1, down: 'tree', ...over }] })

test('a rider down after a tree fall teaches the trunk to one that comes into view behind it', () => {
  const learns = (knows, riders, { d = 440, heat = downAt('tree') } = {}) =>
    turnOf(asRaced(heat, { knows }), heat, a, { d }, riders)
  const row = { d: 500, x: 1, hits: 1, source: 'saw', rider: 'b', t: 1 }
  assert.deepEqual(learns('down', lying()), { now: [], next: [row] })
  for (const knows of ['own', 'saw']) assert.deepEqual(learns(knows, lying()).next, [])
  // Up again, or down for another reason, it teaches nothing. Nor does one that is not in view.
  for (const down of [null, 'balance', 'knockdown', 'landing'])
    assert.deepEqual(learns('down', lying({ down })).next, [])
  assert.deepEqual(learns('down', { riders: [] }).next, [])
  assert.deepEqual(learns('down', lying({ d: 439 }), { d: 440 }).next, [])
  // The trunk of its last fall, and not one it struck before that or is still to strike.
  const twice = downAt('tree')
  twice.events.push(event(2, 'tree', 'b', 560), event(3, 'fall', 'b', 560, { cause: 'tree' }))
  assert.deepEqual(
    learns('down', lying({ d: 515 }), { heat: twice }).next.map((r) => r.d),
    [560],
  )
  const early = turnOf(asRaced(twice, { knows: 'down' }), twice, a, { d: 440, next: 2 }, lying())
  assert.deepEqual(early.next, [row])
  // A trunk in a fork is not one on the piste.
  const inFork = { events: downAt('tree').events.map((e) => ({ ...e, line: 0 })) }
  assert.deepEqual(learns('down', lying(), { heat: inFork }).next, [])
})

// Two riders of a real field, stood where the test wants them. One struck a trunk at 620 m and lies
// there. The other was 200 m behind on the turn that first heard of it, and two seconds later is
// `behind` metres behind. By level: the trunks it knows after that turn.
async function comesUpon({ behind = 70, cause = 'tree', ...fallen } = {}) {
  const heat = new Heat(course, entries(2), { seed: 4, rules: '2' })
  const [b, watcher] = heat.riders
  const stores = Object.fromEntries(['saw', 'down'].map((k) => [k, asRaced(heat, { knows: k })]))
  let turns = 0
  const field = await openMinds(engine, heat, {
    lines,
    lattice,
    world: () => world,
    routes: false,
    budgetMs: Infinity,
    trunks: {
      rows: () => [],
      observe(rider, witnessed) {
        if (rider !== watcher) return
        turns++
        for (const store of Object.values(stores)) store.observe(rider, witnessed)
      },
    },
  })
  const turn = async () => {
    for (const before = turns; turns === before;) {
      heat.clock += 0.05
      heat.ticks += LAG
      for (const r of heat.riders) field.due(r, heat)
      field.frame()
      await field.settle()
    }
  }
  try {
    for (const r of heat.riders) r.race.phase = 'ski'
    b.race.d = 620
    watcher.race.d = 420
    heat.log(b, 'tree', '')
    heat.log(b, 'fall', '', { cause })
    b.race.down = { cause, t: 0, recovery: 9, side: 1 }
    await turn()
    heat.clock += 2
    Object.assign(b.race, fallen)
    watcher.race.d = 620 - behind
    await turn()
    return Object.values(stores).map((store) => store.learned().map((r) => [r.d, r.source, r.rider === b.id]))
  } finally {
    await field.close()
  }
}

test('a rider that comes into view of one lying at a tree learns of it from its turn', async () => {
  assert.deepEqual(await comesUpon(), [[], [[620, 'saw', true]]])
  assert.deepEqual(await comesUpon({ behind: 80 }), [[], [[620, 'saw', true]]])
  for (const [why, over] of Object.entries({
    'up again': { down: null },
    'too far': { behind: 81 },
    'behind it': { behind: -5 },
    'on another line': { line: course.glades[0] },
    'down for another cause': { cause: 'balance' },
  }))
    assert.deepEqual(await comesUpon(over), [[], []], why)
})

test('what a turn perceives waits for the rider’s next turn, except what it is told', () => {
  // By level, a heat in which only that level's own way of knowing teaches.
  const heat = downAt('tree')
  const strike = { from: 0, seen: [{ seq: 1, rider: 'b' }] }
  const ways = { saw: strike, down: lying(), marks: {} }
  for (const [knows, over] of Object.entries(ways))
    for (const late of [true, false]) {
      const { now, next } = turnOf(asRaced(heat, { knows, late }), heat, a, { d: 440 }, over)
      assert.deepEqual([now.length, next.length], [late ? 0 : 1, 1], `${knows} ${late}`)
    }
  for (const late of [true, false])
    assert.equal(turnOf(asRaced(heat, { knows: 'heard', late }), heat, a, { d: 440 }).now.length, 1)
  // Its own strike too, though no race takes a rider back above a trunk it struck.
  const mine = { events: [event(0, 'tree', 'a', 500), event(1, 'fall', 'a', 500, { cause: 'tree' })] }
  for (const late of [true, false]) {
    const { now, next } = turnOf(asRaced(mine, { knows: 'own', late }), mine, a, { d: 499 }, { from: 0 })
    assert.deepEqual([now.length, next.length], [late ? 0 : 1, 1])
  }
})

test('what is told is known on the first turn after the strike, wherever the rider is', () => {
  const heat = { events: [event(0, 'fall', 'b', 90, { cause: 'balance' })] }
  const memory = asRaced(heat, { knows: 'heard', teach: 'strikes' })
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
    const memory = asRaced({ events }, { teach })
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
const chosen = comparisonArms({
  learning: 'off',
  map: 'on',
  candidate: 'on',
  knows: 'down',
  entry: 'clear',
  payoffs: 'off',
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
      for (const knows of KNOWS) stores[knows + ' ' + teach] = asRaced(heat, { knows, teach })
    const each = (fn) => within(() => Object.fromEntries(Object.entries(stores).map(([k, s]) => [k, fn(s)])))
    return {
      observe: (rider, witnessed) => each((s) => s.observe(rider, witnessed)),
      rows: (rider, at, witnessed) => {
        // This turn began on this tick, so what it had in view can be read off the heat again.
        assert.deepEqual(
          witnessed.riders.map((r) => r.id),
          heat.riders
            .filter((o) => o !== rider && o.race.phase === 'ski' && o.race.line?.i === at.line?.i)
            .filter((o) => o.race.d - at.d <= VIEW.ahead && at.d - o.race.d <= VIEW.behind)
            .map((o) => o.id),
        )
        const rows = each((s) => s.rows(rider, at, witnessed))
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
  // And each adds something in this heat, but for down: here nobody came upon a rider lying at a tree
  // whose fall it had not seen.
  const sizes = KNOWS.filter((k) => k !== 'down').map((knows) => strikes(knows + ' strikes').size)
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

test('a heat of riders that line up when the way is clear repeats from its tape', async () => {
  let source
  const { heat } = await mindHeat({ ...chosen.mind, entry: (h) => (source = chosen.mind.entry(h)) })
  // Some ride for the entrance and some do not.
  const n = source.linedUp().length
  assert.ok(n > 0 && n < 8, `${n} lined up`)
  assert.ok(kindsOf(heat).has('band'))
  const again = new Heat(course, entries(), { seed: 4, rules: '2' })
  tapedMinds(again, JSON.parse(JSON.stringify(heat.intents)))
  while (!again.done) again.update(dt, new Set(), 0)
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

// Riders abreast above the first fork of Logan Pass, whose side is the left (-1), and what each is given.
test('with a clear way asked for, only a rider with nobody nearer the fork’s side lines up', () => {
  const c = makeCourse(grid, 'logan-pass')
  const setup = heatSetup(c, { seed: 1, riders: 8, rules: '3', difficulty: 'normal', policy: 'v2' })
  const heat = new Heat(c, setup.make(), { seed: 1, rules: '3', start: setup.start })
  const [row] = entranceRows(heat)
  assert.equal(row.side, -1)
  const field = [-6, -2, 2, 6].map((lateral, i) => ({ id: 'r' + i, d: row.from + 5, lateral, down: null }))
  const ask = (source, me, riders = field.filter((r) => r !== me)) =>
    source.rows(me, { d: me.d, lateral: me.lateral, line: null }, { riders })

  const clear = entrances(heat, { clear: true })
  assert.deepEqual(
    field.map((r) => ask(clear, r).length),
    [1, 0, 0, 0],
  )
  // The answer stands: for the one given it with others now nearer the side, and for those refused, alone.
  assert.deepEqual(ask(clear, { ...field[0], lateral: 9 }), [row])
  for (const r of field.slice(1)) assert.deepEqual(ask(clear, r, []), [])
  assert.deepEqual(clear.linedUp(), ['r0'])

  const only = (me, riders) => ask(entrances(heat, { clear: true }), me, riders).length
  assert.equal(only(field[3], []), 1)
  // Level with it is not further over. One past the entrance is out of the way, and one short of it is not.
  assert.equal(only(field[1], [{ ...field[2], lateral: -2 }]), 1)
  const late = { ...field[1], d: row.to - 30 }
  assert.equal(only(late, [{ ...field[0], d: row.to + 1 }]), 1)
  assert.equal(only(late, [{ ...field[0], d: row.to - 1 }]), 0)
  // Before the row begins nothing is given or decided.
  const wait = entrances(heat, { clear: true })
  const before = { ...field[1], d: row.from - 1 }
  assert.deepEqual(ask(wait, before, [field[0]]), [])
  assert.deepEqual(ask(wait, field[1], []), [row])

  const all = entrances(heat)
  assert.deepEqual(all.linedUp(), [])
  for (const r of field) assert.deepEqual(ask(all, r), [row])
  assert.equal(all.linedUp().length, 4)
})

// Riders on Logan Pass above its first fork, whose side is the left (-1). ask() gives what each setting
// gives a rider on the turn that finds it there with `others` in view, and checks that clear gives all
// that chase does.
function chasing() {
  const c = makeCourse(grid, 'logan-pass')
  const setup = heatSetup(c, { seed: 1, riders: 8, rules: '3', difficulty: 'normal', policy: 'v2' })
  const heat = new Heat(c, setup.make(), { seed: 1, rules: '3', start: setup.start })
  const [row] = entranceRows(heat)
  const sources = { clear: entrances(heat, { clear: true }), chase: entrances(heat, { chase: true }) }
  const ask = (me, others) => {
    const at = { d: me.d, lateral: me.lateral, line: null }
    const [clear, chase] = Object.values(sources).map((s) => s.rows(me, at, { riders: others }))
    if (chase.length) assert.deepEqual(chase, clear)
    return { clear: clear.length, chase: chase.length }
  }
  const rider = (id, along, lateral) => ({ id, d: row.from + along, lateral, down: null })
  return { heat, row, sources, ask, rider }
}

test('a rider lines up to chase only with a clear way and a rival ahead of it in view', () => {
  const both = { clear: 1, chase: 1 }
  const clearOnly = { clear: 1, chase: 0 }
  const neither = { clear: 0, chase: 0 }

  // Abreast at the start, none ahead by more than the margin: the outermost has a clear way and no rival.
  const start = chasing()
  const field = [-6, -2, 2, 6].map((lateral, i) => start.rider('r' + i, 5 + (i * passMargin) / 3, lateral))
  assert.deepEqual(
    field.map((r) =>
      start.ask(
        r,
        field.filter((o) => o !== r),
      ),
    ),
    [clearOnly, neither, neither, neither],
  )
  assert.deepEqual(start.sources.chase.linedUp(), [])
  assert.deepEqual(start.sources.clear.linedUp(), ['r0'])

  const once = (me, others) => {
    const { ask, rider } = chasing()
    return ask(
      rider('me', ...me),
      others.map(([along, x], i) => rider('o' + i, along, x)),
    )
  }
  assert.deepEqual(once([40, 0], [[70, 3]]), both)
  assert.deepEqual(once([40, 0], [[10, 3]]), clearOnly)
  assert.deepEqual(once([40, 0], []), clearOnly)
  assert.deepEqual(once([40, 0], [[40 + passMargin - 0.1, 3]]), clearOnly)
  assert.deepEqual(once([40, 0], [[40 + passMargin, 3]]), clearOnly)
  assert.deepEqual(once([40, 0], [[40 + passMargin + 0.1, 3]]), both)
  // A rider between it and the fork's side shuts the way, whether or not there is a rival to catch.
  assert.deepEqual(once([40, 0], [[42, -3]]), neither)
  assert.deepEqual(
    once(
      [40, 0],
      [
        [42, -3],
        [70, 3],
      ],
    ),
    neither,
  )
  // Nor is the way clear when the only rival is on that side.
  assert.deepEqual(once([40, 0], [[70, -3]]), neither)
})

test('a rival past the entrance is still one to catch', () => {
  const { row, ask, rider } = chasing()
  const long = row.to - row.from
  // Even on the fork's side, where it is out of the way.
  assert.deepEqual(ask(rider('a', long - 20, 0), [rider('b', long + 10, -3)]), { clear: 1, chase: 1 })
  assert.deepEqual(ask(rider('c', long - 20, 0), [rider('b', long - 1, -3)]), { clear: 0, chase: 0 })
})

test('whether a rider has a rival to catch is asked once, on its first turn inside the row', () => {
  const { heat, row, sources, ask, rider } = chasing()
  const { chase } = sources
  // Before the row begins nothing is given or asked.
  assert.deepEqual(ask(rider('a', -1, 0), [rider('b', 30, 3)]), { clear: 0, chase: 0 })
  assert.equal(chase.asked(), 0)
  assert.deepEqual(ask(rider('a', 1, 0), [rider('b', 30, 3)]), { clear: 1, chase: 1 })
  // The rival falls back, or goes out of view.
  assert.deepEqual(ask(rider('a', 30, 0), [rider('b', 20, 3)]), { clear: 1, chase: 1 })
  assert.deepEqual(ask(rider('a', 31, 0), []), { clear: 1, chase: 1 })
  // One that had none does not get the row when a rival turns up.
  assert.deepEqual(ask(rider('b', 20, 3), [rider('c', 10, 5)]), { clear: 1, chase: 0 })
  assert.deepEqual(ask(rider('b', 25, 3), [rider('c', 60, 5)]), { clear: 1, chase: 0 })
  assert.deepEqual(chase.linedUp(), ['a'])
  assert.equal(chase.asked(), 2)
  // The heat's riders are all at the start, so a is noted as the leader, where it was first given the row.
  assert.ok(heat.riders.every((r) => r.race.d < row.from + 1))
  const first = { rider: 'a', row: 0, d: Math.round((row.from + 1) * 10) / 10, place: 1 }
  assert.deepEqual(chase.linedUpAt(), [first])
})

test('an entrance is noted once a rider, with its place among every rider of the heat', () => {
  const c = makeCourse(grid, 'hidden-lake')
  const setup = heatSetup(c, { seed: 1, riders: 8, rules: '3', difficulty: 'normal', policy: 'v2' })
  const heat = new Heat(c, setup.make(), { seed: 1, rules: '3', start: setup.start })
  const [one, two] = entranceRows(heat)
  const all = entrances(heat)
  const clear = entrances(heat, { clear: true })
  const turn = (rider) => {
    const at = { d: rider.race.d, lateral: rider.race.lateral, line: null }
    for (const source of [all, clear]) source.rows(rider, at, { riders: [] })
  }
  const [a, b, last] = heat.riders
  heat.riders.forEach((r, i) => (r.race.d = one.from + 60 - i))
  a.race.d = b.race.d = one.from + 60.04
  last.race.d = one.from + 0.26
  for (const r of [last, a, b, a]) turn(r)
  const at = (d) => Math.round(d * 10) / 10
  const noted = [
    { rider: last.id, row: 0, d: at(last.race.d), place: 8 },
    { rider: a.id, row: 0, d: at(a.race.d), place: 1 },
    { rider: b.id, row: 0, d: at(b.race.d), place: 1 },
  ]
  assert.deepEqual(all.linedUpAt(), noted)
  assert.deepEqual(clear.linedUpAt(), noted)
  // Its second entrance is another entry, and the rider is still counted once. Without a choice to make
  // the row is given from as far off as a rider plans, before it asks inside it.
  a.race.d = two.from - 5
  turn(a)
  const next = { rider: a.id, row: 1, d: at(a.race.d), place: 1 }
  assert.deepEqual(all.linedUpAt(), [...noted, next])
  assert.deepEqual(clear.linedUpAt(), noted)
  assert.deepEqual([all.asked(), clear.asked()], [3, 3])
  a.race.d = two.from + 5
  turn(a)
  assert.deepEqual(all.linedUpAt(), [...noted, next])
  assert.deepEqual(clear.linedUpAt(), [...noted, { ...next, d: at(a.race.d) }])
  assert.deepEqual([all.asked(), clear.asked()], [4, 4])
  for (const source of [all, clear]) assert.deepEqual(source.linedUp(), [last.id, a.id, b.id])
})

test('falls at the start are those in the first hundred metres', () => {
  const fall = (d, kind = 'fall') => event(0, kind, 'a', d)
  assert.equal(startFalls([fall(0), fall(100), fall(100.1), fall(50, 'tree')]), 2)
})

test('two strikes are one trunk within three metres along and two across', () => {
  const rows = (d, ax) => {
    const heat = { events: [event(0, 'tree', 'b', 500), event(1, 'tree', 'b', d, { ax })] }
    const memory = asRaced(heat, { knows: 'heard', teach: 'strikes' })
    return memory.rows(a, { d: 400, line: null, next: 2 }).map((r) => r.hits)
  }
  assert.deepEqual(rows(502.9, 2.9), [2])
  assert.deepEqual(rows(503.1, 1), [1, 1])
  assert.deepEqual(rows(500, 3.1), [1, 1])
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
    const trunks = (heat) => (memory = asRaced(heat, { knows: 'marks', teach: 'strikes' }))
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
