// Playtest log (#196): src/telemetry.js records runs on this device only, and
// scripts/playtest-report.mjs merges exported logs into one report.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { PLAYTEST_KEY, SessionLog, playtestCode } from '../src/telemetry.js'
import { flatten, markdown, readLogs, report } from '../scripts/playtest-report.mjs'
import { makeCourse } from '../src/geo.js'
import { TARGETS } from '../src/marksmanship.js'
import { Race } from '../src/race.js'
import { gradeOf } from '../src/range-grades.js'
import { grid } from './grid.js'

const reportScript = fileURLToPath(new URL('../scripts/playtest-report.mjs', import.meta.url))

function memory() {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), data }
}
const course = (id, run) => ({ id, run, length: 1000 })
function race(c, over = {}) {
  return {
    course: c,
    rules: '1',
    phase: 'ski',
    d: 0,
    elapsed: 0,
    score: 0,
    falls: 0,
    treeHits: 0,
    hits: 0,
    fired: 0,
    gates: 0,
    tricks: 0,
    ...over,
  }
}
function clock(start = Date.UTC(2026, 11, 19, 10)) {
  let t = start
  return { now: () => t, tick: (s) => (t += s * 1000) }
}

test('playtestCode is null without the flag and keeps only a short safe code', () => {
  assert.equal(playtestCode('?run=1'), null)
  assert.equal(playtestCode('?playtest'), '')
  assert.equal(playtestCode('?playtest=P3&run=1'), 'P3')
  assert.equal(playtestCode('?playtest=<b>Jane Doe</b>'), 'bJaneDoeb')
  assert.equal(playtestCode('?playtest=' + 'x'.repeat(40)).length, 16)
})

test('a run is logged from start to finish with its settings', () => {
  const storage = memory()
  const t = clock()
  const log = new SessionLog({ player: 'P1', storage, now: t.now, id: 's1' })
  const r = race(course('logan-pass', 1))
  t.tick(12)
  log.start(r, { options: { quality: 1, adaptive: true, bindings: { secret: 1 } }, touch: true })
  Object.assign(r, { phase: 'done', d: 1000, elapsed: 93.27, score: 5100, hits: 8, fired: 10, falls: 1 })
  const run = log.finish(r)
  assert.equal(run.outcome, 'finished')
  assert.equal(run.seconds, 93.3)
  assert.equal(run.at, 12)
  assert.deepEqual(run.settings, { quality: 1, adaptive: true, touch: true, pad: false })
  assert.equal(log.finish(r), null, 'a finished run is not finished twice')
  const stored = JSON.parse(storage.getItem(PLAYTEST_KEY))
  assert.equal(stored.player, 'P1')
  assert.equal(stored.sessions[0].runs[0].score, 5100)
})

test('quits, retries and a reload are recorded', () => {
  const storage = memory()
  const t = clock()
  const a = new SessionLog({ player: 'P2', storage, now: t.now, id: 's1' })
  const first = race(course('rising-wolf', 13), { d: 400, phase: 'range' })
  a.start(first)
  const second = race(course('rising-wolf', 13))
  a.start(second) // Restart without quitting first: the open run is closed as a restart.
  a.quit(second, 'menu')
  const [r1, r2] = a.session.runs
  assert.deepEqual(r1.quit, { where: 'restart', phase: 'range', share: 0.4 })
  assert.equal(r2.retry, 1)
  assert.equal(r2.quit.where, 'menu')
  // A reload adds a session to the stored log and keeps the player code.
  const b = new SessionLog({ storage, now: t.now, id: 's2' })
  assert.equal(b.log.player, 'P2')
  assert.deepEqual(
    b.log.sessions.map((s) => s.id),
    ['s1', 's2'],
  )
  assert.equal(b.runs, 2)
})

