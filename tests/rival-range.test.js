import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { makeCourse } from '../src/geo.js'
import { grid, simulate } from '../scripts/relate/heat-runner.mjs'
import { readBands } from '../scripts/relate/quality-gate.mjs'
import { fieldBands, fieldMeasures, rangeVerdicts } from '../scripts/relate/range-gate.mjs'

// Policy v3 at the graded range (#323, #324) at the gate's three courses, against the bands of
// pnpm relate:quality -- --range (#328). The gate races 100 heats a course and holds the bands as
// they stand. These 16 are seeded too, but few: a tuning that leaves the field inside its bands can
// still move their figures across an edge. So each band is wider here by MARGIN, about two standard
// deviations of the measure between sets of 16 heats (20 sets a course, 2026-12-22). A failure is
// more than that noise: run the gate.
const bands = readBands(fileURLToPath(new URL('../scripts/relate/quality-bands.json', import.meta.url)))
const { range } = bands
const SEEDS = 16
// The measures with no margin, the times, sit well inside their bands and barely vary.
const MARGIN = { prone: 3, standing: 3, rangeShare: 0.03, leaderWins: 0.2, easeShare: 0.1, spread: 5 }
const widen = ({ measure, band, ...m }) => {
  const by = MARGIN[measure] ?? 0
  const wide = { ...band }
  if (band.min !== undefined) wide.min = band.min - by
  if (band.max !== undefined) wide.max = band.max + by
  return { ...m, measure, band: wide }
}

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
  test(`policy v3's field at ${id} is inside every band of its grade, give or take ${SEEDS} heats' noise`, () => {
    const { judged } = rangeVerdicts(fieldBands([measured(id).row], range).map(widen), bands)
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
