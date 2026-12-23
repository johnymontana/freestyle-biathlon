import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, loadEngine, rows, run } from '../scripts/relate/engine.mjs'
import { grid, heatSetup } from '../scripts/relate/heat-runner.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/relate/lattice.js'
import { beliefHistory, changedMind } from '../src/relate/history.js'
import {
  beliefKey,
  crashed,
  createMind,
  disprove,
  freeMind,
  observe,
  perceive,
  turnWindow,
} from '../src/relate/mind.js'
import { missingSnow } from '../src/relate/senses.js'
import * as catalog from '../src/relate/statements/history.js'
import { decide, sawSnow, turn, witness } from '../src/relate/statements/mind.js'
import { read } from './count.js'

const engine = await mindEngine()
const course = makeCourse(grid, 'rising-wolf')
const lattice = courseLattice(course)
const { lines, make } = heatSetup(course, { seed: 8, riders: 8, policy: 'mind' })
const [self, ...rivals] = make()
const open = (history = true) =>
  createMind(engine, self.persona, { lattice, lines, rivals, seed: 8, scouting: 0, history })
const patch = (station) => ({ kind: 'ice', spot: `r13:s${station}:l4`, station, lane: 4 })
const tip = (t, conf) => ({ ...patch(1), source: 'told', t, conf, rival: rivals[0].id })

// Measure growth before other fixtures leave reusable capacity in WASM memory.
test('2,000 observations leave eight revisions per belief and 400 reachable in total', async (t) => {
  const mind = await open()
  t.after(() => freeMind(engine, mind))
  const { memory } = await loadEngine()
  const db = mind.handle
  const checkChains = () => {
    assert.deepEqual(
      read(
        db,
        `MATCH (b:Belief)-[:WAS]->(:Revision)-[:BEFORE*0..8]->(r:Revision)
   WITH b, count(r) AS n RETURN count(b) AS heads, max(n) AS longest, sum(n) AS total`,
      ),
      [{ heads: 50, longest: 8, total: 400 }],
    )
  }
  const start = memory.buffer.byteLength
  let filled
  // Ten changes per belief force pruning within a chain and across the mind.
  for (let i = 0; i < 2000; i++) {
    await observe(engine, mind, { ...tip(i, i % 2), ...patch(Math.floor(i / 10) % 64) })
    if (i === 499) {
      filled = memory.buffer.byteLength
      checkChains()
    }
  }
  // A flat graph can still grow WASM's high-water mark. This includes
  // write and query allocations. Relate does not expose retained bytes.
  const end = memory.buffer.byteLength
  t.diagnostic(
    `WASM high-water growth at the cap (500 updates, temporary limit 3 MiB, goal < 1 MiB) and after 2,000 updates: ${(filled - start) / 1048576} and ${(end - start) / 1048576} MiB`,
  )
  // #380 keeps the 1 MiB goal open in #31. The 2,000-update figure tracks
  // churn while a store stays open. Reuse between heats has its own test.
  assert.ok(filled - start <= 3 * 1048576, 'WASM grew by more than 3 MiB after 500 updates')
  assert.deepEqual(
    read(db, 'MATCH (r:Revision) RETURN count(r) AS n, min(r.seq) AS oldest, max(r.seq) AS newest'),
    [{ n: 400, oldest: 1503, newest: 2000 }],
  )
  checkChains()
  const key = beliefKey('ice', patch(7).spot)
  const chain = await beliefHistory(engine, mind, key)
  assert.deepEqual(
    chain.map((r) => r.seq),
    [1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000],
  )
  assert.equal((await changedMind(engine, mind, 1996)).length, 4)
  // The old chain for station 8 is gone. A direct change there must now
  // prune globally, even without a teller or witnessed event to link.
  assert.ok(await observe(engine, mind, { ...patch(8), source: 'saw', t: 2001, conf: 1 }))
  assert.deepEqual(
    read(db, 'MATCH (r:Revision) RETURN count(r) AS n, min(r.seq) AS oldest, max(r.seq) AS newest'),
    [{ n: 400, oldest: 1504, newest: 2001 }],
  )
  const saw = [1, 2].map((station) => ({
    ...patch(station),
    key: beliefKey('ice', patch(station).spot),
    run: 13,
    t: 2000,
    conf: 0.5,
  }))
  const turnParams = { s: 4, run: 13, near: rivals.slice(0, 4).map((r) => r.id) }
  let seq = mind.revisionSeq
  let spot = 0
  for (const [statement, params] of [
    [catalog.beliefHistory, () => ({ key })],
    [catalog.changedMind, () => ({ since: 1996 })],
    [decide, () => turnParams],
    [turn, () => turnWindow(turnParams.s, turnParams.run, turnParams.near)],
    [catalog.absent, () => ({ key: beliefKey('ice', patch(spot++).spot), t: 2000 })],
    [sawSnow, () => ({ saw })],
    [
      catalog.revise,
      () => ({
        key,
        seq: ++seq,
        from: 0.5,
        conf: 1,
        t: seq,
        source: 'told',
        cause: 'retold',
        rival: rivals[0].id,
        event: null,
      }),
    ],
  ]) {
    const ms = assertBudget(statement.name, () => rows(db, statement, params()), statement.budgetMs, {
      samples: 30,
      warmup: 3,
    })
    t.diagnostic(`${statement.name}: ${ms.toFixed(3)} ms`)
  }
})

