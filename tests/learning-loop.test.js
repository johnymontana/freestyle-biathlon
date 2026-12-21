import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { cast } from '../src/rivals/personas.js'
import { execute } from '../src/rivals/intent.js'
import { minded } from '../src/rivals/minded.js'
import { careerSlot } from '../src/relate/career-slot.js'
import { courseLattice, CENTRE_LANE } from '../src/relate/lattice.js'
import { sample } from '../src/relate/episodes.js'
import { writeSteps } from '../src/relate/seed.js'
import { intentFrom } from '../src/relate/think.js'
import { LAG, forgetLearning, openMinds, tapedMinds } from '../src/relate/minds.js'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { grid } from './grid.js'

const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
const engine = await mindEngine()
const persona = cast[0]
const options = { lines, lattice, map: false, budgetMs: Infinity }

function approaching() {
  const drive = minded(persona, lines)
  const heat = new Heat(course, [{ ...persona, persona, drive, lane: 0 }], { seed: 4, rules: '2' })
  const [rider] = heat.riders
  const jump = rider.race.items.find((i) => i.kind === 'jump' && !i.line)
  Object.assign(rider.race, { phase: 'ski', d: jump.d - 32, x: 0, speed: 20 })
  const snapshot = sample(rider, heat, 1)
  assert.equal(snapshot.feature, 'jump')
  const rows = Array.from({ length: 5 }, (_, i) => ({
    seq: i + 1,
    heat: 3,
    kind: 'overtake',
    station: snapshot.station,
    action: 'brake',
    tactic: 'settle',
    outcome: 1,
    v: snapshot.v,
  }))
  return { heat, rider, rows }
}

async function turn(field, heat, rider) {
  field.frame()
  await field.settle()
  heat.clock += 0.21
  heat.ticks += LAG
  field.due(rider, heat)
}

test('five matching episodes change a fixed-lag decision, which replays without the session', async (t) => {
  const { heat, rider, rows } = approaching()
  const learning = { episodes: new Map([[rider.id, rows]]) }
  const field = await openMinds(engine, heat, { ...options, learning })
  t.after(() => field.close())
  await turn(field, heat, rider)
  assert.equal(heat.intents.length, 0)
  await turn(field, heat, rider)
  assert.equal(field.stats.calls['mind.recall'].length, 1)
  const [it] = heat.intents
  assert.equal(it.reason, 'recall')
  assert.equal(it.action, 'brake')
  assert.equal(it.tick, LAG * 2)
  const expected = field.inputs(rider, { balance: 1 }, heat, 'settle')
  assert.equal(expected.inputs.brake, true)
  const replay = approaching()
  replay.heat.clock = heat.clock
  replay.heat.ticks = heat.ticks
  const tape = tapedMinds(replay.heat, heat.intents)
  tape.due(replay.rider, replay.heat)
  assert.deepEqual(tape.inputs(replay.rider, { balance: 1 }, replay.heat, 'settle'), expected)
  await turn(field, heat, rider)
  assert.equal(field.stats.calls['mind.recall'].length, 1)
  assert.equal(field.stats.errors, 0)
})

test('a thin memory and disabled learning leave a clear decision to the rule', async (t) => {
  for (const enabled of [false, true]) {
    const { heat, rider, rows } = approaching()
    const learning = enabled && { episodes: new Map([[rider.id, rows.slice(1)]]) }
    const field = await openMinds(engine, heat, { ...options, learning })
    t.after(() => field.close())
    await turn(field, heat, rider)
    await turn(field, heat, rider)
    assert.equal(field.stats.turns, 2)
    assert.equal(field.stats.errors, 0)
    assert.deepEqual(heat.intents, [])
    assert.equal(field.stats.calls['mind.recall'], undefined)
    assert.equal(!!field.minds()[0].mind.episodes, enabled)
  }
})

test('settlement flushes a late fall just once and forget prevents a subsequent save', async (t) => {
  const { heat, rider } = approaching()
  const learning = {}
  const field = await openMinds(engine, heat, { ...options, learning })
  t.after(() => field.close())
  await turn(field, heat, rider)
  heat.log(rider, 'fall', 'fall', { cause: 'balance' })
  rider.race.phase = 'done'
  await Promise.all([field.rememberLearning(), field.rememberLearning()])
  const rows = learning.episodes.get(rider.id)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].kind, 'fall')
  const next = approaching()
  const again = await openMinds(engine, next.heat, { ...options, learning })
  t.after(() => again.close())
  assert.deepEqual(again.minds()[0].mind.episodes, rows)
  await forgetLearning(learning, rider.id)
  next.rider.race.phase = 'done'
  await again.rememberLearning()
  assert.equal(learning.episodes.size, 0)
  assert.ok(learning.forgotten.has(rider.id))
})

