// A guard for tests that must race no heat but their own. A pursuit that does not start from par first races
// a previous heat, on its seed plus 100000: with the guard, a fault that asks for one fails and races nothing.
import assert from 'node:assert/strict'
import { Heat } from '../src/heat.js'

// Fails test `t` as soon as a heat of a seed not in `seeds` is made. -> the mock, whose callCount() is the
// number of heats made since.
export function onlySeeds(t, ...seeds) {
  assert.ok(seeds.length, 'name the seeds of the test')
  const { grid } = Heat.prototype
  const { mock } = t.mock.method(Heat.prototype, 'grid', function (seed) {
    assert.ok(seeds.includes(seed), `made a heat of seed ${seed}, not of ${seeds.join(' or ')}`)
    return grid.call(this, seed)
  })
  return mock
}
