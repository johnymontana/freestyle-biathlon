// The plans that fill-plan.mjs writes are the ones that the gate starts and marks.mjs judges.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fillPlan } from '../scripts/relate/fill-plan.mjs'
import { COMPARISON_COURSES, checkPlan, marksGaps, planCells } from '../scripts/relate/measure-plan.mjs'

const keys = { code: 'c'.repeat(64), race: 'e'.repeat(64) }
const date = '2026-12-23'
const first = (more) => fillPlan('first', { id: 'demo', start: 999000001, date, keys, ...more })

test('the first plan has the registered shape', () => {
  const { plan, entry } = first()
  assert.deepEqual(checkPlan(plan, [entry]), plan)
  assert.deepEqual(marksGaps(plan, [entry]), [])
  assert.equal(planCells(plan).length, 144)
  // The registered mind learns nothing from one heat to the next.
  assert.deepEqual(plan.flags, { learning: 'off' })
  assert.deepEqual([entry.start, entry.seeds, entry.code, entry.race], [999000001, 400, keys.code, keys.race])
  assert.ok(!('after' in entry) && !('reason' in entry))
  const again = first({ after: 'old', reason: 'The runners were lost half way.' })
  assert.ok(checkPlan(again.plan, [again.entry]))
  assert.equal(again.entry.after, 'old')
  assert.throws(() => checkPlan(plan, [first({ after: 'old' }).entry]), /after and reason stand together/)
})

test('the second plan and the 60 fps follow-up fit the first', () => {
  const { entry } = first()
  const cells = [
    { course: 'garden-wall', rules: 2, fps: 'unpaced' },
    { course: 'rising-wolf', rules: 3, fps: 60 },
  ]
  const second = fillPlan('second', { id: 'demo-2', of: 'demo', start: 999000401, date, keys, cells })
  assert.equal(planCells(checkPlan(second.plan, [entry, second.entry])).length, 8)
  assert.equal(second.entry.secondOf, 'demo')
  assert.deepEqual(second.plan.flags, { learning: 'off' })

  const sixty = fillPlan('sixty', { id: 'demo-60', of: 'demo', ledger: [entry] })
  assert.equal(sixty.entry, null)
  assert.deepEqual(sixty.plan.flags, { learning: 'off' })
  assert.equal(planCells(checkPlan(sixty.plan, [entry])).length, 8 * COMPARISON_COURSES.length)
  assert.throws(() => fillPlan('sixty', { id: 'x', of: 'none', ledger: [entry] }), /no entry for plan none/)
  assert.throws(() => fillPlan('third', {}), /first, second or sixty/)
})
