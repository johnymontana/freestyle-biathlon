import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { rows, run } from '../scripts/relate/engine.mjs'
import { sample, sampleStats } from '../scripts/relate/measure.mjs'
import { calibrate } from '../src/frame-trial-heat.js'
import { makeCourse } from '../src/geo.js'
import { openCareer } from '../src/relate/career.js'
import { readGraph } from '../src/relate/graph-reads.js'
import { closeHeatGraph, openHeatGraph } from '../src/relate/heat-graph.js'
import { courseLattice } from '../src/relate/lattice.js'
import { createMind, freeMind } from '../src/relate/mind.js'
import { closePaddock, openPaddock, publishTo } from '../src/relate/paddock.js'
import * as capture from '../src/relate/statements/capture.js'
import * as catalog from '../src/relate/statements/graph-view.js'
import { intends } from '../src/relate/statements/mind.js'
import { device, engine as relate, spawner } from './career-fixtures.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const engine = createEngine({ ...relate, timeoutMs: 0 })
const riders = Array.from({ length: 8 }, (_, i) => ({
  id: i ? 'rider-' + i : 'player',
  name: 'Rider ' + i,
  player: i === 0,
}))
const field = riders.map((r) => r.id)

function check({ nodes, edges, ms, bytes }) {
  assert.ok(nodes.length > 0 && nodes.length <= 150)
  assert.ok(edges.length > 0 && edges.length <= 300)
  const ids = new Set(nodes.map((n) => n.id))
  assert.equal(ids.size, nodes.length)
  assert.equal(new Set(edges.map((e) => e.id)).size, edges.length)
  for (const node of nodes) {
    assert.ok(node.id && node.label)
    assert.ok(node.props && typeof node.props === 'object')
  }
  for (const e of edges) {
    assert.ok(e.type && ids.has(e.from) && ids.has(e.to))
    assert.ok(e.props && typeof e.props === 'object')
  }
  assert.ok(Number.isFinite(ms) && ms >= 0)
  assert.ok(bytes > 0)
}

// The 3 ms of the catalog hold on an idle desktop. A fixed multiple of them failed once in a full run on a
// loaded machine, so the limit is a share of the calibration unit (scripts/calibration.mjs), the time of a
// fixed workload in the same process. A run of it stands between every five reads, because the load on a
// machine can change within a second.
// Measured 2026-12-24 on four cores with Node 22, six runs idle and six beside eight busy loops. The slowest,
// graph.world over 13 stations, took 0.052 to 0.077 of a unit in both, in medians of 3.8 to 5.8 ms and 8.5 to
// 17.6 ms. The next, graph.mind, took 0.039 to 0.066, and the others at most 0.033.
const SHARE = 1 / 6
function budget(t, handle, statement, params) {
  return t.test(statement.name + ' budget', (t) => {
    assert.equal(statement.kind, 'read')
    assert.equal(statement.budgetMs, 3)
    const read = () => rows(handle, statement, params)
    const [reads, units] = [[], []]
    // Uncounted, to warm both up.
    sample(read, 0, 3)
    sample(calibrate, 0, 1)
    for (let i = 0; i < 6; i++) {
      reads.push(...sample(read, 5, 0))
      units.push(...sample(calibrate, 1, 0))
    }
    const [ms, unit] = [reads, units].map((times) => sampleStats(times).median)
    const share = ms / unit
    t.diagnostic(
      `${statement.name} median ${ms.toFixed(3)} ms, ${share.toFixed(4)} of a unit of ${unit.toFixed(1)} ms`,
    )
    assert.ok(
      share <= SHARE,
      `${statement.name}: median ${ms.toFixed(3)} ms is ${share.toFixed(4)} of a unit, over ${SHARE.toFixed(4)}`,
    )
  })
}

