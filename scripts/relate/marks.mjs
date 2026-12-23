// Judges the two outcome marks from the results of a comparison plan (scripts/relate/measure-plan.mjs).
//   node scripts/relate/marks.mjs <folder> [--markdown | --json] [--ledger FILE]
// <folder> is one that fetch-measure.mjs filled for one plan. For each ruleset, pacing and course it
// pools the rule policy (the control) and the full mind over the plan's held-out blocks. A cell
// passes when falls per heat are at most 1.05 times the control and overtakes per kilometre at least
// 0.95 times. The ratio is the mean over seeds for the mind over the mean for the control, the same
// means compare.mjs reports, before rounding. The 95% interval, from the variance of the paired
// seeds, is information only. Tuning blocks and the arms with one feature off are not judged.
// There is a verdict only on the full shape of #430 (marksGaps in measure-plan.mjs): 400 held-out
// seeds, both rulesets, all three pacings, the comparison courses and the default field. On anything
// less the ratios are printed as information, with what is missing.
// Exits 0 when every cell passes, 1 when any misses, and 2 when there is no verdict, because the plan
// falls short of that shape or the evidence is incomplete or inconsistent.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { DEFAULTS, LEDGER, checkPlan, heldOutBlocks, marksGaps, planCells, span } from './measure-plan.mjs'

export const MARKS = [
  { name: 'falls', title: 'Falls per heat', row: 'falls', report: 'fallsPerHeat', most: 1.05 },
  {
    name: 'overtakes',
    title: 'Overtakes per kilometre',
    row: 'overtakesPerKm',
    report: 'overtakesPerKm',
    least: 0.95,
  },
]
// Settings compare.mjs records that change where it writes, not what it races.
const OUTPUT = ['json', 'save-baseline']

const need = (ok, message) => {
  if (!ok) throw new Error(message)
}
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
// Sums of floats can land a hair past a mark they equal.
const meets = ({ most = Infinity, least = -Infinity }, ratio) => {
  const r = Math.round(ratio * 1e9) / 1e9
  return r <= most && r >= least
}

// The mind against the control on the same seeds, in the same order.
export function judge(mark, control, mind) {
  const base = mean(control)
  need(base > 0, `the control has no ${mark.name}, so there is no ratio to judge`)
  const ratio = mean(mind) / base
  const rest = control.map((x, i) => mind[i] - ratio * x)
  const n = control.length
  const error = n > 1 ? Math.sqrt(rest.reduce((s, e) => s + e * e, 0) / (n - 1) / n) / base : null
  return {
    control: base,
    mind: mean(mind),
    ratio,
    interval: error === null ? null : [ratio - 1.96 * error, ratio + 1.96 * error],
    pass: meets(mark, ratio),
  }
}

const load = (dir, file) => {
  const path = join(dir, file)
  need(existsSync(path), `${path} is missing`)
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error(`cannot read ${path}: ${error.message}`)
  }
}

// The heats of one cell by course, once its settings and its report agree with the plan.
function readCell(folder, { name, args }, courses) {
  const dir = join(folder, name)
  const { settings, seeds, report } = load(dir, 'report.json')
  const { baseline } = load(dir, 'baseline.json')
  // compare.mjs records its defaults too, so a setting the plan leaves out must be at its default.
  const planned = Object.fromEntries(Object.entries(DEFAULTS).map(([key, value]) => [key, String(value)]))
  for (let i = 0; i < args.length; i += 2) planned[args[i].slice(2)] = args[i + 1]
  for (const key of new Set([...Object.keys(planned), ...Object.keys(settings ?? {})]))
    need(
      OUTPUT.includes(key) || settings?.[key] === planned[key],
      `${name} raced --${key} ${settings?.[key]}, not ${planned[key] ?? 'left out'} as its plan says`,
    )
  need(
    Array.isArray(report) &&
      isDeepStrictEqual(
        report.map((r) => r.course),
        courses,
      ),
    `${name} did not report the plan's courses in order`,
  )
  need(baseline?.length === courses.length, `${name} did not save the heats of every course`)
  return baseline.map((heats, i) => {
    const rows = heats.map(({ seed, v2, mind }) => {
      for (const side of [v2, mind])
        for (const { row } of MARKS)
          need(Number.isFinite(side?.[row]), `${name} has no ${row} for seed ${seed} on ${courses[i]}`)
      const digest = createHash('sha256').update(JSON.stringify(v2)).digest('hex')
      const pick = (side) => Object.fromEntries(MARKS.map(({ row }) => [row, side[row]]))
      return { seed, control: pick(v2), mind: pick(mind), digest }
    })
    return { name, rows, seeds, report: report[i] }
  })
}