test('clear keeps the run in progress, and a damaged log is replaced', () => {
  const storage = memory()
  const log = new SessionLog({ storage, id: 's1' })
  const done = race(course('logan-pass', 1), { phase: 'done' })
  log.start(done)
  log.finish(done)
  const live = race(course('logan-pass', 1))
  log.start(live)
  log.clear()
  assert.equal(log.runs, 1)
  log.quit(live, 'page')
  assert.equal(JSON.parse(storage.getItem(PLAYTEST_KEY)).sessions[0].runs[0].quit.where, 'page')
  storage.setItem(PLAYTEST_KEY, '{not json')
  assert.equal(new SessionLog({ storage }).runs, 0)
  storage.setItem(
    PLAYTEST_KEY,
    JSON.stringify({ format: 'glacier-rush-playtest', version: 1, player: '<i>', sessions: [] }),
  )
  assert.equal(new SessionLog({ storage }).log.player, 'i', 'a stored code is cleaned before it is shown')
})

test('the log module makes no network calls', () => {
  const src = readFileSync(new URL('../src/telemetry.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(src, /\b(fetch|sendBeacon|XMLHttpRequest|WebSocket|EventSource|Image|import\()\b/)
})

test('playtest-report merges exported logs into one table', () => {
  const dir = mkdtempSync(join(tmpdir(), 'playtest-'))
  try {
    for (const [player, runs] of [
      [
        'P1',
        [
          ['logan-pass', 'finished', 95],
          ['logan-pass', 'finished', 90],
        ],
      ],
      [
        'P2',
        [
          ['rising-wolf', 'quit', 40],
          ['rising-wolf', 'finished', 120],
        ],
      ],
    ]) {
      const log = new SessionLog({ player, id: player })
      for (const [id, outcome, elapsed] of runs) {
        const r = race(course(id, 1), { elapsed, d: outcome === 'quit' ? 250 : 1000 })
        log.start(r, { options: { quality: 2 } })
        if (outcome === 'quit') log.quit(r, 'restart')
        else log.finish(Object.assign(r, { phase: 'done' }), { place: 2, measures: { passesOnSnow: 3 } })
      }
      writeFileSync(join(dir, `${player}.json`), log.text())
    }
    writeFileSync(join(dir, 'notes.txt'), 'ignored')
    const logs = readLogs([dir])
    assert.equal(flatten(logs).length, 4)
    const r = report(logs)
    assert.deepEqual(
      r.players.map((p) => [p.player, p.runs, p.finished, p.quits, p.retries, p.meanSeconds]),
      [
        ['P1', 2, 2, 0, 1, 92.5],
        ['P2', 2, 1, 1, 1, 120],
      ],
    )
    const wolf = r.courses.find((c) => c.course === 'rising-wolf')
    assert.equal(wolf.quitRate, 0.5)
    assert.deepEqual(r.quits[0], {
      player: 'P2',
      course: 'rising-wolf',
      where: 'restart',
      phase: 'ski',
      share: 0.25,
      seconds: 40,
      retry: 0,
    })
    assert.equal(r.heats.length, 3)
    assert.match(markdown(r), /## Quit points/)
    const cli = spawnSync(process.execPath, [reportScript, dir], { encoding: 'utf8' })
    assert.equal(cli.status, 0, cli.stderr)
    assert.match(cli.stdout, /2 logs, 4 runs/)
    writeFileSync(join(dir, 'bad.json'), '{"format":"other"}')
    assert.throws(() => readLogs([dir]), /bad\.json is not a glacier-rush-playtest v1 log/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sessions keep their own player, and a run a crash left open is closed as lost', () => {
  const storage = memory()
  const a = new SessionLog({ player: 'P1', storage, id: 's1' })
  a.start(race(course('logan-pass', 1)))
  // The tab is killed: no quit, no pagehide. The next player opens the game.
  const b = new SessionLog({ player: 'P2', storage, id: 's2' })
  const [first] = b.log.sessions[0].runs
  assert.equal(first.outcome, 'quit')
  assert.equal(first.quit.where, 'lost')
  const rows = flatten([{ log: b.log }])
  assert.deepEqual(
    rows.map((r) => r.player),
    ['P1'],
  )
  assert.equal(b.session.player, 'P2')
})

// A graded run stood at its first range, as a run arrives there.
function graded(id, options = {}) {
  const r = new Race(
    makeCourse(grid, id),
    () => {},
    () => 0.5,
    { rules: '1b', ...options },
  )
  Object.assign(r, { count: 0, phase: 'ski' })
  r.enterRange()
  return r
}
const breathing = new Set(['ShiftLeft'])
// Steps the race until done() or 60 seconds pass, with the keys and aim input given.
function step(r, done, keys = () => new Set(), aim = () => null) {
  for (let i = 0; i < 60 * 90 && !done(); i++) r.update(1 / 90, keys(i), 0, aim())
  assert.ok(done(), 'the range moves on')
}
// Fires every round as it comes ready, far off the targets or at the next one standing.
const shooting = (r, off) => () => ({
  to: off ? { x: 0, y: 6 } : TARGETS[Math.max(0, r.targets.indexOf(false))],
  fire: r.canFire,
  load: r.chamber === 'empty',
})

test('a graded run logs each range: hits, spares, time, loops, breaths and clicks (#329)', () => {
  const log = new SessionLog({ player: 'P1', id: 's1' })
  const r = graded('bowman-lake')
  log.start(r, { options: { assist: true } })
  const zeroed = r.clicks
  // Two breaths held a second each, with one between, and three clicks, one of them taken back.
  step(
    r,
    () => r.shooting.t >= 3.5,
    (i) => (i < 90 || (i > 180 && i < 270) ? breathing : new Set()),
  )
  for (const dir of [1, 1]) assert.ok(r.click(dir))
  step(r, () => !r.clickQueue && r.clickBusy <= 0)
  assert.ok(r.click(-1))
  step(r, () => !r.clickQueue && r.clickBusy <= 0)
  assert.equal(r.clicks, zeroed + 1)
  step(r, () => r.phase === 'leaving', undefined, shooting(r, true))
  const first = r.rangeLog[0]
  step(r, () => r.phase === 'ski')
  // At the second range the player quits with rounds left.
  r.enterRange()
  step(r, () => r.canFire)
  r.shoot(2)
  const run = log.quit(r, 'menu')
  assert.deepEqual(run.range, {
    grade: 6,
    autoZero: false,
    steadier: false,
    assisted: false,
    stages: [
      {
        stage: 'prone',
        hits: first.hits,
        shots: 8,
        spares: 3,
        seconds: Math.round(first.time * 10) / 10,
        loops: 5 - first.hits,
        holds: 2,
        clicks: 3,
        pulse: first.bpm,
      },
      {
        stage: 'standing',
        hits: 1,
        shots: 1,
        spares: 0,
        seconds: null,
        loops: null,
        holds: 0,
        clicks: 0,
        pulse: r.rangeLog[1].bpm,
      },
    ],
  })
  assert.ok(first.hits < 5 && first.time > 10)
})

test('the game zeroing the sight is not a click, and the settings in force are logged (#329)', () => {
  const log = new SessionLog({ id: 's1' })
  const r = graded('rising-wolf', { autoZero: true, steadier: true, timed: true })
  log.start(r)
  assert.notEqual(r.clicks, 0, 'the setting clicked the sight')
  assert.equal(r.click(1), false)
  step(r, () => r.phase === 'leaving', undefined, shooting(r, true))
  const { stages, ...settings } = log.finish(r).range
  assert.deepEqual(settings, { grade: 13, autoZero: true, steadier: true, assisted: true })
  assert.deepEqual([stages[0].clicks, stages[0].spares, stages[0].shots], [0, 0, 5])
  assert.equal(stages[0].loops, 0, 'an Individual adds time and has no loops')
})

test('an old-range run keeps the shape it had, with no range record (#329)', () => {
  const log = new SessionLog({ id: 's1' })
  const r = graded('logan-pass', { rules: '1' })
  log.start(r)
  assert.ok(!('range' in log.finish(r)))
})

test('playtest-report tables the ranges by player, grade and device (#329)', () => {
  const stage = (name, over) => ({
    ...{ stage: name, hits: 5, shots: 5, spares: 0, seconds: 14, loops: 0, holds: 2, clicks: 0, pulse: 140 },
    ...over,
  })
  const run = (id, grade, settings, stages, over = {}) => ({
    ...{ course: id, rules: '1b', outcome: 'finished', retry: 0, settings: { assist: true, ...settings } },
    range: { grade, autoZero: false, steadier: false, assisted: false, stages },
    ...over,
  })
  const log = (player, runs) => ({ log: { player, sessions: [{ id: player, player, runs }] } })
  const last = { spares: 0, clicks: 4 }
  const r = report([
    log('P1', [
      run('logan-pass', 1, { touch: true }, [
        stage('prone', { hits: 4, shots: 8, spares: 3, seconds: 20, loops: 1 }),
        stage('standing', { seconds: 12 }),
      ]),
      run('logan-pass', 1, { touch: true }, [stage('prone', { seconds: 10 })], { retry: 1 }),
      run('logan-pass', 1, { touch: true }, [stage('prone', { hits: 2, shots: 5 })], { rules: '3' }),
      run('rising-wolf', 13, { touch: true }, [stage('prone', { ...last, hits: 3, loops: 2 })]),
    ]),
    log('P2', [
      run('rising-wolf', 13, { pad: true }, [stage('prone', { ...last, hits: 4, loops: 1 })]),
      // Left on the mat: its shots count toward the hit rate, and it has no time or loops.
      run(
        'rising-wolf',
        13,
        { pad: true },
        [stage('prone', { ...last, hits: 0, seconds: null, loops: null })],
        {
          outcome: 'quit',
        },
      ),
      // A run logged before the range record.
      { course: 'logan-pass', rules: '1b', outcome: 'finished', retry: 0, hits: 9, settings: {} },
    ]),
  ])
  assert.equal(r.runs, 7)
  assert.deepEqual(r.ranges[0], {
    player: 'P1',
    course: 'logan-pass',
    grade: 1,
    field: 'alone',
    stage: 'prone',
    ranges: 2,
    hitRate: 0.69,
    cleared: 0.9,
    medianSeconds: 15,
    spares: 1.5,
    holds: 2,
    clicks: 0,
    loops: 0.5,
    pulse: 140,
    assists: 'aim',
  })
  const wolf = r.ranges.find((x) => x.player === 'P2')
  assert.deepEqual([wolf.ranges, wolf.hitRate, wolf.cleared, wolf.medianSeconds], [2, 0.4, 0.8, 14])
  assert.equal(wolf.assists, 'none', 'grade 13 has no aim assist')
  assert.deepEqual(
    r.grades.map((g) => [g.grade, g.field, g.players, g.prone, g.standing, g.hitRate]),
    [
      [1, 'alone', 1, 0.69, 1, 0.78],
      [1, 'heat', 1, 0.4, null, 0.4],
      [13, 'alone', 2, 0.47, null, 0.47],
    ],
  )
  assert.deepEqual(
    r.devices.map((d) => [d.device, d.hitRate, d.pointsBelowBest]),
    [
      ['touch', 0.6, 0],
      ['pad', 0.4, 20],
    ],
  )
  for (const title of ['Ranges', 'Range grades', 'Devices at grade 13'])
    assert.match(markdown(r), new RegExp(`## ${title}\n\n\\| `))
})

test('playtest-report names every course at a grade that two share (#329)', () => {
  const stage = { stage: 'prone', hits: 5, shots: 5, spares: 0, seconds: 14, loops: 0, holds: 2, clicks: 0 }
  const run = (id) => {
    const { grade } = gradeOf(id)
    const range = { grade, autoZero: false, steadier: false, assisted: false, stages: [stage] }
    return { course: id, rules: '1b', outcome: 'finished', retry: 0, settings: {}, range }
  }
  const runs = ['numa-woods', 'piegan-shoulder', 'iceberg-lake', 'piegan-shoulder'].map(run)
  const r = report([{ log: { player: 'P1', sessions: [{ id: 's', player: 'P1', runs }] } }])
  assert.deepEqual(
    r.grades.map((g) => [g.grade, g.course, g.ranges]),
    [
      [8, 'piegan-shoulder, iceberg-lake', 3],
      [9, 'numa-woods', 1],
    ],
  )
  assert.equal(r.ranges.length, 3, 'a row per course in the table by player')
})

test('playtest-report reads logs with no ranges in them', () => {
  const run = { course: 'logan-pass', rules: '1', outcome: 'finished', retry: 0, hits: 9 }
  const r = report([{ log: { player: 'P1', sessions: [{ id: 's', player: 'P1', runs: [run] }] } }])
  assert.deepEqual([r.ranges, r.grades, r.devices], [[], [], []])
  assert.match(markdown(r), /## Ranges\n\n\(none\)/)
})
