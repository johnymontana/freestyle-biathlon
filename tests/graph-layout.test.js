import assert from 'node:assert/strict'
import test from 'node:test'
import { raceDebug } from '../src/relate/debug.js'
import { unchangedGraph } from '../src/relate/graph-reads.js'
import { graphColor, graphLayout } from '../src/relate/graph-view.js'

async function graphFixture(t) {
  const element = () => ({
    style: {},
    dataset: {},
    children: [],
    isConnected: true,
    setAttribute() {},
    getContext() {},
    append() {},
    insertBefore() {},
    querySelectorAll: () => [],
    remove() {},
  })
  globalThis.document = { body: element(), head: element(), createElement: element }
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  }
  t.after(() => {
    delete globalThis.document
    delete globalThis.ResizeObserver
  })
  const player = { race: { phase: 'count', count: 6, d: 0 } }
  const early = { id: 'a', race: { phase: 'count', count: 3, d: 0 } }
  const heat = { clock: 0, player, riders: [player, early] }
  let elapsed = 0
  let panels = 0
  const reads = []
  const field = { minds: () => [{ id: early.id, mind: { handle: 3 } }], paddock: { handle: 4 } }
  const view = await raceDebug({
    graphs: true,
    run: { heat, session: { handle: 2 } },
    engine: {
      elapsed: () => elapsed,
      async call(handle, statement) {
        reads.push(statement.name)
        return [{ nodes: [], edges: [] }]
      },
    },
    course() {
      panels++
      return { handle: 1 }
    },
    world: { race: {} },
    field,
    signal: { aborted: false },
  })
  t.after(view.dispose)
  async function frame(clock, spent = 0) {
    heat.clock = Math.max(0, clock)
    early.race.count = Math.max(0, -clock)
    if (clock >= 0) early.race.phase = 'ski'
    elapsed += spent
    view.frame()
    await new Promise(setImmediate)
  }
  function turn() {
    const { promise, resolve } = Promise.withResolvers()
    let waiters = 0
    field.busy = true
    field.settle = () => {
      waiters++
      return promise
    }
    return async (spent = 0) => {
      assert.equal(waiters, 1)
      elapsed += spent
      field.busy = false
      resolve()
      await new Promise(setImmediate)
    }
  }
  return { view, reads, frame, turn, panels: () => panels }
}

test('live graph reads wait for a rider and count the last response against the frame budget', async (t) => {
  const { frame, reads, turn } = await graphFixture(t)
  const finish = turn()
  await frame(1, 2)
  await frame(1.25, 0.75)
  assert.deepEqual(reads, [])
  await finish(1)
  assert.deepEqual(reads, ['graph.heat'])
  await frame(1.375)
  assert.equal(reads.length, 1) // The 4 Hz cap starts when the read ran.

  const next = turn()
  await frame(1.5, 1)
  await next(1)
  assert.equal(reads.length, 1) // Exactly 2 ms spent.
  await frame(1.5)
  assert.deepEqual(reads, ['graph.heat', 'graph.world'])
})

test('a waiting graph read stays off when hidden, in replay or disposed', async (t) => {
  const { view, frame, reads, turn } = await graphFixture(t)
  const hidden = turn()
  await frame(1)
  view.key('F3')
  await hidden()
  view.key('F3')
  const replay = turn()
  await frame(1.25)
  view.replay(true)
  await replay()
  view.replay(false)
  const disposed = turn()
  await frame(1.5)
  view.dispose()
  await disposed()
  assert.deepEqual(reads, [])
})

test('gate tips refresh during the countdown, then at Go, and wait until the finish', async (t) => {
  const { view, reads, frame, panels } = await graphFixture(t)
  await frame(-3)
  await frame(-2.9)
  await frame(-2.75, 2)
  assert.equal(panels(), 1)
  for (let i = -11; i < 0; i++) await frame(i / 4)
  assert.equal(panels(), 11) // Quiet in the final half second.
  assert.equal(reads.filter((r) => r === 'graph.world').length, 1)
  assert.ok(reads.filter((r) => r === 'graph.paddock').length >= 2)
  reads.length = 0
  for (let i = 0; i < 8; i++) await frame(i / 4)
  assert.equal(reads[0], 'graph.paddock')
  assert.equal(reads.filter((r) => r === 'graph.paddock').length, 1)
  assert.equal(reads.includes('graph.world'), false)
  assert.ok(reads.includes('graph.heat') && reads.includes('graph.mind'))
  reads.length = 0
  view.key('F3')
  await frame(2)
  view.key('F3')
  view.replay(true)
  await frame(2.25)
  assert.equal(reads.length, 0)
  view.replay(false)
  await view.snapshot(true, 2)
  assert.deepEqual(reads, ['graph.heat', 'graph.mind', 'graph.paddock'])
})

