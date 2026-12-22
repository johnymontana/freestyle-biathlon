import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { assertBudget, loadEngine, rows } from '../scripts/relate/engine.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat, human } from '../src/heat.js'
import { cast } from '../src/rivals/personas.js'
import { perceive } from '../src/rivals/perceive.js'
import { minded } from '../src/rivals/minded.js'
import { execute } from '../src/rivals/intent.js'
import { pick, viewOf } from '../src/rivals/tactics.js'
import { courseLattice } from '../src/relate/lattice.js'
import { readTurn, perceive as save } from '../src/relate/mind.js'
import { LAG, forgetLearning, openMinds, tapedMinds } from '../src/relate/minds.js'
import { intentFrom } from '../src/relate/think.js'
import { circuitFeelings, crewSteps, reactToSeen } from '../src/relate/feelings.js'
import { witness } from '../src/relate/statements/mind.js'
import { crews, react, restore, grudges } from '../src/relate/statements/feelings.js'
import { grid } from './grid.js'
import { count, read } from './count.js'

const course = makeCourse(grid, 'logan-pass')
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
const lattice = courseLattice(course)
const engine = await mindEngine()
const [wren, ilse, , tobin, noor] = cast
const open = course.ranges[0] - 120

// A scripted player, an Iceline pair, an authored rival and an ally.
async function fixture(t, event, learning) {
  const entries = [
    { id: 'player', name: 'You', drive: human },
    ...[wren, tobin, ilse, noor].map((p) => ({
      id: p.id,
      name: p.name,
      persona: p,
      drive: p.crew === 'iceline' ? minded(p, lines) : () => {},
    })),
  ]
  const heat = new Heat(course, entries, { rules: '2' })
  const [player, me, mate, other, ally] = heat.riders
  for (const [i, r] of heat.riders.entries())
    Object.assign(r.race, { phase: 'ski', d: open + i, x: 1 - i, speed: 20, elapsed: 30 })
  const field = await openMinds(engine, heat, {
    event,
    learning,
    lines,
    lattice,
    map: false,
    budgetMs: Infinity,
  })
  t.after(() => field.close())
  const [self, friend] = field.minds().map((r) => r.mind)
  return { heat, field, player, me, mate, other, ally, self, friend }
}

const feelings = async (mind, id) => (await readTurn(engine, mind, 5, [{ id }])).near[0]
const at = { clock: 10, station: 5, lane: 4, lateral: 0, balance: 1, down: false }
const near = (id, along) => ({ id, along, across: 1, closing: 0, tow: along > 2 })
const decision = async (mind, id, along, persona = wren) =>
  intentFrom(await readTurn(engine, mind, 5, [near(id, along)]), persona, at)

// Check growth before earlier fixtures can leave spare capacity in the WASM heap.
test('crew reads, updates and batched restoration with 500 remembered causes', async (t) => {
  const { self } = await fixture(t, {})
  const db = self.handle
  const { memory } = await loadEngine()
  const start = memory.buffer.byteLength
  const causes = Array.from({ length: 500 }, (_, seq) => ({
    kind: 'overtake',
    seq,
    d: open,
    heat: 1,
    t: seq,
    rider: ilse.id,
    other: wren.id,
    anger: 0,
    respect: 0.04,
  }))
  const [[, params], ...steps] = crewSteps({ ...self.social, causes })
  assert.equal(steps.length, 32)
  for (const [statement, p] of steps) rows(db, statement, p)
  assert.equal(count(db, 'MATCH (:Rival)-[:BECAUSE]->(c:Cause) RETURN count(c)'), 500)
  const seen = causes.slice(0, 32).map((e) => ({ ...e, rider: 'player', kind: 'shove' }))
  rows(db, witness, { seen })
  const options = { samples: 20, warmup: 4 }
  // Charge one fresh indexed event on every call.
  let from = 32
  const update = assertBudget(
    react.name,
    () => rows(db, react, { seq: --from, heat: 2 }),
    react.budgetMs,
    options,
  )
  const query = { threshold: 0.6 }
  const answers = rows(db, grudges, query)
  assert.equal(answers.length, 24)
  const lookup = assertBudget(grudges.name, () => rows(db, grudges, query), grudges.budgetMs, options)
  const growth = (memory.buffer.byteLength - start) / 2 ** 20
  // One crew seed per mind. Exercise the same full graph every time, with
  // the crews absent as they are at creation, and never accumulate duplicate
  // CREW links or restore the same batch twice.
  const trial = (statement, args) => () => {
    db.begin()
    try {
      rows(db, statement, args)
    } finally {
      db.rollback()
    }
  }
  const previous = assertBudget(restore.name, trial(restore, steps[0][1]), restore.budgetMs, {
    samples: 5,
    warmup: 1,
  })
  assert.equal(count(db, 'MATCH (:Rival)-[:BECAUSE]->(c:Cause) RETURN count(c)'), 524)
  read(db, 'MATCH (c:Crew) DETACH DELETE c')
  const seed = assertBudget(crews.name, trial(crews, params), crews.budgetMs, options)
  assert.equal(count(db, 'MATCH (:Crew) RETURN count(*)'), 0)
  rows(db, crews, params)
  assert.equal(count(db, 'MATCH ()-[c:CREW]->() RETURN count(c)'), 5)
  assert.equal(count(db, 'MATCH (:Self)-[:CREW]->(:Crew)<-[:CREW]-(:Rival) RETURN count(*)'), 1)
  t.diagnostic(
    `Crew links ${seed.toFixed(3)}, restore 16 ${previous.toFixed(3)}, update ${update.toFixed(3)}, 24-row read ${lookup.toFixed(3)} ms median. WASM growth ${growth} MiB for 500 restored causes, 32 Seen and 24 reactions.`,
  )
})

