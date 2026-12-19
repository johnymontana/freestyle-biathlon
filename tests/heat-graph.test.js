import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, isWasmTrap, loadEngine, rows, run } from '../scripts/relate/engine.mjs'
import { entriesFromPersonas } from '../scripts/relate/heat-runner.mjs'
import { randomFrom } from '../src/botany.js'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import * as catalog from '../src/relate/statements/heat.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const { FLUSH_SKIP_MS, ask, closeHeatGraph, flush, openHeatGraph } =
  await import('../src/relate/heat-graph.js')

const relate = await loadEngine()
const engine = createEngine({ RelateDb: relate.RelateDb, isWasmTrap })
const risingWolf = makeCourse(grid, 'rising-wolf')
const dt = 1 / 60
const q = (text) => ({ name: 'test', text })
const read = (db, text, params) => {
  db.setStatementTimeout(0)
  return rows(db, q(text), params)
}

const persona = (i) => ({
  skill: 0.4 + i * 0.07,
  risk: 0.3 + i * 0.05,
  aggression: 0.3 + i * 0.08,
  accuracy: 0.6 + i * 0.04,
  flair: 0.2 + i * 0.1,
})
const newHeat = (seed = 8) =>
  new Heat(risingWolf, entriesFromPersonas(Array.from({ length: 8 }, (_, i) => persona(i))), { seed })
const step = (heat) => heat.update(dt, new Set(), 0)

// A stand-in heat whose arrays grow as the caller pushes onto them.
const proxy = (heat) => ({ riders: heat.riders, player: heat.player, events: [], splits: [] })

// Everything the graph holds, in a form two graphs can be compared by.
function dump(graph) {
  const db = graph.handle
  return {
    events: read(
      db,
      `MATCH (e:Event)-[:BY]->(r:Rider)
       RETURN e.seq AS seq, e.t AS t, e.d AS d, e.x AS x, e.kind AS kind, e.msg AS msg, e.score AS score,
         r.id AS rider,
         COLLECT { MATCH (p:Event)-[:NEXT]->(e) RETURN p.seq } AS prev,
         COLLECT { MATCH (e)-[:PASSED]->(b:Rider) RETURN b.id } AS passed
       ORDER BY seq`,
    ),
    last: read(db, 'MATCH (r:Rider)-[:LAST]->(e:Event) RETURN r.id AS rider, e.seq AS seq ORDER BY rider'),
    splits: read(
      db,
      `MATCH (s:Split)-[:OF]->(r:Rider)
       RETURN r.id AS rider, s.mark AS mark, s.d AS d, s.t AS t, s.pos AS pos ORDER BY mark, rider`,
    ),
    riders: read(db, 'MATCH (r:Rider) RETURN r.id AS id, r.name AS name, r.player AS player ORDER BY id'),
  }
}

