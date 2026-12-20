// Race quality (#154): one command that says whether a rule change made racing better.
// Simulates seeded heats, loads them into relate and prints each measure against its band:
//   pnpm relate:quality -- [--courses logan-pass,...] [--riders 4] [--seeds 30]
//     [--player novice,average,expert] [--rules 1|2]
//     [--start mass|pursuit|interval] [--pursuit heat|par] [--policy baseline|rival|v2|mind]
//     [--difficulty easy|normal|hard] (policy v2 or mind)
//     [--heats file] [--bands file] [--json]
//     [--format race|showoff|pursuit|sprint|time|all]
// --format races each heat as an event format of #193 (src/formats.js) in place of --start, and
// reports each format's measures under its own heading; all runs the five in turn.
//   pnpm relate:quality -- --gate
// Each band prints pass or fail. A fail stops the command (exit 1) only under --gate, which runs the
// gate settings from the band file, and only for a band whose milestone is marked closed (#197).
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { playerResults, quality } from '../../src/relate/statements/heats.js'
import { loadEngine, rows, withDb } from './engine.mjs'
import { buildHeatGraph } from './heats-graph.mjs'
import { HEATS_FORMAT, grid, simulate } from './heat-runner.mjs'
import { FORMATS, isFormat } from '../../src/formats.js'
import { describe, label, readBands, verdicts } from './quality-gate.mjs'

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
    format: { type: 'string' },
    policy: { type: 'string', default: 'baseline' },
    difficulty: { type: 'string' },
    heats: { type: 'string' },
    bands: { type: 'string', default: fileURLToPath(new URL('./quality-bands.json', import.meta.url)) },
    json: { type: 'boolean', default: false },
    gate: { type: 'boolean', default: false },
  },
})

const bands = readBands(values.bands)
if (values.gate) {
  if (!bands.gate) throw new Error(`${values.bands} has no gate run`)
  if (values.heats) throw new Error('--gate simulates its own heats, so it takes no --heats file')
  if (values.format) throw new Error("--gate runs the band file's settings, so it takes no --format")
  const g = bands.gate
  Object.assign(values, {
    courses: g.courses.join(','),
    riders: String(g.riders),
    seeds: String(g.seeds),
    rules: String(g.rules),
    player: g.player.join(','),
    start: g.start ?? 'mass',
    pursuit: g.pursuit ?? 'heat',
    policy: g.policy ?? 'baseline',
    difficulty: g.difficulty,
  })
}

const formats =
  values.format === 'all' ? FORMATS.map((f) => f.id) : values.format ? values.format.split(',') : [null]
for (const f of formats) if (f && !isFormat(f)) throw new Error(`unknown format ${f}`)
if (values.format && values.heats)
  throw new Error('--format simulates its own heats, so it takes no --heats file')

// Policy mind (#63) races v2 with a relate per rival, as ?relate=1 does: one engine for the run,
// one world relate per course. A mind heat takes seconds where a v2 heat takes milliseconds.
const minds = values.policy === 'mind' ? await import('./minds-runner.mjs') : null
const mindEngine = minds && (await minds.mindEngine())

// Every course, with and without each scripted player level, one course and format at a time.
async function* simulatedCourses() {
  const ids =
    values.courses === 'all'
      ? lines.toSorted((a, b) => a.run - b.run).map((l) => l.id)
      : values.courses.split(',')
  const levels = [null, ...values.player.split(',').filter(Boolean)]
  for (const id of ids) {
    const course = makeCourse(grid, id)
    const world = minds && (await minds.courseWorld(mindEngine, course))
    try {
      for (const format of formats) {
        const heats = []
        for (const level of levels)
          for (let seed = 1; seed <= Number(values.seeds); seed++) {
            const settings = {
              seed,
              riders: Number(values.riders),
              level,
              rules: values.rules,
              start: values.start,
              pursuit: values.pursuit,
              policy: values.policy,
              difficulty: values.difficulty ?? null,
              format,
            }
            const run = minds
              ? await minds.simulateMinds(course, settings, { engine: mindEngine, world })
              : simulate(course, settings)
            heats.push(run.record)
          }
        yield { format: HEATS_FORMAT, heats, ...(format && { event: format }) }
      }
    } finally {
      await world?.free()
    }
  }
}

// A heats file split by course. Both statements group by course, so the rows are the same
// as from one store. A store per course keeps the store's memory to one course's heats, so a
// heats file covering every course loads as easily as one covering the gate courses.
async function* fileCourses(data) {
  for (const heats of Map.groupBy(data.heats, (h) => h.course).values()) yield { ...data, heats }
}

const table = (head, body) =>
  [head, head.map(() => '---'), ...body].map((cells) => `| ${cells.join(' | ')} |`).join('\n')

const engine = await loadEngine()
const heat = []
const players = []
const parts = values.heats ? fileCourses(JSON.parse(readFileSync(values.heats, 'utf8'))) : simulatedCourses()
for await (const part of parts) {
  // heats.quality reads only rival-only heats; heats.playerResults reads the player heats.
  withDb(buildHeatGraph(engine, part), (db) => {
    // Rows of a format run carry its format, which the heading and player table name.
    const tag = (r) => (part.event ? { ...r, format: part.event } : r)
    heat.push(...rows(db, quality).map(tag))
    players.push(...rows(db, playerResults).map(tag))
  })
}
if (!heat.length)
  console.log(
    'No rival-only heats with measures: simulate without --heats, or use a heats file from pnpm relate:heats.\n',
  )
const judged = verdicts(heat, players, bands, { gate: values.gate })
if (values.gate) {
  const seen = new Set(heat.map((r) => r.course))
  const missing = bands.gate.courses.filter((c) => !seen.has(c))
  if (missing.length) judged.failures.push(`no gate heats for ${missing.join(', ')}`)
  for (const course of bands.gate.courses)
    for (const level of bands.gate.player)
      if (!players.some((p) => p.course === course && p.level === level))
        judged.failures.push(`no ${level} player heats for ${course}`)
}
if (values.json) console.log(JSON.stringify({ bands, gate: values.gate, ...judged }))
else {
  for (const { row: r, bands: bs } of judged.heatRows) {
    console.log(
      `## ${r.course}${r.format ? `, ${r.format}` : ''}, rules ${r.rules}, ${r.start} start, ${r.riders} riders, ${r.heats} heats, ${r.unfinished} riders unfinished\n`,
    )
    const body = bs.map((b) => [b.measure, b.value, describe(b.band), label(b, values.gate), b.band.source])
    console.log(table(['measure', 'value', 'band', 'status', 'source'], body) + '\n')
  }
  if (judged.playerRows.length) {
    console.log('## Scripted players\n')
    const body = judged.playerRows.map((v) => {
      const p = v.row
      return [
        p.course,
        p.rules,
        p.format ?? p.start,
        p.level,
        p.heats,
        p.winRate,
        p.meanPlace,
        p.within30,
        describe(v.band),
        label(v, values.gate),
      ]
    })
    const head = [
      'course',
      'rules',
      'format or start',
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
  const open = Object.values(bands.milestones ?? {}).filter((m) => !m.closed)
  if (!values.gate)
    console.log('Report only: pass --gate to run the gate settings and enforce closed milestones.')
  else if (open.length)
    console.log(`Fails warn until their milestone closes. Open: ${open.map((m) => m.title).join('; ')}.`)
}
if (judged.failures.length) {
  console.error(`Gate failed:\n${judged.failures.map((f) => `- ${f}`).join('\n')}`)
  process.exitCode = 1
}
