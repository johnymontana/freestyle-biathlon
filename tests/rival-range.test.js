import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCourse } from '../src/geo.js'
import { gradeOf } from '../src/range-grades.js'
import { heatSetup, runHeat } from '../scripts/relate/heat-runner.mjs'
import { grid } from './grid.js'

// Policy v3 at the graded range (#323): a table-driven check of the field's hit rate by grade and
// stage, and of the time a rival spends at a range. The bands are #323's over 100 seeded heats a
// course (scripts measure those); these few heats allow a margin either side for the small sample.
const BANDS = {
  // grade band: [prone, standing], each [low, high] in percent of shots
  low: [
    [88, 94],
    [84, 90],
  ],
  mid: [
    [84, 90],
    [78, 86],
  ],
  high: [
    [78, 86],
    [68, 80],
  ],
}
const bandOf = (grade) => (grade <= 4 ? 'low' : grade <= 9 ? 'mid' : 'high')
const MARGIN = 4
const SEEDS = [1, 2, 3, 4]

// Shots, hits and seconds at each range of every rider over SEEDS on a course.
function shooting(id) {
  const course = makeCourse(grid, id)
  const tally = { prone: [0, 0], standing: [0, 0] }
  const times = []
  for (const seed of SEEDS) {
    const setup = heatSetup(course, { seed, riders: 8, rules: '3', policy: 'v3', difficulty: 'normal' })
    const at = new Map()
    runHeat(course, setup.make(), {
      seed,
      rules: '3',
      start: setup.start,
      ...setup.options,
      each: (h) => {
        for (const r of h.riders) {
          const race = r.race
          const s = at.get(r) ?? {}
          if (race.phase === 'range' && s.phase !== 'range')
            Object.assign(s, { enter: h.clock, fired: race.fired, hits: race.hits, stage: race.stage })
          if (race.phase !== 'range' && s.phase === 'range') {
            tally[s.stage][0] += race.fired - s.fired
            tally[s.stage][1] += race.hits - s.hits
            times.push(h.clock - s.enter)
          }
          s.phase = race.phase
          at.set(r, s)
        }
      },
    })
  }
  const rate = ([shots, hits]) => (100 * hits) / shots
  return { prone: rate(tally.prone), standing: rate(tally.standing), times }
}

const results = new Map()
const measured = (id) => results.get(id) ?? results.set(id, shooting(id)).get(id)

for (const id of ['logan-pass', 'lake-mcdonald', 'rising-wolf'])
  test(`policy v3's field hits within #323's band for ${id}'s grade, prone and standing`, () => {
    const { grade } = gradeOf(id)
    const [prone, standing] = BANDS[bandOf(grade)]
    const got = measured(id)
    for (const [stage, [lo, hi]] of [
      ['prone', prone],
      ['standing', standing],
    ])
      assert.ok(
        got[stage] >= lo - MARGIN && got[stage] <= hi + MARGIN,
        `grade ${grade} ${stage} ${got[stage].toFixed(1)}% outside ${lo} to ${hi}`,
      )
    // A rival spends 9 to 26 s at a range (#323).
    for (const t of got.times) assert.ok(t >= 9 && t <= 26, `range time ${t.toFixed(1)} s`)
  })

test('the field hits less as the grade rises, and less standing than prone', () => {
  const [a, b, c] = ['logan-pass', 'lake-mcdonald', 'rising-wolf'].map(measured)
  for (const stage of ['prone', 'standing']) assert.ok(a[stage] > b[stage] && b[stage] > c[stage], stage)
  for (const r of [a, b, c]) assert.ok(r.standing < r.prone)
})
