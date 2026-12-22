import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { TARGETS } from '../src/marksmanship.js'
import { COURSE_GRADES } from '../src/range-grades.js'
import {
  PULSES,
  courseOfGrade,
  groupSize,
  openGrades,
  practiceRace,
  practiceRun,
  practiceStats,
} from '../src/practice.js'
import { cardDue, cardKey, cardHtml, allCards } from '../src/range-cards.js'
import { grid } from './grid.js'

// Seeded randomness so each run of a test is the same.
function seeded(seed = 1) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}
// Steps a practice run, aiming at the next standing target and firing whenever the rifle is ready.
function shoot(run, seconds, breath = false) {
  const race = run.race
  const keys = new Set(breath ? ['ShiftLeft'] : [])
  for (let t = 0; t < seconds; t += 1 / 120) {
    const i = race.targets?.indexOf(false) ?? 0
    run.update(1 / 120, keys, 0, { to: TARGETS[i < 0 ? 0 : i], fire: race.canFire })
  }
}

test('each grade has a course for practice, by the permanent grade table', () => {
  // A later course that shares a grade leaves practice on the grade's first course.
  const shared = { 'iceberg-lake': 'piegan-shoulder' }
  for (const [id, grade] of Object.entries(COURSE_GRADES))
    assert.equal(courseOfGrade(grade), shared[id] ?? id)
  assert.throws(() => courseOfGrade(14))
})

test('practice opens the grades reached and the next, and grade 1 on a fresh profile', () => {
  assert.deepEqual(openGrades({}), [1])
  assert.deepEqual(openGrades({ 'logan-pass': 900 }), [1, 2])
  assert.deepEqual(openGrades({ 'many-glacier.rules1b': 1, 'hidden-lake.time': 2 }), [1, 2, 3, 4, 5])
  assert.equal(openGrades({ 'rising-wolf.rules3.zeroed': 5 }).length, 13)
})

test('a practice race starts at the chosen range, stage and pulse, with no held misses', () => {
  const course = makeCourse(grid, courseOfGrade(6))
  for (const stage of [0, 1])
    for (const pulse of Object.keys(PULSES)) {
      const race = practiceRace({ course, stage, pulse }, () => {}, seeded(stage + 1))
      assert.equal(race.phase, 'range')
      assert.equal(race.next, stage)
      assert.equal(race.d, course.ranges[stage])
      assert.equal(race.stage, stage ? 'standing' : 'prone')
      assert.equal(race.bpm, PULSES[pulse])
      assert.equal(race.rules, '1b')
      assert.equal(race.missPenalty, 0)
      assert.equal(race.setup.grade, 6)
    }
})

test('practice shoots unlimited sets, keeping every shot, the hit rate and the group', () => {
  const course = makeCourse(grid, courseOfGrade(1))
  const setup = { course, stage: 0, pulse: 'rested' }
  const run = practiceRun(
    practiceRace(setup, () => {}, seeded(3)),
    setup,
  )
  shoot(run, 60, true)
  assert.ok(run.sets.length >= 3, 'several sets in a minute: ' + run.sets.length)
  // Every set starts fresh at the same range, and the race never leaves it or finishes.
  assert.equal(run.race.phase, 'range')
  assert.equal(run.race.next, 0)
  const stats = run.stats
  assert.equal(stats.shots, run.race.fired)
  assert.equal(stats.hits, run.race.hits)
  assert.ok(stats.rate > 0 && stats.rate <= 1)
  assert.ok(stats.group > 0)
  for (const set of run.sets) assert.ok(set.hits <= 5 && set.shots.length >= set.hits)
  assert.match(run.line(), /^Practice · Prone · set \d+ · \d+\/\d+ hits \(\d+%\) · group \d+ mm$/)
})

test('the practice Race is the graded range itself: the same seed shoots the same shots', () => {
  const course = makeCourse(grid, courseOfGrade(9))
  const runOnce = () => {
    const setup = { course, stage: 1, pulse: 'race', weather: 2 }
    const run = practiceRun(
      practiceRace(setup, () => {}, seeded(7)),
      setup,
    )
    shoot(run, 20)
    return run.sets.flatMap((s) => s.shots)
  }
  assert.deepEqual(runOnce(), runOnce())
})

test('each set draws its own hold and shots, and the same first seed gives the same sets', () => {
  const course = makeCourse(grid, courseOfGrade(9))
  const setup = { course, stage: 0, pulse: 'race' }
  // The aim held still through three sets, so only the draws move the sight.
  const holds = () => {
    const race = practiceRace(setup, () => {}, seeded(11))
    const run = practiceRun(race, setup)
    const sets = []
    for (let k = 0; k < 3; k++) {
      const seed = race.rangeSeed
      const path = []
      for (let i = 0; i < 240; i++) {
        run.update(1 / 120, new Set(), 0, { to: TARGETS[0], fire: false })
        path.push([race.shooting.hold.x, race.shooting.hold.y])
      }
      sets.push({ seed, path })
      while (run.sets.length === k) run.update(1 / 120, new Set(), 0, { to: TARGETS[0], fire: race.canFire })
    }
    return sets
  }
  const sets = holds()
  assert.equal(new Set(sets.map((s) => s.seed)).size, 3)
  assert.notDeepEqual(sets[0].path, sets[1].path)
  assert.notDeepEqual(sets[1].path, sets[2].path)
  assert.deepEqual(holds(), sets)
})

test('a group is the widest spread of the shots about their targets', () => {
  assert.equal(groupSize([]), 0)
  assert.equal(groupSize([{ x: TARGETS[1].x + 0.1, y: 0 }]), 0)
  const g = groupSize([
    { x: TARGETS[0].x + 0.3, y: 0 },
    { x: TARGETS[4].x - 0.3, y: 0.4 },
  ])
  assert.ok(Math.abs(g - Math.hypot(0.6, 0.4)) < 1e-9)
  const s = practiceStats([
    {
      hits: 2,
      shots: [
        { x: 0, y: 0 },
        { x: 0.2, y: 0 },
        { x: 4, y: 3 },
      ],
    },
    { hits: 0, shots: [] },
  ])
  assert.equal(s.shots, 3)
  assert.equal(s.hits, 2)
  assert.equal(s.sets, 2)
})

// The range card (#325): on Bowman Lake, grade 6, it is due at the first range and not at the
// second, once per profile.
test('the grade 6 card is due once on Bowman Lake and not on a second run', () => {
  const course = makeCourse(grid, 'bowman-lake')
  const onboarding = {}
  const reach = (stage) => {
    const race = new Race(course, () => {}, seeded(2), { rules: '1b' })
    race.phase = 'ski'
    race.next = stage
    race.enterRange()
    return race
  }
  const first = reach(0)
  assert.equal(cardDue(first, onboarding), 6)
  onboarding[cardKey(6)] = true
  assert.equal(cardDue(reach(0), onboarding), null, 'a second run shows no card')
  assert.equal(cardDue(reach(1), {}), null, 'never on the second range')
  // Not under the old range, nor in practice.
  const old = new Race(course, () => {}, seeded(2), { rules: '1' })
  old.phase = 'ski'
  old.enterRange()
  assert.equal(cardDue(old, {}), null)
  assert.equal(cardDue(practiceRace({ course, stage: 0 }), {}), null)
  assert.match(cardHtml(6), /half zeroed for the wind: click the rest yourself/)
  for (let g = 1; g <= 13; g++) assert.match(allCards(), new RegExp('<b>' + g + ' · '))
})