test('a slow career read cannot delay the first turn or replace a live mind', async (t) => {
  const { heat, rider } = approaching()
  const learning = { career: { loadRivals: () => new Promise(() => {}) }, timeoutMs: 1 }
  const field = await openMinds(engine, heat, { ...options, learning })
  t.after(() => field.close())
  await turn(field, heat, rider)
  assert.equal(field.stats.turns, 1)
  assert.equal(field.stats.errors, 0)
  assert.deepEqual(field.minds()[0].mind.episodes, [])
  rider.race.phase = 'done'
  // A timeout cannot overwrite an existing record with an empty one.
  assert.equal((await field.rememberLearning()).size, 0)
})

test('a cold store can still save the first heat without overwriting an unread rival', async (t) => {
  const previous = approaching()
  const id = previous.rider.id
  const seeded = await openMinds(engine, previous.heat, {
    ...options,
    learning: { career: { loadRivals: () => new Map() }, episodes: new Map([[id, previous.rows]]) },
  })
  t.after(() => seeded.close())
  previous.rider.race.phase = 'done'
  const history = await seeded.rememberLearning()
  const rows = history.get(id).episodes
  assert.equal(rows.length, 5)
  await seeded.close()
  for (const prior of [true, false]) {
    const { heat, rider } = approaching()
    let reads = 0
    const learning = {
      career: {
        loadRivals() {
          if (++reads === 1) return new Promise(() => {})
          return prior ? history : new Map()
        },
      },
      timeoutMs: 1,
    }
    const field = await openMinds(engine, heat, { ...options, learning })
    t.after(() => field.close())
    await turn(field, heat, rider)
    heat.log(rider, 'fall', 'fall', { cause: 'balance' })
    rider.race.phase = 'done'
    const saved = await field.rememberLearning()
    assert.equal(reads, 2)
    assert.equal(saved.has(rider.id), !prior)
    assert.equal(field.minds()[0].mind.episodes[0].kind, 'fall')
    if (!prior) {
      assert.equal(saved.get(rider.id).heat, 1)
      assert.equal(learning.episodes.get(rider.id)[0].kind, 'fall')
      continue
    }
    // The fall came from a fresh mind. It must not hide the five older
    // episodes on the next successful load or replace them on settlement.
    const next = approaching()
    const again = await openMinds(engine, next.heat, { ...options, learning })
    t.after(() => again.close())
    assert.deepEqual(again.minds()[0].mind.episodes, rows)
    next.rider.race.phase = 'done'
    assert.deepEqual((await again.rememberLearning()).get(rider.id).episodes, rows)
  }
})

test('an immediate restart waits for the last snapshot and story, including a cold retry', async (t) => {
  const { heat, rider, rows } = approaching()
  let history = new Map()
  let reads = 0
  const career = careerSlot(
    async () => ({
      openCareer: async () => ({ status: 'memory' }),
      careerLine: () => '',
      loadRivals: () => (++reads === 1 ? new Promise(() => {}) : history),
    }),
    { profile: { data: { onboarding: {} }, save() {} } },
  )
  const learning = { career, timeoutMs: 1, episodes: new Map([[rider.id, rows]]) }
  const field = await openMinds(engine, heat, { ...options, learning })
  t.after(() => field.close())
  await turn(field, heat, rider)
  heat.log(rider, 'fall', 'fall', { cause: 'balance' })
  rider.race.phase = 'done'
  const story = Promise.withResolvers()
  const saved = field.rememberLearning()
  career.settle(story.promise, saved, (memories) => {
    history = memories
  })
  // Start before the snapshot finishes, then hold the commit behind the story.
  learning.timeoutMs = 5000
  const next = approaching()
  const opening = openMinds(engine, next.heat, { ...options, learning })
  assert.equal((await saved).size, 1)
  assert.equal(reads, 2)
  assert.equal(history.size, 0)
  story.resolve()
  const again = await opening
  t.after(() => again.close())
  assert.equal(reads, 3)
  assert.equal(again.minds()[0].mind.episodes.length, 6)
  assert.equal(again.minds()[0].mind.episodes.at(-1).kind, 'fall')
  next.rider.race.phase = 'done'
  assert.equal((await again.rememberLearning()).get(rider.id).heat, 2)
})

