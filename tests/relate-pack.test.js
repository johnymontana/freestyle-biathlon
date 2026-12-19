import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { buildCourseGraph } from '../scripts/relate/course-graph.mjs'
import { isWasmTrap, loadEngine, rows } from '../scripts/relate/engine.mjs'
import { makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/lattice.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const { openWorld } = await import('../src/relate/pack.js')

const relate = await loadEngine()
const course = makeCourse(grid, 'rising-wolf')
const packs = new URL('../src/assets/packs/', import.meta.url)
// Stands in for import.meta.glob: maps a pack path to a loader of its URL.
const found = (id, file = id) => ({
  ['../assets/packs/' + id + '.rl.gz']: async () => new URL(file + '.rl.gz', packs).href,
})
const count = (db, text) => Object.values(rows(db, { name: 'count', text })[0])[0]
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
  const world = await openWorld(engine, course, found('rising-wolf', 'logan-pass'))
  assert.equal(world.source, 'built')
  assert.equal(freed.length, 1)
  assert.notEqual(freed[0], world.handle)
  assert.deepEqual(
    await engine.call(world.handle, { name: 'id', text: 'MATCH (c:Course) RETURN c.id AS id' }),
    [{ id: 'rising-wolf' }],
  )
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
