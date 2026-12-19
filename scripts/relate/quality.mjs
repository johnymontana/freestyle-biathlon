// Race quality (#154): one command that says whether a rule change made racing better.
// Simulates seeded heats, loads them into relate and prints each measure against its band:
//   pnpm relate:quality -- [--courses logan-pass,...] [--riders 4] [--seeds 30]
//     [--player novice,average,expert] [--rules 1|2]
//     [--start mass|pursuit|interval] [--pursuit heat|par] [--heats file] [--bands file] [--json]
// Bands only warn until #197 sets them, so the command exits 0 whatever it prints.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { playerResults, quality } from '../../src/relate/statements/heats.js'
import { loadEngine, rows } from './engine.mjs'
import { buildHeatGraph } from './heats-graph.mjs'
import { HEATS_FORMAT, grid, simulate } from './heat-runner.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'logan-pass' },
    riders: { type: 'string', default: '4' },
    seeds: { type: 'string', default: '30' },
    player: { type: 'string', default: '' },
    rules: { type: 'string', default: '1' },
    start: { type: 'string', default: 'mass' },
    pursuit: { type: 'string', default: 'heat' },
    heats: { type: 'string' },
    bands: { type: 'string', default: fileURLToPath(new URL('./quality-bands.json', import.meta.url)) },
    json: { type: 'boolean', default: false },
  },
})

// Every course, with and without each scripted player level.
function heatsFile() {
  const ids =
    values.courses === 'all'
      ? lines.toSorted((a, b) => a.run - b.run).map((l) => l.id)
      : values.courses.split(',')
  const levels = [null, ...values.player.split(',').filter(Boolean)]
  const heats = []
  for (const id of ids) {
    const course = makeCourse(grid, id)
    for (const level of levels)
      for (let seed = 1; seed <= Number(values.seeds); seed++)
        heats.push(
          simulate(course, {
            seed,
            riders: Number(values.riders),
            level,
            rules: values.rules,
            start: values.start,
            pursuit: values.pursuit,
          }).record,
        )
  }
  return { format: HEATS_FORMAT, heats }
}

function judge(value, band = {}) {
  if (value === null || value === undefined) return 'n/a'
  if (band.min !== undefined && value < band.min) return 'warn: below ' + band.min
  if (band.max !== undefined && value > band.max) return 'warn: above ' + band.max
  return band.min === undefined && band.max === undefined ? 'no band' : 'ok'
}
const range = (b = {}) =>
  b.min !== undefined && b.max !== undefined
    ? `${b.min} to ${b.max}`
    : b.min !== undefined
      ? `≥ ${b.min}`
      : b.max !== undefined
        ? `≤ ${b.max}`
        : '—'

const table = (head, body) =>
  [head, head.map(() => '---'), ...body].map((cells) => `| ${cells.join(' | ')} |`).join('\n')

const bands = JSON.parse(readFileSync(values.bands, 'utf8'))
const data = values.heats ? JSON.parse(readFileSync(values.heats, 'utf8')) : heatsFile()
// heats.quality reads only rival-only heats; heats.playerResults reads the player heats.
const db = buildHeatGraph(await loadEngine(), data)
try {
  const heat = rows(db, quality)
  const players = rows(db, playerResults)
  if (!heat.length)
    console.log(
      'No rival-only heats with measures: simulate without --heats, or use a heats file from pnpm relate:heats.\n',
    )
  if (values.json) console.log(JSON.stringify({ bands, heat, players }))
  else {
    for (const r of heat) {
      console.log(
        `## ${r.course}, rules ${r.rules}, ${r.start} start, ${r.riders} riders, ${r.heats} heats, ${r.unfinished} riders unfinished\n`,
      )
      const body = Object.entries(bands.heat).map(([m, b]) => [m, r[m], range(b), judge(r[m], b), b.source])
      console.log(table(['measure', 'value', 'band', 'status', 'source'], body) + '\n')
    }
    if (players.length) {
      console.log('## Scripted players\n')
      const body = players.map((p) => {
        const b = bands.player[p.level]?.winRate
        return [
          p.course,
          p.rules,
          p.start,
          p.level,
          p.heats,
          p.winRate,
          p.meanPlace,
          p.within30,
          range(b),
          judge(p.winRate, b),
        ]
      })
      const head = [
        'course',
        'rules',
        'start',
        'level',
        'heats',
        'winRate',
        'meanPlace',
        'within30',
        'band',
        'status',
      ]
      console.log(table(head, body) + '\n')
    }
    console.log('Bands are start values and only warn until #197 sets them.')
  }
} finally {
  db.free()
}