test('an event after the last turn uses a results write and cannot advance a failed save', async (t) => {
  for (const fail of [false, true]) {
    const { heat, rider } = approaching()
    let commits = 0
    const remote = {
      ...engine,
      call(db, statement, params) {
        assert.notEqual(statement.name, 'mind.episode', 'late episode used the race deadline')
        return engine.call(db, statement, params)
      },
      writeSteps(db, steps) {
        if (steps.some(([s]) => s.name === 'mind.episode')) {
          commits++
          if (fail) return null
        }
        return writeSteps(engine, db, steps)
      },
    }
    const learning = { career: { loadRivals: () => new Map() } }
    const field = await openMinds(remote, heat, { ...options, learning })
    t.after(() => field.close())
    await turn(field, heat, rider)
    heat.log(rider, 'fall', 'fall', { cause: 'balance' })
    rider.race.phase = 'done'
    const records = await field.rememberLearning()
    assert.equal(commits, 1)
    assert.equal(records.has(rider.id), !fail)
    assert.equal(learning.episodes.has(rider.id), !fail)
    assert.equal(field.minds()[0].mind.episodes.length, fail ? 0 : 1)
  }
})

test('a settled field drains the last paced write and hands its record to the career transaction', async (t) => {
  const { heat, rider } = approaching()
  const learning = {
    career: {
      loadRivals: async (ids) => {
        assert.deepEqual(ids, [rider.id])
        return new Map()
      },
    },
  }
  const field = await openMinds(engine, heat, { ...options, learning, callMs: 0 })
  t.after(() => field.close())
  heat.log(rider, 'fall', 'fall', { cause: 'balance' })
  field.frame()
  assert.equal(field.busy, true)
  rider.race.phase = 'done'
  const verdict = Promise.withResolvers()
  const saving = field.rememberLearning(verdict.promise)
  try {
    await field.settle()
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(learning.episodes.has(rider.id), false)
  } finally {
    verdict.resolve()
  }
  const records = await saving
  const saved = records.get(rider.id)
  assert.equal(saved.rider, rider.id)
  assert.equal(saved.episodes[0].kind, 'fall')
  assert.equal(field.busy, false)
  assert.equal(field.stats.errors, 0)
  await forgetLearning(learning)
  assert.equal(learning.episodes.size, 0)
})

test('a favoured side changes the approach, clear of trees, with payoff and recovery taking priority', () => {
  const at = { clock: 3, lane: CENTRE_LANE, lateral: 0, station: 8, balance: 1, roll: 0.5 }
  const decision = { near: [], beliefs: [], steps: [], defend: -1 }
  const own = intentFrom(decision, persona, at)
  assert.equal(own.reason, 'shadow')
  assert.equal(own.lane, -2.5)
  assert.equal(intentFrom(decision, persona, at, new Set(['9:3'])), null)
  decision.recall = { feature: 'jump', n: 5, expected: 1, action: 'brake' }
  decision.learn = { target: 'other', rows: [{ tactic: 'shove', n: 4, expected: -1 }] }
  assert.equal(intentFrom(decision, persona, at).reason, 'payoff')
  assert.equal(intentFrom(decision, persona, { ...at, down: true, fallenFor: 12 }).reason, 'recover')
})

test('recalled moves respect the current feature, recovery and adjacent lanes', () => {
  const at = { clock: 3, lane: CENTRE_LANE, lateral: 0, station: 8, balance: 1 }
  const move = (action, feature = 'jump') =>
    intentFrom(
      {
        near: [],
        steps: [],
        beliefs: [],
        recall: { action, feature, jumpX: 5, n: 8, expected: 0.5 },
      },
      persona,
      at,
    )
  assert.equal(move('carveL').lane, -2.5)
  assert.equal(move('carveR').lane, 2.5)
  assert.equal(move('jump').lane, 2.5)
  assert.equal(move('jump', 'moguls'), null)
  assert.equal(move('fork'), null)
  assert.deepEqual(execute(move('fork', 'fork'), { balance: 1 }), { send: true })
  assert.deepEqual(execute(move('tuck'), { balance: 1 }), { tuck: true, brake: false })
  assert.equal(execute(move('tuck'), { balance: 0.2 }), null)
})

test('the public finish drains a paced turn even without a career or a paddock', async (t) => {
  const { heat, rider } = approaching()
  const field = await openMinds(engine, heat, { ...options, callMs: 0 })
  t.after(() => field.close())
  field.frame()
  assert.equal(field.busy, true)
  rider.race.phase = 'done'
  await Promise.all([field.finishPaddock(), field.close()])
  assert.equal(field.busy, false)
  assert.equal(field.stats.calls['mind.perceive'].length, 1)
  assert.equal(field.stats.errors, 0)
})
