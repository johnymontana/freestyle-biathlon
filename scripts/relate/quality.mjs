// Race quality (#154): one command that says whether a rule change made racing better.
// Simulates seeded heats, loads them into relate and prints each measure against its band:
//   pnpm relate:quality -- [--courses logan-pass,...] [--riders 4] [--seeds 30]
//     [--player novice,average,expert] [--rules 1|2|3]
//     [--start mass|pursuit|interval] [--pursuit heat|par] [--policy baseline|rival|v2|v3|mind]
//     [--difficulty easy|normal|hard] (policy v2, v3 or mind)
//     [--heats file] [--bands file] [--json]
//     [--format race|showoff|pursuit|sprint|time|all]
// --format races each heat as an event format of #193 (src/formats.js) in place of --start, and
// reports each format's measures under its own heading; all runs the five in turn.
//   pnpm relate:quality -- --gate
//   pnpm relate:quality -- --fields [--seeds n]
//   pnpm relate:quality -- --range [--gate] [--seeds n]
// Each band prints pass or fail. A fail stops the command (exit 1) only under --gate, which runs the
// gate settings from the band file, and only for a band whose milestone is marked closed (#197).
// --fields races the band file's field-size matrix (#153): each difficulty at each field size the
// game uses, with the scripted player, beside the win-rate band scaled to the field. It reports only
// and never fails.
// --range judges the graded range (#328) under rules 3 against the band file's "range" section: the
// reference shooters at every grade, and the field on policy v3. With --gate a band of a closed
// milestone stops the command. --seeds sets the heats of every course and the shooters' ranges.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { lines, makeCourse } from '../../src/geo.js'
import { playerResults, quality } from '../../src/relate/statements/heats.js'
import { loadEngine, rows, withDb } from './engine.mjs'
import { buildHeatGraph } from './heats-graph.mjs'
import { HEATS_FORMAT, grid, simulate } from './heat-runner.mjs'
import { FORMATS, isFormat } from '../../src/formats.js'
import { describe, judge, label, playerBand, readBands, verdicts } from './quality-gate.mjs'

const { values } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    courses: { type: 'string', default: 'logan-pass' },
    riders: { type: 'string', default: '4' },
    seeds: { type: 'string' },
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
    fields: { type: 'boolean', default: false },
    range: { type: 'boolean', default: false },
  },
})

const bands = readBands(values.bands)
if (values.fields && (values.gate || values.heats || values.format))
  throw new Error('--fields races its own matrix, so it takes no --gate, --heats or --format')
if (values.range && (values.fields || values.heats || values.format))
  throw new Error('--range races its own heats, so it takes no --fields, --heats or --format')
