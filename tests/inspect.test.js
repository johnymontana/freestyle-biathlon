import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { assertBudget, rows } from '../scripts/relate/engine.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { STEP } from '../src/terrain.js'
import { createMind, disprove, freeMind } from '../src/relate/mind.js'
import { reviseTips } from '../src/relate/history.js'
import { inspectMind, inspector } from '../src/relate/inspect.js'
import { raceHost } from '../src/relate/race-host.js'
import { markerColor, snowMarkers } from '../src/relate/snow-markers.js'
import * as reads from '../src/relate/statements/inspect.js'
import { listen } from '../src/relate/statements/mind.js'

const me = { id: 'a', name: 'A', skill: 0.5, risk: 0.5, aggression: 0.5, accuracy: 0.8, flair: 0.3 }
const other = { id: 'b', name: 'B', respect: 0.7, grudge: 0.1, trust: 0.6, mate: true }
const run = 13
const stations = 64
const cells = Array.from({ length: stations * 9 }, (_, i) => {
  const station = Math.floor(i / 9)
  const lane = i % 9
  return { station, lane, key: 'r13:s' + station + ':l' + lane, ice: i % 4 === 0 ? 0.8 : 0 }
})
const lines = {
  run,
  step: STEP,
  latticeHash: 'test',
  lines: {
    fast: {
      lane: Array(stations).fill(4),
      glade: Array(stations).fill(-1),
      jumps: [],
    },
  },
}
const engine = await mindEngine()
const seed = () =>
  createMind(engine, me, {
    seed: 10,
    lattice: { meta: { run, stations }, cells },
    lines,
    rivals: [other],
    scouting: 1,
  })

test('the fixed inspector reads show a seeded mind, including a disproved tip and its history', async (t) => {
  const mind = await seed()
  t.after(() => freeMind(engine, mind))
  const fact = { kind: 'well', key: 'well@r13:s18:l3', spot: 'r13:s18:l3', station: 18, lane: 3, conf: 1 }
  const changes = await engine.call(mind.handle, listen, { run, from: 'b', trust: 0.6, facts: [fact], t: 3 })
  await reviseTips(engine, mind, changes, 3, 'b')
  await disprove(engine, mind, { ...fact, t: 5 })
  const copy = await inspectMind({ ...engine, memoryBytes: () => 1048576 }, mind, 10 * STEP, 8)
  assert.equal(copy.bytes, 1048576)
  assert.equal(copy.clock, 8)
  assert.equal(copy.ahead.length, 10)
  assert.ok(copy.ahead.every((b, i) => b.station >= 10 && (!i || b.conf <= copy.ahead[i - 1].conf)))
  assert.equal(copy.snow.length, stations + cells.length / 4 + 1)
  const tip = { key: fact.key, kind: 'well', conf: 0.1, source: 'told', t: 5, station: 18, lane: 3 }
  assert.deepEqual(copy.tips, [{ ...tip, teller: 'b' }])
  assert.deepEqual(
    copy.snow.find((row) => row.key === fact.key),
    tip,
  )
  const empty = await inspectMind(engine, { ...mind, run: run + 1 }, 0, 8)
  assert.deepEqual(empty.snow, [])
  assert.deepEqual(copy.feelings, [other])
  assert.deepEqual(
    copy.plan,
    Array.from({ length: 10 }, (_, i) => ({ station: 10 + i, lane: 4, action: 'ride' })),
  )
  assert.deepEqual(copy.episodes, [])
  assert.equal(copy.counts.find((r) => r.label === 'Belief').n, copy.snow.length)
  assert.deepEqual(
    copy.revisions.map((r) => [r.key, r.cause, r.prior, r.conf, r.teller]),
    [
      [fact.key, 'told', 0, 0.6, 'b'],
      [fact.key, 'nothing-there', 0.6, 0.1, null],
    ],
  )
  assert.equal(await inspectMind(null, mind, 0, 0), null)
})

