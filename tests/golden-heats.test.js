import test from 'node:test'
import assert from 'node:assert/strict'
import {
  differences,
  formatHeatsFor,
  goldenHeats,
  goldenSets,
  regenerate,
  savedHeats,
} from '../scripts/relate/golden.mjs'
import { entriesFromPersonas, LIMIT, runHeat } from '../scripts/relate/heat-runner.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { grid } from './grid.js'

// Rules 2 adds a Logan Pass heat in each other event format: the pursuit (#144) and #193's. Policy
// v2 keeps only the pursuit.
const expected = (rules, policy) =>
  [...lines.map((l) => l.id), ...formatHeatsFor(rules, policy).map((f) => `logan-pass-${f}`)].sort()

// Rules 1 and 2 on the baseline field, and policy v2 under rules 2 (#152).
for (const { rules, policy } of goldenSets) {
  const name = `rules ${rules}` + (policy === 'baseline' ? '' : `, policy ${policy}`)
  test(`golden heats under ${name} match the saved summary for every course`, () => {
    const saved = savedHeats(rules, policy)
    assert.deepEqual(Object.keys(saved).sort(), expected(rules, policy), `courses changed; ${regenerate}`)
    for (const [id, diff] of differences(saved, goldenHeats(rules, policy)))
      assert.fail(
        `golden heat ${id} under ${name} differs at ${diff}. If intended, regenerate with: ${regenerate}`,
      )
  })
}

test('rules 1 golden heats have no falls', () => {
  for (const [id, heat] of Object.entries(savedHeats('1'))) assert.equal(heat.events.fall, undefined, id)
})

test('a heat that reaches the time limit is refused, not recorded', () => {
  const course = makeCourse(grid, 'logan-pass')
  const field = entriesFromPersonas([{ skill: 0.7, risk: 0.5, aggression: 0.5, accuracy: 0.8, flair: 0.5 }])
  assert.throws(() => runHeat(course, field, { seed: 1, limit: 5 }), /unfinished after 5 s/)
  assert.ok(runHeat(course, field, { seed: 1 }).heat.clock < LIMIT)
})
