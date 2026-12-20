// The tactic vocabulary and executor contract (#201, ADR 0048).
import assert from 'node:assert/strict'
import test from 'node:test'
import { HOLD, REASONS, TACTIC_NAMES, execute, intent, laneOf, live } from '../src/rivals/intent.js'
import { TACTICS, tactics, viewOf } from '../src/rivals/tactics.js'
import { Heat } from '../src/heat.js'
import { ReplayTape } from '../src/replay.js'
import { readTape, writeTape } from '../src/replay/file.js'
import * as catalog from '../src/relate/statements/mind.js'
import { read } from './count.js'
import { course, dt, engine, entries, finishes, lines, mindHeat, v2Heat } from './minds.js'

const { createMind, freeMind, intend } = await import('../src/relate/mind.js')
const { openMinds, tapedMinds } = await import('../src/relate/minds.js')
const { lattice } = await import('./minds.js')

test('the nine tactic names are the executor’s tactics, the seeded Tactic nodes and frozen', async () => {
  assert.equal(TACTIC_NAMES.length, 9)
  assert.ok(Object.isFrozen(TACTIC_NAMES))
  assert.deepEqual([...TACTIC_NAMES].sort(), Object.keys(tactics).sort())
  const p = { id: 'r0', name: 'R0', skill: 0.8, risk: 0.5, aggression: 0.5, accuracy: 0.7, flair: 0.4 }
  const mind = await createMind(engine, p, { lattice, lines, rivals: [{ id: 'r1', name: 'R1' }], seed: 3 })
  try {
    const names = read(mind.handle, 'MATCH (t:Tactic) RETURN t.name AS name').map((r) => r.name)
    assert.deepEqual(names.sort(), [...TACTIC_NAMES].sort())
    // The mind ontology of #207 joins this comparison when it lands.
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
  const minds = await openMinds(engine, heat, { lines, lattice })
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
