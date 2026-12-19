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
