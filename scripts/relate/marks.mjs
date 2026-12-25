// Judges the two outcome marks from the results of a comparison plan (scripts/relate/measure-plan.mjs).
//   node scripts/relate/marks.mjs <folder> [--sixty <folder>] [--second <folder>]
//     [--markdown | --json] [--ledger FILE]
// <folder> is one that fetch-measure.mjs filled for one plan. A cell is one ruleset, pacing and course,
// over the plan's held-out blocks that race it. It passes when the full mind's falls per heat are at most
// 1.05 times the rule policy's (the control) and its overtakes per kilometre at least 0.95 times. The
// ratio is the mean over seeds for the mind over the mean for the control, the same means compare.mjs
// reports, before rounding. The 95% interval, from the variance of the paired seeds, is information only.
// Tuning blocks and the arms with one feature off are not judged.
// Judged are the comparison courses, unpaced and at 30 fps. Other courses are printed apart and never
// change the verdict. The 60 fps race has no verdict of its own: on every seed it was raced, its heats must
// equal the unpaced ones, whose verdicts then stand for it. If one differs there is no verdict, until the
// ten 60 fps cells have been raced on all 400 seeds. They are then judged like the others, so there are 30
// cells. --sixty names the folder of the plan that raced them.
// There is a verdict only on the full shape of #430 (marksGaps in measure-plan.mjs). On anything less the
// ratios are printed as information, with what is missing.
// When one or two cells miss, they may be raced on one more registered block of 400 seeds, and are then
// judged on all 800 seeds together (#430, decision 14). --second names the folder of that second plan.
// A verdict is on the first block that this racing code had. When the ledger, or any version of it in the
// repository's history, has another one for the same racing code, there is none, unless the plan's entry
// names that block in "after" with a "reason". Both are then printed first.
// The code that judges must be the code that raced: this checkout has the keys that the run recorded, and
// no changes but to the plan and the ledger. --ledger reads another file than the checkout's, without a
// history and without that check: it is for trials, and what it prints is no verdict to report.
// There is no verdict either when the engine of the minds failed in any cell of a folder, or lost too many of
// their decisions (engine-counts.mjs). What it counted is printed above the verdict.
// Exits 0 when every cell passes, 1 when any misses, and 2 when there is no verdict, because the plan
// falls short of that shape or the evidence is incomplete or inconsistent.
// A trial with --ledger exits 10 in place of 0 and 11 in place of 1, so that nothing takes it for a verdict.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { codeKeys } from './code-key.mjs'
import { addCounts, engineCounts, engineLine, noCounts } from './engine-counts.mjs'
import {
  COMPARISON_COURSES,
  DEFAULTS,
  LEDGER,
  MARK_SEEDS,
  PLAN,
  RACED,
  REPORTED_ARM,
  SECOND_CELLS,
  checkPlan,
  entryOf,
  heardFirsts,
  heldOutBlocks,
  ledgerHistory,
  marksGaps,
  notesOn,
  openRepo,
  ownerOf,
  planCells,
  span,
} from './measure-plan.mjs'

// What a trial adds to the exit code of a pass or a miss.
const TRIAL = 10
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
// The frozen policy the mind is held to under each ruleset, as compare.mjs names it. Its rows call the
// control v2 under both.
const CONTROLS = { 2: 'v2', 3: 'v3' }
// Settings compare.mjs records that change where it writes, not what it races.
const OUTPUT = ['json', 'save-baseline']
// Settings that say which heats a cell races. Any other must be the same in a second block.
const WHICH = ['seeds', 'seed-start', 'courses', 'rules', 'fps', 'ablate', 'split']

// What only a heat with minds leaves in a row: the turns they took, the intents they acted on, and the
// decisions they took from their own graphs. The last is null for a mind that learns of no tree.
const isMind = (side) => side.turns > 0 && side.intents !== undefined
const isLearning = (side) => isMind(side) && Array.isArray(side.decided)
const isControl = (side) => side.turns === undefined && side.intents === undefined && !side.decided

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

// What the engine counted in a cell, read or passed over. Throws when that can carry no verdict.
function readEngine(folder, { name, args }) {
  const { baseline } = load(join(folder, name), 'baseline.json')
  const ablate = args[args.indexOf('--ablate') + 1]
  const arms = args.includes('--ablate') ? ablate.split(',') : []
  const { counts, fault } = engineCounts(name, baseline.flat(), ['mind', ...arms])
  need(!fault, fault)
  return counts
}

