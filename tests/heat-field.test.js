// What a tooling heat's settings decide: an event format, a scripted player, and a pursuit's start.
import assert from 'node:assert/strict'
import test from 'node:test'
import { lines as courses, makeCourse } from '../src/geo.js'
import { Heat, parTimes, pursuitDelays } from '../src/heat.js'
import { FORMATS } from '../src/formats.js'
import { fieldSetup } from '../scripts/relate/heat-field.mjs'
import { heatSetup, linesFor, parFor } from '../scripts/relate/heat-runner.mjs'
import { grid } from './grid.js'
import { onlySeeds } from './only-seeds.js'

const course = makeCourse(grid, 'logan-pass')

test('an event format sets the start, the win rule, the misses and a solo field', (t) => {
  onlySeeds(t, 7)
  const expected = {
    race: ['mass', 'race', true, 8],
    showoff: ['mass', 'showoff', false, 8],
    pursuit: ['pursuit', 'race', true, 8],
    sprint: ['interval', 'race', true, 8],
    time: ['mass', 'race', true, 1],
    individual: ['interval', 'race', 'time', 8],
  }
  assert.deepEqual(
    FORMATS.map((f) => f.id),
    Object.keys(expected),
  )
  for (const [format, [type, win, misses, riders]] of Object.entries(expected))
    for (const policy of ['baseline', 'v3']) {
      const settings = { seed: 7, riders: 8, rules: '3', policy, format, pursuit: 'par' }
      const page = fieldSetup(course, settings, linesFor(course))
      const setup = heatSetup(course, settings)
      assert.deepEqual([page.startType, setup.startType, setup.start.type], [type, type, type], format)
      for (const { options, make } of [page, setup]) {
        assert.deepEqual(options, { format: win, penalties: misses }, format)
        assert.equal(make().length, riders, format)
      }
    }
  // Without a format the start asked for holds, and the riders.
  const plain = fieldSetup(course, { seed: 7, riders: 3, start: 'interval' }, null)
  assert.deepEqual([plain.startType, plain.options, plain.make().length], ['interval', {}, 3])
})

test('a scripted player takes the first rider’s place, mind and all', () => {
  const settings = { seed: 7, riders: 8, rules: '3', policy: 'mind', difficulty: 'normal' }
  const ids = heatSetup(course, settings)
    .make()
    .map((e) => e.id)
  const made = heatSetup(course, { ...settings, level: 'expert' }).make()
  assert.deepEqual(
    made.map((e) => e.id),
    ['you', ...ids.slice(1)],
  )
  assert.deepEqual([...made.brains.keys()], ids.slice(1))
})

test('a test that names its seeds can make a heat of no other', (t) => {
  assert.throws(() => onlySeeds(t), /name the seeds of the test/)
  const entries = heatSetup(course, { seed: 3, riders: 2 }).make()
  const heats = onlySeeds(t, 3, 5)
  for (const seed of [3, 5]) assert.equal(new Heat(course, entries, { seed }).seed, seed)
  assert.equal(heats.callCount(), 2)
  // Below, between and above the two.
  for (const seed of [2, 4, 6])
    assert.throws(
      () => new Heat(course, entries, { seed }),
      new RegExp(`made a heat of seed ${seed}, not of 3 or 5`),
    )
})

test('a pursuit from par makes no other heat, and starts each rider by its par', (t) => {
  const heats = onlySeeds(t, 7)
  assert.throws(
    () => heatSetup(course, { seed: 7, riders: 8, start: 'pursuit' }),
    /made a heat of seed 100007, not of 7/,
  )
  const made = heats.callCount()
  for (const { id } of courses) {
    const course = makeCourse(grid, id)
    for (const [rules, policy] of [
      ['1', 'baseline'],
      ['1b', 'v3'],
      ['2', 'v2'],
      ['3', 'v3'],
      ['3', 'mind'],
    ])
      for (const how of [{ start: 'pursuit' }, { format: 'pursuit' }]) {
        const setup = heatSetup(course, { seed: 7, riders: 8, rules, policy, pursuit: 'par', ...how })
        const delays = pursuitDelays(parTimes(parFor(course, rules), setup.make()))
        assert.deepEqual(setup.start, { type: 'pursuit', delays }, `${id} rules ${rules}`)
        assert.ok(new Set(Object.values(delays)).size > 1)
      }
  }
  assert.equal(heats.callCount(), made, 'a pursuit from par made a heat')
})

test('a pursuit’s previous heat holds misses as the pursuit does', (t) => {
  // It is stopped before its first tick, and its seed is a tuning seed: seven, for a pursuit of 7 - 100000.
  let previous = null
  t.mock.method(Heat.prototype, 'update', function () {
    previous = this
    throw new Error('stopped')
  })
  const held = (settings) => {
    previous = null
    const all = { seed: 7 - 100000, riders: 4, start: 'pursuit', ...settings }
    assert.throws(() => heatSetup(course, all), /stopped/)
    assert.equal(previous.seed, 7)
    return previous.riders.map((r) => r.race.missPenalty > 0)
  }
  // Rules 1 hold no miss of their own.
  assert.deepEqual(held({}), [false, false, false, false])
  assert.deepEqual(held({ policy: 'v2' }), [true, true, true, true])
  assert.deepEqual(held({ format: 'pursuit' }), [true, true, true, true])
})
