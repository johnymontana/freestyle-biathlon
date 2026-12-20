import test from 'node:test'
import assert from 'node:assert/strict'
import { fly, gradeOf } from '../scripts/flight/pilot.mjs'

// Short legs from each course's pickup keep this fast; pnpm flight:report flies from the base.
const legs = [
  ['pickup-logan-pass', 'hidden-lake-overlook', 1],
  ['pickup-piegan-shoulder', 'drop-piegan-shoulder', 8],
  ['pickup-rising-wolf', 'drop-rising-wolf', 13],
]

for (const [from, to, grade] of legs)
  test(`the test pilot lands at the grade ${grade} drop at B or better under flight rules 1`, (t) => {
    assert.equal(gradeOf(to), grade)
    const result = fly({ from, to, rules: 1 })
    t.diagnostic(JSON.stringify(result))
    assert.equal(result.event, 'arrival')
    assert.ok(['S', 'A', 'B'].includes(result.grade), result.grade)
    assert.equal(result.impacts, 0)
    assert.ok(result.landing > 0 && result.landing <= 240)
  })

test('the same leg flies the same way twice', () => {
  const leg = { from: 'pickup-logan-pass', to: 'hidden-lake-overlook', rules: 1 }
  assert.deepEqual(fly(leg), fly(leg))
})
