// Merges exported playtest logs (#196, src/telemetry.js) into one report (docs/playtest.md):
//   node scripts/playtest-report.mjs <file or folder>... [--json]
// Each file is one player's export. A folder is read for its .json files. Prints Markdown.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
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

// One row per run, tagged with its player: the session's code, else the log's, else the
// file's position. A restart counts as a quit, and the run after it as a retry.
export function flatten(logs) {
  return logs.flatMap(({ log }, i) =>
    log.sessions.flatMap((s) =>
      (s.runs ?? []).map((run) => ({ player: s.player || log.player || `#${i + 1}`, session: s.id, ...run })),
    ),
  )
}

// The four tables of the report: players, courses, quit points and heats.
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
      input: s.pad ? 'pad' : s.touch ? 'touch' : 'keys',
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
  return { files: logs.length, runs: runs.length, players, courses, quits, heats }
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