test('a cached course picture expires on a changed handle or either window boundary', () => {
  const source = (d, handle = 1) => ({ id: 'world', d, handle })
  assert.equal(unchangedGraph(null, source(0)), false)
  assert.equal(unchangedGraph(source(0), source(9)), true)
  assert.equal(unchangedGraph(source(500), source(501)), false)
  assert.equal(unchangedGraph(source(501), source(509)), true)
  assert.equal(unchangedGraph(source(509), source(510)), false)
  assert.equal(unchangedGraph(source(501), source(501, 2)), false)
  assert.equal(unchangedGraph(source(501), { ...source(501), engine: {} }), false)
})

test('only reuse the public graph after tips stop and before the finish', () => {
  const live = { id: 'paddock', handle: 2, racing: true }
  const updating = { ...live, racing: false }
  assert.equal(unchangedGraph(updating, updating), false)
  assert.equal(unchangedGraph(updating, live), false)
  assert.equal(unchangedGraph(live, live), true)
  assert.equal(unchangedGraph(live, { ...live, handle: 3 }), false)
  assert.equal(unchangedGraph(live, updating), false)
  for (const id of ['mind', 'heat']) {
    const source = { id, handle: 3 }
    assert.equal(unchangedGraph(source, source), false)
  }
})

test('the heat view follows committed events, including the first one after an empty start', () => {
  const start = { id: 'heat', handle: 2, events: 0 }
  const pass = { ...start, events: 1 }
  assert.equal(unchangedGraph(start, start), true)
  assert.equal(unchangedGraph(start, pass), false)
  assert.equal(unchangedGraph(pass, pass), true)
  assert.equal(unchangedGraph(pass, { ...pass, handle: 3 }), false)
})

const rider = (id, name) => ({ id, label: 'Rider', props: { name } })
const pass = (from, to) => ({ id: from + '>' + to, from, to, type: 'PASSED' })

test('a refresh preserves positions and flash times by id, even when rows move', () => {
  const a = rider('a', 'Alex')
  const b = rider('b', 'Bea')
  const c = rider('c', 'Chen')
  const first = graphLayout({ nodes: [a, b], edges: [pass('a', 'b')] }, null, 10)
  const next = graphLayout(
    {
      nodes: [b, c, rider('a', 'Al')],
      edges: [pass('a', 'b'), pass('b', 'c')],
    },
    first,
    610,
  )
  for (const id of ['a', 'b']) {
    const old = first.points.get(id)
    const p = next.points.get(id)
    assert.deepEqual([p.x, p.y, p.since], [old.x, old.y, 10])
  }
  assert.equal(next.points.get('a').node.props.name, 'Al')
  assert.equal(next.points.get('c').since, 610)
  assert.equal(next.links.get('a>b').since, 10)
  assert.equal(next.links.get('b>c').since, 610)
  const last = graphLayout({ nodes: [b, c], edges: [pass('a', 'b'), pass('b', 'c')] }, next, 980)
  assert.equal(last.points.size, 2)
  assert.equal(last.links.size, 1)
  assert.equal(last.links.get('b>c').a, last.points.get('b'))
})

test('a full snapshot lays out deterministically inside its frame without moving the input', () => {
  const nodes = Array.from({ length: 150 }, (_, i) => Object.freeze(rider(i, String(i))))
  const edges = nodes.flatMap(({ id }) => [pass(id, (id + 1) % 150), pass(id, (id + 7) % 150)])
  const data = { nodes, edges }
  const graph = graphLayout(data, null, 0)
  assert.deepEqual(graphLayout(data, null, 0), graph)
  assert.equal(graph.links.size, 300)
  for (const { x, y } of graph.points.values()) {
    assert.ok(x > 0 && x < 300)
    assert.ok(y > 0 && y < 150)
  }
})

test('a world slice keeps lanes in order and distinguishes ice, wells and ordinary snow', () => {
  const cell = (station, lane, props) => ({
    id: station + '@' + lane,
    label: 'Cell',
    props: { station, lane, ...props },
  })
  const ice = cell(5, 1, { ice: 0.7, well: 0.3 })
  const well = cell(6, 1, { ice: 0.1, well: 0.6 })
  const snow = cell(6, 2, {})
  const { points } = graphLayout({ nodes: [snow, ice, well], edges: [] }, null, 0)
  assert.equal(points.get(ice.id).y, points.get(well.id).y)
  assert.equal(points.get(snow.id).x, points.get(well.id).x)
  assert.ok(points.get(snow.id).y > points.get(well.id).y)
  assert.equal(new Set([ice, well, snow].map(graphColor)).size, 3)
  assert.equal(graphColor({ ...ice, label: 'MCell' }), graphColor({ ...well, label: 'MCell' }))
})