test('the world follows the player and retains cell ids across station boundaries', async (t) => {
  const pack = readFileSync(new URL('../src/assets/packs/rising-wolf.rl.gz', import.meta.url))
  const handle = engine.openBundle(gunzipSync(pack))
  t.after(() => engine.free(handle))
  const initial = await readGraph('world', { engine, handle, d: 500 })
  check(initial)
  assert.ok(initial.edges.every((e) => e.type === 'GLIDE'))
  const shifted = await readGraph('world', { engine, handle, d: 505 })
  check(shifted)
  assert.ok(shifted.nodes.some((n) => initial.nodes.some((p) => n.id === p.id)))
  for (const { label, props } of shifted.nodes) {
    assert.equal(label, 'Cell')
    assert.ok(Math.abs(props.d - 505) <= 60)
    assert.ok(Number.isFinite(props.ice) && Number.isFinite(props.well))
  }
  const [station] = await engine.call(handle, catalog.world, { lo: 44, hi: 44 })
  assert.ok(station.nodes.length && station.nodes.every((n) => n.properties.station === 44))
  assert.deepEqual(station.edges, [])
  const capped = await readGraph('world', { engine, handle, d: 300 })
  check(capped)
  assert.equal(capped.nodes.length, 150)
  await budget(t, handle, catalog.world, { lo: 44, hi: 56 })

  await t.test(
    'successive windows match a full read through a fork, both caps and a change of handle',
    async (t) => {
      const queries = []
      const observed = {
        call(db, statement, params) {
          queries.push(params)
          return engine.call(db, statement, params)
        },
      }
      let previous
      for (const d of [0, 12, 113, 130, 250, 270, 300, 301, 310, 328, 500, 490]) {
        const source = { engine: observed, handle, d }
        const full = await readGraph('world', { engine, handle, d })
        const result = await readGraph('world', source, previous)
        assert.deepEqual(result.nodes, full.nodes)
        assert.deepEqual(result.edges, full.edges)
        previous = { ...source, ...result }
      }
      assert.deepEqual(queries.slice(0, 2), [
        { lo: 0, hi: 6 },
        { lo: 6, hi: 7 },
      ])
      assert.deepEqual(queries.at(-2), { lo: 44, hi: 56 }) // jump
      assert.deepEqual(queries.at(-1), { lo: 43, hi: 55 }) // backwards
      await readGraph('world', { engine: observed, handle, d: 500 }, { ...previous, handle: null })
      assert.deepEqual(queries.at(-1), { lo: 44, hi: 56 })
      await readGraph('world', { engine: { ...observed }, handle, d: 500 }, previous)
      assert.deepEqual(queries.at(-1), { lo: 44, hi: 56 })
      // In addition to the full read, time a two-station advance in a glade.
      await budget(t, handle, catalog.world, { lo: 28, hi: 30 })
    },
  )
})

test('each rider keeps its five latest events including a fall and a pass in a 500-event heat', async (t) => {
  const graph = await openHeatGraph(engine, { riders, player: riders[0] })
  t.after(() => closeHeatGraph(graph))
  const { handle } = graph
  const before = await readGraph('heat', { engine, handle })
  assert.equal(before.nodes.length, 8)
  assert.equal(before.edges.length, 0)
  const events = Array.from({ length: 500 }, (_, seq) => ({
    seq,
    t: seq / 10,
    d: seq * 2,
    x: 0,
    score: 0,
    msg: '',
    rider: field[seq % 8],
    kind: seq === 499 ? 'fall' : seq === 498 ? 'overtake' : 'trick',
  }))
  run(handle, capture.loadEvents, { events })
  run(handle, capture.linkNext)
  run(handle, capture.linkLast)
  run(handle, capture.linkPasses, { passes: [{ seq: 498, passed: field[0] }] })
  const view = await readGraph('heat', { engine, handle })
  check(view)
  assert.equal(view.nodes.length, 48)
  assert.equal(view.edges.filter((e) => e.type === 'LAST').length, 8)
  assert.ok(view.nodes.some((n) => n.props.kind === 'fall'))
  assert.ok(view.edges.some((e) => e.type === 'PASSED' && e.to === 'Rider:player'))
  assert.ok(view.nodes.every((n) => n.label === 'Rider' || n.props.seq >= 460))
  await budget(t, handle, catalog.heat)
})

test('the selected mind shows feelings, intent, plan and beliefs ahead, with and without a private map', async (t) => {
  const lattice = courseLattice(makeCourse(grid, 'rising-wolf'))
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const persona = { ...riders[1], skill: 0.9, risk: 0.5, flair: 0.4, accuracy: 0.8, aggression: 0.5 }
  const rivals = riders.filter((r) => r.id !== persona.id)
  for (const map of [false, true]) {
    const mind = await createMind(engine, persona, { lattice, lines, rivals, map, seed: 11 })
    t.after(() => freeMind(engine, mind))
    const { handle } = mind
    run(handle, intends, {
      tactic: 'draft',
      reason: 'respect',
      target: 'player',
      lane: null,
      expiry: 4,
      t: 3,
    })
    const view = await readGraph('mind', { engine, handle, station: 2 })
    check(view)
    assert.equal(view.edges.filter((e) => e.type === 'FEELS').length, 7)
    assert.equal(view.edges.find((e) => e.type === 'INTENDS').props.reason, 'respect')
    assert.ok(view.edges.some((e) => e.type === 'THEN'))
    assert.ok(view.edges.some((e) => e.type === 'ABOUT'))
    assert.equal(
      view.edges.some((e) => e.type === 'MGLIDE'),
      map,
    )
    for (const { label, props } of view.nodes) {
      assert.notEqual(label, 'Cell')
      if (['Step', 'Spot', 'Belief', 'MCell'].includes(label)) {
        assert.ok(props.station >= 2 && props.station < 10)
        assert.ok(Number.isInteger(props.lane))
      }
    }
    if (map) await budget(t, handle, catalog.mind, { s: 2, first: 18, last: 71 })
  }
})

