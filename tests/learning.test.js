import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, rows } from '../scripts/relate/engine.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import {
  episodeSteps,
  initEpisodes,
  observations,
  recall,
  sample,
  writeEpisodes,
} from '../src/relate/episodes.js'
import { openSeeded } from '../src/relate/seed.js'
import * as catalog from '../src/relate/statements/episodes.js'
import { read } from './count.js'

const engine = await mindEngine()
const v = [0.5, 0.25, 0.75, 0.75, 0.25, 0.5, 0.5, 1]
const distant = Array(8).fill(0)
const example = (seq, action = 'brake', outcome = 1, situation = v) => ({
  seq,
  heat: 7,
  kind: outcome < 0 ? 'fall' : 'overtake',
  station: 8,
  action,
  tactic: 'settle',
  outcome,
  v: situation,
})

async function open(t, episodes = []) {
  const handle = await openSeeded(engine, episodeSteps(episodes))
  t.after(() => engine.free(handle))
  const mind = { handle }
  initEpisodes(mind, episodes)
  return mind
}

test('a snapshot describes the approach even after a jump, a change of tactic and a worker delay', () => {
  const heat = { seed: 3, riders: [{}, {}, {}], events: [] }
  const fork = { i: 1, enter: 500 }
  const race = {
    speed: 25,
    grade: 0.25,
    lateral: 0,
    boost: 100,
    d: 60,
    line: null,
    next: 0,
    course: { glades: [fork], snow: { sample: () => ({ ice: 0.75, moguls: 0.75 }) } },
    items: [{ kind: 'jump', d: 80, line: null, x: 2 }],
  }
  const rider = { input: { keys: new Set(['ArrowDown']), steer: 0 }, race, tactic: 'settle' }
  const at = sample(rider, heat, 2)
  assert.deepEqual(at.v, v)
  assert.equal(at.feature, 'jump')
  assert.equal(at.jumpX, 2)
  race.d = 79
  const lip = sample(rider, heat, 2, at)
  assert.notDeepEqual(lip.v, at.v)
  race.d = 110
  race.air = {}
  race.speed = 90
  rider.tactic = 'draft'
  const airborne = sample(rider, heat, 3, lip)
  assert.deepEqual(airborne.v, v)
  assert.equal(airborne.action, 'jump')
  assert.equal(airborne.tactic, 'settle')
  assert.equal(airborne.feature, null)
  race.air = null
  assert.equal(sample(rider, heat, 3).feature, 'moguls')
  race.d = 470
  const approach = sample(rider, heat, 3)
  assert.equal(approach.feature, 'fork')
  assert.equal(approach.v[0], 1)
  race.d += 5
  assert.equal(sample(rider, heat, 3).key, approach.key)
})

test('episodes cover both sides of a pass and reward a combination but not an empty ramp', () => {
  const heat = {
    seed: 9,
    events: [
      { kind: 'fall', rider: 'me' },
      { kind: 'fall', rider: 'other' },
      { kind: 'overtake', rider: 'me', passed: 'other' },
      { kind: 'overtake', rider: 'other', passed: 'me' },
      { kind: 'jump', rider: 'me' },
      { kind: 'trick', rider: 'me' },
      { kind: 'land', rider: 'me' },
      { kind: 'jump', rider: 'me' },
      { kind: 'land', rider: 'me' },
      { kind: 'rush', rider: 'me' },
      { kind: 'gate-miss', rider: 'me' },
      { kind: 'miss', rider: 'me' },
    ].map((e) => ({ d: 80, ...e })),
  }
  const snapshot = { v, action: 'carveL', tactic: 'block' }
  const changes = observations('me', heat, 0, snapshot)
  assert.deepEqual(
    changes.map((e) => [e.kind, e.outcome, e.action]),
    [
      ['fall', -1, 'carveL'],
      ['overtake', 1, 'carveL'],
      ['passed', -0.5, 'carveL'],
      ['land', 1, 'jump'],
      ['rush', 1, 'jump'],
      ['gate-miss', -0.5, 'carveL'],
    ],
  )
  assert.ok(changes.every((e) => e.tactic === 'block' && e.heat === 9 && e.station === 8))
  assert.deepEqual(observations('me', heat, 6, snapshot), changes.slice(3))
  assert.deepEqual(observations('me', heat, heat.events.length, snapshot), [])
})

