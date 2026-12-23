import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'

// A web build's page opened with ?relate=1, which src/relate/engine.js reads as it loads. The page
// without it is in tests/relate-off.test.js: one process has one address.
globalThis.__RELATE__ = true
globalThis.location = { search: '?relate=1&rivals=3&run=13' }
const { relateWorld, worldSlot } = await import('../src/relate/world.js')

const course = makeCourse(grid, 'rising-wolf')
const loadPack = () => import('../src/relate/pack.js')

test('relateWorld keeps nothing when free() runs during a pending open', async () => {
  const handles = []
  const freed = []
  const engine = {
    create: () => (handles.push({}), handles.at(-1)),
    transaction: async () => [{}],
    free: async (db) => void freed.push(db),
  }
  let settle
  let reached
  const atLoad = new Promise((resolve) => (reached = resolve))
  const loading = new Promise((resolve) => (settle = () => resolve(engine)))
  const worlds = relateWorld(loadPack, () => (reached(), loading))
  const opening = worlds.open(course)
  // Free once the open has reached the engine load, before the engine settles.
  await Promise.race([atLoad, opening])
  await worlds.free()
  settle()
  assert.equal(await opening, null)
  assert.equal(handles.length, 1)
  assert.deepEqual(freed, handles)
})

test('relateWorld asks for the pack module and the engine with ?relate=1', async () => {
  const asked = []
  const engine = { create: () => ({}), transaction: async () => [{}], free: async () => {} }
  const worlds = relateWorld(
    () => (asked.push('pack'), loadPack()),
    async () => (asked.push('engine'), engine),
  )
  assert.equal((await worlds.open(course)).source, 'built')
  assert.deepEqual(asked, ['pack', 'engine'])
  assert.ok(worlds.current)
  await worlds.free()
})

test('relateWorld reports the source and open time of a new world as data', async () => {
  const engine = { create: () => ({}), transaction: async () => [{}], free: async () => {} }
  const worlds = relateWorld(loadPack, async () => engine)
  const opened = await worlds.open(course)
  assert.deepEqual(Object.keys(opened), ['source', 'ms'])
  assert.equal(opened.source, 'built')
  assert.ok(opened.ms >= 0)
  assert.equal(await worlds.open(course), null)
  await worlds.free()
})

// A world whose open the test settles, recording whether it was freed. `started` resolves once
// the slot has called the opener.
function pending(name) {
  let settle
  let start
  const started = new Promise((resolve) => (start = resolve))
  const world = { name, freed: 0, free: async () => void world.freed++ }
  const opened = new Promise((resolve) => (settle = () => resolve(world)))
  const opener = () => (start(), opened)
  return { world, opener, started, settle }
}

test('worldSlot frees an open that settles after free()', async () => {
  const slot = worldSlot()
  const a = pending('a')
  const opening = slot.open('a', a.opener)
  await a.started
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
  const openingA = slot.open('a', a.opener)
  await a.started
  const openingB = slot.open('b', b.opener)
  b.settle()
  assert.equal(await openingB, b.world)
  a.settle()
  assert.equal(await openingA, null)
  assert.equal(a.world.freed, 1)
  assert.equal(b.world.freed, 0)
  assert.equal(slot.current, b.world)
})

test('worldSlot never calls the opener of an open superseded before it started', async () => {
  const slot = worldSlot()
  let called = 0
  const opening = slot.open('a', async () => (called++, { free: async () => {} }))
  await slot.free()
  assert.equal(await opening, null)
  assert.equal(called, 0)
  const signal = AbortSignal.abort()
  assert.equal(await slot.open('a', async () => (called++, { free: async () => {} }), signal), null)
  assert.equal(called, 0)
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

test('worldSlot returns the open world for the same key without reopening', async () => {
  const slot = worldSlot()
  const a = { free: async () => {} }
  let opened = 0
  const opener = async () => (opened++, a)
  assert.equal(await slot.open('a', opener), a)
  assert.equal(await slot.open('a', opener), a)
  assert.equal(opened, 1)
  await slot.free()
  assert.equal(await slot.open('a', opener), a)
  assert.equal(opened, 2)
})

test('worldSlot opens again after an open that found no world', async () => {
  const slot = worldSlot()
  let opened = 0
  assert.equal(await slot.open('a', async () => (opened++, null)), null)
  assert.equal(await slot.open('a', async () => (opened++, null)), null)
  assert.equal(opened, 2)
})

test('relateWorld finds no world, and warns once, when the pack module fails to load', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const worlds = relateWorld(async () => Promise.reject(new Error('chunk failed')))
  assert.equal(await worlds.open(course), null)
  assert.equal(await worlds.open(course), null)
  await worlds.free()
  assert.equal(warn.mock.callCount(), 1)
})

test('relateWorld frees a world whose caller aborted while it opened, and never rejects', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  const handles = []
  const freed = []
  const engine = {
    create: () => (handles.push({}), handles.at(-1)),
    transaction: async () => [{}],
    free: async (db) => void freed.push(db),
  }
  const start = new AbortController()
  let settle
  const loading = new Promise((resolve) => (settle = () => resolve(engine)))
  const worlds = relateWorld(loadPack, () => loading)
  const opening = worlds.open(course, start.signal)
  start.abort()
  settle()
  assert.equal(await opening, null)
  assert.deepEqual(freed, handles)
  // An aborted signal stops the open before it reaches the engine.
  const before = handles.length
  assert.equal(await worlds.open(course, start.signal), null)
  assert.equal(handles.length, before)
  // An engine that fails to load gives no world and one warning.
  const failing = relateWorld(loadPack, async () => Promise.reject(new Error('no wasm')))
  assert.equal(await failing.open(course), null)
  assert.equal(warn.mock.callCount(), 1)
})
