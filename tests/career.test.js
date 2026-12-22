// The career schema and the heat writer (#71, ADR 0047): a finished heat becomes one transaction,
// and the career's queries agree with a tally kept in JavaScript over two hundred heats.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertBudget, run } from '../scripts/relate/engine.mjs'
import { simulate } from '../scripts/relate/heat-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { captureHeat } from '../src/heat-capture.js'
import { dump } from '../src/relate/career-host.js'
import { openCareer } from '../src/relate/career.js'
import { PLAYER, heatRecord, pickMoments, recordHeat, writeHeat } from '../src/relate/career-write.js'
import * as career from '../src/relate/statements/career.js'
import { statement } from '../src/relate/statements/index.js'
import { COURSES, POOL, device, engine, random, spawner, syntheticHeat } from './career-fixtures.js'
import { careerSlot } from '../src/relate/career-slot.js'
import { Profile } from '../src/profile.js'
import { read } from './count.js'
import { grid } from './grid.js'

const { MOMENTS, migrations } = career

// The same history kept in JavaScript.
function tally(records) {
  const beat = new Map()
  const rode = new Map()
  for (const [n, r] of records.entries()) {
    for (const a of r.order)
      for (const b of r.order)
        if (a.pos < b.pos) beat.set(a.id + '>' + b.id, (beat.get(a.id + '>' + b.id) ?? 0) + 1)
    for (const o of r.order) {
      if (!rode.has(o.id)) rode.set(o.id, [])
      rode.get(o.id).push({ n: n + 1, run: r.run, course: r.course, pos: o.pos })
    }
  }
  const wins = (a, b) => beat.get(a + '>' + b) ?? 0
  const best = (runNo) => {
    const rows = [...rode]
      .map(([id, heats]) => {
        const here = heats.filter((h) => h.run === runNo)
        return {
          id,
          heats: here.length,
          wins: here.filter((h) => h.pos === 1).length,
          mean: here.reduce((s, h) => s + h.pos, 0) / here.length,
        }
      })
      .filter((r) => r.heats > 0)
    rows.sort((x, y) => y.wins - x.wins || x.mean - y.mean || (x.id < y.id ? -1 : 1))
    return rows[0]
  }
  const nemesis = (me) => {
    const rows = POOL.filter((id) => wins(id, me) > wins(me, id)).map((id) => ({
      id,
      lostTo: wins(id, me),
      beat: wins(me, id),
    }))
    rows.sort((x, y) => y.lostTo - y.beat - (x.lostTo - x.beat) || (x.id < y.id ? -1 : 1))
    return rows[0]
  }
  return { wins, rode, best, nemesis }
}

const time = async (fn) => {
  const started = performance.now()
  const result = await fn()
  return [result, performance.now() - started]
}
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const factor = Number(process.env.RELATE_BUDGET_FACTOR ?? 6)

test('the slot writes a finished heat from its capture, with its tour stop (#71)', async () => {
  const { heat } = simulate(makeCourse(grid, 'rising-wolf'), {
    seed: 4,
    riders: 8,
    policy: 'rival',
    rules: '2',
  })
  heat.player = heat.riders[0]
  const d = device()
  const slot = careerSlot(
    async () => ({
      ...(await import('../src/relate/career.js')),
      openCareer: (o) => openCareer({ ...o, ...spawner(d) }),
    }),
    { profile: new Profile({ storage: null, courses: [], siteIds: [] }), storage: null },
  )
  await slot.afterHeat()
  assert.equal(await slot.recordHeat(captureHeat(heat), { site: 'hidden-lake' }), 1)
  const career = await slot.open()
  const [counts] = await career.call('career.counts')
  assert.deepEqual([counts.heats, counts.riders], [1, 8])
  assert.deepEqual(
    (await career.call('career.lastFive', { id: PLAYER })).map(({ n, course }) => [n, course]),
    [[1, 'rising-wolf']],
  )
  const stops = dump(d.handle).nodes.filter((n) => n.label === 'Stop')
  assert.deepEqual(
    stops.map((n) => n.props.site),
    ['hidden-lake'],
  )
  career.close()
  // A closed career writes nothing and the call still resolves.
  assert.equal(await slot.recordHeat(captureHeat(heat)), null)
})