// Plain JavaScript answers to each read, over heat.events and heat.splits.
const byRider = (heat) =>
  Map.groupBy(
    heat.events.toSorted((a, b) => a.seq - b.seq),
    (e) => e.rider,
  )
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const overtakes = (heat) => heat.events.filter((e) => e.kind === 'overtake')
const expected = {
  standingsAtMark: (heat, { mark }) =>
    heat.splits
      .filter((s) => s.mark === mark)
      .toSorted((a, b) => a.t - b.t || b.d - a.d || cmp(a.rider, b.rider))
      .map((s) => ({ rider: s.rider, pos: s.pos, t: s.t })),
  liveGaps: (heat) =>
    [...Map.groupBy(heat.splits, (s) => s.rider).values()]
      .map((ss) => {
        const s = ss.reduce((a, b) => (b.mark > a.mark ? b : a))
        const lead = Math.min(...heat.splits.filter((f) => f.mark === s.mark).map((f) => f.t))
        return { rider: s.rider, mark: s.mark, t: s.t, gap: s.t - lead }
      })
      .toSorted((a, b) => b.mark - a.mark || a.t - b.t || cmp(a.rider, b.rider)),
  whoPassedWhom: (heat) =>
    [...Map.groupBy(overtakes(heat), (e) => e.rider + '>' + e.passed).values()]
      .map((es) => ({ rider: es[0].rider, passed: es[0].passed, passes: es.length }))
      .toSorted((a, b) => b.passes - a.passes || cmp(a.rider, b.rider) || cmp(a.passed, b.passed))
      .slice(0, 5),
  duels: (heat) => {
    const n = (a, b) => overtakes(heat).filter((e) => e.rider === a && e.passed === b).length
    const ids = heat.riders.map((r) => r.id)
    return ids
      .flatMap((a) =>
        ids.filter((b) => a < b && n(a, b) && n(b, a)).map((b) => ({ a, b, passes: n(a, b) + n(b, a) })),
      )
      .toSorted((x, y) => y.passes - x.passes || cmp(x.a, y.a) || cmp(x.b, y.b))
      .slice(0, 3)
  },
  stompThenPass: (heat) =>
    [...byRider(heat).values()]
      .flatMap((es) =>
        es.flatMap((e2, j) =>
          e2.kind !== 'overtake'
            ? []
            : es
                .slice(Math.max(0, j - 4), j)
                .filter((e1) => e1.kind === 'lock' && e2.t - e1.t < 8)
                .map((e1) => ({ rider: e2.rider, stompAt: e1.t, passAt: e2.t })),
        ),
      )
      .toSorted((a, b) => a.passAt - b.passAt || a.stompAt - b.stompAt || cmp(a.rider, b.rider))
      .slice(0, 5),
  recent: (heat, { t }) =>
    [
      ...Map.groupBy(
        heat.events.filter((e) => e.t > t - 2 && e.t <= t),
        (e) => e.kind,
      ),
    ]
      .map(([kind, es]) => ({ kind, n: es.length }))
      .toSorted((a, b) => b.n - a.n || cmp(a.kind, b.kind)),
  timeline: (heat, { rider }) =>
    (byRider(heat).get(rider) ?? []).map(({ seq, t, kind, msg }) => ({ seq, t, kind, msg })),
}

// Parameters to try each read with on a heat.
function cases(heat) {
  const marks = [...new Set(heat.splits.map((s) => s.mark))]
  const times = [0.5, ...heat.events.filter((e) => e.kind === 'overtake').map((e) => e.t), heat.clock ?? 0]
  return {
    standingsAtMark: [marks[0], marks[Math.floor(marks.length / 2)], marks.at(-1), 99999].map((mark) => ({
      mark,
    })),
    liveGaps: [{}],
    whoPassedWhom: [{}],
    duels: [{}],
    stompThenPass: [{}],
    recent: times.map((t) => ({ t })),
    timeline: [...heat.riders.map((r) => r.id), 'nobody'].map((rider) => ({ rider })),
  }
}

// [label, graph answer, JavaScript answer] for every read and parameter.
// `direct` reads the handle with the race timeout lifted, for checks taken while other work loads the machine.
async function compareReads(graph, heat, direct = false) {
  const out = []
  for (const [name, params] of Object.entries(cases(heat)))
    for (const p of params)
      out.push([
        `${name} ${JSON.stringify(p)}`,
        direct ? read(graph.handle, catalog.reads[name].text, p) : await ask(graph, name, p),
        expected[name](heat, p),
      ])
  return out
}
async function checkReads(graph, heat) {
  for (const [label, got, want] of await compareReads(graph, heat)) assert.deepEqual(got, want, label)
}

// One eight-rider heat, flushed once a frame as the game will.
const simulated = newHeat()
const live = await openHeatGraph(engine, simulated)
// The most splits held back at once because their mark had not been ranked when written.
let heldBack = 0
// Reads compared mid-race, when riders sit at different marks and some splits have no place yet.
const midRace = []
for (let frame = 1; !simulated.done; frame++) {
  step(simulated)
  await flush(live)
  heldBack = Math.max(heldBack, live.unranked.length)
  if (frame % 600 === 0) midRace.push(...(await compareReads(live, simulated, true)))
}
await flush(live)

