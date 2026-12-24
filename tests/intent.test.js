// The tactic vocabulary and executor contract (#201, ADR 0051).
import assert from 'node:assert/strict'
import test from 'node:test'
import { HOLD, REASONS, TACTIC_NAMES, execute, intent, laneOf, live } from '../src/rivals/intent.js'
import { TACTICS, tactics, viewOf } from '../src/rivals/tactics.js'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { ReplayTape } from '../src/replay.js'
import { readTape, writeTape } from '../src/replay/file.js'
import { courseLattice } from '../src/relate/lattice.js'
import * as catalog from '../src/relate/statements/mind.js'
import { frozenWatch } from '../scripts/relate/frozen-policies.mjs'
import { heatSetup, linesFor, runHeat } from '../scripts/relate/heat-runner.mjs'
import { read } from './count.js'
import { grid } from './grid.js'
import { course, dt, engine, entries, finishes, lines, mindHeat, v2Heat } from './minds.js'
import { PRESENT } from './present-mind.js'

const { createMind, freeMind, intend } = await import('../src/relate/mind.js')
const { openMinds, tapedMinds } = await import('../src/relate/minds.js')
const { lattice } = await import('./minds.js')

test('the nine tactic names are the executor’s tactics and frozen, and a mind has a node for each and for the range’s', async () => {
  assert.equal(TACTIC_NAMES.length, 9)
  assert.ok(Object.isFrozen(TACTIC_NAMES))
  assert.deepEqual([...TACTIC_NAMES].sort(), Object.keys(tactics).sort())
  const p = { id: 'r0', name: 'R0', skill: 0.8, risk: 0.5, aggression: 0.5, accuracy: 0.7, flair: 0.4 }
  const mind = await createMind(engine, p, { lattice, lines, rivals: [{ id: 'r1', name: 'R1' }], seed: 3 })
  try {
    const names = read(mind.handle, 'MATCH (t:Tactic) RETURN t.name AS name').map((r) => r.name)
    // The rule also takes range tactics. No intent names one, and what they earned is recorded.
    assert.deepEqual(names.sort(), [...TACTIC_NAMES, 'charge', 'ease'].sort())
    assert.throws(() => intent({ tactic: 'charge', reason: 'rule' }), /unknown tactic charge/)
    // The mind ontology of #207 joins this comparison when it lands.
  } finally {
    await freeMind(engine, mind)
  }
})

test('the graph takes no intent that names a range tactic, and keeps the one it has', async () => {
  const p = { id: 'r0', name: 'R0', skill: 0.8, risk: 0.5, aggression: 0.5, accuracy: 0.7, flair: 0.4 }
  const mind = await createMind(engine, p, { lattice, lines, rivals: [{ id: 'r1', name: 'R1' }], seed: 3 })
  try {
    const it = { target: null, lane: null, expiry: 9, reason: 'rule' }
    assert.equal(await intend(engine, mind, { ...it, tactic: 'draft' }, 1), true)
    for (const tactic of ['charge', 'ease', 'dance'])
      await assert.rejects(
        intend(engine, mind, { ...it, tactic }, 2),
        new RegExp('an intent cannot name ' + tactic),
      )
    assert.deepEqual(
      read(mind.handle, 'MATCH (:Self)-[i:INTENDS]->(t:Tactic) RETURN t.name AS tactic, i.t AS t'),
      [{ tactic: 'draft', t: 1 }],
    )
  } finally {
    await freeMind(engine, mind)
  }
})

test('an intent names a known tactic and reason with a finite expiry, and holds until then', () => {
  const it = intent({ tactic: 'block', target: 'r2', expiry: 10, reason: 'grudge' })
  assert.deepEqual({ ...it }, { tactic: 'block', target: 'r2', lane: null, expiry: 10, reason: 'grudge' })
  assert.ok(Object.isFrozen(it))
  assert.throws(() => intent({ tactic: 'dance', expiry: 1, reason: 'rule' }), /unknown tactic/)
  assert.throws(() => intent({ tactic: 'settle', expiry: 1, reason: 'whim' }), /unknown intent reason/)
  assert.throws(() => intent({ tactic: 'settle', expiry: Infinity, reason: 'rule' }), /finite expiry/)
  assert.ok(REASONS.includes('rule') && HOLD > 0)
  assert.ok(live(it, 9.9) && !live(it, 10) && !live(null, 0))
  const lane = intent({ tactic: 'settle', lane: -2.5, expiry: 10, reason: 'hazard' })
  assert.equal(laneOf(lane, 5), -2.5)
  assert.equal(laneOf(lane, 11), null)
})

