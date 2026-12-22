// Shooting results and records under the graded range (#326).
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCourse } from '../src/geo.js'
import { Race } from '../src/race.js'
import { TARGETS } from '../src/marksmanship.js'
import { PROFILE_KEY, Profile, clearedClean, defaults } from '../src/profile.js'
import {
  addRanges,
  recordVariant,
  shootingHtml,
  shootingSummary,
  stageLine,
  targetMarks,
} from '../src/range-stats.js'
import { ReplayTape } from '../src/replay.js'
import { missLine, results, standingsTable } from '../src/rivals/standings.js'
import { simulate } from '../scripts/relate/heat-runner.mjs'
import { grid } from './grid.js'

function seeded(seed = 1) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}

// A graded race stood at a range's stop, as a run arrives there, with penalties as raced.
function atRange(id = 'logan-pass', stage = 0, seed = 3) {
  const course = makeCourse(grid, id)
  const race = new Race(course, () => {}, seeded(seed), { rules: '1b' })
  race.count = 0
  race.phase = 'ski'
  race.next = stage
  race.d = course.ranges[stage]
  race.enterRange()
  return race
}
// Shoots out the range: aims at the next standing target (or off the bank for `miss` shots) and
// fires whenever the rifle is ready, until the race leaves the range.
function shootOut(race, { miss = 0 } = {}) {
  let fired = 0
  for (let t = 0; t < 120 && (race.phase === 'range' || race.phase === 'leaving'); t += 1 / 120) {
    const i = race.targets.indexOf(false)
    const off = fired < miss
    const to = off ? { x: TARGETS[0].x, y: TARGETS[0].y + 6 } : TARGETS[i < 0 ? 0 : i]
    const fire = race.phase === 'range' && race.canFire
    if (fire) fired++
    race.update(1 / 120, new Set(), 0, { to, fire })
  }
}

test('a range left records its stage, every shot, its times, its targets and its penalty', () => {
  const race = atRange('logan-pass', 0)
  shootOut(race, { miss: 2 })
  const [log] = race.rangeLog
  assert.equal(log.stage, 'prone')
  assert.ok(log.shots.length >= 5, 'five rounds at least')
  assert.equal(
    log.shots.filter((s) => s.hit).length,
    log.hits,
    'the hits counted are the shots recorded as hits',
  )
  assert.equal(log.shots.filter((s) => !s.hit).length, log.shots.length - log.hits)
  // The mask is the targets hit, one bit each.
  assert.equal(log.targets.toString(2).split('1').length - 1, log.hits)
  assert.equal(log.penalty, (5 - log.hits) * race.missPenalty)
  assert.ok(log.mat > 0 && log.time >= log.mat, 'the range time holds the mat time')
  for (const shot of log.shots) {
    assert.ok(shot.t >= 0 && shot.t <= log.mat + 1e-6)
    assert.ok(shot.aim && shot.at, 'a shot fired through fire keeps the aim and the landing point')
    assert.equal(typeof shot.wind, 'number')
    assert.equal(typeof shot.bpm, 'number')
  }
  // The results line is drawn from the same record.
  const line = stageLine(log)
  assert.match(line, new RegExp('^Prone [●○]{5} ' + log.hits + '/5'))
  assert.equal([...targetMarks(log.targets)].filter((c) => c === '●').length, log.hits)
  if (log.hits < 5) assert.match(line, /loops?$/)
})

test('the results panel lists each stage, the summary, and marks an assisted run', () => {
  const prone = atRange('logan-pass', 0, 4)
  shootOut(prone)
  const log = [prone.rangeLog[0], { ...prone.rangeLog[0], range: 1, stage: 'standing' }]
  const s = shootingSummary(log)
  assert.equal(
    s.shots,
    log.reduce((n, r) => n + r.shots.length, 0),
  )
  assert.equal(
    s.hits,
    log.reduce((n, r) => n + r.shots.filter((x) => x.hit).length, 0),
  )
  assert.ok(s.best <= s.worst)
  const html = shootingHtml(log, { assisted: true })
  assert.match(html, /Prone/)
  assert.match(html, /Standing/)
  assert.match(html, /Assisted/)
  assert.match(html, /Hit rate \d+%/)
  assert.doesNotMatch(shootingHtml(log), /Assisted/)
  assert.equal(shootingHtml(null), '')
  assert.equal(
    missLine([
      { hits: 5, time: 20 },
      { hits: 3, time: 22 },
      { hits: 0, time: 0 },
    ]),
    '0+2',
  )
})

