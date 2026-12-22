// Merges exported playtest logs (#196, src/telemetry.js) into one report (docs/playtest.md):
//   node scripts/playtest-report.mjs <file or folder>... [--json]
// Each file is one player's export. A folder is read for its .json files. Prints Markdown.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { assistFor } from '../src/marksmanship.js'
import { GRADES } from '../src/range-grades.js'
import { PLAYTEST_FORMAT, PLAYTEST_VERSION } from '../src/telemetry.js'

// Reads every log named by paths. Throws on a file that is not a playtest log of this version.
export function readLogs(paths) {
  const files = paths.flatMap((p) =>
    statSync(p).isDirectory()
      ? readdirSync(p)
          .filter((f) => f.endsWith('.json'))
          .sort()
          .map((f) => join(p, f))
      : [p],
  )
  return files.map((file) => {
    const log = JSON.parse(readFileSync(file, 'utf8'))
    if (log.format !== PLAYTEST_FORMAT || log.version !== PLAYTEST_VERSION || !Array.isArray(log.sessions))
      throw new Error(`${file} is not a ${PLAYTEST_FORMAT} v${PLAYTEST_VERSION} log`)
    return { file, log }
  })
}

const mean = (xs) => (xs.length ? Math.round((10 * xs.reduce((s, x) => s + x, 0)) / xs.length) / 10 : null)
const sum = (xs) => xs.reduce((s, x) => s + x, 0)
const share = (n, d) => (d ? Math.round((100 * n) / d) / 100 : null)
const median = (xs) => {
  if (!xs.length) return null
  const s = xs.toSorted((a, b) => a - b)
  const m = s.length >> 1
  return Math.round(10 * (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2)) / 10
}
const deviceOf = (settings = {}) => (settings.pad ? 'pad' : settings.touch ? 'touch' : 'keys')

// One row per run, tagged with its player: the session's code, else the log's, else the
// file's position. A restart counts as a quit, and the run after it as a retry.
export function flatten(logs) {
  return logs.flatMap(({ log }, i) =>
    log.sessions.flatMap((s) =>
      (s.runs ?? []).map((run) => ({ player: s.player || log.player || `#${i + 1}`, session: s.id, ...run })),
    ),
  )
}

// One row per range shot at a graded range (#329). Runs logged before the range record, and runs at
// the old range, have none. field: 'heat' under a heat's rules 3, else 'alone' (also a heat with
// ?rules=1). assists names the help in force: the aim assist this grade gives the device, the
// sight zeroed by the setting and Range help Steadier.
export function rangeRows(runs) {
  return runs.flatMap((r) => {
    if (!r.range) return []
    const { grade, autoZero, steadier, assisted, stages } = r.range
    const device = deviceOf(r.settings)
    const level = GRADES[grade - 1]?.assist
    const aim = assistFor(level, device, !!r.settings?.assist)
    const assists = [aim && 'aim', autoZero && 'zero', steadier && 'steadier'].filter(Boolean)
    const field = r.rules === '3' ? 'heat' : 'alone'
    return stages.map((s) => ({
      player: r.player,
      course: r.course,
      grade,
      field,
      device,
      assists,
      assisted,
      ...s,
    }))
  })
}
// What a group of ranges came to. hitRate is hits a shot, as the results and pnpm relate:quality
// give it; cleared is the share of the five targets hit. cleared, medianSeconds and loops leave out
// a range the run was left at. Spares, holds, clicks and loops are means a range.
const rangeSummary = (rows) => {
  const done = rows.filter((s) => s.seconds !== null)
  return {
    ranges: rows.length,
    hitRate: hitRate(rows),
    cleared: share(sum(done.map((s) => s.hits)), 5 * done.length),
    medianSeconds: median(done.map((s) => s.seconds)),
    spares: mean(rows.map((s) => s.spares)),
    holds: mean(rows.map((s) => s.holds)),
    clicks: mean(rows.map((s) => s.clicks)),
    loops: mean(done.map((s) => s.loops)),
  }
}
const hitRate = (rows) => share(sum(rows.map((s) => s.hits)), sum(rows.map((s) => s.shots)))
const groups = (rows, ...keys) => [...Map.groupBy(rows, (s) => keys.map((k) => s[k]).join('|')).values()]