// A scripted heat with two duels, stomps before passes, and splits written before their ranking.
function scripted() {
  const riders = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }))
  const events = []
  const log = (t, rider, kind, passed) =>
    events.push({
      seq: events.length,
      t,
      rider,
      kind,
      d: t * 20,
      x: 0,
      score: 100 * t,
      speed: 20,
      msg: kind,
      ...(passed && { passed }),
    })
  log(1, 'a', 'go')
  log(1, 'b', 'go')
  log(3, 'a', 'lock')
  log(4, 'a', 'overtake', 'b')
  log(6, 'b', 'lock')
  log(7, 'b', 'jump')
  log(9, 'b', 'overtake', 'a')
  log(10, 'c', 'lock')
  log(19, 'c', 'overtake', 'd')
  log(20, 'd', 'overtake', 'c')
  log(21, 'a', 'overtake', 'b')
  log(21.5, 'c', 'overtake', 'd')
  const splits = riders.flatMap((r, i) =>
    [50, 100].map((mark) => ({ rider: r.id, mark, d: mark, t: mark / 10 + i, pos: i + 1 })),
  )
  return { riders, player: riders[0], events, splits }
}

test('every event and split is in the graph, each NEXT chain runs in time order, and each rider has one LAST', () => {
  const heat = simulated
  assert.ok(heat.events.length > 300, `${heat.events.length} events`)
  // Seed 8 gives 18 passes and at least one duel.
  assert.ok(overtakes(heat).length > 10)
  assert.ok(expected.duels(heat).length > 0)
  const got = dump(live)
  assert.deepEqual(
    got.events.map(({ seq, t, d, x, kind, msg, score, rider }) => ({
      seq,
      t,
      d,
      x,
      kind,
      msg,
      score,
      rider,
    })),
    heat.events.map(({ seq, t, d, x, kind, msg, score, rider }) => ({
      seq,
      t,
      d,
      x,
      kind,
      msg,
      score,
      rider,
    })),
  )
  for (const [rider, es] of byRider(heat)) {
    es.forEach((e, i) =>
      assert.deepEqual(got.events[e.seq].prev, i ? [es[i - 1].seq] : [], `${rider} ${e.seq}`),
    )
    for (let i = 1; i < es.length; i++) assert.ok(es[i].t >= es[i - 1].t)
  }
  assert.deepEqual(
    got.events.map((e) => e.passed),
    heat.events.map((e) => (e.passed ? [e.passed] : [])),
  )
  assert.deepEqual(
    got.last,
    [...byRider(heat)]
      .map(([rider, es]) => ({ rider, seq: es.at(-1).seq }))
      .toSorted((a, b) => cmp(a.rider, b.rider)),
  )
  // Splits written before their mark ranked carry the rank the heat gave them later.
  assert.deepEqual(
    got.splits,
    heat.splits
      .map(({ rider, mark, d, t, pos }) => ({ rider, mark, d, t, pos }))
      .toSorted((a, b) => a.mark - b.mark || cmp(a.rider, b.rider)),
  )
  assert.ok(got.splits.every((s) => s.pos >= 1 && s.pos <= 8))
  assert.ok(heldBack > 0, 'some splits were written before their mark ranked')
  assert.equal(live.unranked.length, 0)
})

test('each read returns what plain JavaScript computes over the simulated heat, mid-race and at the end', async () => {
  assert.ok(midRace.length > 100, `${midRace.length} mid-race comparisons`)
  // Mid-race, riders sat at different marks and some splits had no place yet.
  assert.ok(
    midRace.some(([label, got]) => label.startsWith('liveGaps') && new Set(got.map((g) => g.mark)).size > 1),
  )
  assert.ok(
    midRace.some(([label, got]) => label.startsWith('standingsAtMark') && got.some((g) => g.pos === null)),
  )
  for (const [label, got, want] of midRace) assert.deepEqual(got, want, label)
  await checkReads(live, simulated)
})

