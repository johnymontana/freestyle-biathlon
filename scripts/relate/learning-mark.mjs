// Says whether learned trees lower falls on Rising Wolf, as registered on #430 before any held-out seed was
// raced (comment of 2026-12-23, 14:32 UTC, and its amendment of 18:16 UTC on what is resampled).
//   node scripts/relate/learning-mark.mjs <folder> [--json] [--ledger FILE]
// <folder> is one that fetch-measure.mjs filled for one plan. On is the built mind (mind), off the same mind
// that learns of no tree (the arm trunks), on the first 100 seeds of the plan's registered range. A heat
// counts all its falls. For unpaced and again for 30 fps, the difference of each seed and ruleset is on
// minus off, rules 2 and 3 together: the mean of 200 differences. The 95% interval is a percentile bootstrap
// over seeds: 100 seeds drawn with replacement, each with both its differences, and the mean of those, 10,000
// times over, from the 2.5th to the 97.5th percentile. The two heats of a seed share its field of riders, so
// they are not drawn apart.
// The random numbers start from a fixed seed, so a folder always gives the same result.
// It passes when the whole interval is below zero at both pacings. Garden Wall and Numa Woods must be there,
// and are printed beside it like any other course that raced the arm. None of them is judged. 60 fps, other
// arms and later blocks are passed over.
// It is judged once, on the first block of the racing code, which is found as marks.mjs finds it: in the
// ledger and every version of it in the repository's history. A second block (decision 14), a retry, a
// 60 fps follow-up or any other plan gets no verdict. Nor does any plan from a checkout that is not the code
// it registered, or that holds changes to it. --ledger reads another file, without a history or that check:
// a trial, which has no verdict and exits 10 in place of 0 and 11 in place of 1.
// There is no verdict either when the engine of the minds failed in any cell of the folder, judged or passed
// over, or lost too many of their decisions (engine-counts.mjs). What it counted is printed above the verdict.
// Exits 0 on a pass, 1 on a miss, and 2 when the results cannot carry a verdict or measure-plan.mjs cannot be
// loaded. Node itself exits 1 when this file cannot be read, so an exit code counts only beside its line, PASS
// or MISS.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'

// Loaded here and not by an import statement: when one of those fails, Node exits 1 before this file runs,
// and 1 says that the mark was missed.
const isMain = process.argv[1] === fileURLToPath(import.meta.url)
const cannotStart = (error) => {
  if (!isMain) throw error
  console.error('No verdict: this tool cannot start: ' + error.message)
  process.exit(2)
}
const plans = await import('./measure-plan.mjs').catch(cannotStart)
const { codeKeys } = await import('./code-key.mjs').catch(cannotStart)
const counters = await import('./engine-counts.mjs').catch(cannotStart)
const { addCounts, engineCounts, engineLine, noCounts } = counters
const { DEFAULTS, LEDGER, MARK_SEEDS, PLAN, RACED, REPORTED_ARM: ARM } = plans
const { checkPlan, entryOf, firstBlock, ledgerHistory, notesOn } = plans
const { openRepo, planCells, span } = plans
const used = { DEFAULTS, LEDGER, MARK_SEEDS, PLAN, RACED, ARM, checkPlan, entryOf, firstBlock, notesOn }
if (!codeKeys) cannotStart(new Error('code-key.mjs has no codeKeys'))
for (const [name, value] of Object.entries({ addCounts, engineCounts, engineLine, noCounts }))
  if (!value) cannotStart(new Error(`engine-counts.mjs has no ${name}`))
for (const [name, value] of Object.entries({ ...used, ledgerHistory, openRepo, planCells, span }))
  if (value === undefined) cannotStart(new Error(`measure-plan.mjs has no ${name}`))

export const JUDGED = 'rising-wolf'
// Printed with their intervals beside it, as the rule says, and never judged.
const BESIDE = ['garden-wall', 'numa-woods']
const RULES = ['2', '3']
const FPS = ['unpaced', '30']
export const SEEDS = 100
export const DRAWS = 10000
const RANDOM_SEED = 430
// What a trial adds to the exit code of a pass or a miss.
const TRIAL = 10

const need = (ok, message) => {
  if (!ok) throw new Error(message)
}
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const load = (dir, file) => {
  const path = join(dir, file)
  need(existsSync(path), `${path} is missing`)
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error(`cannot read ${path}: ${error.message}`)
  }
}

// Whole numbers from 0 up to n, from a fixed start (mulberry32).
function draws(state) {
  return (n) => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * n)
  }
}

