import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { assertBudget, isWasmTrap, loadEngine, rows } from '../scripts/relate/engine.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { shoveKeys } from '../src/race.js'
import { randomFrom } from '../src/botany.js'
import { execute } from '../src/rivals/intent.js'
import { contest, learnedIntent, record, track } from '../src/rivals/learn.js'
import { perceive } from '../src/rivals/perceive.js'
import { pick, rangeTactics, tactics, viewOf } from '../src/rivals/tactics.js'
import { courseLattice } from '../src/relate/lattice.js'
import { createMind, freeMind } from '../src/relate/mind.js'
import { rank, learn } from '../src/relate/learn.js'
import { decay, report, ranking } from '../src/relate/statements/learn.js'
import { read } from './count.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const relate = await loadEngine()
const engine = createEngine({ ...relate, isWasmTrap, timeoutMs: 0 })
const course = makeCourse(grid, 'logan-pass')
const persona = { id: 'a', name: 'A', skill: 0.75, risk: 0.5, aggression: 0.8, accuracy: 0.7, flair: 0.5 }
const options = {
  seed: 23,
  map: true,
  lattice: courseLattice(course),
  lines: JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url))),
  rivals: [
    { id: 'b', name: 'B' },
    { id: 'c', name: 'C' },
  ],
}

// Isolate one contest per heat. B holds its line even when hit. Actual v2
// tactics, Race inputs and Heat events decide whether a shove landed.
function duel(seed) {
  const entries = ['a', 'b'].map((id) => ({ id, name: id, persona, drive() {} }))
  const heat = new Heat(course, entries, { seed, rules: '2' })
  const [a, b] = heat.riders
  const open = course.ranges[0] - 120
  for (const rider of heat.riders) {
    Object.assign(rider.race, { phase: 'ski', d: open, x: rider === a ? 0 : 1, speed: 14, elapsed: 20 })
    for (const item of rider.race.items) if (item.d < open + 1) item.done = true
  }
  b.race.shoved = () => false
  return { heat, a, b }
}

async function career(seed) {
  const random = randomFrom(seed)
  const mind = await createMind(engine, persona, { ...options, seed })
  const shoves = []
  try {
    for (let i = 0; i < 50; i++) {
      const { heat, a } = duel(seed + i)
      const chance = contest(a, heat, perceive(a, heat))
      const learned = await rank(engine, mind, chance)
      const it = learnedIntent(learned, persona, random(), heat.clock)
      const view = viewOf(a, heat)
      const rule = pick(view, persona)
      assert.equal(rule, 'shove')
      const inputs = execute(it, view, heat, rule) ?? tactics[rule](view)
      const state = {}
      record(state, a, heat, it)
      state.trial.applied = !!it && !inputs.shove
      if (inputs.shove) a.input.keys.add(shoveKeys.right)
      heat.update(1 / 60, new Set(), 0)
      await learn(engine, mind, record(state, a, heat, null))
      await engine.call(mind.handle, decay)
      shoves.push(heat.events.filter((e) => e.kind === 'shove').length)
    }
    return shoves
  } finally {
    await freeMind(engine, mind)
  }
}

test('each 50-heat career halves shoves against an unmoved rival and the original seed repeats', async (t) => {
  const mib = () => relate.memory.buffer.byteLength / 2 ** 20
  let early = 0
  let late = 0
  for (const seed of [23, 1, 11, 21, 31, 41, 51]) {
    const before = mib()
    const shoves = await career(seed)
    const growth = mib() - before
    const first = shoves.slice(0, 10).reduce((a, b) => a + b)
    const last = shoves.slice(-10).reduce((a, b) => a + b)
    t.diagnostic(`Seed ${seed}, first ten ${first}, last ten ${last}, gross WASM growth ${growth} MiB`)
    assert.ok(first >= 2 && 2 * last <= first, `seed ${seed} ${shoves.join('')}`)
    assert.ok(growth < 5)
    early += first
    late += last
    if (seed === 23) assert.deepEqual(await career(seed), shoves)
  }
  assert.ok(2 * late < early)
})

