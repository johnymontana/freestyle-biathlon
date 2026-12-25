// What switching one feature of the minds off changes for a rider, from the results of a comparison.
//   node scripts/relate/effects.mjs DIR [--json]
// DIR is a folder that fetch-measure.mjs filled for one plan, or one cell with the report.json and
// baseline.json of compare.mjs. For each feature, ruleset, pacing and course it prints on minus off:
//   whole field: every rider with the feature against every rider without it, on the same seeds (--ablate)
//   split field: half the riders with it against half without it in the same heats (--split)
// Every figure is a mean per rider, with its 95% t interval over seeds and * where that excludes zero.
// An interval without width is not marked: a few seeds can agree by chance.
// The placebo arm switches nothing off, so its rows show chance alone, at the least it makes.
// Blocks of seeds are pooled. A cell may hold several courses or one, but no heat may be in two cells. Position cannot move when the whole field changes at once.
// The two files of a cell must be of one run of compare.mjs, and cells are pooled only when they raced one code
// with the same settings, switches and controls. Files saved before compare.mjs wrote those down are refused.
// This is information, not a verdict. The exit code is 0 whatever the figures are, and 2 when the
// results cannot be read together.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { INTERVAL, estimate, splitDifference } from './split-field.mjs'

// `whole` reads the measure from a heat raced with one arm. Results older than a measure lack it.
const MEASURES = [
  { name: 'falls', whole: (h) => h.falls / h.riders },
  { name: 'overtakesMade', whole: (h) => (h.quality.passesOnSnow + h.quality.rangePasses) / h.riders },
  // Over a whole field each overtake is made once and suffered once.
  { name: 'overtakesSuffered' },
  { name: 'passesOnSnow', whole: (h) => h.quality.passesOnSnow / h.riders },
  { name: 'finishTime', whole: (h) => h.finishTime },
  { name: 'position' },
  { name: 'shortcuts', whole: (h) => h.shortcuts.length / h.riders },
]
// Settings that say where compare.mjs wrote, which seeds a cell had and which arms it raced. A cell's
// other settings, apart from its ruleset and pacing, must agree before cells are read together.
const OWN = ['json', 'save-baseline', 'baseline', 'seeds', 'seed-start', 'seed-list', 'ablate', 'split']

const need = (ok, message) => {
  if (!ok) throw new Error(message)
}
const load = (path) => {
  need(existsSync(path), path + ' is missing')
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error(`cannot read ${path}: ${error.message}`)
  }
}
// What differs between two values, by name and with both sides where they are objects.
const gap = (a, b) => {
  const isObject = (v) => v !== null && typeof v === 'object'
  if (!isObject(a) || !isObject(b)) return `${JSON.stringify(a)} and ${JSON.stringify(b)}`
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((key) => !isDeepStrictEqual(a[key], b[key]))
    .map((key) => `${key} ${gap(a[key], b[key])}`)
    .join(', ')
}
const same = (cells, key) => {
  for (const cell of cells)
    need(
      isDeepStrictEqual(cell[key], cells[0][key]),
      `${cells[0].dir} and ${cell.dir} have a different ${key}: ${gap(cells[0][key], cell[key])}`,
    )
}
// Cells of one plan can race different arms, and rules 2 and 3 have different controls. Whatever two cells
// share must be the same.
function sameRun(cells) {
  for (const key of ['commit', 'plan', 'settings', 'code']) same(cells, key)
  const seen = new Map()
  for (const { dir, rules, control, switches } of cells) {
    const said = [[`control under rules ${rules}`, control]]
    said.push(['mind', switches.mind])
    for (const kind of ['arms', 'splitChanges'])
      for (const [name, value] of Object.entries(switches[kind] ?? {})) said.push([`${kind} ${name}`, value])
    for (const [what, value] of said) {
      const first = seen.get(what) ?? { dir, value }
      seen.set(what, first)
      need(
        isDeepStrictEqual(first.value, value),
        `${first.dir} and ${dir} have a different ${what}: ${gap(first.value, value)}`,
      )
    }
  }
}