test('a stale dispatch cannot consume another kind of sighting or change its victim', async (t) => {
  const { self, me, mate, other, player } = await fixture(t, {})
  const seen = [
    { kind: 'shove', other: mate.id, t: 1 },
    { kind: 'shove', other: other.id, t: 2 },
    { kind: 'shove', other: me.id, t: 3 },
    { kind: 'overtake', other: me.id, t: 5 },
    { kind: 'overtake', other: me.id, t: 5.1 },
  ].map((row, seq) => ({ ...row, rider: player.id, d: open, seq }))
  rows(self.handle, witness, { seen })
  // A stale dispatch must neither consume a sighting nor reward the wrong rider.
  await reactToSeen(engine, self, [
    { ...seen[0], other: me.id },
    { ...seen[1], other: mate.id },
    { ...seen[2], kind: 'overtake' },
    { ...seen[4], kind: 'shove' },
  ])
  assert.deepEqual(self.social.fresh, [])
  await reactToSeen(engine, self, seen)
  await reactToSeen(engine, self, seen)
  assert.deepEqual(
    self.social.fresh.map((e) => [e.seq, e.rider, e.anger, e.respect]),
    [
      [0, player.id, 0.1, 0],
      [2, player.id, 0.3, 0],
      [4, player.id, 0, 0.04],
    ],
  )
  const row = await feelings(self, player.id)
  assert.equal(row.grudge, 0.4)
  assert.equal(row.respect, 0.54)
})

test('only clean passes earn respect on top of crew, rival and mentor ties', async (t) => {
  const { heat, self, me, ally, mate, player } = await fixture(t)
  assert.equal(count(self.handle, 'MATCH ()-[c:CREW]->() RETURN count(c)'), 5)
  const authored = read(
    self.handle,
    'MATCH (:Self)-[f:FEELS]->(r:Rival) RETURN r.id AS id, f.trust AS trust, f.grudge AS grudge, f.mate AS mate',
  )
  assert.ok(authored.find((r) => r.id === ilse.id).grudge > 0)
  assert.equal(authored.find((r) => r.id === mate.id).mate, true)
  assert.equal(authored.find((r) => r.id === ally.id).trust, 0.8)
  assert.equal(authored.find((r) => r.id === player.id).mate, false)
  heat.clock = 10
  heat.log(ally, 'shove', '', { victim: me.id })
  heat.log(ally, 'overtake', '', { passed: me.id })
  const seen = perceive(me, heat)
  await save(engine, self, seen, [], 10)
  assert.equal((await feelings(self, ally.id)).respect, 0.68)
  await reactToSeen(engine, self, seen.seen)
  assert.equal((await feelings(self, ally.id)).grudge, 0.3, 'a witness is consumed once')
  heat.clock = 14
  heat.log(ally, 'overtake', '', { passed: me.id })
  heat.log(mate, 'overtake', '', { passed: me.id })
  await save(engine, self, perceive(me, heat, { since: seen.next }), [], 14)
  assert.equal((await decision(self, ally.id, 10)).reason, 'respect')
  assert.equal((await decision(self, mate.id, 10)).tactic, 'draft')
  for (let i = 0; i < 3; i++) heat.log(mate, 'shove', '', { victim: me.id })
  await save(engine, self, perceive(me, heat, { since: seen.next + 2 }), [], 15)
  assert.ok((await feelings(self, mate.id)).grudge > 0.6)
  for (const along of [-6, 1]) {
    const it = await decision(self, mate.id, along)
    assert.deepEqual([it.tactic, it.reason, it.target], ['settle', 'respect', mate.id])
  }
})