// The value a share of the way through a sorted list, between two neighbours where it falls there.
export function percentile(sorted, share) {
  const at = share * (sorted.length - 1)
  const low = Math.floor(at)
  const high = Math.ceil(at)
  return sorted[low] + (at - low) * (sorted[high] - sorted[low])
}

// The 95% percentile interval of the mean difference. `seeds` has the differences of each seed, as many for
// one as for another, and a draw takes all those of a seed.
export function interval(seeds) {
  const draw = draws(RANDOM_SEED)
  const sums = seeds.map((differences) => differences.reduce((s, d) => s + d, 0))
  const heats = seeds.length * seeds[0].length
  const means = Float64Array.from({ length: DRAWS }, () => {
    let sum = 0
    for (let i = 0; i < sums.length; i++) sum += sums[draw(sums.length)]
    return sum / heats
  }).sort()
  return [percentile(means, 0.025), percentile(means, 0.975)]
}

// What a cell must have raced: its plan's arguments, and compare.mjs's defaults where the plan is silent.
function expected(args) {
  const options = { ...DEFAULTS, ...RACED }
  for (let i = 0; i < args.length; i += 2) options[args[i].slice(2)] = args[i + 1]
  return Object.fromEntries(Object.entries(options).map(([key, value]) => [key, String(value)]))
}

// What each column must be. A row says it too: only the heat of a mind has turns and intents, and only that of
// a mind that learns of trees counts the trunks it knew.
const COLUMNS = [
  { name: 'mind', knows: 'saw', learns: true },
  { name: ARM, knows: 'none', learns: false },
]
const isMind = (heat) => heat?.turns > 0 && heat.intents !== undefined
const isLearning = (heat) => heat.trunksKnown !== null && typeof heat.trunksKnown === 'object'

// The heats of one cell, each { seed, rules, fps, course, on, off }, with falls for on and off.
function readCell(folder, name, options) {
  const { settings, switches, seeds, report } = load(join(folder, name), 'report.json')
  const { baseline } = load(join(folder, name), 'baseline.json')
  for (const key of new Set([...Object.keys(options), ...Object.keys(settings ?? {})]))
    need(
      ['json', 'save-baseline'].includes(key) || settings?.[key] === options[key],
      `${name} raced --${key} ${settings?.[key]}, not ${options[key] ?? 'left out'}`,
    )
  for (const { name: column, knows } of COLUMNS) {
    const own = column === ARM ? switches?.arms?.[ARM] : switches?.mind
    need(own?.knows === knows, `${name} raced the column ${column} with knows ${own?.knows}, not ${knows}`)
  }
  const courses = options.courses.split(',')
  need(
    isDeepStrictEqual(
      report?.map((r) => r.course),
      courses,
    ) && baseline?.length === courses.length,
    `${name} did not save the heats of ${courses.join(' and ')} and no others`,
  )
  return baseline.flatMap((rows, i) => {
    need(
      isDeepStrictEqual(
        seeds,
        rows.map((row) => row.seed),
      ),
      `${name} reports other seeds than it saved for ${courses[i]}`,
    )
    const heats = rows.map((row) => {
      const [on, off] = [row.mind?.falls, row[ARM]?.falls]
      for (const falls of [on, off])
        need(Number.isInteger(falls) && falls >= 0, `${name} lacks the falls of seed ${row.seed}`)
      for (const { name: column, learns } of COLUMNS) {
        const heat = row[column]
        const wrong = !isMind(heat)
          ? 'a heat without minds'
          : isLearning(heat) !== learns && `a mind that learns of ${learns ? 'no tree' : 'trees'}`
        need(!wrong, `${name} has in the column ${column} ${wrong}, on seed ${row.seed}`)
      }
      return { seed: row.seed, rules: options.rules, fps: options.fps, course: courses[i], on, off }
    })
    // The saved heats must be the ones behind the cell's own report.
    for (const [side, said] of [
      ['on', report[i].mind?.fallsPerHeat],
      ['off', report[i].ablations?.[ARM]?.off?.fallsPerHeat],
    ])
      need(
        Math.abs(said - mean(heats.map((h) => h[side]))) < 0.00051,
        `${name} reports other falls with the trees ${side} on ${courses[i]} than its saved heats give`,
      )
    return heats
  })
}

