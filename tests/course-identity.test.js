import assert from 'node:assert/strict'
import test from 'node:test'
import { courseFromSearch, nextCourse, personalBest, validateCourses } from '../src/course-identity.js'
import { readGhost, recordKey, saveGhost } from '../src/formats.js'
import { lines, makeCourse } from '../src/geo.js'
import { checkGrades } from '../src/range-grades.js'
import { grid } from './grid.js'
import { store } from './storage.js'

// This fixture preserves the original numeric links and storage slots independently
// of menu order and future courses. Its order is part of the compatibility test.
const published = [
  ['logan-pass', 'divide', true],
  ['hidden-lake', 'divide', true],
  ['reynolds-creek', 'divide', false],
  ['many-glacier', 'many', false],
  ['two-medicine', 'two', false],
  ['bowman-lake', 'bowman', true],
  ['lake-mcdonald', 'mcdonald', true],
  ['piegan-shoulder', 'divide', false],
  ['numa-woods', 'bowman', true],
  ['josephine-bowl', 'many', false],
  ['garden-wall', 'divide', true],
  ['mount-brown', 'mcdonald', true],
  ['rising-wolf', 'two', false],
  ['iceberg-lake', 'iceberg', false],
]
// Fork types per leg (#151). Changing one changes the race on that course, so it is pinned.
const branches = {
  'logan-pass': ['shortcut', 'air', 'safe'],
  'hidden-lake': ['shortcut', 'safe', 'shortcut'],
  'reynolds-creek': ['air', 'shortcut', 'safe'],
  'many-glacier': ['shortcut', 'safe', 'air'],
  'two-medicine': ['safe', 'air', 'shortcut'],
  'bowman-lake': ['air', 'safe', 'shortcut'],
  'lake-mcdonald': ['shortcut', 'air', 'safe'],
  'piegan-shoulder': ['shortcut', 'safe', 'air'],
  'numa-woods': ['air', 'shortcut', 'safe'],
  'josephine-bowl': ['shortcut', 'air', 'safe'],
  'garden-wall': ['air', 'shortcut', 'safe'],
  'mount-brown': ['safe', 'shortcut', 'air'],
  'rising-wolf': ['shortcut', 'safe', 'air'],
  'iceberg-lake': ['air', 'shortcut', 'safe'],
}

test('every course keeps its fork branches, with at least two risky ones', () => {
  for (const [id] of published) {
    const c = makeCourse(grid, id)
    assert.deepEqual(
      c.glades.map((g) => g.type),
      branches[id],
      id,
    )
    assert.ok(c.glades.filter((g) => g.type !== 'safe').length >= 2, id)
  }
  assert.throws(() => validateCourses([{ id: 'odd', run: 1, branches: ['ramp'] }]), /branches/)
})

const reordered = [{ id: 'new-course', run: 99 }, ...lines.toReversed()]

test('published course links, old score slots and landscape seeds survive a new menu order', () => {
  const storage = store()
  for (const [slot] of published.entries()) storage.setItem('rush.best.' + slot, 1000 + slot)
  for (const [slot, [id, region, west]] of published.entries()) {
    const run = slot + 1
    const line = courseFromSearch(reordered, '?run=' + run)
    assert.equal(line.id, id)
    assert.equal(line.run, run)
    assert.equal(courseFromSearch(reordered, '?run=' + id), line)
    const c = makeCourse(grid, line.id)
    assert.equal(makeCourse(grid, slot).id, id)
    assert.deepEqual([c.seed, c.region, c.west], [slot, region, west])
    assert.equal(c.glades[0].side, slot % 2 === 0 ? -1 : 1)
    assert.equal(personalBest(c, 0, storage), 1000 + slot)
    assert.equal(storage.getItem('rush.best.' + id), String(1000 + slot))
    assert.equal(storage.getItem('rush.best.' + slot), String(1000 + slot))
  }
})