test('a teammate vetoes only the matching block or shove, live and from the tape', async (t) => {
  const event = {}
  const prior = await fixture(t, event)
  for (let i = 0; i < 3; i++) prior.heat.log(prior.mate, 'shove', '', { victim: prior.me.id })
  await save(engine, prior.self, perceive(prior.me, prior.heat), [], 1)
  prior.field.remember()
  await prior.field.close()
  for (const [along, hostile] of [
    [-6, 'block'],
    [1, 'shove'],
  ]) {
    const { heat, field, me, mate, player } = await fixture(t, event)
    for (const r of heat.riders) r.race.d = open - 60
    me.race.d = open
    mate.race.d = open + along
    mate.race.x = me.race.x + 1
    field.frame()
    await field.settle()
    heat.ticks = LAG
    heat.clock = LAG / 60
    const view = viewOf(me, heat)
    assert.equal(pick(view, wren), hostile)
    assert.ok(field.due(me, heat))
    const [it] = heat.intents
    assert.deepEqual([it.tactic, it.reason, it.target], ['settle', 'respect', mate.id])
    const replay = tapedMinds(heat, heat.intents)
    assert.ok(replay.due(me, heat))
    for (const controller of [field, replay]) {
      assert.deepEqual(controller.inputs(me, view, heat, hostile), { name: 'settle', inputs: {} })
      assert.equal(controller.inputs(me, view, heat, 'conserve'), null)
    }
    player.race.d = mate.race.d
    player.race.x = mate.race.x
    mate.race.d = open - 60
    const changed = viewOf(me, heat)
    assert.equal(pick(changed, wren), hostile)
    assert.equal(field.inputs(me, changed, heat, hostile), null)
    await field.close()
  }
})

// Matched close contests, one with the player beside the rider and three
// with the player chasing it while the rider is not the leader.
async function hostile(fixture, rider, mind) {
  const { heat, player } = fixture
  for (const r of heat.riders) r.race.d = open + 50
  rider.race.d = open
  player.race.x = rider.race.x + 1
  let count = 0
  for (const along of [1, -4, -6, -9]) {
    player.race.d = open + along
    const view = viewOf(rider, heat)
    const it = await decision(mind, player.id, along, rider.persona)
    const choice = pick(view, rider.persona)
    const tactic = execute(it, view, heat, choice) ? it.tactic : choice
    if (tactic === 'shove' || tactic === 'block') count++
  }
  return count
}

test('a Circuit keeps the final in-flight shove when saving the career', async (t) => {
  const event = {}
  const learning = { career: { loadRivals: () => new Map() } }
  t.after(() => forgetLearning(learning))
  const { field, heat, me, player, self } = await fixture(t, event, learning)
  heat.log(player, 'shove', '', { victim: me.id })
  field.frame()
  assert.ok(field.busy)
  for (const r of heat.riders) r.race.phase = 'done'
  field.remember()
  assert.equal(self.social.fresh.length, 0)
  const loading = circuitFeelings(event)
  const records = await field.rememberLearning()
  const row = records.get(me.id).feelings.find((r) => r.id === player.id)
  assert.equal(row.grudge, 0.3)
  for (const circuit of [loading, circuitFeelings(event)]) {
    const next = circuit.seed(wren, [player])
    assert.equal(next.causes.length, 1)
    assert.equal(next.rivals[0].grudge, 0.3 * 0.8)
    assert.ok(next.tracked.get(player.id).has('grudge'))
  }
})

