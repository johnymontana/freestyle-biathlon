// Local playtest log (#196). Only with ?playtest in the address: each run in the tab is logged
// to localStorage and the player exports the log as a JSON file from the pause menu, the
// results panel or How to play. Nothing is sent over the network. This module has no fetch, beacon, socket or
// image request, and tests/e2e/smoke.e2e.js checks that no request carries the log.
// scripts/playtest-report.mjs merges exported logs into one table (docs/playtest.md).
import { gradeOf } from './range-grades.js'

export const PLAYTEST_FORMAT = 'glacier-rush-playtest'
export const PLAYTEST_VERSION = 1
export const PLAYTEST_KEY = 'rush.playtest'
// Settings worth reading beside a run. Everything else in the options stays out of the log.
const SETTINGS = ['quality', 'adaptive', 'aim', 'scope', 'assist', 'swap', 'size', 'tilt', 'monitor']

// The player code from ?playtest=P3, or '' for a bare ?playtest. null when the flag is absent.
// Only letters, digits, dashes and underscores are kept, up to 16 of them, so a name typed
// into the address bar by mistake is cut short rather than stored whole.
export function playtestCode(search) {
  const params = new URLSearchParams(search)
  if (!params.has('playtest')) return null
  return cleanCode(params.get('playtest'))
}
// The menu shows the code as HTML, so a code read back from storage is cleaned the same way.
const cleanCode = (code) =>
  String(code ?? '')
    .replace(/[^\w-]/g, '')
    .slice(0, 16)

const round = (v, n = 10) => (Number.isFinite(v) ? Math.round(v * n) / n : null)

// A run's graded ranges (#329), from Race's rangeLog: the grade, the range settings the run was
// raced with, and a record per range reached. Counts and times only. seconds runs from the stop to
// skiing on, loops included, as the results show it. A range the run was left at has its hits so
// far, and no seconds or loops. An Individual's misses add time, so it has no loops.
function rangeRecord(race) {
  const last = race.phase === 'range' ? race.rangeLog.at(-1) : null
  return {
    grade: gradeOf(race.course).grade,
    autoZero: !!race.autoZero,
    steadier: !!race.steadier,
    assisted: !!race.assisted,
    stages: race.rangeLog.map((log) => ({
      stage: log.stage,
      hits: log === last ? race.targets.filter(Boolean).length : log.hits,
      shots: log.shots.length,
      spares: log.spares,
      seconds: log === last ? null : round(log.time),
      loops: log === last ? null : log.penalty && !race.timed ? 5 - log.hits : 0,
      holds: log.holds,
      clicks: log.clicked,
      pulse: log.bpm,
    })),
  }
}

function readLog(storage) {
  try {
    const log = JSON.parse(storage?.getItem(PLAYTEST_KEY) ?? 'null')
    if (log?.format === PLAYTEST_FORMAT && log.version === PLAYTEST_VERSION && Array.isArray(log.sessions))
      return {
        ...log,
        player: cleanCode(log.player),
        sessions: log.sessions.map((s) => ({ ...s, player: cleanCode(s.player), runs: s.runs ?? [] })),
      }
  } catch {
    /* A damaged log is replaced. */
  }
  return null
}

// One tab's playtest log. storage is localStorage or a stand-in; now gives wall time in ms.
// The log outlives a reload: a new page adds a session to the stored log. Each session keeps
// its own player code, so a log not cleared between players still tells them apart. A run
// left open by a crash or a killed tab, with no pagehide, is closed as a quit at 'lost'.
export class SessionLog {
  constructor({ player = '', storage = null, now = () => Date.now(), id = randomId() } = {}) {
    this.storage = storage
    this.now = now
    this.log = readLog(storage) ?? {
      format: PLAYTEST_FORMAT,
      version: PLAYTEST_VERSION,
      player,
      sessions: [],
    }
    if (player) this.log.player = player
    for (const s of this.log.sessions)
      for (const run of s.runs)
        if (run.outcome === null)
          Object.assign(run, { outcome: 'quit', quit: { where: 'lost', phase: null, share: null } })
    this.session = { id, player: this.log.player, startedAt: new Date(now()).toISOString(), runs: [] }
    this.log.sessions.push(this.session)
    this.open = null
    this.save()
  }

  // A run starts. A run still open is closed as a quit first. retry counts back-to-back runs
  // of the same course in this session, so 0 is the first attempt.
  start(race, { options = {}, touch = false, pad = false, tour = false, heat = null } = {}) {
    if (this.open) this.quit(this.open.race, 'restart')
    const runs = this.session.runs
    const prev = runs.at(-1)
    const retry = prev?.course === race.course.id ? prev.retry + 1 : 0
    const run = {
      course: race.course.id,
      run: race.course.run ?? null,
      rules: race.rules ?? '1',
      mode: tour ? 'tour' : 'quick',
      retry,
      at: round((this.now() - Date.parse(this.session.startedAt)) / 1000, 1),
      outcome: null,
      settings: {
        ...Object.fromEntries(SETTINGS.filter((k) => k in options).map((k) => [k, options[k]])),
        touch,
        pad,
      },
      heat,
    }
    runs.push(run)
    this.open = { race, run }
    this.save()
    return run
  }

  // The open run ends at the finish line. heat: the heat summary with its #154 measures, once
  // the main loop steps a heat (#53); null for a run skied alone.
  finish(race, heat = this.open?.run.heat ?? null) {
    if (!this.open || this.open.race !== race) return null
    const run = this.close('finished', race)
    run.heat = heat
    this.save()
    return run
  }

  // The open run is left before the finish: where is 'restart', 'menu' or 'page'.
  quit(race, where) {
    if (!this.open || this.open.race !== race) return null
    const run = this.close('quit', race)
    run.quit = { where, phase: race.phase, share: round(race.d / race.course.length, 100) }
    this.save()
    return run
  }

  close(outcome, race) {
    const { run } = this.open
    this.open = null
    Object.assign(run, {
      outcome,
      seconds: round(race.elapsed),
      score: race.score,
      falls: race.falls ?? 0,
      treeHits: race.treeHits ?? 0,
      hits: race.hits,
      fired: race.fired,
      gates: race.gates,
      tricks: race.tricks,
      // The old range keeps no such record, so its runs log none.
      ...(race.rangeLog && { range: rangeRecord(race) }),
    })
    return run
  }

  get runs() {
    return this.log.sessions.reduce((n, s) => n + s.runs.length, 0)
  }

  // The log as the exported file's text.
  text() {
    return JSON.stringify(this.log, null, 1) + '\n'
  }

  fileName() {
    const day = this.session.startedAt.slice(0, 10)
    return `glacier-rush-playtest${this.log.player ? '-' + this.log.player : ''}-${day}.json`
  }

  // Empties the stored log after an export. A run in progress stays, so its end is still logged.
  clear() {
    this.log.sessions = [this.session]
    this.session.runs = this.open ? [this.open.run] : []
    this.save()
  }

  save() {
    try {
      this.storage?.setItem(PLAYTEST_KEY, JSON.stringify(this.log))
    } catch {
      /* Full or disabled storage: the log stays in memory for this tab. */
    }
  }
}

function randomId() {
  return Math.random().toString(36).slice(2, 10)
}
