// A guard for tests that set up a pursuit: its previous heat would race the test's seed plus 100000,
// which is held out of all tuning. With it a fault that asks for that heat fails and races nothing.
import assert from 'node:assert/strict'
import { Heat } from '../src/heat.js'

const HELD_OUT = 100001

// Fails test `t` as soon as a heat of a held-out seed is made. -> the mock, whose callCount() is the
// number of heats made since.
export function forbidHeldOut(t) {
  const { grid } = Heat.prototype
  const { mock } = t.mock.method(Heat.prototype, 'grid', function (seed) {
    assert.ok(seed < HELD_OUT, `made a heat of held-out seed ${seed}`)
    return grid.call(this, seed)
  })
  return mock
}