// The range tables (#329): a row per player, course, field and stage, one per grade across
// players, and one per device at grade 13 with its hit rate's points below the best device.
export function rangeTables(runs) {
  const rows = rangeRows(runs)
  const ranges = groups(rows, 'player', 'course', 'field', 'stage').map((g) => ({
    player: g[0].player,
    course: g[0].course,
    grade: g[0].grade,
    field: g[0].field,
    stage: g[0].stage,
    ...rangeSummary(g),
    pulse: mean(g.map((s) => s.pulse)),
    assists: [...new Set(g.flatMap((s) => s.assists))].join(', ') || 'none',
  }))
  const grades = groups(rows, 'grade', 'field')
    .sort(([a], [b]) => a.grade - b.grade || a.field.localeCompare(b.field))
    .map((g) => ({
      grade: g[0].grade,
      // Courses can share a grade: Iceberg Lake is graded as Piegan Shoulder.
      course: [...new Set(g.map((s) => s.course))].join(', '),
      field: g[0].field,
      players: new Set(g.map((s) => s.player)).size,
      prone: hitRate(g.filter((s) => s.stage === 'prone')),
      standing: hitRate(g.filter((s) => s.stage === 'standing')),
      ...rangeSummary(g),
      assisted: share(g.filter((s) => s.assisted).length, g.length),
    }))
  const last = groups(
    rows.filter((s) => s.grade === GRADES.length),
    'device',
  ).map((g) => ({
    device: g[0].device,
    players: new Set(g.map((s) => s.player)).size,
    ranges: g.length,
    shots: sum(g.map((s) => s.shots)),
    hitRate: hitRate(g),
  }))
  const best = Math.max(...last.map((d) => d.hitRate ?? 0))
  const devices = last.map((d) => ({
    ...d,
    pointsBelowBest: d.hitRate === null ? null : Math.round(100 * (best - d.hitRate)),
  }))
  return { ranges, grades, devices }
}

// The report's tables: players, courses, quit points, heats and the graded ranges.
export function report(logs) {
  const runs = flatten(logs)
  const by = (key) => Map.groupBy(runs, (r) => r[key])
  const done = (rs) => rs.filter((r) => r.outcome === 'finished')
  const players = [...by('player')].map(([player, rs]) => {
    const s = rs.at(-1).settings ?? {}
    return {
      player,
      sessions: new Set(rs.map((r) => r.session)).size,
      runs: rs.length,
      finished: done(rs).length,
      quits: rs.filter((r) => r.outcome === 'quit').length,
      retries: rs.filter((r) => r.retry > 0).length,
      falls: sum(rs.map((r) => r.falls ?? 0)),
      treeHits: sum(rs.map((r) => r.treeHits ?? 0)),
      meanSeconds: mean(done(rs).map((r) => r.seconds)),
      input: deviceOf(s),
      quality: s.quality ?? null,
    }
  })
  const courses = [...by('course')].map(([course, rs]) => ({
    course,
    runs: rs.length,
    players: new Set(rs.map((r) => r.player)).size,
    finished: done(rs).length,
    quitRate: share(rs.filter((r) => r.outcome === 'quit').length, rs.length),
    retryRate: share(rs.filter((r) => r.retry > 0).length, rs.length),
    fallsPerRun: share(sum(rs.map((r) => r.falls ?? 0)), rs.length),
    meanSeconds: mean(done(rs).map((r) => r.seconds)),
    meanHits: mean(done(rs).map((r) => r.hits ?? 0)),
  }))
  const quits = runs
    .filter((r) => r.outcome === 'quit')
    .map((r) => ({
      player: r.player,
      course: r.course,
      where: r.quit?.where ?? null,
      phase: r.quit?.phase ?? null,
      share: r.quit?.share ?? null,
      seconds: r.seconds ?? null,
      retry: r.retry,
    }))
  // Runs inside a heat carry its summary and #154 measures; runs skied alone carry none.
  const heats = runs
    .filter((r) => r.heat)
    .map((r) => ({
      player: r.player,
      course: r.course,
      place: r.heat.place ?? null,
      ...(r.heat.measures ?? {}),
    }))
  return { files: logs.length, runs: runs.length, players, courses, quits, heats, ...rangeTables(runs) }
}

const table = (rows) => {
  if (!rows.length) return '(none)'
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  return [keys, keys.map(() => '---'), ...rows.map((r) => keys.map((k) => r[k] ?? '—'))]
    .map((cells) => `| ${cells.join(' | ')} |`)
    .join('\n')
}

export function markdown(r) {
  return [
    `# Playtest report\n\n${r.files} logs, ${r.runs} runs.`,
    `## Players\n\n${table(r.players)}`,
    `## Courses\n\n${table(r.courses)}`,
    `## Quit points\n\n${table(r.quits)}`,
    `## Heats\n\n${table(r.heats)}`,
    `## Ranges\n\n${table(r.ranges)}`,
    `## Range grades\n\n${table(r.grades)}`,
    `## Devices at grade ${GRADES.length}\n\n${table(r.devices)}`,
  ].join('\n\n')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    allowPositionals: true,
    options: { json: { type: 'boolean', default: false } },
  })
  if (!positionals.length) {
    console.error('usage: node scripts/playtest-report.mjs <log file or folder>... [--json]')
    process.exit(2)
  }
  try {
    const r = report(readLogs(positionals))
    console.log(values.json ? JSON.stringify(r) : markdown(r))
  } catch (e) {
    console.error(`playtest-report: ${e.message}`)
    process.exit(1)
  }
}
