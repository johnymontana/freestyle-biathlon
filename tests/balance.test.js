import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, loadEngine, rows, run } from '../scripts/relate/engine.mjs'
import { buildHeatGraph } from '../scripts/relate/heats-graph.mjs'
import { HEATS_FORMAT } from '../scripts/relate/heat-runner.mjs'
import * as heats from '../src/relate/statements/heats.js'
import { qualityObserver } from '../scripts/relate/race-quality.mjs'
import { player, levels } from '../scripts/relate/players.mjs'
import { grid, runHeat, fieldFor } from '../scripts/relate/heat-runner.mjs'
import { makeCourse } from '../src/geo.js'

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
  player: null,
  within30: 0.5 + i / 20,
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
// Shots at range index range: hits then misses.
const shots = (rider, range, hits, misses) =>
  [...Array(hits).fill(true), ...Array(misses).fill(false)].map((hit) => ({
    ...event(rider, 'shot', 600 + range * 600, hit ? 'Hit' : 'Miss'),
    hit,
    range,
  }))
const passes = (n) =>
  Array.from({ length: n }, (_, i) => ({ ...event('r' + (i + 1), 'overtake', 300 + i), passed: 'r8' }))
// 100 filler events per rider keep the fixture above 1,500 events.
const filler = (id) => Array.from({ length: 100 }, (_, i) => event(id, i % 2 ? 'boost' : 'score', i * 10))

