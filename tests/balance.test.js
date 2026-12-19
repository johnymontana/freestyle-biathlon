import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, loadEngine, rows, run } from '../scripts/relate/engine.mjs'
import { buildHeatGraph } from '../scripts/relate/heats-graph.mjs'
import { HEATS_FORMAT } from '../scripts/relate/heat-runner.mjs'
import * as heats from '../src/relate/statements/heats.js'

const engine = await loadEngine()
const accuracy = [0.4, 0.5, 0.54, 0.6, 0.7, 0.8, 0.9, 0.95]

// Two heats of eight riders, shaped like a heats file. Rider i has risk i/8, accuracy from the table,
// hits i + 1 and bulls i. Heat 0 places riders by descending i, heat 1 by ascending i.
const rider = (h, i) => ({
  id: 'r' + (i + 1),
  name: 'Rider ' + (i + 1),
  skill: 0.5,
  risk: i / 8,
  aggression: 0.5,
  accuracy: accuracy[i],
  flair: 0.5,
  place: h ? i + 1 : 8 - i,
  time: 60 + i,
  score: 1000 * (i + 1) + 500 * h,
  gates: 10,
  hits: i + 1,
  bulls: i,
  tricks: 0,
  stomps: 0,
  woods: i % 2,
  gems: 0,
  passes: 0,
  treeHits: h ? 2 : i === 7 ? 2 : i % 3,
})
const event = (rider, kind, d, msg = '') => ({ t: d / 10, rider, kind, d, x: 0, score: 0, speed: 20, msg })
const strikes = (rider, ...ds) => ds.map((d) => event(rider, 'tree', d, 'Tree strike'))
const passes = (n) =>
  Array.from({ length: n }, (_, i) => ({ ...event('r' + (i + 1), 'overtake', 300 + i), passed: 'r8' }))
// 100 filler events per rider keep the fixture above 1,500 events.
const filler = (id) => Array.from({ length: 100 }, (_, i) => event(id, i % 2 ? 'boost' : 'score', i * 10))

const heat = (course, km, h, extra) => ({
  course,
  run: h + 1,
  km,
  seed: 1,
  riders: Array.from({ length: 8 }, (_, i) => rider(h, i)),
  events: [
    ...Array.from({ length: 8 }, (_, i) => filler('r' + (i + 1))).flat(),
    ...extra,
    event('r2', 'gate-miss', 1655, 'Gate missed'),
    event('r3', 'miss', 1655, 'Tree strike'),
  ],
})
const data = {
  format: HEATS_FORMAT,
  heats: [
    heat('alpha', 2, 0, [
      ...passes(6),
      ...strikes('r1', 1648, 1650, 1652),
      ...strikes('r2', 2309, 2313),
      ...strikes('r3', 2010),
    ]),
    heat('beta', 4, 1, [...passes(4), ...strikes('r1', 50)]),
  ],
}
const db = buildHeatGraph(engine, data)
const q = (text) => ({ name: 'test', text })

test('a 2-heat, 16-run fixture loads with matching counts', () => {
  const count = (text) => rows(db, q(text))[0].n
  const events = data.heats.reduce((n, h) => n + h.events.length, 0)
  assert.ok(events >= 1500)
  assert.equal(count('MATCH (h:Heat) RETURN count(h) AS n'), 2)
  assert.equal(count('MATCH (r:Run) RETURN count(r) AS n'), 16)
  assert.equal(count('MATCH (e:Event) RETURN count(e) AS n'), events)
  assert.equal(count('MATCH (:Run)-[r:IN]->(:Heat) RETURN count(r) AS n'), 16)
  assert.equal(count('MATCH (:Event)-[r:BY]->(:Run) RETURN count(r) AS n'), events)
})

test('the event load seeks the run_key index', () => {
  const scratch = new engine.RelateDb()
  run(scratch, heats.runKeyIndex)
  const plan = JSON.stringify(
    JSON.parse(scratch.classify(heats.loadEvents.text, JSON.stringify({ events: [] }))).plan,
  )
  scratch.free()
  assert.match(plan, /RANGE INDEX r:Run\(key\)/)
})

test('risk appetite groups score, forks and tree strikes', () => {
  assert.deepEqual(rows(db, heats.byRiskAppetite), [
    { appetite: 'cautious', runs: 6, meanScore: 2250, forks: 0.3, treeHits: 1.5 },
    { appetite: 'balanced', runs: 6, meanScore: 5250, forks: 0.7, treeHits: 1.5 },
    { appetite: 'bold', runs: 4, meanScore: 7750, forks: 0.5, treeHits: 1.5 },
  ])
})

test('overtakes per km divide by heats and course length', () => {
  assert.deepEqual(rows(db, heats.overtakesPerKm), [
    { course: 'alpha', passesPerKm: 3 },
    { course: 'beta', passesPerKm: 1 },
  ])
})

test('tree strikes by course sum the runs', () => {
  assert.deepEqual(rows(db, heats.treeStrikesByCourse), [
    { course: 'beta', runs: 8, strikes: 16, perRun: 2 },
    { course: 'alpha', runs: 8, strikes: 8, perRun: 1 },
  ])
})

test('strike stations rank tree strikes on one course and ignore other misses', () => {
  assert.deepEqual(rows(db, heats.strikeStations, { course: 'alpha' }), [
    { station: 165, strikes: 3 },
    { station: 231, strikes: 2 },
    { station: 201, strikes: 1 },
  ])
  assert.deepEqual(rows(db, heats.strikeStations, { course: 'beta' }), [{ station: 5, strikes: 1 }])
})

test('score spread is first place minus last place', () => {
  assert.deepEqual(rows(db, heats.scoreSpread), [
    { course: 'alpha', heats: 1, spread: 7000 },
    { course: 'beta', heats: 1, spread: -7000 },
  ])
})

test('targets hit by accuracy band', () => {
  assert.deepEqual(rows(db, heats.hitsByAccuracy), [
    { band: 'low', runs: 6, hits: 2, bulls: 1 },
    { band: 'medium', runs: 4, hits: 4.5, bulls: 3.5 },
    { band: 'high', runs: 6, hits: 7, bulls: 6 },
  ])
})

test('every report takes under its budget on the 1,500-event fixture', () => {
  for (const s of heats.reports) assertBudget(s.name, () => rows(db, s, { course: 'alpha' }), s.budgetMs)
})

test.after(() => db.free())

test('a heats file of another format is refused', () => {
  for (const format of [1, 2])
    assert.throws(() => buildHeatGraph(engine, { ...data, format }), new RegExp(`format ${format}`))
})

test('an event whose rider has no run in its heat is refused', () => {
  const stray = { ...data.heats[0], events: [event('r9', 'tree', 100, 'Tree strike')] }
  assert.throws(() => buildHeatGraph(engine, { ...data, heats: [stray] }), /rider r9, who has no run/)
})