// Every seed of the registered ranges once, and no other.
function checkSeeds(rows, ranges, where) {
  const seen = new Set()
  for (const { seed } of rows) {
    need(!seen.has(seed), `${where} has seed ${seed} twice`)
    seen.add(seed)
    need(
      ranges.some((r) => seed >= r.start && seed < r.start + r.seeds),
      `${where} has seed ${seed}, which is outside the registered range`,
    )
  }
  for (const { start, seeds } of ranges)
    for (let seed = start; seed < start + seeds; seed++)
      need(seen.has(seed), `${where} is missing seed ${seed} of the registered range`)
}

// The saved heats must be the ones behind the cell's own report.
function checkReport({ name, rows, seeds, report }) {
  need(
    isDeepStrictEqual(
      seeds,
      rows.map((r) => r.seed),
    ),
    `${name} reports other seeds than it saved`,
  )
  for (const [side, key] of [
    ['control', 'v2'],
    ['mind', 'mind'],
  ])
    for (const { row, report: field } of MARKS)
      need(
        Math.abs(report[key]?.[field] - mean(rows.map((r) => r[side][row]))) < 0.00051,
        `${name} reports another ${field} for the ${side} on ${report.course} than its saved heats give`,
      )
}

// Reads and checks a folder, then judges it. Throws when the evidence cannot carry a verdict.
export function readMarks(folder, ledger) {
  need(existsSync(folder), folder + ' does not exist')
  const names = readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort()
  need(names.length > 0, folder + ' holds no cells')
  const records = names.map((name) => ({ name, ...load(join(folder, name), 'measure.json') }))
  const [{ commit, plan }] = records
  need(/^[0-9a-f]{40}$/.test(commit), `${names[0]} does not name its commit`)
  for (const other of records) {
    need(
      other.plan?.id === plan?.id,
      `${names[0]} belongs to plan ${plan?.id} and ${other.name} to plan ${other.plan?.id}`,
    )
    need(
      other.commit === commit,
      `${names[0]} raced commit ${commit} and ${other.name} raced commit ${other.commit}`,
    )
    need(isDeepStrictEqual(other.plan, plan), `${names[0]} and ${other.name} hold different plans`)
  }
  checkPlan(plan, ledger)
  const blocks = heldOutBlocks(plan)
  need(blocks.length > 0, `plan ${plan.id} has no held-out block, and the marks are judged on nothing else`)
  const cells = planCells(plan)
  for (const { name, cell } of records)
    need(
      cell?.name === name && cells.some((c) => c.name === name),
      `the folder ${name} is not the cell of plan ${plan.id} it claims to be`,
    )
  const held = cells.filter((cell) => blocks.some((block) => block.label === cell.label))
  const missing = held.filter((cell) => !names.includes(cell.name)).map((cell) => cell.name)
  need(!missing.length, 'cells are missing: ' + missing.join(', '))

  const ranges = ledger.filter((entry) => entry.plan === plan.id)
  const results = []
  for (const rules of plan.rules) {
    const controls = plan.courses.map(() => null)
    for (const fps of plan.fps) {
      // planCells names a cell by its ruleset, pacing and first seed.
      const prefix = `${plan.id}-r${rules}-${fps}-`
      const read = held
        .filter((cell) => cell.name.startsWith(prefix))
        .map((cell) => readCell(folder, cell, plan.courses))
      for (const [i, course] of plan.courses.entries()) {
        const parts = read.map((cell) => cell[i])
        const rows = parts.flatMap((part) => part.rows).sort((a, b) => a.seed - b.seed)
        const where = `rules ${rules}, ${pace(fps)}, ${course}`
        checkSeeds(rows, ranges, where)
        parts.forEach(checkReport)
        // The control does not depend on pacing, so a difference means other code or settings.
        controls[i] ??= { where, rows }
        const other = rows.find((row, k) => row.digest !== controls[i].rows[k].digest)
        need(!other, `the control differs between ${controls[i].where} and ${where} on seed ${other?.seed}`)
        const marks = Object.fromEntries(
          MARKS.map((mark) => [
            mark.name,
            judge(
              mark,
              rows.map((r) => r.control[mark.row]),
              rows.map((r) => r.mind[mark.row]),
            ),
          ]),
        )
        results.push({ rules, fps, course, seeds: rows.length, ...marks })
      }
    }
  }
  const checks = results.flatMap((r) => MARKS.map(({ name }) => r[name].pass))
  const seeds = ranges.reduce((n, r) => n + r.seeds, 0)
  const gaps = marksGaps(plan, ledger)
  return {
    plan: plan.id,
    commit,
    flags: plan.flags ?? {},
    ranges: ranges.map(span),
    seeds,
    cells: results,
    checks: checks.length,
    misses: checks.filter((pass) => !pass).length,
    // Null when there is no verdict, whatever the ratios are.
    pass: gaps.length ? null : checks.every(Boolean),
    gaps,
  }
}

