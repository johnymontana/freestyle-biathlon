// The graded range's reference shooters (scripts/relate/shooter.mjs), their quality bands and the
// balance report's tables (#328).
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { makeCourse } from '../src/geo.js'
import { grid, heatSetup, linesFor, runHeat, simulate } from '../scripts/relate/heat-runner.mjs'
import { checkBands, readBands } from '../scripts/relate/quality-gate.mjs'
import { rangeVerdicts, riseOf, shooterMeasures, shooterRows } from '../scripts/relate/range-gate.mjs'
import { CAUSES, rangeRows, rivalCause, summarise } from '../scripts/relate/range-measures.mjs'
import { player } from '../scripts/relate/players.mjs'
import { challengePar, parMarkTime, parMedal } from '../src/formats.js'
import { PRESETS, referenceLogs, shootRange, shooterOf } from '../scripts/relate/shooter.mjs'

const bands = readBands(fileURLToPath(new URL('../scripts/relate/quality-bands.json', import.meta.url)))
const courses = new Map()
const courseOf = (id) => courses.get(id) ?? courses.set(id, makeCourse(grid, id)).get(id)

test('the reference shooters meet the progression, fairness and pace bands', () => {
  const rows = shooterRows(referenceLogs(courseOf, { seeds: 40 }))
  const { judged } = rangeVerdicts(shooterMeasures(rows, bands.range.shooters), bands)
  assert.equal(judged.length, 3 + 3 + 13)
  for (const m of judged) assert.equal(m.status, 'pass', `${m.measure} ${m.value}`)
  // At every grade a better shooter hits at least as much.
  for (let grade = 1; grade <= 13; grade++) {
    const [novice, club, elite] = ['novice', 'club', 'elite'].map(
      (level) => rows.find((r) => r.level === level && r.grade === grade).both.hitRate,
    )
    assert.ok(novice <= club && club <= elite, `grade ${grade}: ${novice}, ${club}, ${elite}`)
  }
  // The sight is zeroed for the wind less by steps, so a novice, who never clicks it, meets no cliff.
  const novice = rows.filter((r) => r.level === 'novice').map((r) => r.both.hitRate)
  for (let k = 1; k < novice.length; k++)
    assert.ok(novice[k - 1] - novice[k] <= 20, `grade ${k + 1}: ${novice[k - 1]} to ${novice[k]}`)
})

test('a shooter is a pure function of its seed and skill, and takes any skill from 0 to 1', () => {
  const course = courseOf('rising-wolf')
  assert.deepEqual(shootRange(course, 1, 'club', 7), shootRange(course, 1, 'club', 7))
  assert.notDeepEqual(shootRange(course, 1, 'club', 7), shootRange(course, 1, 'club', 8))
  assert.deepEqual(shootRange(course, 0, shooterOf(0.55), 3), shootRange(course, 0, PRESETS.club, 3))
  for (const skill of [0, 1]) assert.ok(shootRange(course, 0, shooterOf(skill), 1).shots.length > 0)
})

test('the largest rise reads the worst step between grades', () => {
  const rows = [90, 80, 83, 70].map((hitRate) => ({ both: { hitRate } }))
  assert.equal(riseOf(rows), 3)
})

test('the range section must be whole, and a broken band of a closed milestone fails the gate', () => {
  const { sweepSeeds, ...rest } = bands.range
  assert.ok(sweepSeeds)
  assert.throws(() => checkBands({ ...bands, range: rest }), /missing sweepSeeds/)
  const measures = [{ measure: 'eliteLast', value: 60, band: bands.range.shooters.eliteLast }]
  const closed = { milestones: { range: { ...bands.milestones.range, closed: true } } }
  const open = { milestones: { range: { ...bands.milestones.range, closed: false } } }
  assert.equal(rangeVerdicts(measures, closed, { gate: true }).failures.length, 1)
  assert.equal(rangeVerdicts(measures, closed).failures.length, 0)
  assert.equal(rangeVerdicts(measures, open, { gate: true }).failures.length, 0)
})

test('the balance rows count every shot and give every rival miss a cause', () => {
  const { record } = simulate(courseOf('rising-wolf'), {
    seed: 1,
    riders: 8,
    rules: '3',
    policy: 'v3',
    difficulty: 'normal',
  })
  const rows = rangeRows([record])
  assert.deepEqual(
    rows.map((r) => [r.grade, r.stage, r.difficulty]),
    [
      [13, 'prone', 'normal'],
      [13, 'standing', 'normal'],
    ],
  )
  for (const log of record.riders.flatMap((r) => r.ranges)) {
    const { causes } = summarise([log])
    const named = Object.values(log.causes ?? {}).reduce((a, b) => a + b, 0)
    assert.equal(named, log.shots.length - log.hits, JSON.stringify(log))
    for (const c of Object.keys(causes)) assert.ok(CAUSES.includes(c), c)
  }
  // A shot the wind carried off a true aim is the wind's.
  assert.equal(rivalCause({ dx: 1.2, dy: 0, shift: 1.1, bpm: 120, nerves: 1 }), 'wind')
  // The old range has no such rows.
  const old = simulate(courseOf('rising-wolf'), { seed: 1, riders: 4, rules: '2', policy: 'v2' })
  assert.deepEqual(rangeRows([old.record]), [])
})

// The minded policy and the scripted players in the script heats (#328).
test('in a script heat under rules 3 minded riders and scripted players shoot the graded range', () => {
  const course = courseOf('logan-pass')
  const options = { seed: 2, riders: 4, rules: '3', difficulty: 'normal' }
  for (const setup of [
    heatSetup(course, { ...options, policy: 'mind' }),
    heatSetup(course, { ...options, policy: 'v3', level: 'expert' }),
  ]) {
    const { heat } = runHeat(course, setup.make(), {
      seed: 2,
      rules: '3',
      start: setup.start,
      ...setup.options,
    })
    for (const r of heat.riders)
      for (const log of r.race.rangeLog) {
        assert.ok(log.hits >= 2, `${r.id} hit ${log.hits}`)
        assert.ok(log.mat > 4.5, `${r.id} took ${log.mat} s`)
      }
  }
})

// The 1b par sets a lone player's medals (#328). The figures over 100 seeds are in docs/balance.md: an
// average player wins one in about a third of its Logan Pass runs, 28 in 100 under rules 1.
test('against the solo par an average player wins some medals on Logan Pass, a novice none and an expert all', () => {
  const course = courseOf('logan-pass')
  const par = challengePar(linesFor(course), '1b')
  const medals = (level) =>
    Array.from({ length: 30 }, (_, i) => {
      const rider = { id: 'player', name: level, drive: player(level) }
      const { heat } = runHeat(course, [rider], { seed: i + 1, rules: '1b' })
      return parMedal(par, parMarkTime(par, heat.riders[0]))
    })
  const share = (all) => all.filter(Boolean).length / all.length
  const average = medals('average')
  assert.ok(share(average) >= 0.15 && share(average) <= 0.6, `average ${share(average)}`)
  assert.ok(!average.includes('gold'))
  assert.equal(share(medals('novice')), 0)
  assert.equal(share(medals('expert')), 1)
})