const digest = (side) => createHash('sha256').update(JSON.stringify(side)).digest('hex')

// The heats of one cell, once its settings and its report agree with the plan.
function readCell(folder, { name, args }) {
  const dir = join(folder, name)
  const { control, settings, seeds, report } = load(dir, 'report.json')
  const { baseline } = load(dir, 'baseline.json')
  // compare.mjs records its defaults too, so a setting the plan leaves out must be at its default, and
  // the mind must be the one that is judged.
  const planned = Object.fromEntries(
    Object.entries({ ...DEFAULTS, ...RACED }).map(([key, value]) => [key, String(value)]),
  )
  for (let i = 0; i < args.length; i += 2) planned[args[i].slice(2)] = args[i + 1]
  for (const key of new Set([...Object.keys(planned), ...Object.keys(settings ?? {})]))
    need(
      OUTPUT.includes(key) || settings?.[key] === planned[key],
      `${name} raced --${key} ${settings?.[key]}, not ${planned[key] ?? 'left out'} as its plan says`,
    )
  need(
    control === CONTROLS[planned.rules],
    `${name} raced the control ${control}, and under rules ${planned.rules} the mind is held to ${CONTROLS[planned.rules]}`,
  )
  const course = planned.courses
  need(report?.length === 1 && report[0].course === course, `${name} did not report ${course} and it alone`)
  need(baseline?.length === 1, `${name} did not save the heats of ${course} and no others`)
  const arms = planned.ablate?.split(',') ?? []
  const rows = baseline[0].map(({ seed, v2, mind, ...others }) => {
    // The arms are not judged, but what is worked out from them elsewhere needs every heat.
    const sides = [['control', v2], ['mind', mind], ...arms.map((arm) => ['arm ' + arm, others[arm]])]
    for (const [side, heat] of sides)
      for (const { row } of MARKS)
        need(Number.isFinite(heat?.[row]), `${name} has no ${row} for seed ${seed}, in the ${side}`)
    // Two sides that changed places would turn every ratio round.
    need(isControl(v2), `${name} has the turns of a mind in the control's heat of seed ${seed}`)
    need(isLearning(mind), `${name} lacks a learning mind's turns or decisions in its heat of seed ${seed}`)
    for (const arm of arms)
      need(
        isMind(others[arm]) && (arm !== REPORTED_ARM || !others[arm].decided),
        `${name} has another heat than one of the arm ${arm} in its place on seed ${seed}`,
      )
    const pick = (side) => Object.fromEntries(MARKS.map(({ row }) => [row, side[row]]))
    // The digests cover all that compare.mjs saved of the two heats.
    return { seed, control: pick(v2), mind: pick(mind), digests: { control: digest(v2), mind: digest(mind) } }
  })
  return {
    name,
    rules: Number(planned.rules),
    fps: planned.fps === 'unpaced' ? planned.fps : Number(planned.fps),
    course,
    block: { start: Number(planned['seed-start']), seeds: Number(planned.seeds) },
    settings: Object.fromEntries(
      Object.entries(settings).filter(([key]) => ![...OUTPUT, ...WHICH].includes(key)),
    ),
    rows,
    seeds,
    report: report[0],
  }
}