test('forgetting a rival or replacing a backup invalidates even an unsettled circuit heat', async (t) => {
  const event = {}
  let records = new Map()
  const learning = { career: { loadRivals: () => records } }
  t.after(() => forgetLearning(learning))
  const first = await fixture(t, event, learning)
  const { heat, me, mate, player, self, friend } = first
  heat.log(player, 'shove', '', { victim: me.id })
  await save(engine, self, perceive(me, heat), [], 1)
  await save(engine, friend, perceive(mate, heat), [], 1)
  first.field.remember()
  for (const r of heat.riders) r.race.phase = 'done'
  const backup = await first.field.rememberLearning()
  await first.field.close()

  const active = await fixture(t, event, learning)
  const grudge = (p) => circuitFeelings(event).seed(p, [player]).rivals[0].grudge
  assert.ok(grudge(wren) > 0 && grudge(tobin) > 0)
  await forgetLearning(learning, me.id)
  assert.equal(grudge(wren), 0)
  active.field.remember()
  assert.equal(grudge(wren), 0)
  assert.ok(grudge(tobin) > 0)
  await active.field.close()

  const pending = await fixture(t, event, learning)
  records = backup
  await forgetLearning(learning, null, true)
  pending.field.remember()
  assert.equal(grudge(tobin), 0)
  await pending.field.close()
  const restored = await fixture(t, event, learning)
  assert.equal(restored.self.social.heat, 1)
  assert.equal((await feelings(restored.self, player.id)).grudge, 0.3)
  assert.equal((await feelings(restored.friend, player.id)).grudge, 0.1)
})

test('three shoves prompt a block next heat, affect crew less and fade in five heats', async (t) => {
  const event = {}
  const first = await fixture(t, event)
  const { heat, field, me, player, mate, self, friend } = first
  const baseline = await hostile(first, me, self)
  const teammate = await hostile(first, mate, friend)
  assert.ok(baseline > 0)
  for (const r of [me, player, mate]) r.race.d = open
  player.race.x = me.race.x + 1
  player.race.shoving = -1
  for (let i = 0; i < 3; i++) {
    heat.clock = 5 + 3 * i
    me.race.balance = 1
    heat.shoves()
  }
  for (const [r, m] of [
    [me, self],
    [mate, friend],
  ])
    await save(engine, m, perceive(r, heat), [], 12)
  assert.ok((await feelings(self, player.id)).grudge > (await feelings(friend, player.id)).grudge)
  assert.ok((await feelings(friend, player.id)).grudge > 0)
  // Pruning Seen cannot erase explanations. An abandoned heat never commits.
  for (let i = 0; i < 40; i++) heat.log(me, 'miss', '')
  await save(engine, self, perceive(me, heat, { since: 3 }), [], 13)
  assert.equal(count(self.handle, 'MATCH (s:Seen) RETURN count(s)'), 32)
  assert.equal(circuitFeelings(event).seed(wren, [player]).rivals[0].grudge, 0)
  field.remember()
  await field.close()
  const second = await fixture(t, event)
  const later = await hostile(second, second.me, second.self)
  assert.ok(later >= baseline * 2)
  const assist = await hostile(second, second.mate, second.friend)
  assert.ok(assist - teammate < later - baseline)
  // Use the live path for the block, including the fixed lag and intent tape.
  second.me.race.d = open
  second.player.race.d = open - 6
  second.mate.race.d = open + 50
  second.player.race.x = second.me.race.x + 1
  second.field.frame()
  await second.field.settle()
  second.heat.ticks = LAG
  second.heat.clock = LAG / 60
  assert.ok(second.field.due(second.me, second.heat))
  const [block] = second.heat.intents
  assert.equal(block.tactic, 'block')
  assert.equal(block.reason, 'grudge')
  assert.equal(block.target, 'player')
  const reasons = await engine.call(second.self.handle, grudges, { threshold: 0.6 })
  assert.deepEqual(
    reasons.map((r) => [r.heat, r.kind, r.at, r.target, r.tactic]),
    [5, 8, 11].map((at) => [1, 'shove', at, 'player', 'block']),
  )
  assert.deepEqual(await engine.call(second.self.handle, grudges, { threshold: 0.8 }), [])
  assert.equal(circuitFeelings({}).seed(wren, [player]).rivals[0].grudge, 0)
  second.field.remember()
  for (let i = 0; i < 3; i++) circuitFeelings(event).finish([])
  assert.equal(circuitFeelings(event).seed(wren, [player]).rivals[0].grudge, 0)
  t.diagnostic(
    `Capture ${JSON.stringify({ intents: second.heat.intents, shoves: heat.events.filter((e) => e.kind === 'shove') })}`,
  )
  t.diagnostic(
    `Matched contests: ${baseline}/4 to ${later}/4. Team-mate ${teammate}/4 to ${assist}/4. Grudge ${reasons[0].grudge}. Causes ${JSON.stringify(reasons)}`,
  )
})

