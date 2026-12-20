import test from 'node:test'
import assert from 'node:assert/strict'
import { lines, makeCourse } from '../src/geo.js'
import { laneGap } from '../src/heat.js'
import { BANK, SPACING, TARGETS, targetAt } from '../src/marksmanship.js'
import { GRADES, STAGES, rangeSetup } from '../src/range-grades.js'
import {
  ALL_LANES,
  BANK_DISTANCE,
  bankLanes,
  CLEAR,
  EYE,
  LIFT,
  UNIT,
  discRadius,
  laneBank,
  plateSize,
  rangeFrame,
  surfaceAt,
  toCourse,
} from '../src/range-bank.js'
import { placements } from '../src/venue.js'
import { grid } from './grid.js'

const courses = lines.map(({ id }) => makeCourse(grid, id))

test('every course has a graded bank 50 m from each stop, down the course', () => {
  assert.equal(courses.length, 13)
  for (const course of courses)
    for (const i of [0, 1]) {
      const f = rangeFrame(course, i)
      assert.ok(Math.abs(Math.hypot(f.bank.x - f.p.x, f.bank.z - f.p.z) - BANK_DISTANCE) < 1e-9, course.id)
      // Toward the course 50 m on: the bank stands over the course, near its centre line.
      const at = toCourse(course, f.bank, f.d + BANK_DISTANCE)
      assert.ok(Math.abs(at.x) < 6, `${course.id} range ${i + 1}: ${at.x.toFixed(2)} m off the line`)
    }
})

// An independent check of the line of sight, four times finer than laneBank samples it: the snow
// (and any tree island's crown) stays at least two thirds of CLEAR under every line from each eye
// to both ends and the middle of the plate's lower edge, for every lane a field can use.
test('the line of sight from 1.6 m and 0.4 m clears the snow on every course and lane', () => {
  const half = (plateSize(1).width / 2) * UNIT
  for (const course of courses)
    for (const i of [0, 1]) {
      const f = rangeFrame(course, i)
      for (const x of ALL_LANES) {
        const lane = laneBank(course, i, x, f)
        assert.ok(lane.bottom >= lane.ground + LIFT - 1e-9)
        for (const stage of STAGES) {
          const eye = lane.eye[stage]
          assert.ok(Math.abs(eye.y - surfaceAt(course, f.d, x) - EYE[stage]) < 1e-9)
          for (const side of [-1, 0, 1]) {
            const to = {
              x: lane.under.x + f.right.x * half * side,
              z: lane.under.z + f.right.z * half * side,
            }
            const len = Math.hypot(to.x - eye.x, to.z - eye.z)
            let guess = f.d
            for (let s = 0.5; s < len; s += 0.25) {
              const t = s / len
              const p = toCourse(
                course,
                { x: eye.x + (to.x - eye.x) * t, z: eye.z + (to.z - eye.z) * t },
                guess,
              )
              guess = p.d
              const line = eye.y + (lane.bottom - eye.y) * t
              const gap = line - surfaceAt(course, p.d, p.x)
              assert.ok(
                gap > (2 * CLEAR) / 3,
                `${course.id} range ${i + 1} lane ${x} ${stage}: ${gap.toFixed(3)} m at ${s.toFixed(1)} m`,
              )
              // The forest keeps 10.8 m clear of the course line (src/botany.js), so no tree off
              // the piste stands in the way.
              assert.ok(
                Math.abs(p.x) < 10.8,
                `${course.id} range ${i + 1} lane ${x}: ${p.x.toFixed(2)} m across`,
              )
            }
          }
        }
      }
    }
})

test('a drawn disc is the hit disc at every grade and stage', () => {
  for (const course of courses)
    for (const stage of STAGES) {
      const setup = rangeSetup(course, stage)
      const radius = setup.radius
      // The drawn radius in metres is the hit radius in target units at the bank's scale.
      assert.ok(Math.abs(discRadius(setup) - radius * UNIT) < 1e-12)
      // A shot just inside the drawn edge hits; just outside it misses.
      for (const [n, t] of TARGETS.entries()) {
        const edge = discRadius(setup) / UNIT
        assert.equal(targetAt({ x: t.x + edge * 0.999, y: 0 }, radius), n)
        assert.equal(targetAt({ x: t.x, y: -edge * 1.001 }, radius), -1)
      }
    }
})

test('each plate holds its five discs apart and fits its lane', () => {
  for (const row of GRADES)
    for (const radius of Object.values(row.radius)) {
      const plate = plateSize(radius)
      assert.ok(SPACING > 2 * radius, `grade ${row.grade}`)
      assert.ok(plate.width / 2 >= TARGETS[4].x + radius)
      // Plates of neighbouring lanes never touch.
      assert.ok(plate.width * UNIT < laneGap - 0.3)
      // The aim may still wander off the plate's ends, where a shot misses.
      assert.ok(BANK.x > TARGETS[4].x + radius)
    }
  // 1.5 times the real 22.5 mm prone radius at grade 13, so its standing radius is near 1.5
  // times the real 57.5 mm too.
  const top = GRADES.at(-1).radius
  assert.ok(Math.abs(top.prone * UNIT - 1.5 * 0.0225) < 1e-12)
  assert.ok(Math.abs((top.standing * UNIT) / 0.0575 - 1.5) < 0.05)
})

test("the bank has a plate at each of the venue's mats, and no 10 m shelter in the way", () => {
  const course = courses[0]
  for (let field = 1; field <= 8; field++) {
    const graded = placements(course, field, true, true).filter((s) => s.name.startsWith('range'))
    for (const site of graded) {
      const mats = site.items.filter((it) => it.piece === 'RangeMat').map((it) => it.x)
      assert.deepEqual(bankLanes(field), mats)
      assert.ok(!site.items.some((it) => it.piece === 'TargetShelter'))
    }
    for (const x of bankLanes(field)) assert.ok(ALL_LANES.includes(x))
  }
  // Range 1 keeps its shelter.
  const old = placements(course, 8).filter((s) => s.name.startsWith('range'))
  for (const site of old) assert.ok(site.items.some((it) => it.piece === 'TargetShelter'))
})