// Every seed of the blocks that race a cell once, and no other.
function checkSeeds(rows, blocks, where) {
  const seen = new Set()
  for (const { seed } of rows) {
    need(!seen.has(seed), `${where} has seed ${seed} twice`)
    seen.add(seed)
    need(
      blocks.some((r) => seed >= r.start && seed < r.start + r.seeds),
      `${where} has seed ${seed}, which is outside its registered blocks`,
    )
  }
  for (const { start, seeds } of blocks)
    for (let seed = start; seed < start + seeds; seed++)
      need(seen.has(seed), `${where} is missing seed ${seed} of its registered blocks`)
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

const at = ({ rules, fps, course }) => `rules ${rules}, ${pace(fps)}, ${course}`
const keyOf = ({ rules, fps, course }) => [rules, fps, course].join()

// Reads a folder and checks that it holds every held-out heat of one plan, from one commit. The heats are
// pooled over the blocks into one cell for each ruleset, pacing and course.
function readRun(folder, ledger) {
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
    need(
      other.plan?.id === plan?.id,
      `${names[0]} belongs to plan ${plan?.id} and ${other.name} to plan ${other.plan?.id}`,
    )
    need(
      other.commit === commit,
      `${names[0]} raced commit ${commit} and ${other.name} raced commit ${other.commit}`,
    )
    need(other.code === code && other.race === race, `${names[0]} and ${other.name} raced different code`)
    need(isDeepStrictEqual(other.plan, plan), `${names[0]} and ${other.name} hold different plans`)
  }
  checkPlan(plan, ledger)
  const entry = entryOf(plan, ledger)
  need(
    !entry || (entry.code === code && entry.race === race),
    `plan ${plan.id} raced code ${code} (race key ${race}), and its ledger entry is for code ${entry?.code} (race key ${entry?.race})`,
  )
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

  const parts = Map.groupBy(
    held.map((cell) => readCell(folder, cell)),
    keyOf,
  )
  const pooled = [...parts.values()].map((list) => {
    const [{ rules, fps, course }] = list
    const rows = list.flatMap((part) => part.rows).sort((a, b) => a.seed - b.seed)
    checkSeeds(
      rows,
      list.map((part) => part.block),
      at(list[0]),
    )
    list.forEach(checkReport)
    return { rules, fps, course, rows }
  })
  const engine = names
    .map((name) =>
      readEngine(
        folder,
        cells.find((cell) => cell.name === name),
      ),
    )
    .reduce(addCounts, noCounts())
  const [[{ settings }]] = parts.values()
  const ranges = ledger.filter((entry) => entry.plan === ownerOf(plan))
  const seeds = ranges.reduce((n, r) => n + r.seeds, 0)
  return { plan, commit, code, race, entry, settings, ranges: ranges.map(span), seeds, pooled, engine }
}

// The control does not depend on pacing, so a difference means other code or settings.
function checkControls(pooled) {
  const known = new Map()
  for (const cell of pooled)
    for (const { seed, digests } of cell.rows) {
      const key = [cell.rules, cell.course, seed].join()
      const first = known.get(key) ?? { cell, digest: digests.control }
      known.set(key, first)
      need(
        first.digest === digests.control,
        `the control differs between ${at(first.cell)} and ${at(cell)} on seed ${seed}`,
      )
    }
}

// Compares each 60 fps cell with the unpaced one, on every seed it was raced and in every field that was
// saved for the mind. checkControls has already held the control to one heat at every pacing.
function checkSixty(pooled) {
  const cells = []
  for (const cell of pooled.filter((c) => c.fps === 60)) {
    const same = pooled.find((c) => keyOf(c) === keyOf({ ...cell, fps: 'unpaced' }))
    const unpaced = new Map(same?.rows.map((row) => [row.seed, row.digests.mind]))
    // Without the unpaced heats of all its seeds a cell cannot be compared.
    if (!cell.rows.every(({ seed }) => unpaced.has(seed))) continue
    const row = cell.rows.find(({ seed, digests }) => digests.mind !== unpaced.get(seed))
    const { rules, course, rows } = cell
    cells.push({
      rules,
      course,
      seeds: rows.length,
      differs: row ? { seed: row.seed } : null,
    })
  }
  return cells
}

const judgeAll = (rows) =>
  Object.fromEntries(
    MARKS.map((mark) => [
      mark.name,
      judge(
        mark,
        rows.map((r) => r.control[mark.row]),
        rows.map((r) => r.mind[mark.row]),
      ),
    ]),
  )
// A reported cell is never judged, so a control that never fell is no reason to stop.
const reportAll = (rows) =>
  Object.fromEntries(
    MARKS.map((mark) => {
      const [control, mind] = ['control', 'mind'].map((side) => rows.map((r) => r[side][mark.row]))
      if (mean(control) > 0) return [mark.name, judge(mark, control, mind)]
      return [mark.name, { control: 0, mind: mean(mind), ratio: null, interval: null, pass: null }]
    }),
  )
const passes = (cell) => MARKS.every(({ name }) => cell[name].pass)
// A cell as a second plan lists it.
const listed = ({ course, rules, fps }) => ({ course, rules, fps })

