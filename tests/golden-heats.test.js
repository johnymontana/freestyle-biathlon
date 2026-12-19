import test from 'node:test'
import assert from 'node:assert/strict'
import { differences, goldenHeats, regenerate, savedHeats } from '../scripts/relate/golden.mjs'
import { entriesFromPersonas, LIMIT, runHeat } from '../scripts/relate/heat-runner.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { grid } from './grid.js'

test('golden heats match the saved summary for every course', () => {
  const saved = savedHeats()
  assert.deepEqual(Object.keys(saved).sort(), lines.map((l) => l.id).sort(), `courses changed; ${regenerate}`)
  for (const [id, diff] of differences(saved, goldenHeats()))
    assert.fail(`golden heat ${id} differs at ${diff}. If intended, regenerate with: ${regenerate}`)
})

test('a heat that reaches the time limit is refused, not recorded', () => {
  const course = makeCourse(grid, 'logan-pass')
  const field = entriesFromPersonas([{ skill: 0.7, risk: 0.5, aggression: 0.5, accuracy: 0.8, flair: 0.5 }])
  assert.throws(() => runHeat(course, field, { seed: 1, limit: 5 }), /unfinished after 5 s/)
  assert.ok(runHeat(course, field, { seed: 1 }).heat.clock < LIMIT)
})