// What compare.mjs writes into both files of a run.
const BOTH = ['key', 'control', 'settings', 'switches', 'code']
function checkPair(dir, report, saved) {
  for (const [file, holds] of [
    ['report.json', report],
    ['baseline.json', saved],
  ]) {
    const lacks = BOTH.filter((key) => !holds[key])
    need(!lacks.length, `${dir}/${file} does not say its ${lacks.join(', ')}, so nothing shows what it holds`)
  }
  for (const key of BOTH)
    need(
      isDeepStrictEqual(report[key], saved[key]),
      `the report.json and baseline.json of ${dir} are not of one run, with a different ${key}: ${gap(report[key], saved[key])}`,
    )
  for (const [i, rows] of saved.baseline.entries())
    need(
      isDeepStrictEqual(
        report.seeds,
        rows.map((row) => row.seed),
      ),
      `${dir} reports other seeds than it saved for ${report.report[i].course}`,
    )
}

function readCell(dir) {
  const said = load(join(dir, 'report.json'))
  const saved = load(join(dir, 'baseline.json'))
  const { settings, report, control, switches, code } = said
  const { baseline } = saved
  need(Array.isArray(report) && baseline?.length === report.length, `${dir} did not save every course`)
  checkPair(dir, said, saved)
  const measure = existsSync(join(dir, 'measure.json')) ? load(join(dir, 'measure.json')) : {}
  const { rules, fps, courses, ...rest } = settings
  need(courses === report.map((r) => r.course).join(), `${dir} did not report the courses it was given`)
  return {
    dir,
    rules,
    fps,
    control,
    switches,
    code,
    commit: measure.commit ?? null,
    plan: measure.plan ?? null,
    settings: Object.fromEntries(Object.entries(rest).filter(([key]) => !OWN.includes(key))),
    ablate: settings.ablate?.split(',') ?? [],
    split: settings.split?.split(',') ?? [],
    heats: report.map(({ course }, i) => ({ course, rows: baseline[i] })),
  }
}

// On minus off for one seed, by measure.
const wholeDifference = (on, off) =>
  Object.fromEntries(
    MEASURES.map(({ name, whole }) => {
      const gap = whole ? whole(on) - whole(off) : null
      return [name, Number.isFinite(gap) ? gap : null]
    }),
  )

export function readEffects(folder) {
  need(existsSync(folder), folder + ' does not exist')
  const single = existsSync(join(folder, 'report.json'))
  const dirs = single
    ? [folder]
    : readdirSync(folder, { withFileTypes: true })
        .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
        .map((e) => join(folder, e.name))
        // A frames cell of an experiment has no races.
        .filter((dir) => existsSync(join(dir, 'report.json')) || !existsSync(join(dir, 'frames.log')))
        .sort()
  need(dirs.length, folder + ' holds no races')
  const cells = dirs.map(readCell)
  sameRun(cells)

  // Feature, ruleset, pacing and course -> the differences of its seeds, for each kind of arm.
  const groups = new Map()
  const add = (cell, course, feature, kind, seed, difference) => {
    const key = [feature, cell.rules, cell.fps, course].join(' ')
    if (!groups.has(key))
      groups.set(key, {
        feature,
        rules: cell.rules,
        fps: cell.fps,
        course,
        whole: new Map(),
        split: new Map(),
      })
    groups.get(key)[kind].set(seed, difference)
  }
  const raced = new Set()
  for (const cell of cells)
    for (const { course, rows } of cell.heats)
      for (const row of rows) {
        const heat = `rules ${cell.rules}, ${cell.fps}, ${course}`
        need(!raced.has(heat + row.seed), `seed ${row.seed} was raced twice for ${heat}`)
        raced.add(heat + row.seed)
        for (const feature of cell.ablate) {
          need(row.mind && row[feature], `${cell.dir} lacks ${feature} on ${course}, seed ${row.seed}`)
          add(cell, course, feature, 'whole', row.seed, wholeDifference(row.mind, row[feature]))
        }
        for (const feature of cell.split) {
          need(row.split?.[feature], `${cell.dir} lacks split ${feature} on ${course}, seed ${row.seed}`)
          add(cell, course, feature, 'split', row.seed, splitDifference(row.split[feature]))
        }
      }

  const over = (seeds) => {
    const rows = [...seeds].sort(([a], [b]) => a - b).map(([, difference]) => difference)
    return Object.fromEntries(MEASURES.map(({ name }) => [name, estimate(rows.map((r) => r[name]))]))
  }
  const { commit, plan, settings } = cells[0]
  // Courses in the order the cells give them.
  const courses = [...new Set(cells.flatMap((cell) => cell.heats.map(({ course }) => course)))]
  const order = { fps: ['unpaced', '60', '30'], course: courses }
  const effects = [...groups.values()]
    .map((g) => ({ ...g, whole: over(g.whole), split: over(g.split) }))
    .sort(
      (a, b) =>
        a.rules - b.rules ||
        order.fps.indexOf(a.fps) - order.fps.indexOf(b.fps) ||
        order.course.indexOf(a.course) - order.course.indexOf(b.course),
    )
  return { plan: plan?.id ?? null, commit, settings, interval: INTERVAL, effects }
}