test('a passing contest learns from the rule, ranks three racing moves and rechecks the winner', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const { heat, a, b } = duel(7)
  b.race.d += 4
  Object.assign(a.race, { tow: 0.8, boost: 40 })
  const view = viewOf(a, heat)
  const rule = pick(view, persona)
  const chance = contest(a, heat, perceive(a, heat))
  assert.equal(rule, 'slingshot')
  assert.equal(chance.rule, rule)
  assert.deepEqual(chance.choices, ['draft', 'slingshot', 'undercut'])

  // Two ordinary passes spent boost without gaining a place.
  const state = {}
  record(state, a, heat, null)
  for (let i = 0; i < 2; i++) {
    track(state, a, heat, view, rule)
    a.race.boost -= 5
    const outcome = record(state, a, heat, null)
    assert.deepEqual([outcome.tactic, outcome.target, outcome.gain], [rule, b.id, -0.05])
    await learn(engine, mind, outcome)
  }
  const first = await rank(engine, mind, chance)
  assert.equal(first.rows[0].n, 2)
  const weighted = (n) => ({ ...first, rows: [{ ...first.rows[0], n }] })
  assert.equal(learnedIntent(weighted(0.9), persona, 0.5, 0), null)
  assert.ok(learnedIntent(weighted(1), persona, 0.5, 0))
  const explore = () => {
    const random = randomFrom(7)
    return Array.from({ length: 12 }, () => learnedIntent(first, persona, random(), 0).tactic)
  }
  assert.deepEqual(new Set(explore()), new Set(['draft', 'undercut']))
  assert.deepEqual(explore(), explore())
  const modest = { ...first, rows: [{ ...first.rows[0], expected: 0.04 }] }
  assert.equal(learnedIntent(modest, { ...persona, risk: 0 }, 0.5, 0), null)
  assert.ok(learnedIntent(modest, persona, 0.5, 0))

  // Even if the three highest raw gains are infeasible here, both pass
  // alternatives remain available. A nearby undercut scar reverses them.
  const add = (tactic, gain, scars = []) =>
    learn(engine, mind, { ...chance, tactic, gain, scars, key: [chance.context, tactic, b.id].join('|') })
  for (const tactic of ['block', 'shove', 'settle']) await add(tactic, 2)
  await add('draft', 0.25)
  await add('undercut', 0.5)
  const move = async () => learnedIntent(await rank(engine, mind, chance), persona, 0.5, 0)
  const pass = await move()
  assert.deepEqual([pass.tactic, pass.target], ['undercut', b.id])
  assert.deepEqual(execute(pass, view, heat, rule), tactics.undercut(view))
  assert.equal(execute(pass, { ...view, inside: 0 }, heat, rule), null)
  assert.equal(execute(pass, { ...view, ahead: null, behind: view.ahead }, heat, rule), null)
  assert.equal(execute(pass, view, heat, 'shove'), null)
  await add('undercut', 0.5, [{ d: chance.d, x: chance.x }])
  const draft = await move()
  assert.equal(draft.tactic, 'draft')
  assert.deepEqual(execute(draft, view, heat, rule), tactics.draft(view))
  record(state, a, heat, draft)
  state.trial.applied = true
  await learn(engine, mind, record(state, a, heat, null))
  assert.equal((await rank(engine, mind, chance)).rows.find((r) => r.tactic === 'draft').n, 2)
})

test('a lane-only request leaves a rule pass and its boost cost with the raced opponent', () => {
  for (const reason of ['map', 'hazard']) {
    const { heat, a, b } = duel(7)
    b.race.d += 4
    Object.assign(a.race, { tow: 0.8, boost: 40 })
    const view = viewOf(a, heat)
    const rule = pick(view, persona)
    const state = {}
    const lane = { reason, tactic: 'settle', target: null, lane: 2.5 }
    assert.equal(execute(lane, view, heat, rule), null)
    record(state, a, heat, lane)
    heat.clock += 0.1
    a.race.boost -= 3
    track(state, a, heat, view, rule)
    a.race.boost -= 5
    const result = record(state, a, heat, null)
    assert.deepEqual([result.tactic, result.target, result.spent], ['slingshot', b.id, 5])
  }
})

test('what every tactic a rider can take earned is written, the range’s included', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const taken = [...Object.keys(tactics), ...Object.keys(rangeTactics)]
  for (const tactic of taken)
    await learn(engine, mind, {
      ...{ key: 'c|' + tactic, context: 'c', target: 'b', tactic, gain: 0.5 },
      scars: [{ d: 100, x: 1 }],
    })
  const text =
    'MATCH (p:Payoff)-[:OF]->(t:Tactic), (s:Scar) WHERE s.tactic = t.name RETURN t.name AS name, p.mean AS mean'
  const wrote = read(mind.handle, text)
  assert.deepEqual(wrote.map((r) => r.name).sort(), taken.sort())
  assert.ok(wrote.every((r) => r.mean === 0.5))
})