// Two runs are judged together only when they raced the same code with the same settings.
function checkSame(first, other) {
  const { id } = first.plan
  need(
    first.code === other.code,
    `the two plans raced different code: ${id} at ${first.commit} has key ${first.code}, ` +
      `${other.plan.id} at ${other.commit} has key ${other.code}`,
  )
  for (const key of new Set([...Object.keys(first.settings), ...Object.keys(other.settings)]))
    need(
      first.settings[key] === other.settings[key],
      `plan ${id} raced --${key} ${first.settings[key]} and plan ${other.plan.id} ${other.settings[key]}`,
    )
}

const isJudged = ({ course }) => COMPARISON_COURSES.includes(course)
const isSixty = (cell) => isJudged(cell) && cell.fps === 60
// Whether every judged course was raced at 60 fps on all seeds of the block, under both rulesets.
const allSixty = (pooled) =>
  pooled.filter((cell) => isSixty(cell) && cell.rows.length === MARK_SEEDS).length ===
  2 * COMPARISON_COURSES.length

// The first run's cells with the 60 fps cells of its follow-up in place of its own. Throws unless the
// other run is that follow-up and was called for.
function takeSixty(first, gaps, differs, other) {
  const { id } = first.plan
  need(other.plan.sixty, `plan ${other.plan.id} is not a 60 fps follow-up`)
  need(other.plan.sixty.of === id, `plan ${other.plan.id} is the 60 fps follow-up of another plan than ${id}`)
  need(!gaps.length, `plan ${id} gives no verdict, as it lacks ${gaps.join(', ')}`)
  need(
    differs,
    `every judged 60 fps heat of plan ${id} equals the unpaced one, so a follow-up settles nothing`,
  )
  need(!allSixty(first.pooled), `plan ${id} raced 60 fps on all ${MARK_SEEDS} seeds already`)
  checkSame(first, other)
  // The first seeds were raced twice, and a paced heat repeats from its seed.
  for (const cell of first.pooled.filter(isSixty)) {
    const again = new Map(
      other.pooled.find((c) => keyOf(c) === keyOf(cell)).rows.map(({ seed, digests }) => [seed, digests]),
    )
    const odd = cell.rows.find(({ seed, digests }) => !isDeepStrictEqual(digests, again.get(seed)))
    need(
      !odd,
      `the 60 fps race does not repeat: ${at(cell)} differs on seed ${odd?.seed} between plans ${id} and ${other.plan.id}`,
    )
  }
  return [...first.pooled.filter((cell) => !isSixty(cell)), ...other.pooled]
}

// Judges the cells that missed on both blocks together. Throws unless the second run is the one that
// decision 14 allows after the first.
function judgeSecond(first, result, second) {
  const { id } = first.plan
  need(second.plan.second, `plan ${second.plan.id} is not a second block`)
  need(second.plan.second.of === id, `plan ${second.plan.id} is the second block of another plan than ${id}`)
  need(!result.gaps.length, `plan ${id} gives no verdict, as it lacks ${result.gaps.join(', ')}`)
  const { missed } = result
  need(missed.length > 0, `no cell of plan ${id} missed, so a second block settles nothing`)
  need(
    missed.length <= SECOND_CELLS,
    `${missed.length} cells of plan ${id} missed, which is a miss outright: no second block applies`,
  )
  const cells = second.plan.second.cells
  const extra = cells.find((cell) => !missed.some((m) => keyOf(m) === keyOf(cell)))
  need(!extra, `plan ${second.plan.id} raced ${extra && at(extra)}, which did not miss in plan ${id}`)
  const left = missed.find((m) => !cells.some((cell) => keyOf(m) === keyOf(cell)))
  need(!left, `plan ${second.plan.id} left out ${left && at(left)}, which missed in plan ${id}`)
  checkSame(first, second)
  // The control may not differ between a course's two pacings here either.
  checkControls(second.pooled)
  const judged = missed.map((cell) => {
    const [one, two] = [first, second].map(({ pooled }) => pooled.find((c) => keyOf(c) === keyOf(cell)).rows)
    // checkPlan lets no two plans share a seed.
    const both = [...one, ...two]
    const [a, b, all] = [one, two, both].map((rows) => ({ seeds: rows.length, ...judgeAll(rows) }))
    return { ...cell, first: a, second: b, pooled: all, pass: passes(all) }
  })
  const { plan, commit, ranges, seeds, engine } = second
  return {
    plan: plan.id,
    commit,
    ranges,
    seeds,
    engine,
    cells: judged,
    missed: judged.filter((c) => !c.pass).map(listed),
  }
}

