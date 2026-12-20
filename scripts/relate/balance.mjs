// Loads a heats file into relate and prints the balance report (docs/balance.md):
//   pnpm relate:balance -- [--heats file] [--course id] [--json]
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { reports, strikeStations, treeStrikesByCourse } from '../../src/relate/statements/heats.js'
import { loadEngine, rows } from './engine.mjs'
import { buildHeatGraph } from './heats-graph.mjs'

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
// Heats by difficulty (#153), with the scripted player's win rate at each: the other tables pool them.
const levels = Map.groupBy(data.heats, (h) => h.difficulty ?? 'none')
const mix = [...levels].map(([d, hs]) => {
  const players = hs.flatMap((h) => h.riders.filter((r) => r.player))
  const wins = players.filter((r) => r.place === 1).length
  return {
    difficulty: d,
    heats: hs.length,
    playerHeats: players.length,
    playerWinRate: players.length ? Math.round((1000 * wins) / players.length) / 1000 : '-',
  }
})
const db = buildHeatGraph(await loadEngine(), data)
try {
  // Strike stations default to the course with the most tree strikes per run.
  const course = values.course ?? rows(db, treeStrikesByCourse)[0]?.course
  const out = reports.map((s) => ({
    name: s.name,
    rows: rows(db, s, s === strikeStations ? { course } : undefined),
  }))
  out.unshift({ name: 'difficulty', rows: mix })
  if (values.json) console.log(JSON.stringify(out))
  else for (const { name, rows: rs } of out) console.log(`## ${name}\n\n${table(rs)}\n`)
} finally {
  db.free()
}
