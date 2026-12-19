import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { buildCourseGraph } from '../scripts/relate/course-graph.mjs'
import { isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/relate/lattice.js'
import { count } from './count.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const { openWorld, worldSlot } = await import('../src/relate/pack.js')

const relate = await loadEngine()
const course = makeCourse(grid, 'rising-wolf')
const packs = new URL('../src/assets/packs/', import.meta.url)
// Stands in for import.meta.glob: maps a pack path to a loader of its URL.
const found = (id, file = id) => ({
  ['../assets/packs/' + id + '.rl.gz']: async () => new URL(file + '.rl.gz', packs).href,
})
const counts = (db) =>
  ['MATCH (n) RETURN count(n)', 'MATCH ()-[r]->() RETURN count(r)'].map((q) => count(db, q))

// An engine that records each handle it frees, with fetch reading file URLs from disk.
function setup(t) {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(readFileSync(new URL(url))))
  const engine = createEngine({ RelateDb: relate.RelateDb, isWasmTrap })
  const freed = []
  const free = engine.free
  engine.free = (handle) => (freed.push(handle), free(handle))
  return { engine, freed }
}

test('openWorld returns null when Relate is off', async () => {
  assert.equal(await openWorld(null, course, found('rising-wolf')), null)
})

test('openWorld opens the course pack when its run, format and latticeHash match', async (t) => {
  const { engine, freed } = setup(t)
  const world = await openWorld(engine, course, found('rising-wolf'))
  assert.equal(world.source, 'pack')
  assert.deepEqual(
    await engine.call(world.handle, { name: 'id', text: 'MATCH (c:Course) RETURN c.id AS id' }),
    [{ id: 'rising-wolf' }],
  )
  assert.equal(count(world.handle, 'MATCH (l:Line) RETURN count(l)'), 3)
  assert.deepEqual(freed, [])
  await world.free()
  assert.deepEqual(freed, [world.handle])
})

test('openWorld builds the graph in batches when the pack is missing', async (t) => {
  const { engine } = setup(t)
  const frames = t.mock.method(globalThis, 'setTimeout')
  const world = await openWorld(engine, course, {})
  assert.equal(world.source, 'built')
  const expected = await buildCourseGraph(relate, courseLattice(course))
  assert.deepEqual(counts(world.handle), counts(expected))
  // Cells, glides and the rest load across frames, not in one call.
  assert.ok(frames.mock.callCount() > 20, `${frames.mock.callCount()} frames`)
  expected.free()
  await world.free()
})

test('openWorld frees a mismatched pack and builds the graph instead', async (t) => {
  const { engine, freed } = setup(t)
  const warn = t.mock.method(console, 'warn', () => {})
  const world = await openWorld(engine, course, found('rising-wolf', 'logan-pass'))
  assert.equal(world.source, 'built')
  assert.equal(freed.length, 1)
  assert.notEqual(freed[0], world.handle)
  assert.deepEqual(
    await engine.call(world.handle, { name: 'id', text: 'MATCH (c:Course) RETURN c.id AS id' }),
    [{ id: 'rising-wolf' }],
  )
  assert.equal(warn.mock.callCount(), 0)
  await world.free()
})

test('openWorld opens a pack the server already decompressed', async (t) => {
  const { engine } = setup(t)
  const plain = gunzipSync(readFileSync(new URL('rising-wolf.rl.gz', packs)))
  t.mock.method(globalThis, 'fetch', async () => new Response(plain))
  const world = await openWorld(engine, course, found('rising-wolf'))
  assert.equal(world.source, 'pack')
  await world.free()
})

test('openWorld builds the graph when the pack bytes are neither gzip nor a bundle', async (t) => {
  const { engine } = setup(t)
  t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array([1, 2, 3, 4])))
  const world = await openWorld(engine, course, found('rising-wolf'))
  assert.equal(world.source, 'built')
  await world.free()
})

// An engine whose pack read and build steps answer as told, recording every handle it hands out
// and every handle it frees.
function fakeEngine(t, { read = async () => [], step = async () => [{}] } = {}) {
  t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array([1, 2, 3, 4])))
  const handles = []
  const freed = []
  const handle = (kind) => (handles.push({ kind }), handles.at(-1))
  let steps = 0
  const engine = {
    create: () => handle('built'),
    openBundle: () => handle('pack'),
    transaction: async (db) => (db.kind === 'pack' ? read() : step(++steps)),
    free: async (db) => void freed.push(db),
  }
  return { engine, handles, freed }
}
// Every handle except the returned one was freed.
const leaked = ({ handles, freed }, world) =>
  handles.filter((db) => db !== world?.handle && !freed.includes(db))

