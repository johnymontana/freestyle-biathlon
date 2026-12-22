import test from 'node:test'
import assert from 'node:assert/strict'
import { FLIGHT_RULES, HANDLING, flightModel, flightRulesFor, handlingScale } from '../src/flight-rules.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { gameDefaults, handlingFor, readControls, writeControls } from '../src/controls.js'
import { store } from './storage.js'

test('flight rules default to 2 and only ?flight=1 selects rules 1', () => {
  assert.deepEqual(FLIGHT_RULES, [1, 2])
  assert.equal(flightRulesFor(''), 2)
  assert.equal(flightRulesFor('?run=13'), 2)
  assert.equal(flightRulesFor('?flight=2'), 2)
  assert.equal(flightRulesFor(new URLSearchParams('run=1&flight=2')), 2)
  assert.equal(flightRulesFor('?flight=1'), 1)
  assert.equal(flightRulesFor(new URLSearchParams('run=13&flight=1')), 1)
  for (const value of ['3', '', 'two', '1.0', '01']) assert.equal(flightRulesFor('?flight=' + value), 2)
})

test('Handling has three levels that scale the air, standard by default, and survives a reload', () => {
  assert.deepEqual(HANDLING, ['assisted', 'standard', 'expert'])
  assert.deepEqual(handlingScale, { assisted: 0.5, standard: 1, expert: 1.25 })
  assert.ok(Object.isFrozen(HANDLING) && Object.isFrozen(handlingScale))
  assert.equal(gameDefaults.handling, 'standard')
  const storage = store()
  const options = readControls(storage, {})
  assert.equal(options.handling, 'standard')
  options.handling = 'expert'
  writeControls(storage, options)
  assert.equal(readControls(storage, {}).handling, 'expert')
  writeControls(storage, { ...options, handling: 'reckless' })
  assert.equal(readControls(storage, {}).handling, 'standard')
})

test('a touch-primary device starts on Assisted handling until a choice is saved', () => {
  assert.equal(handlingFor(false), 'standard')
  assert.equal(handlingFor(true), 'assisted')
  const touch = { handling: handlingFor(true) }
  const storage = store()
  assert.equal(readControls(storage, touch).handling, 'assisted')
  assert.equal(readControls(storage, { handling: handlingFor(false) }).handling, 'standard')
  // A record saved before Handling existed has no choice in it.
  storage.setItem('glacier.controls.v2', JSON.stringify({ version: 2, voice: 'reduced' }))
  assert.equal(readControls(storage, touch).handling, 'assisted')
  // A saved choice wins on any device, Standard included.
  for (const handling of ['standard', 'expert']) {
    writeControls(storage, { ...readControls(storage, touch), handling })
    assert.equal(readControls(storage, touch).handling, handling)
    assert.equal(readControls(storage, {}).handling, handling)
  }
})

test('the Flight constructor takes the rules as an optional third argument', () => {
  const ground = { height: () => 1000, clearance: (x, y) => y - 1000, sites: [] }
  const pose = { x: 50000, y: 1000, z: 50000 }
  assert.equal(new Flight(ground, pose).rules, 1)
  const two = new Flight(ground, pose, { model: rules2, handling: 'expert' })
  assert.deepEqual([two.rules, two.handling], [2, 'expert'])
  // Rules 2 flies only with its model, which the game loads on demand.
  assert.throws(() => new Flight(ground, pose, { rules: 2 }), /needs its model/)
  assert.equal(new Flight(ground, pose, { rules: 2, model: rules2 }).rules, 2)
  // Rules 1 reads as level and drag-free rather than failing.
  const one = new Flight(ground, pose)
  assert.deepEqual(
    [one.lean, one.drag()],
    [
      { pitch: 0, bank: 0 },
      { x: 0, z: 0 },
    ],
  )
  assert.deepEqual(
    new Flight(ground, pose, { rules: 1, handling: 'expert' }).pose(),
    new Flight(ground, pose).pose(),
  )
})

test('rules 2 loads its model on demand and falls back to rules 1 if it cannot', async () => {
  let loads = 0
  const load = async () => (loads++, import('../src/flight-rules2.js'))
  assert.deepEqual(await flightModel(1, load), { model: null })
  assert.equal(loads, 0)
  const { model, fallback } = await flightModel(2, load)
  assert.equal(model.rules2, rules2)
  assert.equal(fallback, undefined)
  const failure = new TypeError('Failed to fetch dynamically imported module')
  assert.deepEqual(await flightModel(2, () => Promise.reject(failure)), { model: null, fallback: failure })
  // The fallback flight is rules 1.
  const ground = { height: () => 1000, clearance: (x, y) => y - 1000, sites: [] }
  assert.equal(new Flight(ground, { x: 50000, y: 1000, z: 50000 }, { model: null }).rules, 1)
})