// Reads and checks a folder, and that of its second block if there is one, then judges them. Throws when
// the evidence cannot carry a verdict. `history` is what ledgerHistory found, or null when only the
// one ledger is known, and `judge` the keys of the code that judges.
export function readMarks(
  folder,
  ledger,
  { second: secondFolder, sixty: sixtyFolder, history = null, judge: own = null } = {},
) {
  const run = readRun(folder, ledger)
  const { plan, commit, code, race, entry, ranges, seeds } = run
  for (const [kind, what] of [
    ['second', 'second block'],
    ['sixty', '60 fps follow-up'],
  ])
    need(
      !plan[kind],
      `plan ${plan.id} is the ${what} of plan ${plan[kind]?.of}: give that plan's folder first and this one with --${kind}`,
    )
  // How a run is judged was registered with its code, so no other code may judge it.
  need(
    !own || (own.code === code && own.race === race),
    `this checkout is not the judge of plan ${plan.id}. Its keys are code ${own?.code} and race ${own?.race}, and the run ` +
      `recorded code ${code} and race ${race}. Check out commit ${commit}, or a later one that changed only the plan and the ledger`,
  )
  // Whether these seeds are a second try of code that already had its block.
  const firsts = entry ? heardFirsts(entry, ledger, history) : []
  const trial = !own
  const gaps = marksGaps(plan, ledger)
  checkControls(run.pooled)
  const differing = (cells) => cells.find((cell) => isJudged(cell) && cell.differs)
  let sixty = checkSixty(run.pooled)
  let followUp = null
  if (sixtyFolder !== undefined) {
    const other = readRun(sixtyFolder, ledger)
    run.pooled = takeSixty(run, gaps, differing(sixty), other)
    checkControls(run.pooled)
    sixty = checkSixty(run.pooled)
    followUp = {
      plan: other.plan.id,
      commit: other.commit,
      ranges: other.ranges,
      seeds: other.seeds,
      engine: other.engine,
    }
  }
  const { pooled } = run
  // One heat that is not the unpaced one makes 60 fps a pacing of its own, judged on all seeds.
  const wrong = differing(sixty)
  const sixtyJudged = Boolean(wrong) && allSixty(pooled)
  need(
    !wrong || sixtyJudged,
    wrong &&
      `the 60 fps race is not the unpaced race: the mind differs on rules ${wrong.rules}, ${wrong.course}, seed ${wrong.differs.seed}. ` +
        `The 60 fps cells must then be raced on all ${MARK_SEEDS} seeds and judged like the others: push a plan with "sixty": ${JSON.stringify({ of: plan.id })} and give its results with --sixty`,
  )
  // A 60 fps cell that equals the unpaced one is not listed again.
  const equal = (cell) =>
    cell.fps === 60 &&
    !(sixtyJudged && isJudged(cell)) &&
    sixty.some((c) => !c.differs && c.rules === cell.rules && c.course === cell.course)
  const listing = pooled.filter((cell) => !equal(cell))
  const table = (cells, by) =>
    cells.map((cell) => ({ ...listed(cell), seeds: cell.rows.length, ...by(cell.rows) }))
  const cells = table(listing.filter(isJudged), judgeAll)
  const checks = cells.flatMap((cell) => MARKS.map(({ name }) => cell[name].pass))
  const result = {
    // First, so that nobody reads a verdict without them.
    notes: entry ? notesOn(entry, ledger, history) : [],
    firsts,
    after: entry?.after ?? null,
    reason: entry?.reason ?? null,
    ledgerHistory: history !== null,
    // A trial carries no verdict, whatever `pass` says of the ratios.
    trial,
    plan: plan.id,
    commit,
    code,
    race,
    flags: plan.flags ?? {},
    ranges,
    seeds,
    cells,
    reported: table(
      listing.filter((cell) => !isJudged(cell)),
      reportAll,
    ),
    sixty,
    sixtyJudged,
    followUp,
    engine: run.engine,
    checks: checks.length,
    misses: checks.filter((pass) => !pass).length,
    missed: cells.filter((cell) => !passes(cell)).map(listed),
    gaps,
  }
  const second = secondFolder === undefined ? null : judgeSecond(run, result, readRun(secondFolder, ledger))
  const { missed } = result
  return {
    ...result,
    second,
    // What the plan of a second block would hold, when decision 14 allows one and it has not been raced.
    next:
      !gaps.length && !second && missed.length && missed.length <= SECOND_CELLS
        ? { of: plan.id, cells: missed }
        : null,
    decidedBy: gaps.length ? null : second ? 'decision 14, on both blocks' : 'the first block',
    // Null when there is no verdict, whatever the ratios are.
    pass: gaps.length ? null : second ? !second.missed.length : !missed.length,
    verdict: trial || gaps.length ? null : (second ? second.missed : missed).length ? 'miss' : 'pass',
  }
}

