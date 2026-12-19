import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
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

test('relateWorld notes the source and open time of a new world', async () => {
  const engine = { create: () => ({}), transaction: async () => [{}], free: async () => {} }
  const worlds = relateWorld(loadPack, async () => engine)
  assert.match(await worlds.open(course), /^ · built in \d+ ms$/)
  assert.equal(await worlds.open(course), null)
  await worlds.free()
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