// Race-quality measures per heat (scripts/relate/race-quality.mjs); heat 1 doubles heat 0.
const measured = (h) => ({
  passesOnSnow: 2 * (h + 1),
  closePasses: h + 1,
  leadChanges: h,
  firstToSecond: 1.5 * (h + 1),
  firstToLast: 10 * (h + 1),
  within30: 0.4 * (h + 1),
  falls: 3 * h,
  rangePasses: h + 1,
  range1Passes: h + 1,
  range2Passes: 0,
  unfinished: h,
})
const heat = (course, km, h, extra) => ({
  course,
  run: h + 1,
  km,
  seed: 1,
  rules: '2',
  start: 'mass',
  quality: measured(h),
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
    heat('beta', 4, 1, [
      ...passes(4),
      ...strikes('r1', 50),
      ...shots('r1', 0, 4, 1),
      ...shots('r2', 1, 5, 3),
    ]),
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

// relate's wasm build needs 30 to 60 times a parameter's JSON size to decode it, read or not
// (relatedb/relate#2209): the 1,200-heat gate run's events made $heats about 200 MB and trapped.
test('$heats carries only the fields heats.loadHeats reads, never the events or splits', () => {
  const sent = []
  const spy = {
    RelateDb: class {
      db = new engine.RelateDb()
      execute(text, params) {
        if (text === heats.loadHeats.text) sent.push(params)
        return this.db.execute(text, params)
      }
      free() {
        this.db.free()
      }
    },
  }
  buildHeatGraph(spy, data).free()
  // Every batch of heats, in order.
  const rows = sent.flatMap((params) => JSON.parse(params).heats)
  assert.equal(rows.length, data.heats.length)
  const reads = (v, key) => new RegExp(`\\b${v}\\.${key}\\b`).test(heats.loadHeats.text)
  for (const key of new Set(rows.flatMap(Object.keys)))
    assert.ok(reads('h', key), `$heats carries ${key}, which loadHeats never reads`)
  for (const key of new Set(rows.flatMap((h) => h.riders.flatMap(Object.keys))))
    assert.ok(reads('r', key), `$heats riders carry ${key}, which loadHeats never reads`)
  const bytes = sent.reduce((n, params) => n + params.length, 0)
  assert.ok(
    bytes * 20 < JSON.stringify(data).length,
    `$heats is ${bytes} bytes of a ${JSON.stringify(data).length}-byte heats file`,
  )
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

test('race quality averages each measure per course and field size', () => {
  const third = { ...heat('alpha', '2.00', 1, []), seed: 2 }
  const db3 = buildHeatGraph(engine, { format: HEATS_FORMAT, heats: [...data.heats, third] })
  try {
    assert.deepEqual(rows(db3, heats.quality), [
      {
        course: 'alpha',
        rules: '2',
        start: 'mass',
        riders: 8,
        heats: 2,
        passesOnSnow: 3,
        closePasses: 1.5,
        leadChanges: 0.5,
        firstToSecond: 2.25,
        firstToLast: 15,
        within30: 0.6,
        falls: 1.5,
        rangeShare: 0.333,
        range1Share: 0.333,
        range2Share: 0,
        unfinished: 1,
      },
      {
        course: 'beta',
        rules: '2',
        start: 'mass',
        riders: 8,
        heats: 1,
        passesOnSnow: 4,
        closePasses: 2,
        leadChanges: 1,
        firstToSecond: 3,
        firstToLast: 20,
        within30: 0.8,
        falls: 3,
        rangeShare: 0.333,
        range1Share: 0.333,
        range2Share: 0,
        unfinished: 1,
      },
    ])
  } finally {
    db3.free()
  }
})

test('heats that differ only in difficulty keep their runs and events apart (#153)', () => {
  const v2 = { ...data.heats[0], policy: 'v2' }
  const passes = (list) => {
    const scratch = buildHeatGraph(engine, { format: HEATS_FORMAT, heats: list })
    try {
      return rows(scratch, heats.overtakesPerKm).find((r) => r.course === 'alpha')
    } finally {
      scratch.free()
    }
  }
  const one = passes([{ ...v2, difficulty: 'easy' }])
  assert.ok(one.passesPerKm > 0, 'the heat has overtakes')
  // Two copies at other difficulties: the same rate, not each event counted against both runs.
  assert.deepEqual(
    passes([
      { ...v2, difficulty: 'easy' },
      { ...v2, difficulty: 'hard' },
    ]),
    one,
  )
})

test('heats that differ only in event format keep their runs and events apart (#193)', () => {
  const passes = (list) => {
    const scratch = buildHeatGraph(engine, { format: HEATS_FORMAT, heats: list })
    try {
      return rows(scratch, heats.overtakesPerKm).find((r) => r.course === 'alpha')
    } finally {
      scratch.free()
    }
  }
  const one = passes([{ ...data.heats[0], format: 'race' }])
  assert.ok(one.passesPerKm > 0, 'the heat has overtakes')
  // A Race and a Show Off of the same course, seed, rules and start: the same rate, not doubled.
  assert.deepEqual(
    passes([
      { ...data.heats[0], format: 'race' },
      { ...data.heats[0], format: 'showoff' },
    ]),
    one,
  )
})

test('race quality keeps heats under other rules or starts apart', () => {
  const db2 = buildHeatGraph(engine, {
    format: HEATS_FORMAT,
    heats: [data.heats[0], { ...data.heats[0], rules: '1' }, { ...data.heats[0], start: 'pursuit' }],
  })
  try {
    assert.deepEqual(
      rows(db2, heats.quality).map(({ course, rules, start, heats }) => [course, rules, start, heats]),
      [
        ['alpha', '1', 'mass', 1],
        ['alpha', '2', 'mass', 1],
        ['alpha', '2', 'pursuit', 1],
      ],
    )
  } finally {
    db2.free()
  }
  const bare = { ...data.heats[0] }
  delete bare.rules
  assert.throws(
    () => buildHeatGraph(engine, { format: HEATS_FORMAT, heats: [bare] }),
    /needs its rules and start/,
  )
})

test('rider interaction events keep their actor, other rider and branch in the graph', () => {
  const tagged = {
    ...data.heats[0],
    events: [
      ...data.heats[0].events,
      { ...event('r1', 'bump', 900, 'r1 bumped r2'), other: 'r2', closing: 1.5, rear: true },
      { ...event('r2', 'fall', 901, 'Wipeout'), cause: 'balance', actor: 'r1' },
      { ...event('r3', 'fork', 902, 'North glade'), branch: 'shortcut' },
    ].map((e, seq) => ({ ...e, seq })),
  }
  const db2 = buildHeatGraph(engine, { format: HEATS_FORMAT, heats: [tagged] })
  try {
    const got = rows(db2, {
      name: 'test',
      text: `MATCH (e:Event) WHERE e.kind IN ['bump', 'fall', 'fork'] AND e.d >= 900
             RETURN e.kind AS kind, e.other AS other, e.closing AS closing, e.rear AS rear, e.cause AS cause,
               e.actor AS actor, e.branch AS branch ORDER BY e.d`,
    })
    assert.deepEqual(got, [
      { kind: 'bump', other: 'r2', closing: 1.5, rear: true, cause: null, actor: null, branch: null },
      { kind: 'fall', other: null, closing: null, rear: null, cause: 'balance', actor: 'r1', branch: null },
      { kind: 'fork', other: null, closing: null, rear: null, cause: null, actor: null, branch: 'shortcut' },
    ])
  } finally {
    db2.free()
  }
})

test('race quality leaves out heats with a scripted player', () => {
  const db2 = buildHeatGraph(engine, {
    format: HEATS_FORMAT,
    heats: [data.heats[0], asPlayer(data.heats[1], 'average')],
  })
  try {
    assert.deepEqual(
      rows(db2, heats.quality).map((r) => r.course),
      ['alpha'],
    )
  } finally {
    db2.free()
  }
})

test('a heats file from before format 4 is refused, so no heat loads without its measures', () => {
  const old = { format: 3, heats: data.heats.map(({ quality, ...h }) => h) }
  assert.throws(() => buildHeatGraph(engine, old), /format 3, expected 4/)
})

// Heat 0 with a novice as its last-placed rider, heat 1 with an expert as its winner.
const asPlayer = (h, level) => ({
  ...h,
  riders: h.riders.map((r, i) => ({ ...r, player: i ? null : level })),
})

test('player results give win rate, mean place and pack time per level', () => {
  const db2 = buildHeatGraph(engine, {
    format: HEATS_FORMAT,
    heats: [asPlayer(data.heats[0], 'novice'), asPlayer(data.heats[1], 'expert')],
  })
  try {
    assert.deepEqual(rows(db2, heats.playerResults), [
      {
        course: 'alpha',
        rules: '2',
        start: 'mass',
        riders: 8,
        level: 'novice',
        heats: 1,
        winRate: 0,
        meanPlace: 8,
        within30: 0.5,
      },
      {
        course: 'beta',
        rules: '2',
        start: 'mass',
        riders: 8,
        level: 'expert',
        heats: 1,
        winRate: 1,
        meanPlace: 1,
        within30: 0.5,
      },
    ])
    // Two field sizes at one course and level give a row each (#153).
    const small = asPlayer(
      { ...data.heats[1], seed: 99, riders: data.heats[1].riders.slice(0, 4), events: [], splits: [] },
      'expert',
    )
    const db4 = buildHeatGraph(engine, {
      format: HEATS_FORMAT,
      heats: [asPlayer(data.heats[1], 'expert'), small],
    })
    const sizes = rows(db4, heats.playerResults).map((r) => [r.course, r.riders, r.level, r.heats])
    db4.free()
    assert.deepEqual(sizes, [
      ['beta', 4, 'expert', 1],
      ['beta', 8, 'expert', 1],
    ])
    // A player heat keeps its own keys beside the rival-only heat of the same course and seed.
    const db3 = buildHeatGraph(engine, {
      format: HEATS_FORMAT,
      heats: [data.heats[0], asPlayer(data.heats[0], 'novice')],
    })
    const n = rows(db3, { name: 'test', text: 'MATCH (e:Event)-[:BY]->(:Run) RETURN count(e) AS n' })[0].n
    db3.free()
    assert.equal(n, 2 * data.heats[0].events.length)
  } finally {
    db2.free()
  }
})

// A scripted heat for the observer: three riders whose distance, phase and lateral offset are set
// tick by tick, with the heat's events written by hand.
function scripted(ticks) {
  const riders = ['a', 'b', 'c'].map((id) => ({
    id,
    finishedAt: null,
    race: { d: 0, phase: 'ski', lateral: 0 },
  }))
  const byId = Object.fromEntries(riders.map((r) => [r.id, r]))
  const heat = {
    clock: 0,
    riders,
    events: [],
    standings: () => riders.toSorted((x, y) => y.race.d - x.race.d),
  }
  const watch = qualityObserver()
  for (const { t, at, events = [] } of ticks) {
    heat.clock = t
    for (const [id, race] of Object.entries(at)) Object.assign(byId[id].race, race)
    heat.events.push(...events)
    watch.each(heat)
  }
  return { heat, watch, byId }
}

test('the observer counts each race-quality measure on a scripted heat', () => {
  const ski = (d, lateral = 0) => ({ d, lateral, phase: 'ski' })
  const { heat, watch, byId } = scripted([
    // Before 6 s the leader may change without counting: a, then b.
    { t: 1, at: { a: ski(10), b: ski(5), c: ski(0) } },
    { t: 3, at: { a: ski(10), b: ski(13), c: ski(5) } },
    // a takes a clear lead back after 6 s: one lead change.
    { t: 7, at: { a: ski(20), b: ski(15), c: ski(10) } },
    // c draws level with a, 1 m behind: no clear leader, so no change.
    { t: 8, at: { a: ski(20), b: ski(16), c: ski(19) } },
    // a passes b on snow within 2 m across: a close pass.
    {
      t: 9,
      at: { a: ski(22, 0), b: ski(21, 1.2), c: ski(21) },
      events: [{ kind: 'overtake', rider: 'a', passed: 'b' }],
    },
    // c passes a while a shoots: a pass across the range, and a fall. c leads clear: second change.
    {
      t: 10,
      at: { a: { d: 22, phase: 'range', next: 0 }, b: ski(21), c: ski(25) },
      events: [
        { kind: 'overtake', rider: 'c', passed: 'a' },
        { kind: 'fall', rider: 'b' },
      ],
    },
    // a leaves the pack 70 m clear: third change, and a's only tick alone.
    { t: 11, at: { a: ski(100), b: ski(20), c: ski(30) } },
  ])
  Object.assign(byId.a, { finishedAt: 50 })
  Object.assign(byId.b, { finishedAt: 52 })
  Object.assign(byId.c, { finishedAt: 60 })
  assert.deepEqual(watch.result(heat), {
    passesOnSnow: 1,
    closePasses: 1,
    leadChanges: 3,
    falls: 1,
    rangePasses: 1,
    range1Passes: 1,
    range2Passes: 0,
    unfinished: 0,
    firstToSecond: 2,
    firstToLast: 10,
    within30: 0.944,
    riders: { a: { within30: 0.833 }, b: { within30: 1 }, c: { within30: 1 } },
  })
})

test('a pass by a rider far across is not close, and a finish gap needs two finishers', () => {
  const ski = (d, lateral = 0) => ({ d, lateral, phase: 'ski' })
  const { heat, watch, byId } = scripted([
    {
      t: 7,
      at: { a: ski(30, 4), b: ski(29), c: ski(0) },
      events: [{ kind: 'overtake', rider: 'a', passed: 'b' }],
    },
  ])
  byId.a.finishedAt = 40
  const q = watch.result(heat)
  assert.equal(q.passesOnSnow, 1)
  assert.equal(q.closePasses, 0)
  assert.equal(q.firstToSecond, null)
  assert.equal(q.firstToLast, null)
})

test('each scripted player level finishes Logan Pass, and skill shows in the result', () => {
  const course = makeCourse(grid, 'logan-pass')
  const result = {}
  for (const level of Object.keys(levels)) {
    const entries = [{ id: 'you', name: level, persona: null, drive: player(level) }]
    const { heat } = runHeat(course, entries, { seed: 4 })
    assert.ok(heat.done, level)
    result[level] = heat.riders[0]
  }
  assert.ok(result.expert.finishedAt < result.novice.finishedAt)
  assert.ok(result.expert.race.hits >= result.novice.race.hits)
  assert.ok(result.expert.race.score > result.novice.race.score)
  assert.ok(result.expert.race.gems > result.novice.race.gems)
  // The same seed gives the same run.
  const again = runHeat(course, [{ id: 'you', name: 'x', persona: null, drive: player('average') }], {
    seed: 4,
  })
  const first = runHeat(course, [{ id: 'you', name: 'x', persona: null, drive: player('average') }], {
    seed: 4,
  })
  assert.equal(again.heat.riders[0].finishedAt, first.heat.riders[0].finishedAt)
  assert.throws(() => player('pro'), /unknown player level/)
})

test('the seeded field is the same for a course and seed', () => {
  const persona = (e) => e.map((x) => x.persona)
  assert.deepEqual(persona(fieldFor(1, 3, 4)), persona(fieldFor(1, 3, 4)))
  assert.notDeepEqual(persona(fieldFor(1, 3, 4)), persona(fieldFor(1, 4, 4)))
})

test('shots per range count misses from shot events only', () => {
  assert.deepEqual(rows(db, heats.shots), [
    { course: 'beta', range: 1, shots: 5, misses: 1, missRate: 0.2 },
    { course: 'beta', range: 2, shots: 8, misses: 3, missRate: 0.375 },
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