test('payoffs are specific to the context and opponent, discounted after a heat and penalised near a scar', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const { heat, a } = duel(111)
  const chance = contest(a, heat, perceive(a, heat))
  assert.match(chance.context, /\/groomed$/)
  const outcome = {
    target: chance.target,
    context: chance.context,
    tactic: 'shove',
    key: 'one',
    gain: 0,
    scars: [{ d: chance.d, x: chance.x }],
  }
  await learn(engine, mind, outcome)
  await learn(engine, mind, { ...outcome, gain: 0.2, scars: [] })
  const close = await rank(engine, mind, chance)
  assert.deepEqual(close.rows, [{ tactic: 'shove', n: 2, expected: 0.1, scars: 1, past: false }])
  assert.equal(learnedIntent(close, persona, 0.5, 0), null)
  assert.equal(learnedIntent({ ...close, rows: [{ ...close.rows[0], n: 3 }] }, persona, 0.5, 0).target, 'b')
  assert.equal(await rank(engine, mind, { ...chance, context: 'far' }), null)
  assert.equal(await rank(engine, mind, { ...chance, target: 'c' }), null)
  await engine.call(mind.handle, decay)
  const far = await rank(engine, mind, { ...chance, d: chance.d + 30 })
  assert.deepEqual(far.rows, [{ tactic: 'shove', n: 1.8, expected: 0.1, scars: 0, past: true }])
  assert.equal(learnedIntent(far, persona, 0.5, 0), null)
})

test('record reports the outcome once and leaves a spatial scar for falling or taking a shove', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const { heat, a, b } = duel(3)
  const state = {}
  const chance = contest(a, heat, perceive(a, heat))
  record(state, a, heat, { tactic: 'settle', target: b.id })
  state.trial.applied = true
  heat.log(b, 'shove', '', { victim: a.id })
  heat.log(a, 'fall', '')
  a.race.boost -= 5
  heat.clock += 0.2
  const outcome = record(state, a, heat, null)
  const { places, seconds, spent, fell, scars } = outcome
  assert.deepEqual({ places, seconds, spent, fell }, { places: 0, seconds: -0.2, spent: 5, fell: true })
  assert.equal(scars.length, 2)
  await learn(engine, mind, outcome)
  const learned = await rank(engine, mind, chance)
  assert.deepEqual(learned.rows, [{ tactic: 'settle', n: 1, expected: -2.25, scars: 2, past: false }])
  assert.equal(record(state, a, heat, null), null)
  await freeMind(engine, mind)
  assert.equal(await rank(engine, mind, chance), null)
  assert.equal(await learn(engine, mind, outcome), null)
})

test('a payoff cannot cancel a shove at a different rider or after the contest ends', () => {
  const { heat, a, b } = duel(4)
  const view = viewOf(a, heat)
  const learned = { target: 'b', rows: [{ tactic: 'shove', expected: -1, n: 3, scars: 0 }] }
  const it = learnedIntent(learned, persona, 0.5, 0)
  assert.equal(it.watchCounter, true)
  assert.equal(execute(it, view, heat), null)
  b.race.shoveWait = 0.6
  assert.deepEqual(execute(it, view, heat), {})
  b.race.shoveWait = 0.5
  assert.equal(execute(JSON.parse(JSON.stringify(it)), view, heat), null)
  learned.rows[0].past = true
  const prior = learnedIntent(learned, persona, 0.5, 0)
  assert.deepEqual(execute(prior, view, heat), {})
  b.race.shoveWait = 1
  assert.equal(execute({ ...it, target: 'c' }, view, heat), null)
  assert.equal(execute(it, { ...view, canShove: false }, heat), null)
  assert.equal(execute(it, { ...view, down: true }, heat), null)
  assert.equal(execute(it, { ...view, balance: 0.5 }, heat), null)
  const beside = [...view.beside, { i: 0, knockable: true }]
  assert.equal(execute(it, { ...view, beside }, heat), null)
})

test('a duel ranking and report stay within their budgets after 500 outcomes', async (t) => {
  const mind = await createMind(engine, persona, options)
  t.after(() => freeMind(engine, mind))
  const { heat, a } = duel(9)
  const chance = contest(a, heat, perceive(a, heat))
  const { context, target, d, x } = chance
  const query = { context, target, d, x, run: mind.run }
  const data = { ...query, tactic: 'shove', key: 'duel', gain: -0.3, scars: [] }
  const db = mind.handle
  for (let i = 0; i < 500; i++) {
    rows(db, report, { ...data, scars: i % 20 ? [] : [{ d: chance.d + i, x: 0 }] })
  }
  assert.equal(rows(db, ranking, query)[0].n, 500)
  const read = assertBudget(ranking.name, () => rows(db, ranking, query), ranking.budgetMs)
  const write = assertBudget(report.name, () => rows(db, report, data), report.budgetMs)
  assertBudget(decay.name, () => rows(db, decay), decay.budgetMs)
  t.diagnostic(`Ranking ${read.toFixed(3)} ms, reporting ${write.toFixed(3)} ms median`)
})