test('each read returns what plain JavaScript computes over a scripted heat', async () => {
  const heat = scripted()
  const graph = await openHeatGraph(engine, heat)
  await flush(graph)
  await checkReads(graph, heat)
  assert.deepEqual(await ask(graph, 'duels'), [
    { a: 'a', b: 'b', passes: 3 },
    { a: 'c', b: 'd', passes: 3 },
  ])
  assert.deepEqual(await ask(graph, 'stompThenPass'), [
    { rider: 'a', stompAt: 3, passAt: 4 },
    { rider: 'b', stompAt: 6, passAt: 9 },
  ])
  assert.deepEqual(dump(graph).riders, [
    { id: 'a', name: 'A', player: true },
    { id: 'b', name: 'B', player: false },
    { id: 'c', name: 'C', player: false },
    { id: 'd', name: 'D', player: false },
  ])
  await assert.rejects(ask(graph, 'nonsense'), /unknown heat graph read/)
  await closeHeatGraph(graph)
  assert.equal(await ask(graph, 'duels'), null)
  assert.equal(await flush(graph), null)
})

test('flushing in batches of any size gives the same graph as flushing every event at once', async () => {
  const whole = proxy(simulated)
  whole.events.push(...simulated.events)
  whole.splits.push(...simulated.splits)
  const once = await openHeatGraph(engine, whole)
  await flush(once)
  const expectedDump = dump(once)
  assert.deepEqual(expectedDump, dump(live))
  for (const seed of [1, 2, 3]) {
    const random = randomFrom(seed)
    const growing = proxy(simulated)
    const graph = await openHeatGraph(engine, growing)
    let e = 0
    let s = 0
    while (e < simulated.events.length || s < simulated.splits.length) {
      const n = 1 + Math.floor(random() * 40 * seed)
      growing.events.push(...simulated.events.slice(e, (e += n)))
      growing.splits.push(...simulated.splits.slice(s, (s += Math.floor(n / 3))))
      // A skipped frame leaves its events for the next flush.
      if (random() < 0.2) assert.equal(await flush(graph, FLUSH_SKIP_MS), false)
      else await flush(graph)
    }
    await flush(graph)
    assert.deepEqual(dump(graph), expectedDump, `seed ${seed}`)
    await closeHeatGraph(graph)
  }
  await closeHeatGraph(once)
})

test('a flush in progress makes the next one wait its turn', async () => {
  const heat = proxy(simulated)
  const graph = await openHeatGraph(engine, heat)
  heat.events.push(...simulated.events.slice(0, 50))
  const first = flush(graph)
  heat.events.push(...simulated.events.slice(50, 60))
  assert.equal(await flush(graph), false)
  assert.equal(await first, true)
  assert.equal(graph.events, 50)
  assert.equal(await flush(graph), true)
  assert.equal(graph.events, 60)
  await closeHeatGraph(graph)
})

test('the split and rank statements each take 600 rows in one call, within budget', async (t) => {
  const heat = scripted()
  heat.events.length = 0
  heat.splits = heat.riders.flatMap((r, i) =>
    Array.from({ length: 150 }, (_, k) => ({
      rider: r.id,
      mark: 50 * (k + 1),
      d: 50 * (k + 1),
      t: k * 2 + i * 0.1,
      pos: null,
    })),
  )
  assert.equal(heat.splits.length, 600)
  const graph = await openHeatGraph(engine, heat)
  await flush(graph)
  assert.equal(graph.unranked.length, 600)
  const db = graph.handle
  assert.deepEqual(read(db, 'MATCH (s:Split)-[:OF]->(:Rider) WHERE s.pos IS NULL RETURN count(s) AS n'), [
    { n: 600 },
  ])
  heat.splits.forEach((s) => (s.pos = heat.riders.findIndex((r) => r.id === s.rider) + 1))
  await flush(graph)
  assert.equal(graph.unranked.length, 0)
  assert.deepEqual(read(db, 'MATCH (s:Split) WHERE s.pos IS NULL RETURN count(s) AS n'), [{ n: 0 }])
  assert.deepEqual(
    await ask(graph, 'standingsAtMark', { mark: 7500 }),
    expected.standingsAtMark(heat, { mark: 7500 }),
  )
  // Ranking 600 splits on the graph that holds them, and adding 600 new ones to a scratch graph.
  const ranked = heat.splits.map(({ rider, mark, pos }) => ({ key: rider + '@' + mark, pos }))
  db.setStatementTimeout(0)
  const rank = assertBudget(
    'rankSplits',
    () => run(db, catalog.rankSplits, { ranked }),
    catalog.rankSplits.budgetMs,
    undefined,
    20,
    2,
  )
  const scratch = await openHeatGraph(engine, proxy(heat))
  scratch.handle.setStatementTimeout(0)
  const fresh = (i) =>
    heat.splits.map(({ rider, mark, d, t, pos }) => ({
      key: `${rider}@${mark}/${i}`,
      rider,
      mark,
      d,
      t,
      pos,
    }))
  const load = assertBudget(
    'loadSplits',
    (i) => run(scratch.handle, catalog.loadSplits, { splits: fresh(i) }),
    catalog.loadSplits.budgetMs,
    undefined,
    20,
    2,
  )
  t.diagnostic(`x600: rankSplits ${rank.toFixed(2)} ms, loadSplits ${load.toFixed(2)} ms`)
  await closeHeatGraph(scratch)
  await closeHeatGraph(graph)
})