test('a feud gives way to a shortcut veto, a learned shove veto or a hazard on the current lane', () => {
  const persona = { aggression: 0.8, risk: 0.3 }
  const decision = { steps: [], beliefs: [], near: [{ ...near('b', 1), grudge: 0.8 }] }
  assert.equal(intentFrom(decision, persona, at).tactic, 'shove')
  assert.equal(intentFrom({ ...decision, piste: true }, persona, at).reason, 'piste')
  const learn = { target: 'b', rows: [{ tactic: 'shove', n: 2, expected: -1 }] }
  assert.equal(intentFrom({ ...decision, learn }, persona, { ...at, roll: 0.5 }).reason, 'payoff')
  const beliefs = [{ kind: 'ice', lane: at.lane, st: at.station, conf: 1 }]
  assert.equal(intentFrom({ ...decision, beliefs }, persona, at), null)
  assert.equal(intentFrom(decision, persona, { ...at, contact: false }), null)
})

test('a rider waits for clear snow and a single opponent before acting on a feeling', () => {
  const rival = { ...near('b', -6), grudge: 0.8 }
  const ally = { ...near('b', 10), respect: 0.8 }
  for (const target of [rival, ally]) {
    const row = { steps: [], beliefs: [], near: [target] }
    const choose = (traffic, state = at, trees) =>
      intentFrom({ ...row, near: [target, ...traffic] }, wren, state, trees)
    assert.equal(choose([near('c', 50)]).target, 'b')
    assert.equal(choose([near('c', 5)]), null)
    assert.equal(choose([], { ...at, balance: 0.55 }), null)
    assert.equal(choose([], at, new Set(['6:4'])), null)
    assert.equal(choose([], at, new Set(['6:5'])), null)
    const beliefs = [{ kind: 'well', lane: at.lane - 1, st: at.station + 1, conf: 1 }]
    assert.equal(intentFrom({ ...row, beliefs }, wren, at), null)
    assert.equal(intentFrom({ ...row, near: [{ ...target, closing: 3 }] }, wren, at), null)
  }
  const mate = { ...rival, mate: true }
  const crowd = (gap) => ({ steps: [], beliefs: [], near: [near('c', gap), mate] })
  const veto = intentFrom(crowd(8), wren, at)
  assert.deepEqual([veto.tactic, veto.reason, veto.target], ['settle', 'respect', 'b'])
  assert.equal(intentFrom(crowd(4), wren, at), null)
})

test('a feud or a tow cannot replace a racing move during the decision lag', () => {
  const heat = { riders: [{ id: 'me' }, { id: 'b' }, { id: 'c' }] }
  const behind = { i: 1, gap: 6, across: 0.5 }
  const ahead = { i: 1, gap: 10, across: 0.5 }
  const block = { reason: 'grudge', tactic: 'block', target: 'b' }
  const draft = { reason: 'respect', tactic: 'draft', target: 'b' }
  const go = (it, choice, view) => execute(it, { balance: 1, ...view }, heat, choice)
  assert.ok(go(block, 'settle', { behind }))
  assert.ok(go(draft, 'settle', { ahead }))
  assert.equal(go(block, 'send', { behind }), null)
  assert.equal(go(block, 'settle', { behind, air: true }), null)
  assert.equal(go(block, 'settle', { behind: { ...behind, gap: 1 } }), null)
  assert.equal(go(block, 'settle', { behind: { ...behind, across: 3 } }), null)
  const shove = { ...block, tactic: 'shove' }
  const beside = [
    { i: 1, side: 1 },
    { i: 2, side: 1 },
  ]
  assert.equal(go(shove, 'settle', { canShove: true, beside }), null)
  assert.equal(go(draft, 'slingshot', { ahead }), null)
  assert.equal(go(draft, 'settle', { ahead: { ...ahead, across: 3 } }), null)
  assert.equal(go(draft, 'settle', { ahead: { ...ahead, gap: 6 } }), null)
})