test('one unlucky shove does not train a veto and an unused veto earns no payoff', () => {
  const { heat, a } = duel(25)
  const learned = { target: 'b', rows: [{ tactic: 'shove', n: 1, expected: -3, scars: 1 }] }
  assert.equal(learnedIntent(learned, persona, 0, 1), null)
  learned.rows[0].n++
  const state = {}
  const it = learnedIntent(learned, persona, 0, 1)
  assert.equal(it.reason, 'payoff')
  record(state, a, heat, it)
  assert.equal(record(state, a, heat, null), null)
})

test('only an executed social move earns a payoff against its target', () => {
  const { heat, a, b } = duel(25)
  for (const [reason, tactic] of [
    ['grudge', 'block'],
    ['respect', 'draft'],
    ['respect', 'settle'],
  ]) {
    const state = {}
    const move = { reason, tactic, target: b.id }
    record(state, a, heat, move)
    assert.equal(record(state, a, heat, move), null)
    state.trial.applied = true
    const outcome = record(state, a, heat, null)
    assert.deepEqual([outcome.tactic, outcome.target], [tactic, b.id])
  }
})

test('a lane earns one outcome for continuous steering, none for a blocked request', () => {
  const { heat, a } = duel(25)
  const state = {}
  const move = { tactic: 'settle', lane: 2.5, reason: 'map', expiry: heat.clock + 0.3 }
  for (const request of [
    move,
    { tactic: 'conserve', reason: 'piste' },
    { tactic: 'recover', reason: 'recover' },
  ]) {
    record(state, a, heat, request)
    assert.equal(record(state, a, heat, null), null)
  }
  record(state, a, heat, move)
  state.trial.steered = true
  heat.clock += 0.2
  a.race.d += 4
  assert.equal(record(state, a, heat, { ...move, expiry: heat.clock + 0.3 }), null)
  heat.clock += 0.2
  a.race.d += 4
  const result = record(state, a, heat, null)
  assert.equal(result.tactic, 'settle')
  assert.ok(Math.abs(result.seconds - (8 / 14 - 0.4)) < 1e-9)
  assert.equal(record(state, a, heat, null), null)
})

test('a held pass earns the place won after a mind refresh, only once', () => {
  for (const learned of [false, true]) {
    const { heat, a, b } = duel(7)
    b.race.d += 4
    // With a shove on cooldown the rule still draws the slingshot at 1.5 m.
    Object.assign(a.race, { tow: 0.8, boost: 40, shoveWait: 1 })
    const view = viewOf(a, heat)
    const state = { reports: [] }
    const move = learned ? { reason: 'payoff', tactic: 'slingshot', target: b.id } : null
    record(state, a, heat, move)
    heat.clock += 0.1
    track(state, a, heat, view, learned ? 'draft' : 'slingshot', learned)
    a.race.boost -= 1
    heat.clock += 0.04
    assert.equal(record(state, a, heat, null, { keepPass: true }), null)
    a.race.d = b.race.d - 1.5
    const close = viewOf(a, heat)
    assert.equal(pick(close, persona), 'slingshot')
    track(state, a, heat, close, 'slingshot')
    a.race.d = b.race.d + 0.5
    a.race.boost -= 4
    heat.clock += 0.2
    const result = record(state, a, heat, null, { keepPass: true })
    assert.deepEqual([result.tactic, result.target, result.places, result.spent], ['slingshot', b.id, 1, 5])
    assert.deepEqual(state.reports, [])
    assert.equal(record(state, a, heat, null, { keepPass: true }), null)
  }
})

test('a draw replacing a held pass or contact settles it before a later crossing', () => {
  for (const hit of [false, true]) {
    const { heat, a, b } = duel(7)
    b.race.d += 4
    Object.assign(a.race, { tow: 0.8, boost: 40 })
    const view = viewOf(a, heat)
    const state = { reports: [] }
    record(state, a, heat, null)
    track(state, a, heat, view, 'slingshot')
    heat.clock += 0.1
    a.race.boost -= 2
    if (hit) heat.events.push({ kind: 'shove', rider: b.id, victim: a.id, d: a.race.d, ax: 0 })
    const result = record(state, a, heat, null, { keepPass: true })
    track(state, a, heat, view, 'settle')
    const outcome = hit ? result : state.reports.shift()
    assert.deepEqual(
      [outcome.tactic, outcome.places, outcome.spent, outcome.scars.length],
      ['slingshot', 0, 2, +hit],
    )
    a.race.d = b.race.d + 1
    assert.equal(record(state, a, heat, null, { keepPass: true }), null)
    assert.deepEqual(state.reports, [])
  }
})
