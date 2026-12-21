import assert from 'node:assert/strict'
import test from 'node:test'
import { graphColor, graphLayout } from '../src/relate/graph-view.js'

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