test('rules 1 and 2 races keep no range log, so their results and standings are unchanged', () => {
  for (const rules of ['1', '2']) {
    const race = new Race(makeCourse(grid, 'logan-pass'), () => {}, seeded(1), { rules })
    assert.equal(race.rangeLog, undefined)
    assert.equal(shootingHtml(race.rangeLog), '')
  }
})

test('range records keep the best clean stage times, and an assisted run keeps its own', () => {
  const course = makeCourse(grid, 'bowman-lake')
  const clean = [
    { range: 0, stage: 'prone', hits: 5, time: 30.2 },
    { range: 1, stage: 'standing', hits: 5, time: 28.4 },
  ]
  let records = addRanges({}, { course, rules: '1b', rangeLog: clean })
  assert.deepEqual(records['bowman-lake'].rules1b, { prone: 30.2, standing: 28.4, clean: 1 })
  assert.ok(clearedClean(records, 'bowman-lake'))
  // A faster assisted run goes apart and leaves the record as it was.
  assert.equal(recordVariant({ rules: '1b', assisted: true }), 'rules1b-assisted')
  const fast = clean.map((r) => ({ ...r, time: r.time - 10 }))
  const assisted = addRanges(records, { course, rules: '1b', assisted: true, rangeLog: fast })
  assert.deepEqual(assisted['bowman-lake'].rules1b, records['bowman-lake'].rules1b)
  assert.equal(assisted['bowman-lake']['rules1b-assisted'].prone, 20.2)
  assert.ok(
    !clearedClean(addRanges({}, { course, rules: '1b', assisted: true, rangeLog: fast }), 'bowman-lake'),
  )
  // A slower run, or a stage with a miss, does not replace a best.
  records = addRanges(records, {
    course,
    rules: '1b',
    rangeLog: [
      { stage: 'prone', hits: 5, time: 40 },
      { stage: 'standing', hits: 4, time: 10 },
    ],
  })
  assert.deepEqual(records['bowman-lake'].rules1b, { prone: 30.2, standing: 28.4, clean: 1 })
  assert.equal(recordVariant({ rules: '3' }), 'rules3')
})

const memory = (items = {}) => ({
  getItem: (k) => items[k] ?? null,
  setItem: (k, v) => (items[k] = String(v)),
  removeItem: (k) => delete items[k],
  key: (i) => Object.keys(items)[i] ?? null,
  get length() {
    return Object.keys(items).length
  },
  items,
})

test('a profile saved before range records loads unchanged, and records survive a save', () => {
  const old = { ...defaults(), onboarding: { range1: true }, challenges: { 'logan-pass': 3 } }
  delete old.range
  const storage = memory({ [PROFILE_KEY]: JSON.stringify(old) })
  const profile = new Profile({ storage })
  assert.deepEqual(profile.data.onboarding, { range1: true })
  assert.deepEqual(profile.data.challenges, old.challenges)
  assert.deepEqual(profile.data.range, {})
  profile.data.range = { 'logan-pass': { rules1b: { prone: 31.5, standing: null, clean: 0 }, bad: 'x' } }
  profile.save()
  const again = new Profile({ storage })
  assert.deepEqual(again.data.range, { 'logan-pass': { rules1b: { prone: 31.5, standing: null, clean: 0 } } })
})

test('the replay highlights name a clean stage under the graded range (#326)', () => {
  const race = atRange('logan-pass', 0, 4)
  race.phase = 'ski'
  const tape = new ReplayTape(race)
  const env = { seconds: 0, mode: 'clear' }
  tape.record(race, 0, env)
  race.phase = 'range'
  tape.record(race, 1 / 60, env)
  race.targets.fill(true)
  race.clearRange()
  tape.record(race, 1 / 60, env)
  assert.match(tape.moments.find((m) => m.type === 'range').title, /^Clean prone 5\/5 · \d+\.\d s$/)
})

test('the standings show misses prone + standing under rules 3 and no column under rules 2', () => {
  const field = (rules) =>
    simulate(makeCourse(grid, 'logan-pass'), {
      seed: 5,
      riders: 4,
      policy: rules === '3' ? 'v3' : 'rival',
      rules,
    }).heat
  const graded = field('3')
  const rows = results(graded)
  for (const row of rows) {
    const { rangeLog } = graded.riders.find((r) => r.id === row.id).race
    assert.match(row.shooting, /^\d\+\d$/)
    assert.equal(row.shooting, missLine(rangeLog))
  }
  assert.match(standingsTable(rows, true, String), />Shooting</)
  const old = results(field('2'))
  assert.ok(old.every((row) => !('shooting' in row)))
  assert.doesNotMatch(standingsTable(old, true, String), /Shooting/)
})