test('two sight changes share a write, in key order, and each chain drops its own tail', async (t) => {
  const mind = await open()
  t.after(() => freeMind(engine, mind))
  for (const station of [1, 2]) await observe(engine, mind, { ...tip(0, 1), ...patch(station) })
  const writes = []
  const paced = {
    call(db, statement, params) {
      if (statement === catalog.reviseLocal || statement === catalog.revise) writes.push(statement)
      return engine.call(db, statement, params)
    },
  }
  const sight = (i) =>
    perceive(
      paced,
      mind,
      { situation: {}, near: [], seen: [] },
      [2, 1].map((station) => ({ ...patch(station), conf: i % 2 })),
      i + 1,
    )
  const history = (station) => beliefHistory(engine, mind, beliefKey('ice', patch(station).spot))
  assert.ok(await sight(0))
  assert.deepEqual(writes, [catalog.reviseLocal])
  for (const station of [1, 2]) {
    const [told, saw] = await history(station)
    assert.equal(told.rival, rivals[0].id)
    assert.deepEqual([saw.seq, saw.cause, saw.from, saw.conf], [station + 2, 'saw', 1, 0.5])
  }
  for (let i = 1; i < 8; i++) assert.ok(await sight(i))
  for (const station of [1, 2])
    assert.deepEqual(
      (await history(station)).map((r) => r.seq),
      Array.from({ length: 8 }, (_, i) => station + (i + 1) * 2),
    )
  // A batch straddling the global cap must run the ordinary prune on #401.
  mind.revisionSeq = 399
  assert.ok(await sight(8))
  assert.deepEqual(writes.slice(-2), [catalog.reviseLocal, catalog.revise])
  assert.equal((await history(1)).at(-1).seq, 400)
  assert.equal((await history(2)).at(-1).seq, 401)
})

test('an interrupted sighting batch reserves both numbers and leaves the old links intact', async (t) => {
  const mind = await open()
  t.after(() => freeMind(engine, mind))
  const saw = [1, 2].map((station) => ({ ...patch(station), conf: 0 }))
  for (const station of [1, 2]) await observe(engine, mind, { ...tip(0, 1), ...patch(station) })
  const stopped = {
    call: (db, statement, params) =>
      statement === catalog.reviseLocal ? null : engine.call(db, statement, params),
  }
  assert.equal(await perceive(stopped, mind, { situation: {}, near: [], seen: [] }, saw, 1), null)
  assert.equal(mind.revisionSeq, 4)
  for (const row of saw) {
    const chain = await beliefHistory(engine, mind, beliefKey('ice', row.spot))
    assert.deepEqual(
      chain.map((r) => r.rival),
      [rivals[0].id],
    )
  }
})

test('a tip, a retelling and a direct sighting keep their causes and replaced confidence', async (t) => {
  const mind = await open()
  t.after(() => freeMind(engine, mind))
  const key = beliefKey('ice', patch(1).spot)
  await observe(engine, mind, tip(1, 0.8))
  await observe(engine, mind, tip(2, 0.5)) // 0.8 -> 0.65 changes by exactly 0.15
  await observe(engine, mind, tip(3, 0.05))
  const saw = [{ ...patch(1), conf: 0.35 }]
  await perceive(engine, mind, { situation: {}, near: [], seen: [] }, saw, 4)
  await perceive(engine, mind, { situation: {}, near: [], seen: [] }, saw, 5)
  const chain = await beliefHistory(engine, mind, key)
  assert.deepEqual(
    chain.map(({ cause, t }) => [cause, t]),
    [
      ['told', 1],
      ['retold', 3],
      ['saw', 4],
    ],
  )
  assert.equal(chain[1].from, 0.65)
  assert.equal(chain[2].from, chain[1].conf)
  assert.deepEqual(
    read(
      mind.handle,
      'MATCH (r:Revision)-[:BECAUSE]->(other:Rival) RETURN r.seq AS seq, other.id AS id ORDER BY seq',
    ),
    [
      { seq: 1, id: rivals[0].id },
      { seq: 2, id: rivals[0].id },
    ],
  )
  assert.deepEqual(
    (await changedMind(engine, mind, 2)).map((r) => r.cause),
    ['retold'],
  )
  assert.equal(await disprove(engine, mind, { ...patch(1), t: 6 }), true)
  assert.equal(await disprove(engine, mind, { ...patch(1), t: 7 }), false)
  assert.equal((await beliefHistory(engine, mind, key)).at(-1).conf, 0.1)
  const doubt = () =>
    read(mind.handle, 'MATCH (b:Belief {key: $key}) RETURN b.doubt AS doubt', { key })[0].doubt
  assert.equal(doubt(), true)
  await perceive(engine, mind, { situation: {}, near: [], seen: [] }, saw, 8)
  assert.equal(doubt(), false)
})