if (values.gate && !values.range) {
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

// Policy mind (#63) races v2 with a relate per rival, as the web build does: one engine for the run,
// one world relate per course. A mind heat takes seconds where a v2 heat takes milliseconds.
let minds = null
let mindEngine = null

// Every course, with and without each scripted player level, one course and format at a time.
// run holds the settings, values by default.
async function* simulatedCourses(run = values) {
  const ids =
    run.courses === 'all' ? lines.toSorted((a, b) => a.run - b.run).map((l) => l.id) : run.courses.split(',')
  const levels = [null, ...run.player.split(',').filter(Boolean)]
  for (const id of ids) {
    const course = makeCourse(grid, id)
    if (run.policy === 'mind') {
      minds ??= await import('./minds-runner.mjs')
      mindEngine ??= await minds.mindEngine()
    }
    const world = run.policy === 'mind' ? await minds.courseWorld(mindEngine, course) : null
    try {
      for (const format of formats) {
        const heats = []
        for (const level of levels)
          for (let seed = 1; seed <= Number(run.seeds ?? 30); seed++) {
            const settings = {
              seed,
              riders: Number(run.riders),
              level,
              rules: run.rules,
              start: run.start,
              pursuit: run.pursuit,
              policy: run.policy,
              difficulty: run.difficulty ?? null,
              format,
            }
            const raced = world
              ? await minds.simulateMinds(course, settings, { engine: mindEngine, world })
              : simulate(course, settings)
            heats.push(raced.record)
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

// The rows of heats.quality and heats.playerResults over parts, one store per part.
async function measure(parts) {
  const heat = []
  const players = []
  for await (const part of parts) {
    // heats.quality reads only rival-only heats; heats.playerResults reads the player heats.
    withDb(buildHeatGraph(engine, part), (db) => {
      // Rows of a format run carry its format, which the heading and player table name.
      const tag = (r) => (part.event ? { ...r, format: part.event } : r)
      heat.push(...rows(db, quality).map(tag))
      players.push(...rows(db, playerResults).map(tag))
    })
  }
  return { heat, players }
}

// --fields: the band file's field-size matrix, each player row beside its band scaled to the field
// size. Reported only: a row outside its band never fails the command.
async function fieldsReport() {
  const f = bands.fields
  if (!f) throw new Error(`${values.bands} has no fields run`)
  const out = []
  for (const difficulty of f.difficulties)
    for (const riders of f.riders) {
      const { heat, players } = await measure(
        simulatedCourses({
          courses: f.courses.join(','),
          riders: String(riders),
          seeds: values.seeds ?? String(f.seeds),
          rules: String(f.rules),
          player: f.player.join(','),
          start: 'mass',
          pursuit: 'heat',
          policy: f.policy,
          difficulty,
        }),
      )
      for (const h of heat)
        for (const p of players.filter((p) => p.course === h.course && p.riders === h.riders)) {
          const band = playerBand(bands, p)
          out.push({
            course: h.course,
            difficulty,
            riders: h.riders,
            level: p.level,
            heats: p.heats,
            winRate: p.winRate,
            meanPlace: p.meanPlace,
            // From the heats with no player: the field's own gap and closeness.
            firstToSecond: h.firstToSecond,
            fieldWithin30: h.within30,
            band: describe(band),
            status: judge(p.winRate, band).status,
          })
        }
    }
  if (values.json) console.log(JSON.stringify(out))
  else {
    console.log(`## Field sizes (report only)\n`)
    const head = Object.keys(out[0] ?? {})
    console.log(
      table(
        head,
        out.map((r) => head.map((k) => r[k])),
      ) + '\n',
    )
  }
}

// The race-quality report, and under --gate the verdicts that can fail it.
async function qualityReport() {
  const parts = values.heats
    ? fileCourses(JSON.parse(readFileSync(values.heats, 'utf8')))
    : simulatedCourses()
  const { heat, players } = await measure(parts)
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
          p.riders,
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
        'riders',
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
}

// --range: the graded range (#328), the reference shooters first and then the field.
async function rangeReport() {
  const r = bands.range
  if (!r) throw new Error(`${values.bands} has no range run`)
  const { PRESETS, referenceLogs } = await import('./shooter.mjs')
  const { causeText } = await import('./range-measures.mjs')
  const { GRADES } = await import('../../src/range-grades.js')
  const { fieldBands, fieldMeasures, rangeVerdicts, shooterMeasures, shooterRows } =
    await import('./range-gate.mjs')
  const courses = lines.toSorted((a, b) => a.run - b.run).map((l) => makeCourse(grid, l.id))
  const shooters = shooterRows(
    referenceLogs((id) => courses.find((c) => c.id === id), {
      seeds: Number(values.seeds ?? r.shooterSeeds),
    }),
  )
  const field = courses.map((course) => {
    const seeds = Number(values.seeds ?? (r.courses.includes(course.id) ? r.seeds : r.sweepSeeds))
    return fieldMeasures(
      Array.from(
        { length: seeds },
        (_, i) =>
          simulate(course, {
            seed: i + 1,
            riders: r.riders,
            rules: r.rules,
            policy: r.policy,
            difficulty: r.difficulty,
          }).record,
      ),
    )
  })
  const { judged, failures } = rangeVerdicts(
    [...shooterMeasures(shooters, r.shooters), ...fieldBands(field, r)],
    bands,
    { gate: values.gate },
  )
  if (values.json) console.log(JSON.stringify({ shooters, field, judged, failures }))
  else {
    console.log('## Reference shooters by range grade\n')
    const levels = Object.keys(PRESETS)
    console.log(
      table(
        [
          'grade',
          ...levels.flatMap((l) => [`${l} prone`, `${l} standing`, `${l} time`]),
          'club misses by cause',
        ],
        GRADES.map(({ grade }) => {
          const of = (l) => shooters.find((s) => s.level === l && s.grade === grade)
          return [
            grade,
            ...levels.flatMap((l) => [of(l).prone.hitRate, of(l).standing.hitRate, of(l).both.time]),
            causeText(of('club').both.causes),
          ]
        }),
      ) + '\n',
    )
    console.log('## The field by range grade\n')
    const head = Object.keys(field[0])
    console.log(
      table(
        head,
        field.map((f) => head.map((k) => f[k] ?? '-')),
      ) + '\n',
    )
    console.log('## Range bands\n')
    console.log(
      table(
        ['course', 'measure', 'value', 'band', 'status', 'source'],
        judged.map((m) => [
          m.course ?? 'shooters',
          m.measure,
          m.value,
          describe(m.band),
          label(m, values.gate),
          m.band.source,
        ]),
      ) + '\n',
    )
    if (!values.gate) console.log('Report only: pass --gate to enforce closed milestones.')
  }
  if (failures.length) {
    console.error(`Gate failed:\n${failures.map((f) => `- ${f}`).join('\n')}`)
    process.exitCode = 1
  }
}

if (values.range) await rangeReport()
else if (values.fields) await fieldsReport()
else await qualityReport()
