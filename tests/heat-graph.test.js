import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, isWasmTrap, loadEngine, rows, run } from '../scripts/relate/engine.mjs'
import { entriesFromPersonas } from '../scripts/relate/heat-runner.mjs'
import { randomFrom } from '../src/botany.js'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import * as catalog from '../src/relate/statements/heat-graph.js'
import { placeChart, resultStory, storyHtml } from '../src/relate/result-story.js'
import { TrappingDb, read } from './count.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const { FLUSH_SKIP_MS, ask, closeHeatGraph, flush, openHeatGraph } =
  await import('../src/relate/heat-graph.js')

const { openHeatSession } = await import('../src/relate/heat-session.js')
const relate = await loadEngine()
const engine = createEngine({ RelateDb: relate.RelateDb, isWasmTrap })
const risingWolf = makeCourse(grid, 'rising-wolf')
const dt = 1 / 60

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
       RETURN r.id AS rider, s.mark AS mark, s.d AS d, s.t AS t ORDER BY mark, rider`,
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
      .map((s, i) => ({ rider: s.rider, pos: i + 1, t: s.t })),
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
// Reads through ask(), the way the game will.
const asking = (graph) => (name, p) => ask(graph, name, p)
// Reads the handle with the race timeout lifted, for checks taken while other work loads the machine.
const direct = (graph) => async (name, p) => read(graph.handle, catalog.reads[name].text, p)

// [label, answer from `reader`, JavaScript answer] for every read and parameter.
async function compareReads(reader, heat) {
  const out = []
  for (const [name, params] of Object.entries(cases(heat)))
    for (const p of params)
      out.push([`${name} ${JSON.stringify(p)}`, await reader(name, p), expected[name](heat, p)])
  return out
}
// Checks what each read returns, not how fast, so the 8 ms race timeout is lifted: a loaded machine
// must not fail it. The read budgets have their own test.
async function checkReads(graph, heat) {
  graph.handle.setStatementTimeout(0)
  for (const [label, got, want] of await compareReads(asking(graph), heat)) assert.deepEqual(got, want, label)
}

// One eight-rider heat, flushed once a frame as the game will.
const simulated = newHeat()
const live = await openHeatGraph(engine, simulated)
// The most splits held back at once because their mark had not been ranked when written.
// Reads compared mid-race, when riders sit at different marks and some splits have no place yet.
const midRace = []
for (let frame = 1; !simulated.done; frame++) {
  step(simulated)
  await flush(live)
  if (frame % 600 === 0) midRace.push(...(await compareReads(direct(live), simulated)))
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
  assert.deepEqual(
    got.splits,
    heat.splits
      .map(({ rider, mark, d, t }) => ({ rider, mark, d, t }))
      .toSorted((a, b) => a.mark - b.mark || cmp(a.rider, b.rider)),
  )
})

test('each read returns what plain JavaScript computes over the simulated heat, mid-race and at the end', async () => {
  assert.ok(midRace.length > 100, `${midRace.length} mid-race comparisons`)
  // Mid-race, riders sat at different marks and some marks had not yet seen every rider.
  assert.ok(
    midRace.some(([label, got]) => label.startsWith('liveGaps') && new Set(got.map((g) => g.mark)).size > 1),
  )
  assert.ok(
    midRace.some(
      ([label, got]) =>
        label.startsWith('standingsAtMark') && got.length > 0 && got.length < simulated.riders.length,
    ),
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
  await assert.rejects(ask(graph, 'constructor'), /unknown heat graph read/)
  await assert.rejects(ask(graph, 'toString'), /unknown heat graph read/)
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

test('the split statement takes 600 rows in one call, within budget', async (t) => {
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
  assert.equal(await flush(graph), true)
  assert.equal(graph.splits, 600)
  assert.deepEqual(read(graph.handle, 'MATCH (s:Split)-[:OF]->(:Rider) RETURN count(s) AS n'), [{ n: 600 }])
  // The places come from the reads, so a mark needs no second write once every rider has passed.
  assert.deepEqual(
    await ask(graph, 'standingsAtMark', { mark: 7500 }),
    expected.standingsAtMark(heat, { mark: 7500 }),
  )
  const scratch = await openHeatGraph(engine, proxy(heat))
  scratch.handle.setStatementTimeout(0)
  const splits = heat.splits.map(({ rider, mark, d, t }) => ({ rider, mark, d, t }))
  const load = assertBudget(
    'loadSplits',
    () => run(scratch.handle, catalog.loadSplits, { splits }),
    catalog.loadSplits.budgetMs,
    undefined,
    20,
    2,
  )
  t.diagnostic(`x600: loadSplits ${load.toFixed(2)} ms`)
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
  const single = assertBudget(
    'appendOne',
    () => {
      const { t, d, x, kind, msg, score } = heat.events[seq % heat.events.length]
      run(graph.handle, catalog.appendOne, {
        rider: riders[seq % 8],
        properties: { seq: seq++, t, d, x, kind, msg, score },
      })
    },
    catalog.appendOne.budgetMs,
  )
  t.diagnostic(`appendOne ${single.toFixed(3)} ms`)
  const append = assertBudget(
    'appendEvent',
    () => {
      const e = heat.events[seq % heat.events.length]
      const { t, d, x, kind, msg, score } = e
      const batch = riders.map((rider) => ({ rider, properties: { seq: seq++, t, d, x, kind, msg, score } }))
      run(graph.handle, catalog.appendEvent, { batch })
    },
    catalog.appendEvent.budgetMs,
  )
  t.diagnostic(`appendEvent ${append.toFixed(3)} ms`)
  const passed = assertBudget(
    'linkPassed',
    () => run(graph.handle, catalog.linkPassed, { seq: k++ % 50, passed: riders[k % 8] }),
    catalog.linkPassed.budgetMs,
  )
  t.diagnostic(`linkPassed ${passed.toFixed(3)} ms`)
  await closeHeatGraph(graph)
})

// A scripted heat for the results (#66): the player a takes the lead at 100 m, trades places with
// b, lands for 1,500 and sweeps a range; c rushes for 3,000; d sweeps first.
function resultsHeat() {
  const riders = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }))
  const events = []
  const log = (t, rider, kind, score = 0, passed) =>
    events.push({
      seq: events.length,
      t,
      rider,
      kind,
      d: t * 20,
      x: 0,
      score,
      speed: 20,
      msg: kind,
      ...(passed && { passed }),
    })
  log(1, 'a', 'go')
  log(1, 'c', 'go', 100)
  log(5, 'a', 'land', 1500)
  log(6, 'c', 'rush', 3100)
  log(8, 'a', 'overtake', 1500, 'b')
  log(12, 'b', 'overtake', 0, 'a')
  log(20, 'd', 'sweep', 750)
  log(30, 'a', 'sweep', 2250)
  const order = { 50: ['b', 'a', 'c', 'd'], 100: ['a', 'b', 'c', 'd'] }
  const splits = Object.entries(order).flatMap(([mark, ids]) =>
    ids.map((rider, i) => ({ rider, mark: Number(mark), d: Number(mark), t: Number(mark) / 10 + i / 10 })),
  )
  return { riders, player: riders[0], events, splits, course: { ranges: [75], length: 120 } }
}

test('each result statement answers a scripted heat, and the results story ranks its moments', async () => {
  const heat = resultsHeat()
  const graph = await openHeatGraph(engine, heat)
  graph.handle.setStatementTimeout(0)
  await flush(graph)
  const got = {}
  for (const name of Object.keys(catalog.results)) got[name] = await ask(graph, name, { since: -1 })
  assert.deepEqual(got.resultLeadChanges, [
    { kind: 'leadChange', t: 10.3, mark: 100, rider: 'a', other: 'b' },
  ])
  assert.deepEqual(got.resultPlayerPasses, [
    { kind: 'pass', t: 8, seq: 4, rider: 'a', other: 'b' },
    { kind: 'pass', t: 12, seq: 5, rider: 'b', other: 'a' },
  ])
  assert.deepEqual(got.resultDuels, [{ kind: 'duel', t: 12, seq: 5, rider: 'b', other: 'a' }])
  assert.deepEqual(
    got.resultBestScore.map(({ rider, player, points }) => [rider, player, points]),
    [
      ['c', false, 3000],
      ['a', true, 1500],
    ],
  )
  assert.deepEqual(
    got.resultSweeps.map(({ t, rider }) => [t, rider]),
    [
      [20, 'd'],
      [30, 'a'],
    ],
  )
  assert.deepEqual(got.resultHeadToHead, [
    { rider: 'a', passed: 'b', passes: 1 },
    { rider: 'b', passed: 'a', passes: 1 },
  ])
  assert.deepEqual(got.resultPlaceBySplit, [
    { mark: 50, t: 5.1, pos: 2 },
    { mark: 100, t: 10, pos: 1 },
  ])
  // The best of each category in the fixed order, the player's own first, in time order. The pass
  // and the duel between a and b fall within 5 s of the lead change they made, so they are skipped.
  const story = resultStory(got, heat)
  assert.deepEqual(
    story.moments.map(({ kind, t, riders, text }) => [kind, t, riders, text]),
    [
      ['combo', 5, ['a'], 'You · land'],
      ['leadChange', 10.3, ['a', 'b'], 'You took the lead at 100 m'],
      ['sweep', 30, ['a'], 'You cleaned the range'],
    ],
  )
  assert.deepEqual(story.headToHead, [
    { rider: 'b', name: 'B', passed: 1, passedBy: 1 },
    { rider: 'c', name: 'C', passed: 0, passedBy: 0 },
    { rider: 'd', name: 'D', passed: 0, passedBy: 0 },
  ])
  assert.deepEqual(story.places, got.resultPlaceBySplit)
  // The chart's text alternative lists the place at each range and at the finish.
  const chart = placeChart(story.places, heat.course, 4, 1)
  assert.match(chart, /aria-label="Your place by distance\. Range 1: 2nd\. Finish: 1st"/)
  const html = storyHtml(story, heat, 1)
  assert.equal(html.match(/data-moment=/g).length, 3)
  assert.match(html, /Head to head/)
  // Names are text, not markup.
  heat.riders[1].name = '<b>B</b>'
  assert.doesNotMatch(storyHtml(resultStory(got, heat), heat, 1), /<b>B<\/b>/)
  await closeHeatGraph(graph)
})

test('budgets: each story read 1 or 2 ms, each result read 3 ms, on a finished eight-rider heat', async (t) => {
  const db = live.handle
  db.setStatementTimeout(0)
  const ranges = simulated.course.ranges.map((d, range) => ({
    range,
    before: Math.floor(d / 50) * 50,
    after: Math.floor(d / 50) * 50 + 50,
  }))
  for (const statement of [...Object.values(catalog.stories), ...Object.values(catalog.results)]) {
    const params = { since: statement.name.includes('story') ? simulated.clock / 2 : -1, ranges }
    const median = assertBudget(statement.name, () => rows(db, statement, params), statement.budgetMs)
    t.diagnostic(`${statement.name} ${median.toFixed(3)} ms of ${statement.budgetMs}`)
  }
  for (const statement of Object.values(catalog.results)) assert.equal(statement.budgetMs, 3)
})

test('opening resolves to null when Relate is off or has failed', async () => {
  assert.equal(await openHeatGraph(null, simulated), null)
  const broken = createEngine({ RelateDb: TrappingDb, isWasmTrap })
  assert.equal(await openHeatGraph(broken, simulated), null)
  assert.equal(await openHeatGraph(broken, simulated), null)
})

test('the simulated heat graph closes', async () => {
  await closeHeatGraph(live)
  assert.equal(live.closed, true)
})

test('a quiet storyteller batches writes and results still flush the last partial batch', async () => {
  const heat = proxy(simulated)
  heat.course = simulated.course
  heat.player = heat.riders[0]
  const session = await openHeatSession(engine, heat)
  heat.events.push(...simulated.events.slice(0, 31))
  assert.equal(await session.flush(0, false), false)
  heat.events.push(simulated.events[31])
  assert.equal(await session.flush(FLUSH_SKIP_MS, false), false)
  assert.equal(session.events, 0)
  assert.equal(await session.flush(0, false), true)
  assert.equal(session.events, 32)
  heat.events.push(simulated.events[32])
  assert.equal(await session.flush(0), true)
  assert.equal(session.events, 33)
  heat.events.push(...simulated.events.slice(33, 40))
  assert.equal(await session.flush(0, false), false)
  const expected = await openHeatSession(engine, heat)
  assert.equal(await expected.flush(0), true)
  const result = await session.results(1)
  assert.ok(result)
  assert.deepEqual(result, await expected.results(1))
})

test('a slow background batch waits for its cost and results drain the backlog in order', async () => {
  const heat = proxy(simulated)
  heat.course = simulated.course
  heat.player = heat.riders[0]
  const timed = Object.create(engine)
  let ms = 0
  timed.elapsed = () => (ms += 3)
  const session = await openHeatSession(timed, heat)
  heat.events.push(...simulated.events.slice(0, 140))
  heat.splits.push(...simulated.splits.slice(0, 43))
  assert.equal(await session.flush(0, false), true)
  assert.equal(await session.flush(0, false), false)
  assert.equal(await session.flush(0, false), false)
  assert.equal(await session.flush(0, false), true)
  const expected = await openHeatSession(engine, heat)
  assert.equal(await expected.flush(0), true)
  const result = await session.results(1)
  assert.ok(result)
  assert.deepEqual(result, await expected.results(1))
})

test('live batches charge 2 ms per frame, cap the delay and still skip a busy frame', async () => {
  const heat = proxy(simulated)
  const timed = Object.create(engine)
  let ms = 0
  let cost = 6
  timed.elapsed = () => (ms += cost)
  const session = await openHeatSession(timed, heat)
  heat.events.push(...simulated.events.slice(0, 95))
  assert.equal(await session.flush(0), true)
  assert.equal(await session.flush(0), false)
  assert.equal(await session.flush(0), false)
  cost = 500
  assert.equal(await session.flush(0), true)
  for (let i = 1; i < 30; i++) assert.equal(await session.flush(0), false)
  assert.equal(await session.flush(FLUSH_SKIP_MS), false)
  assert.equal(await session.flush(0), true)
  await session.close()
})

test('a post-race snapshot reads all seven result queries together after the live deadline', async () => {
  const heat = proxy(simulated)
  heat.course = simulated.course
  heat.player = heat.riders[0]
  const busy = Object.create(engine)
  busy.call = async () => {
    throw new Error('live query timed out')
  }
  const session = await openHeatSession(busy, heat)
  await assert.rejects(session.ask('resultLeadChanges'), /live query timed out/)
  heat.events.push(...simulated.events)
  heat.splits.push(...simulated.splits)
  const batches = []
  busy.transaction = (handle, fn) =>
    engine.transaction(handle, (tx) => {
      const names = []
      batches.push(names)
      return fn({
        call(statement, params) {
          names.push(statement.name)
          return tx.call(statement, params)
        },
      })
    })
  const result = await session.results(1)
  assert.equal(result.moments.length, 3)
  assert.deepEqual(
    batches.at(-1),
    Object.values(catalog.results).map((q) => q.name),
  )
})