// A view as viewOf gives it, with the riders the tests place.
const view = (over = {}) => ({
  phase: 'ski',
  d: 100,
  lateral: 0,
  speed: 20,
  boost: 50,
  balance: 1,
  down: false,
  air: false,
  tow: 0.8,
  canShove: true,
  lastLeg: false,
  place: 2,
  field: 3,
  toLeader: 0.3,
  lead: 0,
  inside: 0,
  ahead: { i: 1, gap: 5, across: 0.5, speed: 20, down: false, air: false },
  behind: { i: 2, gap: 6, across: -0.5, speed: 20, down: false, air: false },
  beside: [],
  chase: null,
  hold: null,
  mode: null,
  ...over,
})
const heat = { riders: [{ id: 'r0' }, { id: 'r1' }, { id: 'r2' }] }

test('the executor gives a tactic’s inputs where it can run, and null where the v2 rule decides', () => {
  const v = view()
  const at = (tactic, target = null, extra = {}) =>
    intent({ tactic, target, expiry: 1, reason: 'grudge', ...extra })
  assert.deepEqual(execute(at('draft', 'r1'), v, heat), tactics.draft(v))
  assert.deepEqual(execute(at('slingshot', 'r1'), v, heat), tactics.slingshot(v))
  // A block aimed at the rider behind holds it off, as the director's hold does.
  assert.deepEqual(execute(at('block', 'r2'), v, heat).aim, { follow: 2, offset: 0 })
  // A target where the tactic cannot reach it, or a tactic the view cannot run, falls back.
  assert.equal(execute(at('draft', 'r2'), v, heat), null)
  assert.equal(execute(at('block', 'r1'), v, heat), null)
  assert.equal(execute(at('shove', 'r1'), v, heat), null)
  assert.equal(execute(at('undercut'), v, heat), null)
  assert.equal(execute(at('draft', 'r1'), view({ ahead: { ...v.ahead, gap: 40 } }), heat), null)
  const beside = view({ beside: [{ i: 1, side: 1, knockable: false }] })
  assert.deepEqual(execute(at('shove', 'r1'), beside, heat), { shove: 1 })
  // Down or unsteady, only recover runs.
  assert.equal(execute(at('send'), view({ balance: TACTICS.recover - 0.1 }), heat), null)
  assert.deepEqual(execute(at('recover'), view({ down: true }), heat), tactics.recover(view({ down: true })))
  // Settle always defers the tactic to the rule; its lane steers through laneOf.
  assert.equal(execute(at('settle', null, { lane: 2.5 }), v, heat), null)
  // A lane steers a tactic that sets no aim of its own.
  assert.deepEqual(execute(at('send', null, { lane: 2.5 }), v, heat).aim, { at: 2.5 })
  assert.equal(execute(null, v, heat), null)
})

test('with an engine that never answers, minded riders race exactly as policy v2', async () => {
  // Real minds open, then every call hangs: no turn ever resolves, so no intent ever applies.
  const silent = { ...engine }
  const field = entries()
  const heat = new Heat(course, field, { seed: 4, rules: '2' })
  const minds = await openMinds(silent, heat, { lines, lattice })
  silent.call = () => new Promise(() => {})
  silent.elapsed = () => 0
  while (!heat.done && heat.clock < 900) {
    minds.frame()
    heat.update(dt, new Set(), 0)
  }
  // Each rider started a turn, and none resolved, so none started another.
  assert.equal(minds.stats.turns, field.length)
  const plain = v2Heat()
  assert.deepEqual(finishes(heat), finishes(plain))
  assert.deepEqual(heat.events, plain.events)
  // Closing does not wait on the turns that never answered.
  await minds.close()
  silent.call = engine.call
})

