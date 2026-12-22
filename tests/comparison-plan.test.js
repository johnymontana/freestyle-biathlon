import test from 'node:test'
import assert from 'node:assert/strict'
import { baselineKey, comparisonArms, seedList } from '../scripts/relate/comparison-plan.mjs'

test('comparison ranges and explicit lists preserve their declared order without duplicate seeds', () => {
  assert.deepEqual(
    seedList({}),
    Array.from({ length: 100 }, (_, i) => i + 1),
  )
  assert.deepEqual(seedList({ 'seed-start': '43', seeds: '3' }), [43, 44, 45])
  assert.deepEqual(seedList({ 'seed-list': '4,2,7' }), [4, 2, 7])
  for (const list of ['4,2,4', '', '1,2,', '3.1', '0', '1,-1', 'NaN'])
    assert.throws(() => seedList({ 'seed-list': list }), /distinct positive/)
  assert.throws(() => seedList({ 'seed-list': '1,2', seeds: '1' }), /cannot be used/)
  assert.throws(() => seedList({ 'seed-start': '4294967295', seeds: '2' }), /32-bit/)
})

test('each paired comparison removes only its named decision and keeps its own learning session', () => {
  const plan = { ablate: 'map,payoffs,what-if,learning', learning: 'on', map: 'on' }
  const arms = comparisonArms(plan)
  const base = { map: true, learning: {} }
  assert.deepEqual(arms, {
    mind: base,
    map: { ...base, routes: false },
    payoffs: { ...base, payoffs: false },
    'what-if': { ...base, trials: false },
    learning: { ...base, learning: null },
  })
  assert.equal(new Set(Object.values(arms).map((arm) => arm.learning)).size, 5)
  assert.throws(() => comparisonArms({ ...plan, learning: 'off' }), /requires --learning on/)
  for (const ablate of ['map', 'knowledge', 'what-if'])
    assert.throws(() => comparisonArms({ ...plan, ablate, map: 'off' }), /requires --map on/)
  assert.throws(() => comparisonArms({ ...plan, ablate: 'map,map' }), /distinct names/)
  assert.throws(() => comparisonArms({ ...plan, ablate: 'unknown' }), /distinct names/)
})

test('baseline reuse allows a new arm but rejects a new seed order or learning mode', () => {
  const plan = { learning: 'on', map: 'on', courses: 'rising-wolf' }
  const saved = baselineKey(plan, [7, 1])
  assert.equal(baselineKey({ ...plan, workers: '1', ablate: 'map' }, [7, 1]), saved)
  assert.notEqual(baselineKey(plan, [1, 7]), saved)
  assert.notEqual(baselineKey({ ...plan, learning: 'off' }, [7, 1]), saved)
})

test('a public-price route retains the graph and a paced pair cannot reuse unpaced results', () => {
  const plan = { map: 'on', learning: 'off', ablate: 'map,knowledge,repeat' }
  const arms = comparisonArms(plan)
  assert.deepEqual(arms.knowledge, { map: 'blind', learning: null })
  assert.deepEqual(arms.map, { map: true, learning: null, routes: false })
  assert.deepEqual(arms.repeat, arms.mind)
  const keys = ['unpaced', '60', '30'].map((fps) => baselineKey({ ...plan, fps }, [1]))
  assert.equal(new Set(keys).size, 3)
})