// Equal differences can still leave a rounding error for a width.
export const excludesZero = (e) => !!e?.interval && e.error > 1e-9 && (e.interval[0] > 0 || e.interval[1] < 0)
// The arms with nothing switched off.
const NO_FEATURE = ['placebo', 'repeat']

const signed = (v) => {
  const text = v.toFixed(3)
  return Number(text) === 0 ? '0.000' : v > 0 ? '+' + text : text
}
const shown = (e) => {
  if (!e) return ['n/a', '']
  const range = e.interval ? ` [${e.interval.map(signed).join(', ')}]` : ''
  return [signed(e.mean) + range + (excludesZero(e) ? ' *' : ''), String(e.seeds)]
}

export function render({ plan, commit, settings, interval, effects }) {
  const head = ['rules', 'pacing', 'course', 'measure', 'whole field', 'seeds', 'split field', 'seeds']
  const parts = [
    `On minus off, per rider, with the ${interval}. * marks an interval that excludes zero.`,
    [
      plan && `Plan ${plan}, commit ${commit}.`,
      Object.entries(settings)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ') + '.',
    ]
      .filter(Boolean)
      .join(' '),
  ]
  for (const feature of new Set(effects.map((e) => e.feature))) {
    const body = effects
      .filter((e) => e.feature === feature)
      .flatMap((e) =>
        MEASURES.map(({ name }) => [
          e.rules,
          e.fps === 'unpaced' ? e.fps : e.fps + ' fps',
          e.course,
          name,
          ...shown(e.whole[name]),
          ...shown(e.split[name]),
        ]),
      )
    const table = [head, head.map(() => '---'), ...body].map((r) => `| ${r.join(' | ')} |`)
    parts.push(`## ${feature}`)
    if (feature === 'placebo')
      parts.push(
        'Nothing is off. The minds only draw other random numbers, so every difference is chance.' +
          // The mind of a report without a candidate.
          (settings.mind === 'built'
            ? ' This arm is no measure of noise on the built mind, which reads few of those draws.'
            : ''),
      )
    parts.push(table.join('\n'))
  }
  const tally = (list) => {
    const judged = list
      .flatMap((e) => [e.whole, e.split])
      .flatMap((side) => Object.values(side))
      .filter((e) => e?.interval)
    return `${judged.filter(excludesZero).length} of ${judged.length}`
  }
  const placebo = effects.filter((e) => e.feature === 'placebo')
  parts.push(
    `${tally(effects.filter((e) => !NO_FEATURE.includes(e.feature)))} intervals of the features exclude zero. ` +
      (placebo.length ? `${tally(placebo)} of the placebo do. ` : '') +
      'About one in twenty would by chance if no feature changed anything. This is no verdict.',
  )
  return parts.join('\n\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { json: { type: 'boolean' } },
    })
    need(positionals.length === 1, 'usage: node scripts/relate/effects.mjs DIR [--json]')
    const result = readEffects(positionals[0])
    console.log(values.json ? JSON.stringify(result, null, 2) : render(result))
  } catch (error) {
    console.error('Cannot read the results: ' + error.message)
    process.exitCode = 2
  }
}