test('the selected mind shows the trunks it knows of ahead, each strike there and whose it was', async (t) => {
  const lattice = courseLattice(makeCourse(grid, 'rising-wolf'))
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const persona = { ...riders[1], skill: 0.9, risk: 0.5, flair: 0.4, accuracy: 0.8, aggression: 0.5 }
  const rivals = riders.filter((r) => r.id !== persona.id)
  const mind = await createMind(engine, persona, { lattice, lines, rivals, map: true, seed: 11 })
  t.after(() => freeMind(engine, mind))
  const { handle } = mind
  const make = (text) => run(handle, { name: 'test', text })
  const view = () => readGraph('mind', { engine, handle, station: 2 })
  const learned = (n) => ['Trunk', 'Strike'].includes(n.label)
  const none = await view()
  assert.ok(!none.nodes.some(learned))
  assert.ok(!none.edges.some((e) => ['ON', 'AT', 'BY', 'LEARNED'].includes(e.type)))

  // One trunk ahead with a strike it saw, its own and a mark, and one beyond the view. More spots
  // are in view than the panel shows, so the trunk's own is not sure of a place among them.
  make(`UNWIND range(2, 9) AS st UNWIND range(0, 8) AS lane
        MERGE (s:Spot {key: 'r13:s' + st + ':l' + lane}) SET s.run = 13, s.station = st, s.lane = lane`)
  make(`MATCH (me:Self), (r:Rival), (s:Spot) WHERE r.id = 'rider-2' AND s.key = 'r13:s9:l8'
        CREATE (p:Trunk {key: '13:-1:90000:9000', run: 13, line: -1, d: 90.0, x: 9.0})-[:ON]->(s),
          (a:Strike {heat: 1, seq: 40, t: 4.0, fall: 41})-[:AT]->(p), (a)-[:BY]->(r),
          (b:Strike {heat: 1, seq: 50, t: 5.0, fall: 51})-[:AT]->(p), (b)-[:BY]->(me),
          (c:Strike {heat: 1, seq: 60})-[:AT]->(p),
          (me)-[:LEARNED {how: 'saw', sure: 1, t: 4.5}]->(a),
          (me)-[:LEARNED {how: 'crashed', sure: 0, t: 5.5}]->(b),
          (me)-[:LEARNED {how: 'mark', sure: 2, t: 6.5}]->(c)`)
  make(`MATCH (me:Self) MERGE (s:Spot {key: 'r13:s10:l4'}) SET s.run = 13, s.station = 10, s.lane = 4
        CREATE (p:Trunk {key: 'far', run: 13, line: -1, d: 100.0, x: 0.0})-[:ON]->(s),
          (me)-[:LEARNED {how: 'saw', sure: 1, t: 4.5}]->(:Strike {heat: 1, seq: 70, t: 7.0})-[:AT]->(p)`)
  const seen = await view()
  check(seen)
  assert.deepEqual(
    seen.nodes
      .filter(learned)
      .map((n) => n.id)
      .sort(),
    ['Strike:40', 'Strike:50', 'Strike:60', 'Trunk:13:-1:90000:9000'],
  )
  assert.equal(seen.nodes.find((n) => n.label === 'Trunk').props.d, 90)
  const links = seen.edges
    .filter((e) => ['ON', 'AT', 'BY', 'LEARNED'].includes(e.type))
    .map((e) => e.id + (e.props.how ? ' ' + e.props.how : ''))
  const [self] = seen.nodes.filter((n) => n.label === 'Self')
  assert.deepEqual(
    links.sort(),
    [
      'Trunk:13:-1:90000:9000>ON>Spot:r13:s9:l8',
      ...[40, 50, 60].map((n) => `Strike:${n}>AT>Trunk:13:-1:90000:9000`),
      'Strike:40>BY>Rival:rider-2',
      `Strike:50>BY>${self.id}`,
      `${self.id}>LEARNED>Strike:40 saw`,
      `${self.id}>LEARNED>Strike:50 crashed`,
      `${self.id}>LEARNED>Strike:60 mark`,
    ].sort(),
  )
  // At the most trunks and strikes the panel still keeps to its bounds, and the latest strikes stay.
  make(`UNWIND range(1, 9) AS i MATCH (s:Spot) WHERE s.key = 'r13:s9:l' + (i - 1)
        CREATE (p:Trunk {key: 'more' + i, run: 13, line: -1, d: 80.0 + i, x: 0.0})-[:ON]->(s)
        WITH p, i UNWIND range(1, 3) AS k
        MATCH (me:Self) CREATE (me)-[:LEARNED {how: 'saw'}]->(:Strike {heat: 1, seq: 100 * i + k})-[:AT]->(p)`)
  const full = await view()
  check(full)
  assert.equal(full.nodes.filter((n) => n.label === 'Trunk').length, 6)
  const strikes = full.nodes.filter((n) => n.label === 'Strike').map((n) => n.props.seq)
  assert.deepEqual(strikes, [603, 602, 601, 503, 502, 501, 403, 402, 401, 303, 302])
  assert.equal(full.edges.filter((e) => e.type === 'ON').length, 6)
  assert.equal(full.edges.filter((e) => e.type === 'AT').length, 11)
  await budget(t, handle, catalog.mind, { s: 2, first: 18, last: 71 })
})