test('openWorld frees the graph when a build step returns nothing', async (t) => {
  const fake = fakeEngine(t, { step: async (n) => (n < 3 ? [{}] : null) })
  assert.equal(await openWorld(fake.engine, course, {}), null)
  assert.equal(fake.handles.length, 1)
  assert.deepEqual(leaked(fake), [])
})

test('openWorld frees the graph when a build step throws', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const fake = fakeEngine(t, {
    step: async (n) => {
      if (n === 3) throw new Error('step failed')
      return [{}]
    },
  })
  assert.equal(await openWorld(fake.engine, course, {}), null)
  assert.equal(fake.handles.length, 1)
  assert.deepEqual(leaked(fake), [])
  assert.equal(warn.mock.callCount(), 1)
})

for (const [name, read] of [
  ['throws', async () => Promise.reject(new Error('read failed'))],
  ['returns null', async () => null],
]) {
  test(`openWorld frees the pack and warns when its course read ${name}`, async (t) => {
    const warn = t.mock.method(console, 'warn', () => {})
    const fake = fakeEngine(t, { read })
    const world = await openWorld(fake.engine, course, found('rising-wolf'))
    assert.equal(world.source, 'built')
    assert.deepEqual(
      fake.handles.map((db) => db.kind),
      ['pack', 'built'],
    )
    assert.deepEqual(leaked(fake, world), [])
    assert.deepEqual(fake.freed, [fake.handles[0]])
    assert.equal(warn.mock.callCount(), 1)
  })
}

test('openWorld warns and builds the graph when the pack response is not ok', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const fake = fakeEngine(t)
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }))
  const world = await openWorld(fake.engine, course, found('rising-wolf'))
  assert.equal(world.source, 'built')
  assert.equal(warn.mock.callCount(), 1)
  assert.equal(warn.mock.calls[0].arguments[0], 'Course pack unavailable')
})

test('openWorld yields between build steps with setTimeout, not requestAnimationFrame', async (t) => {
  const fake = fakeEngine(t)
  const frame = (globalThis.requestAnimationFrame = t.mock.fn((resolve) => setTimeout(resolve)))
  t.after(() => delete globalThis.requestAnimationFrame)
  const timeouts = t.mock.method(globalThis, 'setTimeout')
  const world = await openWorld(fake.engine, course, {})
  assert.equal(world.source, 'built')
  assert.equal(frame.mock.callCount(), 0)
  assert.ok(timeouts.mock.callCount() > 20, `${timeouts.mock.callCount()} yields`)
})

// A world whose open the test settles, recording whether it was freed.
function pending(name) {
  let settle
  const world = { name, freed: 0, free: async () => void world.freed++ }
  const opened = new Promise((resolve) => (settle = () => resolve(world)))
  return { world, opened, settle }
}

test('worldSlot frees an open that settles after free()', async () => {
  const slot = worldSlot()
  const a = pending('a')
  const opening = slot.open('a', () => a.opened)
  await slot.free()
  a.settle()
  assert.equal(await opening, null)
  assert.equal(a.world.freed, 1)
  assert.equal(slot.current, null)
})

test('worldSlot keeps the later open when an earlier one settles last', async () => {
  const slot = worldSlot()
  const a = pending('a')
  const b = pending('b')
  const openingA = slot.open('a', () => a.opened)
  const openingB = slot.open('b', () => b.opened)
  b.settle()
  assert.equal(await openingB, b.world)
  a.settle()
  assert.equal(await openingA, null)
  assert.equal(a.world.freed, 1)
  assert.equal(b.world.freed, 0)
  assert.equal(slot.current, b.world)
})

test('worldSlot warns when a world fails to free', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const slot = worldSlot()
  const world = { free: async () => Promise.reject(new Error('free failed')) }
  await slot.open('a', async () => world)
  await slot.free()
  assert.equal(slot.current, null)
  assert.equal(warn.mock.callCount(), 1)
})