test('a write that throws rejects once, closes the graph and is not re-sent', async () => {
  const heat = proxy(simulated)
  const graph = await openHeatGraph(engine, heat)
  heat.events.push({ ...simulated.events[0], score: { not: 'a number' } })
  await assert.rejects(flush(graph), /RelateError|heat\.insertEvent/)
  assert.equal(graph.closed, true)
  assert.equal(graph.events, 0)
  assert.equal(await flush(graph), null)
  assert.equal(await ask(graph, 'duels'), null)
})

test('budgets: insert 1.5 ms, liveGaps 2 ms, every other read 1 ms', async (t) => {
  const db = live.handle
  db.setStatementTimeout(0)
  const heat = simulated
  for (const [name, params] of Object.entries(cases(heat))) {
    const statement = catalog.reads[name]
    let i = 0
    const median = assertBudget(
      name,
      () => rows(db, statement, params[i++ % params.length]),
      statement.budgetMs,
    )
    t.diagnostic(`${name} ${median.toFixed(3)} ms`)
  }
  assert.equal(catalog.liveGaps.budgetMs, 2)
  const graph = await openHeatGraph(engine, proxy(heat))
  graph.handle.setStatementTimeout(0)
  let seq = 0
  const riders = heat.riders.map((r) => r.id)
  const insert = assertBudget(
    'insertEvent',
    () => {
      const e = heat.events[seq % heat.events.length]
      run(graph.handle, catalog.insertEvent, { ...e, seq: seq, rider: riders[seq++ % 8], passed: undefined })
    },
    catalog.insertEvent.budgetMs,
  )
  t.diagnostic(
    `insertEvent ${insert.toFixed(3)} ms; ${heat.events.length} events, ${overtakes(heat).length} overtakes`,
  )
  let k = 0
  const passed = assertBudget(
    'linkPassed',
    () => run(graph.handle, catalog.linkPassed, { seq: k++ % 50, passed: riders[k % 8] }),
    catalog.linkPassed.budgetMs,
  )
  t.diagnostic(`linkPassed ${passed.toFixed(3)} ms`)
  await closeHeatGraph(graph)
})

test('opening resolves to null when Relate is off or has failed', async () => {
  assert.equal(await openHeatGraph(null, simulated), null)
  class TrappingDb {
    setStatementTimeout() {}
    begin() {}
    rollback() {}
    execute() {
      throw new WebAssembly.RuntimeError('unreachable')
    }
  }
  const broken = createEngine({ RelateDb: TrappingDb, isWasmTrap })
  assert.equal(await openHeatGraph(broken, simulated), null)
  assert.equal(await openHeatGraph(broken, simulated), null)
})

test('the simulated heat graph closes', async () => {
  await closeHeatGraph(live)
  assert.equal(live.closed, true)
})