test('a revision links every known cause and survives a missing teller or witness', async (t) => {
  const mind = await open()
  t.after(() => freeMind(engine, mind))
  const event = { seq: 0, rider: rivals[0].id, other: null, kind: 'fall', d: 10, t: 1 }
  run(mind.handle, witness, { seen: [event] })
  await observe(engine, mind, { ...tip(1, 1), event: 0 })
  await observe(engine, mind, { ...tip(2, 0), rival: 'absent' })
  await observe(engine, mind, { ...patch(1), t: 3, conf: 1, source: 'crashed', event: 8 })
  const history = await beliefHistory(engine, mind, beliefKey('ice', patch(1).spot))
  assert.deepEqual(
    history.map(({ seq, rival, event }) => [seq, rival, event]),
    [
      [1, rivals[0].id, 0],
      [2, null, null],
      [3, null, 8],
    ],
  )
  assert.deepEqual(
    read(mind.handle, 'MATCH (r:Revision)-[:BECAUSE]->(s:Seen) RETURN r.seq AS revision, s.seq AS event'),
    [{ revision: 1, event: 0 }],
  )
})

test('a direct change trims the same chain and preserves the next teller and witnessed fall', async (t) => {
  const mind = await open()
  t.after(() => freeMind(engine, mind))
  const key = beliefKey('ice', patch(1).spot)
  await observe(engine, mind, tip(0, 1))
  for (let i = 1; i <= 9; i++) {
    await observe(engine, mind, { ...patch(1), source: 'saw', t: i, conf: (i + 1) % 2 })
  }
  const history = () => beliefHistory(engine, mind, key)
  assert.deepEqual(
    (await history()).map((r) => r.seq),
    [3, 4, 5, 6, 7, 8, 9, 10],
  )
  await observe(engine, mind, tip(10, 0.8))
  assert.equal((await history()).at(-1).rival, rivals[0].id)
  const event = { seq: 0, rider: self.id, other: null, kind: 'fall', d: 10, t: 11 }
  run(mind.handle, witness, { seen: [event] })
  await observe(engine, mind, { ...patch(1), source: 'crashed', t: 11, conf: 1, event: 0 })
  assert.deepEqual(
    read(mind.handle, 'MATCH (r:Revision)-[:BECAUSE]->(s:Seen) RETURN r.seq AS revision, s.seq AS event'),
    [{ revision: 12, event: 0 }],
  )
  assert.deepEqual(
    (await history()).map((r) => r.seq),
    [5, 6, 7, 8, 9, 10, 11, 12],
  )
})

test('a first crash has a zero prior and remains explainable when the seen event ages out', async (t) => {
  const mind = await open()
  t.after(() => freeMind(engine, mind))
  const key = beliefKey('ice', patch(2).spot)
  const event = (seq) => ({ seq, rider: self.id, other: null, kind: 'fall', d: 20, t: seq })
  await perceive(engine, mind, { situation: {}, near: [], seen: [event(0)] }, [], 1, [
    { ...patch(2), t: 0, event: 0 },
  ])
  assert.equal(await crashed(engine, mind, { ...patch(2), t: 2 }), false)
  run(mind.handle, witness, { seen: Array.from({ length: 32 }, (_, i) => event(i + 1)) })
  const [first] = await beliefHistory(engine, mind, key)
  assert.deepEqual([first.from, first.conf, first.cause, first.event], [0, 1, 'crashed', 0])
  assert.equal(read(mind.handle, 'MATCH (s:Seen) RETURN s.seq').length, 32)
})

test('only the exact cell can disprove a belief, even when two worse patches take the sighting slots', async () => {
  const at = { lane: 4, station: 3 }
  const belief = { kind: 'ice', st: 3, lane: 4, conf: 1 }
  const hazards = [5, 6, 4].map((lane) => ({ lane, st: 3, ice: 0.9, well: 0 }))
  assert.deepEqual(await missingSnow(engine, null, at, [belief]), [])
  assert.deepEqual(await missingSnow(engine, { hazards }, at, [belief]), [])
  assert.deepEqual(await missingSnow(engine, { hazards: hazards.slice(0, 2) }, at, [belief]), [belief])
})

test('history off still updates the head', async (t) => {
  const mind = await open(false)
  t.after(() => freeMind(engine, mind))
  await observe(engine, mind, tip(1, 0.8))
  assert.deepEqual(await changedMind(engine, mind), [])
  assert.deepEqual(read(mind.handle, "MATCH (b:Belief) WHERE b.kind = 'ice' RETURN b.conf AS conf"), [
    { conf: 0.8 },
  ])
})