// The silent-mind guarantee (#430) on both rule sets, by the digest of every tick, event, split and
// finish that scripts/relate/frozen-policies.mjs compares checkouts with. The field is the
// comparison's: eight riders at normal difficulty under the heat director, which wraps each drive.
// One groomed course and one with a snowpack, on two seeds each.
const logan = makeCourse(grid, 'logan-pass')
const silentCases = [
  ['2', 'v2'],
  ['3', 'v3'],
].flatMap(([rules, control]) =>
  [
    [course, lattice],
    [logan, courseLattice(logan)],
  ].flatMap(([course, lattice]) => [4, 5].map((seed) => ({ rules, control, course, lattice, seed }))),
)
for (const { rules, control, course, lattice, seed } of silentCases)
  test(`silent minds race exactly as policy ${control}: rules ${rules}, ${course.id}, seed ${seed}`, async (t) => {
    const lines = linesFor(course)
    const settings = { seed, riders: 8, difficulty: 'normal', rules }
    const plain = heatSetup(course, { ...settings, policy: control })
    const watch = frozenWatch()
    const { heat } = runHeat(course, plain.make(), {
      ...{ seed, rules, start: plain.start, each: watch.each },
      ...plain.options,
    })
    const expected = watch.result(heat)

    // Races the minded field with bind(heat, brains) giving it minds, and returns its digests.
    const silently = async (bind) => {
      const setup = heatSetup(course, { ...settings, policy: 'mind' })
      const field = setup.make()
      const minded = new Heat(course, field, { seed, rules, start: setup.start, ...setup.options })
      assert.equal(field.brains.size, 8)
      const seen = frozenWatch()
      const minds = await bind(minded, field.brains)
      while (!minded.done && minded.clock < 900) {
        await minds?.step?.()
        minded.update(dt, new Set(), 0)
        seen.each(minded)
      }
      await minds?.close?.()
      assert.ok(!minded.intents?.some((e) => e.tactic !== null), 'a silent mind took up an intent')
      return seen.result(minded)
    }
    const opened = async (heat, brains, call) => {
      const silent = { ...engine }
      const minds = await openMinds(silent, heat, { lines, lattice, brains, budgetMs: Infinity })
      silent.call = call
      t.after(() => (silent.call = engine.call))
      return minds
    }

    await t.test('unbound', async () => assert.deepEqual(await silently(() => null), expected))
    await t.test('bound to an empty log of intents', async () =>
      assert.deepEqual(await silently((heat, brains) => void tapedMinds(heat, [], brains)), expected),
    )
    await t.test('bound to minds whose calls never return', async () => {
      let turns = 0
      const result = await silently(async (heat, brains) => {
        const minds = await opened(heat, brains, () => new Promise(() => {}))
        return { step: () => minds.frame(), close: () => ((turns = minds.stats.turns), minds.close()) }
      })
      assert.equal(turns, 8, 'every rider started one turn')
      assert.deepEqual(result, expected)
    })
    await t.test('bound to minds that answer every turn with nothing', async () => {
      let stats = null
      const result = await silently(async (heat, brains) => {
        const minds = await opened(heat, brains, async () => null)
        return {
          step: () => (minds.frame(), minds.settle()),
          close: () => ((stats = minds.stats), minds.close()),
        }
      })
      assert.ok(stats.turns > 1000, `${stats.turns} turns`)
      // A rider's last turn can still be waiting to take effect as it finishes.
      assert.ok(stats.turns - stats.missed <= 8, `${stats.missed} of ${stats.turns} turns gave no intent`)
      assert.deepEqual(result, expected)
    })
  })

test('a minds heat re-races from its intents with Relate absent and gives the same standings', async () => {
  const { heat } = await mindHeat()
  assert.ok(
    heat.intents.some((e) => e.tactic !== null),
    'the minds took up intents',
  )
  const again = new Heat(course, entries(), { seed: 4, rules: '2' })
  tapedMinds(again, heat.intents)
  while (!again.done) again.update(dt, new Set(), 0)
  assert.deepEqual(finishes(again), finishes(heat))
  assert.deepEqual(again.events, heat.events)
})

test('the replay tape carries the intents, and a tape without them reads as none', async () => {
  const field = entries(3)
  const heat = new Heat(course, field, { seed: 2, rules: '2' })
  const tape = new ReplayTape(heat.riders[0].race, heat)
  // By default a rider has nothing to say this early in a race.
  const minds = await openMinds(engine, heat, { ...PRESENT, lines, lattice })
  for (let k = 0; k < 900 && !heat.done; k++) {
    minds.frame()
    await minds.settle()
    heat.update(dt, new Set(), 0)
    tape.record(heat.riders[0].race, dt, { mode: 1, seconds: 12, drift: 15 })
  }
  await minds.close()
  assert.equal(tape.intents, heat.intents)
  assert.ok(tape.intents.length > 0)
  // A tape reads against the race it recorded, as in tests/replay.test.js.
  const race = heat.riders[0].race
  assert.deepEqual(readTape(writeTape(tape), race).intents, JSON.parse(JSON.stringify(heat.intents)))
  tape.intents = undefined
  assert.deepEqual(readTape(writeTape(tape), race).intents, [])
})

test('a mind records the intent it holds as one INTENDS to its Tactic', async () => {
  const p = { id: 'r0', name: 'R0', skill: 0.8, risk: 0.5, aggression: 0.5, accuracy: 0.7, flair: 0.4 }
  const mind = await createMind(engine, p, { lattice, lines, rivals: [{ id: 'r1', name: 'R1' }], seed: 3 })
  try {
    await intend(engine, mind, intent({ tactic: 'draft', target: 'r1', expiry: 3, reason: 'respect' }), 2)
    await intend(engine, mind, intent({ tactic: 'settle', lane: 5, expiry: 4, reason: 'hazard' }), 3)
    assert.deepEqual(read(mind.handle, catalog.intended.text), [
      { tactic: 'settle', target: null, lane: 5, expiry: 4, reason: 'hazard', t: 3 },
    ])
  } finally {
    await freeMind(engine, mind)
  }
})