test('replay keeps the finished data and opening the inspector alone performs no read', async () => {
  const mind = await seed()
  let requests = 0
  const watched = {
    ...engine,
    transaction(...args) {
      requests++
      return engine.transaction(...args)
    },
  }
  const field = { minds: () => [{ id: me.id, mind }] }
  const world = {
    race: { course: { glades: [], at: (d) => ({ x: 0, y: 10, z: d, dx: 0, dz: 1 }) }, d: 0 },
    raceObjects: new Group(),
  }
  const view = inspector({
    engine: watched,
    world,
    field,
    heat: { riders: [{ ...me, race: { d: 580 } }], clock: 37 },
  })
  assert.equal(requests, 0)
  const [snapshot] = await view.snapshot()
  await freeMind(engine, mind)
  assert.equal(snapshot.clock, 37)
  assert.equal(snapshot.d, 580)
  assert.ok(snapshot.snow.length > snapshot.ahead.length)
  assert.equal(await inspectMind(engine, mind, 0, 0), null)
  // Open and dismiss over an existing results panel after the handle is gone.
  const doc = {
    createElement() {
      const children = []
      return {
        ownerDocument: doc,
        childNodes: children,
        style: {},
        classList: { add() {} },
        focus() {},
        setAttribute() {},
        append(node) {
          children.push(node)
        },
        replaceChildren(...nodes) {
          children.splice(0, children.length, ...nodes)
        },
        querySelector() {
          return children[0]
        },
        contains(node) {
          return children.includes(node)
        },
      }
    },
  }
  const el = doc.createElement()
  const original = doc.createElement()
  el.append(original)
  let closed = false
  await view.show({
    replay: true,
    el,
    panel(label) {
      assert.match(label, /End of heat/)
      el.replaceChildren(doc.createElement())
    },
    close() {
      closed = true
    },
  })
  assert.ok(world.raceObjects.children[0].count)
  assert.equal(view.hide(), true)
  assert.equal(view.hide(), false)
  assert.equal(el.childNodes[0], original)
  assert.equal(closed, true)
  assert.equal(requests, 1)
  view.dispose()
})

test('the race worker loads a named inspection read inside a transaction', async () => {
  const host = raceHost(engine)
  const handle = await host({ op: 'create' })
  try {
    const tx = await host({ op: 'begin', handle })
    try {
      assert.deepEqual(await host({ op: 'call', handle, tx, statement: reads.counts.name }), [])
      await assert.rejects(
        host({ op: 'call', handle, tx, statement: 'inspect.unknown' }),
        /Unknown race statement/,
      )
    } finally {
      await host({ op: 'abort', tx })
    }
  } finally {
    await host({ op: 'free', handle })
  }
})

test('one snow mesh deduplicates spots, fades confidence and follows a seek without any reads', () => {
  const course = { glades: [], at: (d) => ({ x: 0, y: 10, z: d, dx: 0, dz: 1 }) }
  const properties = new Map()
  let reflections = 0
  const renderer = {
    properties,
    compile(mesh) {
      properties.set(mesh.material, { currentProgram: { getUniforms: () => reflections++ } })
    },
  }
  const world = { race: { course, d: 0 }, raceObjects: new Group(), renderer }
  const markers = snowMarkers(world)
  assert.equal(world.raceObjects.children.length, 0)
  const ice = { station: 5, lane: 4, kind: 'ice', source: 'saw', conf: 0.8 }
  const tip = { ...ice, station: 15, source: 'told', conf: 0.5 }
  assert.notEqual(markerColor(ice), markerColor(tip))
  assert.notEqual(markerColor(ice), markerColor({ ...ice, kind: 'well' }))
  markers.set([ice, { ...ice, conf: 0.2 }, tip, { ...tip, station: 16 }])
  assert.equal(reflections, 1)
  assert.equal(world.raceObjects.children.length, 1)
  const [mesh] = world.raceObjects.children
  assert.ok(mesh.isInstancedMesh)
  assert.equal(mesh.count, 2)
  assert.equal(mesh.geometry.attributes.color.getW(1), 0.5)
  markers.draw(10)
  assert.equal(mesh.count, 3)
  markers.draw(400)
  assert.equal(reflections, 1)
  assert.equal(mesh.count, 0)
  markers.highlight({ key: 'r13:s1:l3' })
  assert.equal(mesh.count, 1)
  markers.highlight(null)
  assert.equal(mesh.count, 2)
  markers.dispose()
  assert.equal(world.raceObjects.children.length, 0)
})

test('each named inspector read has a 3 ms budget', async (t) => {
  const mind = await seed()
  t.after(() => freeMind(engine, mind))
  for (const statement of Object.values(reads)) {
    assert.equal(statement.kind, 'read')
    assert.equal(statement.budgetMs, 3)
    const ms = assertBudget(statement.name, () => rows(mind.handle, statement, { run, station: 10 }), 3, {
      samples: 20,
      warmup: 4,
    })
    t.diagnostic(statement.name + ' ' + ms.toFixed(3) + ' ms')
  }
})