// Throws unless the plan is the first block of its racing code: this mark has no second try. Returns what a
// reader must know of other blocks, in words. Which block is the first is decided as for marks.mjs.
function checkFirst(plan, ledger, history, { code, race }) {
  const { id } = plan
  const entry = entryOf(plan, ledger)
  const first = firstBlock(race, ledger, history)
  const told =
    'Learned trees are judged once, on the first block. ' +
    (first
      ? `The first block of this racing code is plan ${first.plan}, seeds ${span(first)}`
      : 'The ledger and its history name no one block as the first of this racing code')
  need(!plan.second, `plan ${id} is the second block of plan ${plan.second?.of}. ${told}`)
  need(!plan.sixty, `plan ${id} is the 60 fps follow-up of plan ${plan.sixty?.of}. ${told}`)
  need(entry, `plan ${id} has no registered range of ${MARK_SEEDS} seeds. ${told}`)
  need(entry.after === undefined, `plan ${id} is a retry after plan ${entry.after}. ${told}`)
  need(
    entry.code === code && entry.race === race,
    `plan ${id} raced code ${code} (race key ${race}), and its ledger entry is for other code`,
  )
  return notesOn(entry, ledger, history)
}

// `history` is what ledgerHistory found, or null when only the one ledger is known, and `judge` the keys of the
// code that judges, or null for a trial.
export function readLearning(folder, ledger, history = null, judge = null) {
  need(existsSync(folder), folder + ' does not exist')
  const names = readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort()
  need(names.length > 0, folder + ' holds no cells')
  const records = names.map((name) => ({ name, ...load(join(folder, name), 'measure.json') }))
  const [{ commit, code, race, plan }] = records
  need(/^[0-9a-f]{40}$/.test(commit), `${names[0]} does not name its commit`)
  for (const key of [code, race])
    need(/^[0-9a-f]{64}$/.test(key), `${names[0]} does not have the keys of its code`)
  for (const other of records) {
    need(other.commit === commit, `${names[0]} and ${other.name} raced different commits`)
    need(other.code === code && other.race === race, `${names[0]} and ${other.name} raced different code`)
    need(isDeepStrictEqual(other.plan, plan), `${names[0]} and ${other.name} hold different plans`)
  }
  need(
    !judge || (judge.code === code && judge.race === race),
    `this checkout is not the judge of plan ${plan.id}. Its keys are code ${judge?.code} and race ${judge?.race}, and the run ` +
      `recorded code ${code} and race ${race}. Check out commit ${commit}, or a later one that changed only the plan and the ledger`,
  )
  checkPlan(plan, ledger)
  const notes = checkFirst(plan, ledger, history, { code, race })
  for (const [name, value] of Object.entries(plan.flags ?? {}))
    need(
      value === DEFAULTS[name],
      `plan ${plan.id} sets ${name} ${value}, and this is judged at ${DEFAULTS[name]}`,
    )
  const ranges = ledger.filter((entry) => entry.plan === plan.id)
  need(ranges.length === 1, `plan ${plan.id} needs one registered range, and has ${ranges.length}`)
  const first = { start: ranges[0].start, seeds: SEEDS }
  const end = first.start + SEEDS

  const cells = new Map(planCells(plan).map((cell) => [cell.name, cell]))
  const engines = []
  const heats = names.flatMap((name) => {
    const cell = cells.get(name)
    need(cell, `the folder ${name} is not a cell of plan ${plan.id}`)
    const options = expected(cell.args)
    const { baseline } = load(join(folder, name), 'baseline.json')
    const arms = options.ablate?.split(',') ?? []
    engines.push(engineCounts(name, baseline.flat(), ['mind', ...arms]))
    const start = Number(options['seed-start'])
    const last = start + Number(options.seeds) - 1
    const raced = FPS.includes(options.fps) && options.ablate?.split(',').includes(ARM)
    if (!raced || last < first.start || start >= end) return []
    need(start >= first.start && last < end, `${name} races seeds beside the first ${SEEDS}, ${span(first)}`)
    return readCell(folder, name, options)
  })

  const raced = new Set(heats.map((h) => h.course))
  const missing = [JUDGED, ...BESIDE].filter((course) => !raced.has(course))
  need(
    !missing.length,
    `the arm ${ARM} on seeds ${span(first)} lacks ${missing.join(' and ')}. The rule judges ${JUDGED} and prints ${BESIDE.join(' and ')} beside it`,
  )
  const courses = [...new Set([JUDGED, ...BESIDE, ...raced])]
  const results = courses.flatMap((course) =>
    FPS.map((fps) => {
      // By ruleset, the heats of every seed in order.
      const sides = RULES.map((rules) => {
        const where = `${course}, rules ${rules}, ${pace(fps)}`
        const rows = heats
          .filter((h) => h.course === course && h.fps === fps && h.rules === rules)
          .sort((a, b) => a.seed - b.seed)
        need(rows.length > 0, `${where} did not race the arm ${ARM} on seeds ${span(first)}`)
        for (let seed = first.start; seed < end; seed++) {
          const { length } = rows.filter((h) => h.seed === seed)
          need(length === 1, `${where} has seed ${seed} ${length ? 'twice' : 'missing'}`)
        }
        need(rows.length === SEEDS, `${where} has seeds beside ${span(first)}`)
        return rows
      })
      const pairs = sides.flat()
      const gap = ({ on, off }) => on - off
      const range = interval(sides[0].map((_, k) => sides.map((rows) => gap(rows[k]))))
      return {
        course,
        fps,
        heats: pairs.length,
        on: mean(pairs.map((p) => p.on)),
        off: mean(pairs.map((p) => p.off)),
        difference: mean(pairs.map(gap)),
        interval: range,
        // Null where nothing is judged.
        pass: course === JUDGED ? range[1] < 0 : null,
      }
    }),
  )
  for (const { fault } of engines) need(!fault, fault)
  const pass = results.every((r) => r.pass !== false)
  return {
    // First, so that nobody reads a verdict without them.
    notes,
    ledgerHistory: history !== null,
    // A trial carries no verdict, whatever `pass` says of the interval.
    trial: !judge,
    plan: plan.id,
    commit,
    seeds: span(first),
    engine: engines.map(({ counts }) => counts).reduce(addCounts, noCounts()),
    results,
    pass,
    verdict: judge ? (pass ? 'pass' : 'miss') : null,
  }
}

