import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { lines } from '../src/geo.js'
import {
  COURSE_GRADES,
  GRADES,
  HEAT_CLOCK,
  STAGES,
  checkGrades,
  gradeOf,
  rangeSetup,
  stageOf,
} from '../src/range-grades.js'

// Course order by permanent run number: the order of the Tour and of Next course.
const byRun = lines.toSorted((a, b) => a.run - b.run)
const pairs = GRADES.slice(1).map((row, i) => [GRADES[i], row])

test('every course has a grade: runs 1 to 13 take one each in order, and a later run shares one', () => {
  checkGrades(lines)
  const grades = byRun.filter((c) => c.run <= 13).map((c) => gradeOf(c).grade)
  assert.deepEqual(
    grades,
    [...Array(13)].map((_, i) => i + 1),
  )
  assert.equal(gradeOf('iceberg-lake'), gradeOf('piegan-shoulder'))
  assert.equal(new Set(Object.values(COURSE_GRADES)).size, GRADES.length)
  assert.deepEqual(Object.keys(COURSE_GRADES).toSorted(), lines.map((l) => l.id).toSorted())
  GRADES.forEach((row, i) => assert.equal(row.grade, i + 1))
  assert.equal(gradeOf('logan-pass'), gradeOf(byRun[0]))
})

test('no value gets easier from one grade to the next', () => {
  for (const [a, b] of pairs) {
    const at = 'grade ' + b.grade
    // Radii, breath window, spares and clock never rise.
    assert.ok(b.radius.standing <= a.radius.standing, at)
    assert.ok(b.radius.prone <= a.radius.prone, at)
    assert.ok(b.breath <= a.breath, at)
    assert.ok(b.spares <= a.spares, at)
    assert.ok(b.clock <= a.clock, at)
    assert.ok(b.zero <= a.zero, at + ' zero')
    // Motion, wind and bolt never fall.
    assert.ok(b.motion >= a.motion, at)
    for (const k of ['mean', 'gust', 'swirl']) assert.ok(b.wind[k] >= a.wind[k], at + ' wind ' + k)
    assert.ok(b.bolt >= a.bolt, at)
  }
})

test('each row is complete, in range and names what is new', () => {
  for (const row of GRADES) {
    const at = 'grade ' + row.grade
    assert.ok(Object.isFrozen(row) && Object.isFrozen(row.radius) && Object.isFrozen(row.wind), at)
    assert.ok(row.radius.prone < row.radius.standing && row.radius.prone > 0, at)
    for (const k of ['mean', 'gust', 'swirl']) assert.ok(row.wind[k] >= 0 && row.wind[k] <= 1, at)
    assert.ok(row.zero >= 0 && row.zero <= 1, at)
    assert.ok(['auto', 'hand'].includes(row.load), at)
    assert.ok(['full', 'half', 'touch', 'off'].includes(row.assist), at)
    assert.ok(Number.isInteger(row.spares) && row.spares >= 0, at)
    assert.match(row.intro, /\S/, at)
  }
  assert.equal(GRADES[0].clock, 26)
  assert.equal(GRADES[12].clock, 20)
  assert.ok(HEAT_CLOCK > GRADES[0].clock)
  // The table's ends, as #306 sets them.
  assert.deepEqual([GRADES[0].radius.standing, GRADES[0].radius.prone], [1, 0.7])
  assert.deepEqual([GRADES[12].radius.standing, GRADES[12].radius.prone], [0.5, 0.2])
  // The sight is zeroed to grade 5, half zeroed to grade 8 and the player's from grade 9 (#315, #328).
  assert.deepEqual(
    GRADES.map((row) => row.zero),
    [1, 1, 1, 1, 1, 0.5, 0.5, 0.5, 0, 0, 0, 0, 0],
  )
})

test('rangeSetup picks the stage radius; unknown courses and stages throw', () => {
  const prone = rangeSetup('rising-wolf', 0)
  const standing = rangeSetup({ id: 'rising-wolf' }, 'standing')
  assert.deepEqual([prone.stage, prone.radius], ['prone', 0.2])
  assert.deepEqual([standing.stage, standing.radius], ['standing', 0.5])
  assert.equal(prone.grade, 13)
  assert.deepEqual(
    STAGES.map((s, i) => stageOf(i)),
    ['prone', 'standing'],
  )
  assert.throws(() => gradeOf({ id: 'new-course', run: 14 }), /no range grade/)
  assert.throws(() => rangeSetup('logan-pass', 2), /stage/)
  assert.throws(() => rangeSetup('logan-pass', 'kneeling'), /stage/)
})

test('range-grades.js stays free of three, the DOM and audio, and never reads difficulty', () => {
  const source = readFileSync(new URL('../src/range-grades.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /^import /m)
  assert.doesNotMatch(source, /document|window|Math\.random|\.difficulty/)
})