const pace = (fps) => (fps === 'unpaced' ? fps : fps + ' fps')

// Four decimals, or as many as it takes to show which side of the mark a close ratio is on.
function shown(mark, { ratio, pass }) {
  if (ratio === null) return 'n/a'
  let digits = 4
  while (digits < 9 && meets(mark, Number(ratio.toFixed(digits))) !== pass) digits++
  return ratio.toFixed(digits)
}
const between = (interval) => (interval ? interval.map((v) => v.toFixed(3)).join(' to ') : 'n/a')
const outcome = (pass, judged) =>
  pass === null ? 'no ratio' : judged ? (pass ? 'pass' : 'MISS') : pass ? 'within' : 'outside'
const limit = (mark) => (mark.most ? `at most ${mark.most}` : `at least ${mark.least}`)

function verdictOf({ checks, misses, missed, cells, pass, gaps, second, next }) {
  const names = (list) => list.map(at).join('; ')
  if (pass === null) return `No verdict: the marks also need ${gaps.join(', ')}.`
  if (second) {
    const all = `the ${cells.length - missed.length} cells that passed on the first block stand`
    return pass
      ? `PASS under decision 14: ${all}, and the ${second.cells.length} that missed meet both marks on both blocks together.`
      : `MISS under decision 14: on both blocks together ${names(second.missed)} still misses. There is no third block.`
  }
  if (pass) return `PASS: all ${checks} checks meet their mark.`
  const miss = `${misses} of ${checks} checks miss their mark, in ${missed.length} of ${cells.length} cells: ${names(missed)}.`
  return next
    ? `MISS: ${miss} Decision 14 allows one second block of 400 fresh seeds for exactly these cells. Its plan has "second": ${JSON.stringify(next)}`
    : `MISS outright: ${miss} Decision 14 allows a second block for at most ${SECOND_CELLS} cells, so none applies.`
}

// What the check of the 60 fps cells found, in one paragraph for each kind.
function sixtyNotes(sixty, judged, sixtyJudged, followUp) {
  const own = sixtyJudged ? sixty.filter(isJudged) : []
  const same = sixty.filter((cell) => !cell.differs && !own.includes(cell))
  const fewest = Math.min(...same.map((cell) => cell.seeds))
  const least = same.some((cell) => cell.seeds !== fewest) ? 'at least ' : ''
  const notes = same.length
    ? [
        `The 60 fps cells equal the unpaced cells on ${least}${fewest} seeds, for the control and the mind, ` +
          `in all ${same.length} pairs of a ruleset and a course compared. ${judged ? 'They carry the verdicts of the unpaced cells.' : 'They are not listed again.'}`,
      ]
    : []
  if (own.length) {
    const parted = own.filter((cell) => cell.differs)
    const [{ rules, course, differs }] = parted
    notes.push(
      `The 60 fps race is not the unpaced race in ${parted.length} of the ${own.length} judged pairs of a ruleset and a course, ` +
        `first on rules ${rules}, ${course}, seed ${differs.seed}. So all ${own.length} are judged like the others, on ${own[0].seeds} seeds` +
        (followUp
          ? ` that plan ${followUp.plan} raced at commit ${followUp.commit}, with the same code.`
          : '.'),
    )
  }
  for (const { rules, course, differs } of sixty.filter((cell) => cell.differs && !own.includes(cell)))
    notes.push(
      `On ${course}, which is not judged, the 60 fps race under rules ${rules} is not the unpaced race: ` +
        `the mind differs on seed ${differs.seed}.`,
    )
  return notes
}