test('unknown runs open Logan Pass and progression follows the menu, including wraparound', () => {
  for (const search of ['', '?run=', '?run=-1', '?run=0', '?run=2.5', '?run=unknown']) {
    assert.equal(courseFromSearch(reordered, search).id, 'logan-pass')
  }
  assert.equal(courseFromSearch(reordered, '?other=1&run=08').id, 'piegan-shoulder')
  const menu = [reordered[0], courseFromSearch(lines, '?run=1'), courseFromSearch(lines, '?run=13')]
  assert.equal(nextCourse(menu, menu[0]), menu[1])
  assert.equal(nextCourse(menu, menu[1]), menu[2])
  assert.equal(nextCourse(menu, menu[2]), menu[0])
})

test('IDs and permanent run numbers must be unique and cannot be confused with each other', () => {
  validateCourses(reordered)
  const first = lines[0]
  for (const id of [first.id, '17', '', undefined]) {
    assert.throws(() => validateCourses([first, { id, run: 100 }]), /course ID/)
  }
  for (const run of [first.run, 0, 1.1, undefined]) {
    assert.throws(() => validateCourses([first, { id: 'valid-id', run }]), /run number/)
  }
})

test('every course has a range grade, and a course added without one fails (ADR 0050)', () => {
  checkGrades(lines)
  assert.throws(() => checkGrades(reordered), /new-course has no range grade/)
})

test('the legacy run-number best reads under rules 1 only, and no record overwrites another (#259)', () => {
  const course = courseFromSearch(reordered, '?run=1')
  const storage = store({ 'rush.best.0': '4200' })
  assert.equal(personalBest(recordKey({ course, rules: '1' }), 0, storage), 4200)
  assert.equal(personalBest(recordKey({ course, rules: '2' }), 0, storage), 0)
  // A rules 2 Race best, a rules 1 Race best and a Time Challenge ghost each keep their own key.
  personalBest(recordKey({ course, rules: '2' }), 9000, storage)
  personalBest(recordKey({ course }), 5000, storage)
  saveGhost(storage, course.id, { times: [0, 30, 60] })
  personalBest(recordKey({ course, format: 'time' }), 3000, storage)
  assert.equal(storage.getItem('rush.best.logan-pass.rules2'), '9000')
  assert.equal(storage.getItem('rush.best.logan-pass'), '5000')
  assert.equal(storage.getItem('rush.best.logan-pass.time'), '3000')
  assert.deepEqual(readGhost(storage, course.id).times, [0, 30, 60])
})

test('migration keeps the highest score across versions and returns the previous best on finish', () => {
  const course = courseFromSearch(reordered, '?run=13')
  const legacy = 'rush.best.12'
  const key = 'rush.best.rising-wolf'
  const storage = store({ [legacy]: '1400', [key]: '2000' })
  assert.equal(personalBest(course, 1000, storage), 2000)
  assert.equal(storage.getItem(key), '2000')
  assert.equal(personalBest(course, 3200, storage), 2000)
  assert.equal(storage.getItem(key), '3200')
  assert.equal(storage.getItem(legacy), '1400')
  storage.setItem(legacy, '3500')
  assert.equal(personalBest(course, 2500, storage), 3500)
  assert.equal(storage.getItem(key), '3500')
  assert.equal(storage.getItem('rush.best.logan-pass'), null)
})

test('missing, invalid or read-only storage cannot block a race or erase a readable best', () => {
  const course = courseFromSearch(lines, '?run=logan-pass')
  const storage = store({ 'rush.best.0': '5100', 'rush.best.logan-pass': 'Infinity' })
  storage.setItem = () => {
    throw new Error('quota exceeded')
  }
  assert.equal(personalBest(course, 6200, storage), 5100)
  storage.getItem = () => {
    throw new Error('storage disabled')
  }
  assert.equal(personalBest(course, 0, storage), 0)
})

test('circuit tiers and medals are keyed by permanent course id, never by run or order', async () => {
  const { TIERS, tierOf } = await import('../src/circuit.js')
  const ids = new Set(lines.map((l) => l.id))
  for (const tier of TIERS) for (const id of tier.courses) assert.ok(ids.has(id), id)
  // A course keeps its tier whatever the menu order: the table names ids only.
  for (const line of lines.toReversed()) assert.ok(tierOf(line.id) >= 0, line.id)
  assert.equal(tierOf(String(lines[0].run)), -1)
})