test('a finished heat becomes a small record of results and highlights', () => {
  const { heat } = simulate(makeCourse(grid, 'rising-wolf'), {
    seed: 3,
    riders: 8,
    policy: 'rival',
    rules: '2',
  })
  heat.player = heat.riders[0]
  const capture = captureHeat(heat)
  const record = heatRecord(capture, { at: 1, site: 'hidden-lake' })
  assert.deepEqual([record.run, record.course, record.site], [13, 'rising-wolf', 'hidden-lake'])
  assert.equal(record.riders.length, 8)
  assert.deepEqual(
    record.riders.filter((r) => r.kind === 'player'),
    [{ id: PLAYER, name: 'You', kind: 'player' }],
  )
  assert.deepEqual(
    record.order.map((o) => o.pos),
    [1, 2, 3, 4, 5, 6, 7, 8],
  )
  assert.equal(record.traits.length, 7, 'rivals only')
  // About thirty moments, in race order, every one by a rider of the heat.
  const ids = new Set(record.riders.map((r) => r.id))
  assert.ok(capture.events.length > 300)
  assert.equal(record.moments.length, MOMENTS)
  assert.ok(record.moments.every((m, i) => i === 0 || record.moments[i - 1].t <= m.t))
  assert.ok(record.moments.every((m) => ids.has(m.by) && (m.passed === null || ids.has(m.passed))))
  // Falls come first, then the player's passes, then other riders'.
  const count = (pick) => record.moments.filter(pick).length
  const events = (pick) => capture.events.filter(pick).length
  const falls = events((e) => e.kind === 'fall')
  const theirs = events(
    (e) => e.kind === 'overtake' && (e.rider === heat.player.id || e.passed === heat.player.id),
  )
  assert.equal(
    count((m) => m.kind === 'fall'),
    Math.min(falls, MOMENTS),
  )
  assert.equal(
    count((m) => m.kind === 'overtake' && (m.by === PLAYER || m.passed === PLAYER)),
    Math.min(theirs, MOMENTS - Math.min(falls, MOMENTS)),
  )
  // No event log: the record stays a few kilobytes.
  assert.ok(JSON.stringify(record).length < 8000, JSON.stringify(record).length)
  assert.ok(record.moments.every((m) => Object.keys(m).join() === 'kind,t,d,by,passed,cause,other'))
})

test("moments rank falls, then the player's passes, then the rest", () => {
  const e = (seq, kind, rider, extra = {}) => ({ seq, t: seq, kind, rider, ...extra })
  const events = [
    e(0, 'trick', 'a'),
    e(1, 'overtake', 'a', { passed: 'b' }),
    e(2, 'overtake', 'p', { passed: 'a' }),
    e(3, 'fall', 'b', { cause: 'knockdown', actor: 'a' }),
    e(4, 'gate', 'a'),
    e(5, 'lock', 'b'),
  ]
  assert.deepEqual(
    pickMoments(events, { player: 'p', limit: 3 }).map((m) => [m.kind, m.by]),
    [
      ['overtake', 'a'],
      ['overtake', 'p'],
      ['fall', 'b'],
    ],
  )
  const [fall] = pickMoments(events, { player: 'p', limit: 1 })
  assert.deepEqual([fall.cause, fall.other, fall.passed], ['knockdown', 'a', null])
  assert.equal(pickMoments(events).length, 5)
})