test('five nearby examples must agree on the action, and losses cannot recommend it', async (t) => {
  const mind = await open(t)
  assert.equal(await recall(engine, mind, v), null)
  await writeEpisodes(engine, mind, [
    ...Array.from({ length: 4 }, () => example(0)),
    example(0, 'tuck'),
    ...Array.from({ length: 5 }, () => example(0, 'tuck', -1)),
    ...Array.from({ length: 8 }, () => example(0, 'brake', 1, distant)),
  ])
  assert.equal(await recall(engine, mind, v), null)
  await writeEpisodes(engine, mind, [example(0, 'brake')])
  assert.deepEqual(await recall(engine, mind, v), { action: 'brake', expected: 1, n: 5 })
  assert.equal((await recall(engine, mind, distant)).n, 8)
  const saved = await engine.call(mind.handle, catalog.readEpisodes)
  assert.deepEqual(saved[0], example(19))
  const restored = await open(t, saved)
  assert.deepEqual(await recall(engine, restored, v), { action: 'brake', expected: 1, n: 5 })
  assert.equal(restored.episodeSeq, 19)
})

test('braking beats a more frequent tuck with a lower expected outcome', async (t) => {
  const episodes = Array.from({ length: 15 }, (_, i) =>
    example(i + 1, i < 5 ? 'brake' : 'tuck', i < 12 ? 1 : -1),
  )
  const mind = await open(t, episodes)
  assert.deepEqual(await recall(engine, mind, v), { action: 'brake', expected: 1, n: 5 })
  const refused = { call: async () => null }
  assert.equal(await writeEpisodes(refused, mind, [example(16)]), null)
  assert.equal(mind.episodeSeq, 15)
  assert.equal(mind.episodes.length, 15)
})

test('the nearest fifteen vote, and observation 2,001 evicts the oldest, even across repeated seeds', async (t) => {
  const episodes = Array.from({ length: 2000 }, (_, i) =>
    example(i + 1, 'brake', 1, [i / 2000, ...v.slice(1)]),
  )
  const mind = await open(t, episodes)
  await writeEpisodes(engine, mind, [example(0, 'tuck', -1, distant)])
  const db = mind.handle
  assert.equal(mind.episodes.length, 2000)
  assert.equal(mind.episodes[0].seq, 2)
  assert.deepEqual(
    read(db, 'MATCH (e:Episode) RETURN count(e) AS n, min(e.seq) AS first, max(e.seq) AS last'),
    [{ n: 2000, first: 2, last: 2001 }],
  )
  assert.deepEqual(await recall(engine, mind, v), { action: 'brake', expected: 1, n: 15 })
  const saved = await engine.call(db, catalog.readEpisodes)
  assert.equal(saved.length, 128)
  assert.deepEqual(saved[0], example(2001, 'tuck', -1, distant))
  assert.equal(saved.at(-1).seq, 1874)

  await t.test('episode budgets on a full mind', (t) => {
    let seq = 2001
    for (const [statement, params] of [
      [catalog.recall, () => ({ v })],
      [catalog.readEpisodes, () => undefined],
      [catalog.episode, () => ({ ...example(++seq), drop: seq - 2000 })],
    ]) {
      const ms = assertBudget(statement.name, () => rows(db, statement, params()), statement.budgetMs, {
        warmup: 3,
        samples: 30,
      })
      t.diagnostic(statement.name + ' median ' + ms.toFixed(3) + ' ms')
    }
  })
})