export function render(result, markdown = false) {
  const table = (head, body) => {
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
  const titled = (title, ...rest) => (markdown ? `**${title}**` : title) + '\n\n' + table(...rest)
  const { plan, commit, code, race, flags, ranges, pass, cells, reported, sixty, second } = result
  const set = Object.entries(flags).map(([k, v]) => `, ${k} ${v}`)
  const where = ({ rules, fps, course }) => [String(rules), pace(fps), course]
  const head = ['rules', 'pacing', 'course', 'seeds', 'control', 'mind', 'ratio', '95% interval', 'result']
  const marks = (list, judged, note = '') =>
    MARKS.map((mark) =>
      titled(
        `${note}${mark.title}, mind over control, ${limit(mark)}`,
        head,
        list.map((cell) => {
          const r = cell[mark.name]
          return [
            ...where(cell),
            String(cell.seeds),
            r.control.toFixed(3),
            r.mind.toFixed(3),
            shown(mark, r),
            between(r.interval),
            outcome(r.pass, judged),
          ]
        }),
      ),
    )
  // Copied alone, the last line of a trial must not read as a verdict.
  const verdict = (result.trial && pass !== null ? 'TRIAL, not a verdict: ' : '') + verdictOf(result)
  const parts = [
    ...result.notes.map((note) => (markdown ? `**${note}**` : note)),
    `Plan ${plan}, commit ${commit}, held-out seeds ${ranges.join(', ')}${set.join('')}. Code key ${code}, race key ${race}.`,
    ...(result.ledgerHistory
      ? []
      : [
          'TRIAL, no verdict to report: with --ledger, earlier blocks were looked up in the given ledger file alone, ' +
            'not in the history of the repository, and nothing checked that this checkout is the registered judge.',
        ]),
    ...(cells.length ? marks(cells, pass !== null) : []),
    ...(reported.length ? marks(reported, false, 'Reported, not judged. ') : []),
    ...sixtyNotes(sixty, pass !== null && !result.sixtyJudged, result.sixtyJudged, result.followUp),
  ]
  if (second) {
    const side = (mark, r) => `${shown(mark, r)} (${r.mind.toFixed(3)} / ${r.control.toFixed(3)})`
    const blocks = ['first', 'second', 'pooled']
    const [{ first, second: more, pooled }] = second.cells
    const body = second.cells.flatMap((cell) =>
      MARKS.map((mark) => [
        ...where(cell),
        `${mark.title}, ${limit(mark)}`,
        ...blocks.map((block) => side(mark, cell[block][mark.name])),
        between(cell.pooled[mark.name].interval),
        outcome(cell.pooled[mark.name].pass, true),
      ]),
    )
    parts.push(
      `Second block: plan ${second.plan}, commit ${second.commit}, the same code, held-out seeds ${second.ranges.join(', ')}.`,
      titled(
        'The cells that missed, on each block and on both together: ratio (mind / control)',
        [
          ...['rules', 'pacing', 'course', 'mark'],
          `first ${first.seeds}`,
          `second ${more.seeds}`,
          `all ${pooled.seeds}`,
          `95% interval on all ${pooled.seeds}`,
          'result',
        ],
        body,
      ),
    )
  }
  parts.push(
    engineLine([result, result.followUp, second].map((run) => run?.engine ?? noCounts()).reduce(addCounts)),
    pass === null
      ? 'These ratios are information only.'
      : 'Judged on the ratio alone. The interval is information only.',
    markdown ? `**${verdict}**` : verdict,
  )
  return parts.join('\n\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        markdown: { type: 'boolean' },
        json: { type: 'boolean' },
        second: { type: 'string', multiple: true, default: [] },
        sixty: { type: 'string', multiple: true, default: [] },
        ledger: { type: 'string' },
      },
    })
    need(
      positionals.length === 1 && !(values.markdown && values.json),
      'usage: node scripts/relate/marks.mjs <folder> [--sixty <folder>] [--second <folder>] [--markdown | --json] [--ledger FILE]',
    )
    need(values.second.length < 2, 'there is one second block at most, so --second is given once')
    need(values.sixty.length < 2, 'there is one 60 fps follow-up at most, so --sixty is given once')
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
    const result = readMarks(positionals[0], ledger, {
      judge,
      second: values.second[0],
      sixty: values.sixty[0],
      history,
    })
    console.log(values.json ? JSON.stringify(result, null, 2) : render(result, values.markdown))
    process.exitCode = result.pass === null ? 2 : (result.pass ? 0 : 1) + (result.trial ? TRIAL : 0)
  } catch (error) {
    console.error('No verdict: ' + error.message)
    process.exitCode = 2
  }
}
