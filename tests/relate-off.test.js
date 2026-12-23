// Without ?relate=1 the web build loads nothing of Relate (AGENTS.md). main.js opens the course's
// world on every loading screen, so src/relate/world.js has to hold back. The address is the
// switch, read once as src/relate/engine.js loads, so this file has a process of its own.
import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = true
globalThis.location = { search: '?rivals=3&run=13' }
const { enabled } = await import('../src/relate/engine.js')
const { relateWorld } = await import('../src/relate/world.js')

test('only a first relate value of exactly 1 is on', async () => {
  const { location } = globalThis
  try {
    for (const [search, on] of [
      ['?relate=1', true],
      ['?rivals=3&relate=1', true],
      ['?relate=1&relate=0', true],
      ['?relate=0&relate=1', false],
      ['?relate=0', false],
      ['?relate=true', false],
      ['?relate=', false],
      ['?relate', false],
      ['?relate=11', false],
      ['?Relate=1', false],
      ['', false],
    ]) {
      globalThis.location = { search }
      // The address is read as the module loads, so each needs a copy of its own.
      const engine = await import('../src/relate/engine.js?address=' + encodeURIComponent(search))
      assert.equal(engine.enabled, on, search)
    }
  } finally {
    globalThis.location = location
  }
})

test('an open asks for neither the pack module nor the engine without ?relate=1', async () => {
  assert.equal(enabled, false)
  const asked = []
  const engine = { create: () => ({}), transaction: async () => [{}], free: async () => {} }
  const worlds = relateWorld(
    () => (asked.push('pack'), import('../src/relate/pack.js')),
    async () => (asked.push('engine'), engine),
  )
  const opened = []
  for (const id of ['rising-wolf', 'logan-pass'])
    opened.push(await worlds.open(makeCourse(grid, id), new AbortController().signal))
  assert.deepEqual(asked, [])
  assert.deepEqual(opened, [null, null])
  assert.equal(worlds.current, null)
  // The menu frees the world whether or not one was opened.
  await worlds.free()
})
