import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, buildDb, isWasmTrap, loadEngine, rows } from '../scripts/relate/engine.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat, human } from '../src/heat.js'
import { courseLattice } from '../src/relate/lattice.js'
import { closeShadow, favouredSide, playerShadow } from '../src/relate/shadow.js'
import { copyTendency, recordTendency, tendencies } from '../src/relate/statements/shadow.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const relate = await loadEngine()
const engine = createEngine({ ...relate, isWasmTrap, timeoutMs: 0 })
const read = ({ handle }) => engine.call(handle, tendencies, { minimum: 0 })

test('three Logan Pass observations reach only skilled riders at the next heat on Rising Wolf', async () => {
  const session = {}
  const logan = makeCourse(grid, 'logan-pass')
  const wolf = makeCourse(grid, 'rising-wolf')
  const lattice = courseLattice(logan)
  const heat = (course) =>
    new Heat(course, [{ id: 'player', name: 'You', drive: human }], { seed: 7, rules: '2' })
  const expert = { handle: engine.create() }
  const novice = { handle: engine.create() }
  const fork = logan.glades[0]
  try {
    for (let i = 0; i < 3; i++) {
      const h = heat(logan)
      const shadow = await playerShadow(engine, session, h, lattice)
      const r = h.player.race
      r.phase = 'ski'
      r.d = fork.enter
      r.x = i === 2 ? 6 : -6
      shadow.frame()
      r.d = fork.exit
      r.x = 1
      r.speed = 18 + i * 4
      shadow.frame()
      shadow.frame()
      await shadow.settle()
      const facts = await read(shadow)
      assert.equal(facts.find((t) => t.section === 'forkLeft').speed, 18 + i * 2)
      // Even on the third crossing the field sees only the pre-start snapshot.
      await shadow.share(expert, { skill: 1 })
      assert.equal(
        (await read(expert)).some((t) => t.section === 'forkLeft'),
        false,
      )
    }
    const next = await playerShadow(engine, session, heat(wolf), courseLattice(wolf))
    await next.share(novice, { skill: 0.75 })
    await next.share(expert, { skill: 0.751 })
    assert.deepEqual(await read(novice), [])
    const left = wolf.glades.find((g) => g.side === -1)
    const right = wolf.glades.find((g) => g.side === 1)
    assert.equal(favouredSide(novice, left), 0)
    assert.equal(favouredSide(expert, left), -1)
    assert.equal(favouredSide(expert, right), 0)
    const facts = await read(expert)
    assert.deepEqual(
      facts.find((t) => t.section === 'forkLeft'),
      { section: 'forkLeft', n: 3, left: 2, speed: 22 },
    )
    assert.ok(facts.every((t) => t.n >= 3))
    await closeShadow(session)
    next.frame()
    const reset = await playerShadow(engine, session, heat(logan), lattice)
    assert.deepEqual(await read(reset), [])
  } finally {
    await closeShadow(session)
    await engine.free(expert.handle)
    await engine.free(novice.handle)
  }
})

test('a section writes once on exit, including only the kicker on the ridden line', async () => {
  const lattice = {
    glades: [{ side: 1, enter: 10, exit: 50 }],
    features: [
      { kind: 'jump', d: 20, line: -1 },
      { kind: 'jump', d: 20, line: 0 },
    ],
    meta: { ranges: [100] },
  }
  const race = { d: 0, phase: 'ski', lateral: 6, speed: 21, contact: { moguls: 0.6 }, grade: 0.5 }
  const session = {}
  const shadow = await playerShadow(engine, session, { riders: [{ id: 'you', race }] }, lattice)
  try {
    race.d = 10
    shadow.frame()
    race.d = 20
    race.line = { i: 0 }
    shadow.frame()
    race.contact.moguls = 0.4
    race.grade = 0.35
    race.d = 24
    shadow.frame()
    race.d = 30
    race.contact.moguls = race.grade = 0.1
    race.speed = 26
    shadow.frame()
    race.lateral = -1
    race.speed = 29
    race.d = 50
    shadow.frame()
    race.d = 75
    shadow.frame()
    race.d = 99
    shadow.frame()
    await shadow.settle()
    assert.deepEqual(await read(shadow), [
      { section: 'forkRight', n: 1, left: 0, speed: 29 },
      { section: 'kicker', n: 1, left: 0, speed: 21 },
      { section: 'moguls', n: 1, left: 0, speed: 26 },
      { section: 'rangeApproach', n: 1, left: 1, speed: 29 },
      { section: 'steep', n: 1, left: 0, speed: 26 },
    ])
  } finally {
    await closeShadow(session)
  }
})

test('a tied split has no preferred side, and an AI-only heat has no shadow', async () => {
  const habit = { n: 4, left: 2 }
  const mind = { tendencies: new Map([['forkRight', habit]]) }
  assert.equal(favouredSide(mind, { side: 1 }), 0)
  habit.left = 1
  assert.equal(favouredSide(mind, { side: 1 }), 1)
  assert.equal(await playerShadow(engine, {}, { riders: [{ id: 'rider-01' }] }), null)
  assert.equal(await playerShadow(engine, null, { player: {} }), null)
})

test('shadow costs stay bounded with 500 observations in the six section types', () => {
  const db = buildDb(relate, [])
  const sections = ['forkLeft', 'forkRight', 'kicker', 'moguls', 'steep', 'rangeApproach']
  const sample = { section: 'forkLeft', left: 1, speed: 25 }
  try {
    for (let i = 0; i < 500; i++)
      rows(db, recordTendency, { section: sections[i % 6], left: i % 2, speed: 10 + (i % 30) })
    const facts = rows(db, tendencies, { minimum: 3 })
    assert.equal(facts.length, 6)
    assert.equal(
      facts.reduce((sum, t) => sum + t.n, 0),
      500,
    )
    for (const [statement, params] of [
      [recordTendency, sample],
      [tendencies, { minimum: 3 }],
      [copyTendency, facts[0]],
    ])
      assertBudget(statement.name, () => rows(db, statement, params), statement.budgetMs)
  } finally {
    db.free()
  }
})
