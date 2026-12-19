// Loads a heats file into relate and prints the balance report (docs/balance.md):
//   pnpm relate:balance -- [--heats file] [--course id] [--json]
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { TREE_STRIKE } from '../../src/ski-contact.js'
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

const db = buildHeatGraph(await loadEngine(), JSON.parse(readFileSync(values.heats, 'utf8')))
try {
  // Strike stations default to the course with the most tree strikes per run.
  const course = values.course ?? rows(db, treeStrikesByCourse)[0]?.course
  const out = reports.map((s) => ({
    name: s.name,
    rows: rows(db, s, s === strikeStations ? { course, msg: TREE_STRIKE } : undefined),
  }))
  if (values.json) console.log(JSON.stringify(out))
  else for (const { name, rows: rs } of out) console.log(`## ${name}\n\n${table(rs)}\n`)
} finally {
  db.free()
}
