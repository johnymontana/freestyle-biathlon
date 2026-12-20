import test from 'node:test'
import assert from 'node:assert/strict'
import { HANDLING, flightRulesFor, handlingScale } from '../src/flight-rules.js'
import { Flight } from '../src/flight-motion.js'
import { rules2 } from '../src/flight-rules2.js'
import { gameDefaults, readControls, writeControls } from '../src/controls.js'
import { store } from './storage.js'

test('flight rules default to 1 and only ?flight=2 selects rules 2', () => {
  assert.equal(flightRulesFor(''), 1)
  assert.equal(flightRulesFor('?run=13'), 1)
  assert.equal(flightRulesFor('?flight=2'), 2)
  assert.equal(flightRulesFor(new URLSearchParams('run=1&flight=2')), 2)
  for (const value of ['1', '3', '', 'two', '2.0']) assert.equal(flightRulesFor('?flight=' + value), 1)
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

test('the Flight constructor takes the rules as an optional third argument', () => {
  const ground = { height: () => 1000, clearance: (x, y) => y - 1000, sites: [] }
  const pose = { x: 50000, y: 1000, z: 50000 }
  assert.equal(new Flight(ground, pose).rules, 1)
  const two = new Flight(ground, pose, { model: rules2, handling: 'expert' })
  assert.deepEqual([two.rules, two.handling], [2, 'expert'])
  // Rules 2 flies only with its model, which the game loads on demand.
  assert.throws(() => new Flight(ground, pose, { rules: 2 }), /needs its model/)
  assert.equal(new Flight(ground, pose, { rules: 2, model: rules2 }).rules, 2)
  assert.deepEqual(
    new Flight(ground, pose, { rules: 1, handling: 'expert' }).pose(),
    new Flight(ground, pose).pose(),
  )
})
