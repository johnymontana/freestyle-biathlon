// Relate is on in every web build unless the address says ?relate=0 or the browser asks to save data
// (ADR 0062). A page without it loads nothing of Relate. main.js opens the course's world on every
// loading screen, so src/relate/world.js has to hold back. The address is the switch, read once as
// src/relate/engine.js loads, so this file has a process of its own.
import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = true
globalThis.location = { search: '?relate=0&rivals=3&run=13' }
const { enabled } = await import('../src/relate/engine.js')
const { relateWorld } = await import('../src/relate/world.js')

// Each load of the module reads the address and the connection, so each case needs a copy of its own.
let copies = 0
async function switched(search, connection, what = 'enabled') {
  const { location } = globalThis
  const navigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  try {
    globalThis.location = { search }
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { connection } })
    return (await import('../src/relate/engine.js?copy=' + copies++))[what]
  } finally {
    globalThis.location = location
    Object.defineProperty(globalThis, 'navigator', navigator)
  }
}

// [address, on, on under a data saver]. The first relate value counts.
const cases = [
  ['', true, false],
  ['?rivals=3&run=13', true, false],
  ['?minds=debug', true, false],
  ['?relate=1', true, true],
  ['?rivals=3&relate=1', true, true],
  ['?relate=1&relate=0', true, true],
  ['?relate=0', false, false],
  ['?relate=0&minds=debug', false, false],
  ['?relate=0&relate=1', false, false],
  // Anything else is not a choice.
  ['?relate=true', true, false],
  ['?relate=', true, false],
  ['?relate', true, false],
  ['?relate=11', true, false],
  ['?Relate=0', true, false],
]

test('Relate is on by default, and only a relate value of exactly 0 turns it off', async () => {
  for (const [search, on] of cases) {
    // Firefox and Safari have no navigator.connection.
    assert.equal(await switched(search, undefined), on, search)
    assert.equal(await switched(search, { saveData: false }), on, search)
  }
})

test('a browser that saves data turns Relate off, unless the address asks for it', async () => {
  for (const [search, , on] of cases) assert.equal(await switched(search, { saveData: true }), on, search)
})

test('minds on a device of any speed are for an address that asks for them', async () => {
  for (const [search, , asked] of cases)
    assert.equal(await switched(search, undefined, 'asked'), asked, search)
})

test('the offline file has it off whatever the address says', async () => {
  globalThis.__RELATE__ = false
  try {
    assert.equal(await switched('?relate=1', undefined), false)
  } finally {
    globalThis.__RELATE__ = true
  }
})

test('with ?relate=0 an open asks for neither the pack module nor the engine', async () => {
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
