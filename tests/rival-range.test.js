import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { makeCourse } from '../src/geo.js'
import { grid, simulate } from '../scripts/relate/heat-runner.mjs'
import { readBands } from '../scripts/relate/quality-gate.mjs'
import { fieldBands, fieldMeasures, rangeVerdicts } from '../scripts/relate/range-gate.mjs'

// Policy v3 at the graded range (#323, #324) at the gate's three courses, against the bands of
// pnpm relate:quality -- --range with no margin (#328). The heats are seeded, so these 16 a course give
// the same figures every run; the gate races 100. A change that moves one out of its band moved the
// field's shooting: run the gate before anything else.
const bands = readBands(fileURLToPath(new URL('../scripts/relate/quality-bands.json', import.meta.url)))
const { range } = bands
const SEEDS = 16

const results = new Map()
function measured(id) {
  if (!results.has(id)) {
    const course = makeCourse(grid, id)
    const { riders, rules, policy, difficulty } = range
    const heats = Array.from(
      { length: SEEDS },
      (_, i) => simulate(course, { seed: i + 1, riders, rules, policy, difficulty }).record,
    )
    results.set(id, { heats, row: fieldMeasures(heats) })
  }
  return results.get(id)
}

for (const id of range.courses)
  test(`policy v3's field at ${id} is inside every band of its grade`, () => {
    const { judged } = rangeVerdicts(fieldBands([measured(id).row], range), bands)
    assert.ok(judged.length >= 7, 'hit rates, times, range share and the leader are all judged')
    for (const m of judged)
      assert.equal(m.status, 'pass', `${m.measure} ${m.value}: ${JSON.stringify(m.band)}`)
  })

test('the field hits less as the grade rises, and less standing than prone', () => {
  const [a, b, c] = range.courses.map((id) => measured(id).row)
  for (const stage of ['prone', 'standing']) assert.ok(a[stage] > b[stage] && b[stage] > c[stage], stage)
  for (const r of [a, b, c]) assert.ok(r.standing < r.prone)
})

// #324: a rider who finishes in the top three has eased and charged at a steep grade, and holding
// fire for the wind is an occasional choice at a windy one, not what every rider does (#328).
test('at a steep grade both approaches reach the podium, and few riders wait for the wind', () => {
  const steep = measured('rising-wolf').row
  assert.ok(steep.easeShare >= 0.2 && steep.easeShare <= 0.8, `ease ${steep.easeShare}`)
  const { heats } = measured('lake-mcdonald')
  const waits = heats.flatMap((h) => h.events.filter((e) => e.kind === 'tactic' && e.tactic === 'wait'))
  const visits = heats.reduce((n, h) => n + h.riders.length * 2, 0)
  assert.ok(waits.length / visits > 0.1 && waits.length / visits < 0.5, `${waits.length} of ${visits}`)
})
