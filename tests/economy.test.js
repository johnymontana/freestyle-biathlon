import assert from 'node:assert/strict'
import test from 'node:test'
import { airValue, chainFactor, decayFor, gainOf, moveFactor, signatureSet } from '../src/economy.js'
import { comboScore, moves } from '../src/freestyle.js'
import { RULES } from '../src/race.js'
import { compare } from '../scripts/relate/strategies.mjs'

test('economy v2 with no hold, decay or chain scores as comboScore does', () => {
  for (const types of [['spin'], ['cork', 'grab'], ['flip', 'flip', 'rodeo']])
    for (const stomp of [false, true])
      assert.equal(
        airValue(
          types.map((type) => ({ type })),
          stomp,
        ).score,
        comboScore(types, stomp),
      )
})

test('gain follows difficulty inside its bounds, and holds, tweaks and wind pay more', () => {
  assert.equal(gainOf('flip'), 12)
  assert.equal(gainOf('cork'), 20)
  assert.ok(gainOf('spin') < gainOf('rodeo'))
  assert.ok(gainOf('double') > 20, 'signatures have no cap')
  const plain = moveFactor({ type: 'grab' })
  const held = moveFactor({ type: 'grab', hold: 0.5 })
  const capped = moveFactor({ type: 'grab', hold: 3 })
  const tweaked = moveFactor({ type: 'grab', hold: 1, tweakTime: 1 })
  assert.deepEqual(plain, { score: 1, boost: 1 })
  assert.equal(held.score, 1.5)
  assert.equal(capped.score, 2)
  assert.equal(tweaked.score, 2.5)
  assert.equal(moveFactor({ type: 'spin', wind: 1 }).score, 1.2)
})

test('repeats decay to a floor and the chain multiplies', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 9].map(decayFor),
    [1, 0.8, 0.6, 0.4, 0.4, 0.4].map((x) => x),
  )
  assert.deepEqual([0, 1, 2, 5].map(chainFactor), [1, 1, 1.25, 2])
  const counts = new Map([['cork', 2]])
  const fresh = airValue([{ type: 'cork' }], false, { decay: true })
  const stale = airValue([{ type: 'cork' }], false, { decay: true, counts })
  assert.equal(stale.score, Math.round(fresh.score * 0.6))
  assert.equal(airValue([{ type: 'cork' }], false, { level: 5 }).score, moves.cork.score * 2)
  assert.deepEqual(signatureSet('nobody'), signatureSet())
  assert.equal(new Set(signatureSet('cascade')).size, 4)
})

test('the balanced strategy is fastest on Logan Pass and Rising Wolf under the newest rules', () => {
  for (const { course, best, rows } of compare(['logan-pass', 'rising-wolf'], {
    seeds: 4,
    rules: RULES.at(-1),
  }))
    assert.equal(best, 'balanced', `${course}: ${JSON.stringify(rows)}`)
})