const pace = (fps) => (fps === 'unpaced' ? fps : fps + ' fps')

// Four decimals, or as many as it takes to show which side of the mark a close ratio is on.
function shown(mark, { ratio, pass }) {
  let digits = 4
  while (digits < 9 && meets(mark, Number(ratio.toFixed(digits))) !== pass) digits++
  return ratio.toFixed(digits)
}

export function render(result, markdown = false) {
  const head = ['rules', 'pacing', 'course', 'seeds', 'control', 'mind', 'ratio', '95% interval', 'result']
  const table = (body) => {
    if (markdown) return [head, head.map(() => '---'), ...body].map((r) => `| ${r.join(' | ')} |`).join('\n')
    const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)))
    return [head, ...body]
      .map((r) =>
        r
          .map((v, i) => v.padEnd(widths[i]))
          .join('  ')
          .trimEnd(),
      )
      .join('\n')
  }
  const { plan, commit, flags, ranges, checks, misses, pass, gaps } = result
  const set = Object.entries(flags).map(([k, v]) => `, ${k} ${v}`)
  const judged = pass !== null
  const verdict = !judged
    ? `No verdict: the marks also need ${gaps.join(', ')}.`
    : pass
      ? `PASS: all ${checks} checks meet their mark.`
      : `MISS: ${misses} of ${checks} checks miss their mark.`
  const parts = [
    `Plan ${plan}, commit ${commit}, held-out seeds ${ranges.join(', ')}${set.join('')}.`,
    ...MARKS.map((mark) => {
      const limit = mark.most ? `at most ${mark.most}` : `at least ${mark.least}`
      const title = `${mark.title}, mind over control, ${limit}`
      const body = result.cells.map((cell) => {
        const r = cell[mark.name]
        return [
          String(cell.rules),
          pace(cell.fps),
          cell.course,
          String(cell.seeds),
          r.control.toFixed(3),
          r.mind.toFixed(3),
          shown(mark, r),
          r.interval ? r.interval.map((v) => v.toFixed(3)).join(' to ') : 'n/a',
          judged ? (r.pass ? 'pass' : 'MISS') : r.pass ? 'within' : 'outside',
        ]
      })
      return (markdown ? `**${title}**` : title) + '\n\n' + table(body)
    }),
    judged
      ? 'Judged on the ratio alone. The interval is information only.'
      : 'These ratios are information only.',
    markdown ? `**${verdict}**` : verdict,
  ]
  return parts.join('\n\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        markdown: { type: 'boolean' },
        json: { type: 'boolean' },
        ledger: { type: 'string', default: fileURLToPath(new URL('../../' + LEDGER, import.meta.url)) },
      },
    })
    need(
      positionals.length === 1 && !(values.markdown && values.json),
      'usage: node scripts/relate/marks.mjs <folder> [--markdown | --json] [--ledger FILE]',
    )
    const result = readMarks(positionals[0], JSON.parse(readFileSync(values.ledger, 'utf8')))
    console.log(values.json ? JSON.stringify(result, null, 2) : render(result, values.markdown))
    process.exitCode = result.pass === null ? 2 : result.pass ? 0 : 1
  } catch (error) {
    console.error('No verdict: ' + error.message)
    process.exitCode = 2
  }
}
