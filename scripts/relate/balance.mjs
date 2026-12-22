// Loads a heats file into relate and prints the balance report (docs/balance.md):
//   pnpm relate:balance -- [--heats file] [--course id] [--json]
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { reports, strikeStations, treeStrikesByCourse } from '../../src/relate/statements/heats.js'
import { loadEngine, rows, withDb } from './engine.mjs'
import { buildHeatGraph } from './heats-graph.mjs'
import { fieldWinRates, readBands } from './quality-gate.mjs'
import { makeCourse } from '../../src/geo.js'
import { grid } from './heat-runner.mjs'
import { causeText, rangeRows } from './range-measures.mjs'
import { shooterRows } from './range-gate.mjs'
import { referenceLogs } from './shooter.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    heats: { type: 'string', default: '.cache-assets/relate/heats.json' },
    course: { type: 'string' },
    json: { type: 'boolean', default: false },
  },
})

const table = (rs) => {
  if (!rs.length) return '(no rows)'
  const keys = Object.keys(rs[0])
  return [keys, keys.map(() => '---'), ...rs.map((r) => keys.map((k) => r[k]))]
    .map((cells) => `| ${cells.join(' | ')} |`)
    .join('\n')
}

const data = JSON.parse(readFileSync(values.heats, 'utf8'))
// Under the graded range (#311): ranges reached after boosting inside the last 100 m against the
// rest, with their mean arrival pulse and the share of targets left standing.
function boostedRanges(heats) {
  const groups = new Map()
  for (const heat of heats)
    for (const rider of heat.riders)
      for (const r of rider.ranges ?? []) {
        const g = groups.get(r.boosted) ?? { ranges: 0, bpm: 0, missed: 0 }
        g.ranges++
        g.bpm += r.bpm
        g.missed += 5 - r.hits
        groups.set(r.boosted, g)
      }
  return [true, false]
    .filter((b) => groups.has(b))
    .map((b) => {
      const g = groups.get(b)
      return {
        boosted: b ? 'yes' : 'no',
        ranges: g.ranges,
        bpm: Math.round(g.bpm / g.ranges),
        missRate: Math.round((1000 * g.missed) / (5 * g.ranges)) / 10 + '%',
      }
    })
}
const boosts = boostedRanges(data.heats)
// The graded range by grade and stage (#328): the field's shooting, and the reference shooters'
// hit rates (scripts/relate/shooter.mjs) at the same courses.
const ranges = rangeRows(data.heats).map((r) => ({ ...r, causes: causeText(r.causes) }))
function referenceRows() {
  const ids = [...new Set(ranges.map((r) => r.course))]
  const rows = shooterRows(referenceLogs((id) => makeCourse(grid, id), { ids }))
  return Object.values(Object.groupBy(rows, (r) => r.grade)).map((rs) => ({
    grade: rs[0].grade,
    ...Object.fromEntries(
      rs.flatMap((r) => [
        [`${r.level} prone`, r.prone.hitRate],
        [`${r.level} standing`, r.standing.hitRate],
        [`${r.level} time`, r.both.time],
      ]),
    ),
  }))
}
// Policy v3's range tactics (#324), from the heat event log: how often each was chosen, and the
// share mistimed.
function rangeTactics(heats) {
  const counts = new Map()
  for (const heat of heats)
    for (const e of heat.events ?? []) {
      if (e.kind !== 'tactic') continue
      const c = counts.get(e.tactic) ?? { chosen: 0, mistimed: 0 }
      c.chosen++
      if (e.mistimed) c.mistimed++
      counts.set(e.tactic, c)
    }
  return [...counts]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([tactic, c]) => ({
      tactic,
      chosen: c.chosen,
      mistimed: Math.round((1000 * c.mistimed) / c.chosen) / 10 + '%',
    }))
}
const tactics = rangeTactics(data.heats)
// Heats by difficulty and field size (#153), with each scripted player's win rate beside its band
// scaled to the field (scripts/relate/quality-bands.json): the other tables pool them.
const mix = fieldWinRates(
  data.heats,
  readBands(fileURLToPath(new URL('./quality-bands.json', import.meta.url))),
)
withDb(buildHeatGraph(await loadEngine(), data), (db) => {
  // Strike stations default to the course with the most tree strikes per run.
  const course = values.course ?? rows(db, treeStrikesByCourse)[0]?.course
  const out = reports.map((s) => ({
    name: s.name,
    rows: rows(db, s, s === strikeStations ? { course } : undefined),
  }))
  out.unshift({ name: 'difficulty', rows: mix })
  if (boosts.length) out.push({ name: 'boosting into a range', rows: boosts })
  if (ranges.length) {
    out.push({ name: 'range by grade', rows: ranges })
    out.push({ name: 'reference shooters', rows: referenceRows() })
  }
  if (tactics.length) out.push({ name: 'range tactics', rows: tactics })
  if (values.json) console.log(JSON.stringify(out))
  else for (const { name, rows: rs } of out) console.log(`## ${name}\n\n${table(rs)}\n`)
})
