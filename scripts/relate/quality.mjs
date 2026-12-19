// Race quality (#154): one command that says whether a rule change made racing better.
// Simulates seeded heats, loads them into relate and prints each measure against its band:
//   pnpm relate:quality -- [--courses logan-pass,...] [--riders 4] [--seeds 30]
//     [--player novice,average,expert] [--heats file] [--bands file] [--json]
// Bands only warn until #197 sets them, so the command exits 0 whatever it prints.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { lines, makeCourse } from '../../src/geo.js'
import { playerResults, quality } from '../../src/relate/statements/heats.js'
import { loadEngine, rows } from './engine.mjs'
import { buildHeatGraph } from './heats-graph.mjs'
import { grid, simulate } from './heat-runner.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'logan-pass' },
    riders: { type: 'string', default: '4' },
    seeds: { type: 'string', default: '30' },
    player: { type: 'string', default: '' },
    heats: { type: 'string' },
    bands: { type: 'string', default: new URL('./quality-bands.json', import.meta.url).pathname },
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
        heats.push(simulate(course, { seed, riders: Number(values.riders), level }).record)
  }
  // Heats with a player are kept apart: the field measures come from rival-only heats.
  return { format: 2, heats }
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
const rivalsOnly = { ...data, heats: data.heats.filter((h) => !h.riders.some((r) => r.player)) }
const engine = await loadEngine()
const field = buildHeatGraph(engine, rivalsOnly)
const all = buildHeatGraph(engine, data)
try {
  const heat = rows(field, quality)
  const players = rows(all, playerResults)
  if (values.json) console.log(JSON.stringify({ bands, heat, players }))
  else {
    for (const r of heat) {
      console.log(`## ${r.course}, ${r.riders} riders, ${r.heats} heats\n`)
      const body = Object.entries(bands.heat).map(([m, b]) => [m, r[m], range(b), judge(r[m], b), b.source])
      console.log(table(['measure', 'value', 'band', 'status', 'source'], body) + '\n')
    }
    if (players.length) {
      console.log('## Scripted players\n')
      const body = players.map((p) => {
        const b = bands.player[p.level]?.winRate
        return [p.course, p.level, p.heats, p.winRate, p.meanPlace, p.within30, range(b), judge(p.winRate, b)]
      })
      const head = ['course', 'level', 'heats', 'winRate', 'meanPlace', 'within30', 'band', 'status']
      console.log(table(head, body) + '\n')
    }
    console.log('Bands are start values and only warn until #197 sets them.')
  }
} finally {
  field.free()
  all.free()
}