test('the public graph includes deliveries and shown feelings and keeps pending offers private', async (t) => {
  const paddock = await openPaddock(engine, riders)
  t.after(() => closePaddock(engine, paddock))
  const { handle } = paddock
  for (const { id } of riders.slice(1)) {
    const claims = Array.from({ length: 40 }, (_, station) => ({
      spot: 'r13:s' + station + ':l4',
      station,
      lane: 4,
      kind: 'ice',
      t: station,
      source: 'saw',
      conf: 0.8,
      to: station === 0 ? ['player'] : [],
      offers: ['rider-1'],
    }))
    const shows = [{ id: 'player', grudge: 0.2, respect: 0.8, t: 1 }]
    await publishTo(engine, paddock, { id, run: 13 }, { claims, shows })
  }
  const view = await readGraph('paddock', { engine, handle })
  check(view)
  assert.equal(view.edges.filter((e) => e.type === 'SHOWS').length, 7)
  assert.equal(view.edges.filter((e) => e.type === 'SHARED_WITH').length, 7)
  assert.ok(!view.edges.some((e) => e.type === 'OFFERS'))
  assert.ok(view.nodes.filter((n) => n.label === 'Claim').every((n) => n.props.lane === 4))
  await budget(t, handle, catalog.paddock)
})

test('the career worker reports BEAT among the field, excluding an absent opponent', async (t) => {
  const d = device({ reopen: false })
  const store = await openCareer(spawner(d))
  t.after(() => store.close())
  const career = { open: async () => store }
  const empty = await readGraph('career', { career, field })
  assert.deepEqual(empty.nodes, [])
  assert.deepEqual(empty.edges, [])
  const order = [...field, 'away'].map((id, i) => ({ id, pos: i + 1, time: i + 60, score: 50 }))
  await store.transaction(async (tx) => {
    await tx.call('career.saveRiders', {
      riders: order.map(({ id }) => ({ id, name: id, kind: id === 'player' ? 'player' : 'ai' })),
    })
    await tx.call('career.recordPlacings', { n: 1, run: 13, course: 'rising-wolf', at: 0, seed: 11, order })
    await tx.call('career.recordBeats', { n: 1 })
    // The panel cannot observe a heat before its transaction commits.
    assert.equal(await readGraph('career', { career, field }), null)
  })
  const view = await readGraph('career', { career, field })
  check(view)
  assert.equal(view.nodes.length, 8)
  assert.ok(view.nodes.every((n) => field.includes(n.props.id)))
  assert.equal(view.edges.length, 28)
  assert.ok(view.edges.every((e) => e.type === 'BEAT' && e.props.n === 1))
  await budget(t, d.handle, catalog.career, { field })
})

test('closed stores and unknown panels never invoke an engine', async () => {
  const fail = { call: () => assert.fail('unexpected read') }
  assert.equal(
    await readGraph('career', { career: { open: async () => ({ status: 'none', ...fail }) } }),
    null,
  )
  assert.equal(await readGraph('mind', { engine: fail, handle: null }), null)
  assert.equal(await readGraph('MATCH (n) RETURN n', { engine: fail, handle: 1 }), null)
})