test('two hundred heats agree with a JavaScript tally, inside their budgets and node count', async () => {
  const d = device({ reopen: false })
  const store = await openCareer(spawner(d))
  const next = random(71)
  const records = Array.from({ length: 200 }, (_, i) => syntheticHeat(i + 1, next))
  const took = []
  for (const record of records) {
    const [n, ms] = await time(() => recordHeat(store, record))
    assert.ok(Number.isInteger(n))
    took.push(ms)
  }
  assert.ok(median(took) <= 30 * factor, `record a heat: median ${median(took).toFixed(2)} ms`)
  const t = tally(records)

  for (const a of POOL)
    for (const b of POOL) {
      if (a === b) continue
      assert.deepEqual(await store.call('career.headToHead', { a, b }), [
        { wins: t.wins(a, b), losses: t.wins(b, a) },
      ])
    }
  for (const id of POOL) {
    const want = t.nemesis(id)
    const got = await store.call('career.nemesis', { id })
    assert.deepEqual(
      got.map((r) => ({ id: r.id, lostTo: r.lostTo, beat: r.beat })),
      want ? [want] : [],
      id,
    )
  }
  assert.deepEqual(
    (await store.call('career.lastFive', { id: PLAYER })).map(({ n, run: r, course, pos }) => ({
      n,
      run: r,
      course,
      pos,
    })),
    t.rode.get(PLAYER).slice(-5).reverse(),
  )
  const specialists = await store.call('career.specialists')
  assert.deepEqual(
    specialists.map((s) => s.run),
    COURSES.map(([r]) => r),
  )
  for (const s of specialists) {
    const b = t.best(s.run)
    assert.deepEqual([s.id, s.heats, s.wins], [b.id, b.heats, b.wins])
    assert.ok(Math.abs(s.mean - b.mean) < 1e-9)
    assert.deepEqual((await store.call('career.bestOnRun', { run: s.run }))[0].id, b.id)
  }
  const [{ nodes, heats, moments }] = await store.call('career.counts')
  assert.equal(heats, 200)
  assert.equal(moments, 200 * MOMENTS)
  assert.ok(nodes < 8000, `${nodes} nodes`)
  assert.equal((await store.call('career.heatMoments', { n: 200 })).length, MOMENTS)
  // Each rival keeps the persona snapshots of its latest five heats.
  for (const id of POOL.slice(1))
    assert.deepEqual(
      read(d.handle, 'MATCH (r:Rider)-[:PERSONA]->(t) WHERE r.id = $id RETURN t.asOf AS n ORDER BY n', {
        id,
      }).map((r) => r.n),
      t.rode
        .get(id)
        .slice(-career.TRAITS_PER_RIDER)
        .map((h) => h.n),
    )
  assert.deepEqual(read(d.handle, "MATCH (:Rider {id: 'player'})-[:PERSONA]->(t) RETURN t"), [])
  // A heat's moments come back with their fall details, and unknown riders read as zeros.
  const kept = await store.call('career.heatMoments', { n: 200 })
  assert.deepEqual(
    kept.map((m) => [m.kind, m.cause]),
    records[199].moments.map((m) => [m.kind, m.cause]),
  )
  assert.deepEqual(await store.call('career.headToHead', { a: PLAYER, b: 'nobody' }), [
    { wins: 0, losses: 0 },
  ])

  // The queries a results screen and the career page run, on the store the heats left.
  const db = d.handle
  db.setStatementTimeout(0)
  const pair = (i) => ({ a: POOL[i % POOL.length], b: POOL[(i + 1) % POOL.length] })
  assertBudget('head-to-head', (i) => run(db, career.headToHead, pair(i)), career.headToHead.budgetMs)
  assertBudget(
    'nemesis',
    (i) => run(db, career.nemesis, { id: POOL[i % POOL.length] }),
    career.nemesis.budgetMs,
  )
  assertBudget(
    'last five',
    (i) => run(db, career.lastFive, { id: POOL[i % POOL.length] }),
    career.lastFive.budgetMs,
  )
  assertBudget('specialists', () => run(db, career.specialists, {}), career.specialists.budgetMs, {
    samples: 30,
    warmup: 3,
  })
  store.close()
})

test('a heat whose write fails leaves the store as it was', async () => {
  const d = device()
  const store = await openCareer(spawner(d))
  const next = random(5)
  await recordHeat(store, syntheticHeat(1, next))
  const before = dump(d.handle)
  const failing = (tx) => ({
    call: (name, params) =>
      name === 'career.recordMoments' ? Promise.reject(new Error('no moments')) : tx.call(name, params),
  })
  assert.equal(await store.transaction((tx) => writeHeat(failing(tx), syntheticHeat(2, next))), null)
  assert.deepEqual(dump(d.handle), before)
  // The next heat still writes, as heat 2.
  assert.equal(await recordHeat(store, syntheticHeat(3, next)), 2)
  store.close()
})