const pace = (fps) => (fps === 'unpaced' ? fps : fps + ' fps')
const signed = (v) => (v > 0 ? '+' : '') + v.toFixed(3)

export function render({ notes, ledgerHistory, trial, plan, commit, seeds, engine, results, pass }) {
  const head = [
    'course',
    'pacing',
    'heats',
    'falls on',
    'falls off',
    'on minus off',
    '95% interval',
    'result',
  ]
  const body = results.map((r) => [
    r.course,
    pace(r.fps),
    r.heats,
    r.on.toFixed(3),
    r.off.toFixed(3),
    signed(r.difference),
    r.interval.map(signed).join(' to '),
    r.pass === null ? 'not judged' : r.pass ? 'pass' : 'MISS',
  ])
  return [
    ...notes,
    `Learned trees, plan ${plan}, commit ${commit}, seeds ${seeds}, rules 2 and 3 together. Falls a heat.`,
    ...(ledgerHistory
      ? []
      : [
          'TRIAL, no verdict to report: with --ledger, earlier blocks were looked up in the given ledger file alone, ' +
            'not in the history of the repository, and nothing checked that this checkout is the registered judge.',
        ]),
    [head, head.map(() => '---'), ...body].map((r) => `| ${r.join(' | ')} |`).join('\n'),
    `The interval is the ${DRAWS} bootstrap means' 2.5th to 97.5th percentile, over seeds.`,
    engineLine(engine),
    // Copied alone, the last line of a trial must not read as a verdict.
    (trial ? 'TRIAL, not a verdict: ' : '') +
      (pass
        ? `PASS: learned trees lower falls on ${JUDGED} at both pacings.`
        : `MISS: an interval on ${JUDGED} is not wholly below zero.`),
  ].join('\n\n')
}

if (isMain) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        json: { type: 'boolean' },
        ledger: { type: 'string' },
      },
    })
    need(
      positionals.length === 1,
      'usage: node scripts/relate/learning-mark.mjs <folder> [--json] [--ledger FILE]',
    )
    const root = fileURLToPath(new URL('../../', import.meta.url))
    const ledger = JSON.parse(readFileSync(values.ledger ?? join(root, LEDGER), 'utf8'))
    // An entry that was taken out of the ledger still tells of a block.
    const history = values.ledger ? null : ledgerHistory(openRepo(root))
    let judge = null
    try {
      if (!values.ledger) judge = codeKeys(root, undefined, [PLAN, LEDGER])
    } catch (error) {
      throw new Error(`this checkout cannot judge: ${error.message}`)
    }
    const result = readLearning(positionals[0], ledger, history, judge)
    console.log(values.json ? JSON.stringify(result, null, 2) : render(result))
    process.exitCode = (result.pass ? 0 : 1) + (result.trial ? TRIAL : 0)
  } catch (error) {
    console.error('No verdict: ' + error.message)
    process.exitCode = 2
  }
}
