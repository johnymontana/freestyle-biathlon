import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { relateWorld } = await import('../src/relate/world.js')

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