test('a nemesis must lead, and heats recorded at once are written one after the other', async () => {
  const store = await openCareer(spawner(device()))
  const next = random(21)
  const heat = (i, order) => ({
    ...syntheticHeat(i, next),
    riders: order.map((id) => ({ id, name: id, kind: 'ai' })),
    order: order.map((id, k) => ({ id, pos: k + 1, time: 90 + k, score: 0 })),
    moments: [],
    traits: [],
  })
  // X beats the player once; the player beats X twice. X leads nobody, so the player has no nemesis.
  const numbers = await Promise.all([
    recordHeat(store, heat(1, ['x', PLAYER])),
    recordHeat(store, heat(2, [PLAYER, 'x'])),
    recordHeat(store, heat(3, [PLAYER, 'x'])),
  ])
  assert.deepEqual(numbers, [1, 2, 3])
  assert.deepEqual(await store.call('career.nemesis', { id: PLAYER }), [])
  assert.deepEqual(
    (await store.call('career.nemesis', { id: 'x' })).map((r) => [r.id, r.lostTo, r.beat]),
    [[PLAYER, 2, 1]],
  )
  store.close()
})

test('pruning old heats keeps head-to-head counts, and only recent moments', async () => {
  const d = device()
  const store = await openCareer(spawner(d))
  const next = random(9)
  const records = Array.from({ length: 12 }, (_, i) => syntheticHeat(i + 1, next))
  for (const record of records) await store.transaction((tx) => writeHeat(tx, record, { keep: 5 }))
  const t = tally(records)
  assert.deepEqual(
    read(d.handle, 'MATCH (h:Heat) RETURN h.n AS n ORDER BY n').map((r) => r.n),
    [8, 9, 10, 11, 12],
  )
  for (const a of POOL)
    for (const b of POOL)
      if (a !== b) assert.equal((await store.call('career.headToHead', { a, b }))[0].wins, t.wins(a, b))
  const [{ moments }] = await store.call('career.counts')
  assert.equal(moments, 5 * MOMENTS)
  assert.equal(read(d.handle, 'MATCH ()-[x:RODE]->() RETURN count(x) AS n')[0].n, 5 * 8)
  // The next heat number keeps counting from the newest heat.
  assert.equal(await recordHeat(store, syntheticHeat(13, next)), 13)
  store.close()
})

test('at the default bound the 501st heat prunes the first, and BEAT counts stay', async () => {
  const db = new engine.RelateDb()
  db.setStatementTimeout(0)
  for (const step of migrations.flat()) run(db, step)
  const statements = new Map([...career.catalog.reads, ...career.catalog.writes].map((s) => [s.name, s]))
  const tx = { call: async (name, params) => run(db, statements.get(name), params).rows }
  const next = random(17)
  const records = Array.from({ length: career.KEEP_HEATS + 1 }, (_, i) => ({
    ...syntheticHeat(i + 1, next),
    moments: [],
    traits: [],
  }))
  for (const record of records) {
    db.begin()
    await writeHeat(tx, record)
    db.commit()
  }
  const t = tally(records)
  assert.deepEqual(read(db, 'MATCH (h:Heat) RETURN min(h.n) AS lo, count(h) AS n')[0], {
    lo: 2,
    n: career.KEEP_HEATS,
  })
  for (const a of POOL)
    for (const b of POOL)
      if (a !== b) assert.equal(run(db, career.headToHead, { a, b }).rows[0].wins, t.wins(a, b))
  db.free()
})

test('a new schema migrates once, keeps the career, and older code opens it read-only', async () => {
  const d = device()
  const next = random(13)
  let store = await openCareer(spawner(d))
  for (let i = 1; i <= 3; i++) await recordHeat(store, syntheticHeat(i, next))
  const h2h = await store.call('career.headToHead', { a: POOL[0], b: POOL[1] })
  store.close()

  const v2 = [
    ...migrations,
    [statement('career.stopSite', 'CREATE INDEX stop_site FOR (s:Stop) ON (s.site)', 'schema', null)],
  ]
  d.steps = v2
  const commits = d.commits
  store = await openCareer(spawner(d))
  assert.equal(d.commits, commits + 1, 'one migration commit')
  assert.equal((await store.call('career.readMeta'))[0].schema, migrations.length + 1)
  assert.deepEqual(await store.call('career.headToHead', { a: POOL[0], b: POOL[1] }), h2h)
  store.close()
  store = await openCareer(spawner(d))
  assert.equal(d.commits, commits + 1, 'no migration the second time')
  assert.equal(await recordHeat(store, syntheticHeat(4, next)), 4)
  store.close()

  // Code that knows only the schema before reads the career and writes nothing.
  d.steps = migrations
  store = await openCareer(spawner(d))
  assert.ok(store.readOnly)
  assert.equal(await recordHeat(store, syntheticHeat(5, next)), null)
  assert.equal((await store.call('career.counts'))[0].heats, 4)
  store.close()
})

