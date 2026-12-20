// Loads a heats file into relate and prints the balance report (docs/balance.md):
//   pnpm relate:balance -- [--heats file] [--course id] [--json]
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { reports, strikeStations, treeStrikesByCourse } from '../../src/relate/statements/heats.js'
import { loadEngine, rows, withDb } from './engine.mjs'
import { buildHeatGraph } from './heats-graph.mjs'
import { describe, playerBand, readBands } from './quality-gate.mjs'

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
// Heats by difficulty and field size (#153), with each scripted player's win rate beside its band
// scaled to the field (scripts/relate/quality-bands.json): the other tables pool them.
const bands = readBands(fileURLToPath(new URL('./quality-bands.json', import.meta.url)))
const fields = Map.groupBy(data.heats, (h) => `${h.difficulty ?? 'none'}/${h.riders.length}`)
const mix = [...fields.values()].flatMap((hs) => {
  const field = { difficulty: hs[0].difficulty ?? 'none', riders: hs[0].riders.length, heats: hs.length }
  const players = Map.groupBy(
    hs.flatMap((h) => h.riders.filter((r) => r.player)),
    (r) => r.player,
  )
  if (!players.size) return [{ ...field, level: '-', playerHeats: 0, playerWinRate: '-', band: '-' }]
  return [...players].map(([level, ps]) => ({
    ...field,
    level,
    playerHeats: ps.length,
    playerWinRate: Math.round((1000 * ps.filter((r) => r.place === 1).length) / ps.length) / 1000,
    band: describe(playerBand(bands, { level, riders: field.riders })),
  }))
})
withDb(buildHeatGraph(await loadEngine(), data), (db) => {
  // Strike stations default to the course with the most tree strikes per run.
  const course = values.course ?? rows(db, treeStrikesByCourse)[0]?.course
  const out = reports.map((s) => ({
    name: s.name,
    rows: rows(db, s, s === strikeStations ? { course } : undefined),
  }))
  out.unshift({ name: 'difficulty', rows: mix })
  if (values.json) console.log(JSON.stringify(out))
  else for (const { name, rows: rs } of out) console.log(`## ${name}\n\n${table(rs)}\n`)
})