test('placings write every rider of a 500-rider heat (relatedb/relate#2165)', () => {
  const db = new engine.RelateDb()
  db.setStatementTimeout(0)
  for (const step of migrations.flat()) run(db, step)
  const ids = Array.from({ length: 500 }, (_, i) => `r${i}`)
  run(db, career.saveRiders, { riders: ids.map((id) => ({ id, name: id, kind: 'ai' })) })
  run(db, career.recordPlacings, {
    n: 1,
    run: 13,
    course: 'rising-wolf',
    at: 1,
    seed: 1,
    order: ids.map((id, i) => ({ id, pos: i + 1, time: 90 + i, score: 0 })),
  })
  assert.equal(read(db, 'MATCH (:Rider)-[x:RODE]->(:Heat) RETURN count(x) AS n')[0].n, 500)
  db.free()
})

test('recording heats leaves the bests and tour in localStorage alone', async () => {
  const touched = []
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      touched.push('localStorage')
      return undefined
    },
  })
  try {
    const store = await openCareer(spawner(device()))
    const next = random(3)
    for (let i = 1; i <= 3; i++) await recordHeat(store, syntheticHeat(i, next))
    store.close()
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had)
    else delete globalThis.localStorage
  }
  assert.deepEqual(touched, [])
})

test('story moments take priority, survive player id mapping and do not repeat the same pass', () => {
  const story = {
    moments: [
      { t: 2, kind: 'pass', riders: ['p', 'a'], text: 'UI only' },
      { t: 3, kind: 'leadChange', riders: ['a', 'p'] },
    ],
  }
  const events = [
    { t: 1, kind: 'fall', rider: 'a' },
    { t: 2, kind: 'overtake', rider: 'p', passed: 'a' },
  ]
  assert.deepEqual(
    pickMoments(events, { story, limit: 2 }).map((m) => m.kind),
    ['pass', 'leadChange'],
  )
  const record = heatRecord(
    { riders: [{ id: 'p', player: true }, { id: 'a' }], events, course: {}, result: [] },
    { story },
  )
  assert.deepEqual(
    record.moments.map((m) => [m.kind, m.by, m.passed, m.other]),
    [
      ['fall', 'a', null, null],
      ['pass', PLAYER, 'a', null],
      ['leadChange', 'a', null, PLAYER],
    ],
  )
})

test('a graded heat records the riders’ ranges as SHOT links, and rules 2 heats none (#326)', () => {
  const { heat } = simulate(makeCourse(grid, 'logan-pass'), { seed: 5, riders: 4, policy: 'v3', rules: '3' })
  heat.player = heat.riders[0]
  const capture = captureHeat(heat)
  assert.ok(capture.ranges.length >= 4, 'each rider left a range')
  const record = heatRecord(capture, { at: 1 })
  assert.equal(record.ranges.length, capture.ranges.length)
  assert.ok(record.ranges.some((r) => r.id === PLAYER))
  const db = new engine.RelateDb()
  db.setStatementTimeout(0)
  for (const step of career.migrations.flat()) run(db, step)
  const tx = {
    call: async (name, params) =>
      run(
        db,
        career.catalog.writes.concat(career.catalog.reads).find((s) => s.name === name),
        params,
      ).rows,
  }
  return writeHeat(tx, record).then(() => {
    assert.equal(read(db, 'MATCH (:Rider)-[s:SHOT]->(:Heat) RETURN count(s) AS n')[0].n, record.ranges.length)
    const rows = run(db, career.shooting, { id: PLAYER }).rows
    assert.deepEqual(
      rows.map((r) => r.stage),
      [...new Set(record.ranges.filter((r) => r.id === PLAYER).map((r) => r.stage))].sort(),
    )
    db.free()
    const { heat: old } = simulate(makeCourse(grid, 'logan-pass'), {
      seed: 5,
      riders: 4,
      policy: 'rival',
      rules: '2',
    })
    assert.equal(captureHeat(old).ranges, undefined)
    assert.deepEqual(heatRecord(captureHeat(old)).ranges, [])
  })
})
