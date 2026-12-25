// The second computation of the on-against-off mark of learned trees (#430, #432): what tree learning
// changes in the falls of a heat, with its 95% interval over seeds.
//   node scripts/relate/paired-check.mjs <folder> --from <first seed of the registered block>
//     [--arm trunks] [--course rising-wolf] [--also garden-wall,numa-woods] [--seeds 100] [--json]
// <folder> is one that fetch-measure.mjs filled: a folder a cell, each with measure.json (commit, code keys,
// plan and cell), report.json (the settings, the seeds and the averages) and baseline.json (every heat).
// The rule asks for two separately written computations, so this file imports nothing of the repository but
// two guards that compute no mark: the line of the held-out seeds (HELD_OUT in held-out.mjs) and the check of
// the engine's counters (engine-counts.mjs). It shares no other code with marks.mjs, effects.mjs or the first
// computation. Keep it that way.
//
// Give it the folder of the first block alone. The caller must pass --from as the first seed of the first
// registered block: the tool reads no register and cannot tell. The caller must also look for the line
// PASS or MISS as well as the exit code, since Node may end without having run this file or shown its text.
//
// A cell holds one course, and its name says which. A block's own pacings, courses, arms and seeds come
// before those of its plan. Folders of older plans, with several courses in a cell or no course in its name,
// are refused, and so are a second block and a 60-frame follow-up, which race no pair of on and off.
// Race the arm on the first 100 seeds of the block only. Blocks without it are passed over, but a judged
// course that races it on any other seed has no verdict, at 60 frames too. Every cell of the folder must be
// of one commit and of one plan, whether it is judged, printed or passed over. Each must hold the two keys of
// that commit, `code` and `race`, each of 64 hex digits as code-key.mjs writes them, and all cells the same
// two. An experiment's cell is refused.
// Every cell of the folder must agree with itself in its name, plan and arguments (measure.json), its
// settings, control and seeds (report.json) and the shape of baseline.json. The heats are held against the
// seeds and falls of the report in the cells with the arm: at every pacing for the judged course, unpaced
// and at 30 frames for those of --also, and in no other cell. On and off are not told apart by name alone:
// a rider that learns has counted the trunks it knows (trunksKnown) and one that does not has null.
// In every cell, read or passed over, a heat of the mind or of an arm, which is a mind too, must count at
// least one turn (`turns` in baseline.json). One without was raced without its minds. The count is one for all
// riders of the heat, so a single rider without a turn does not show. The heats of the control have no minds
// and no count, and those of a split are saved without one: neither is asked for it.
// In every cell too, the engine of those minds must have worked: no error, no unread decision, and fewer late
// and missed ones than engine-counts.mjs allows. What it counted is printed above the verdict.
// The key in baseline.json is a hash of the code, the settings and the ordered seeds, whatever the arms. It
// cannot be worked out from the folder, so cells are held against each other: those that raced different
// heats have different keys, and those of one commit that raced the same heats have one.
//
// A pair is one heat raced with learning on (the row's `mind`) and off (the row's arm, `trunks`), and its
// difference is the falls on minus the falls off. The pairs of rules 2 and rules 3 are one sample at each
// pacing. Falls are whole numbers, so the differences are added as whole numbers, without rounding, and
// the mean is that sum divided once by the number of pairs. Both are printed. The mean is written with
// the fewest digits that give the same double again, so two exact computations agree digit for digit.
//
// The interval is a percentile bootstrap over seeds. Each of 10,000 resamples draws as many seeds as there
// are, with replacement, and takes both pairs of each. The generator is xoshiro128**, its state filled by
// SplitMix32 from 20261223, and starts anew for every interval, so none depends on what else is printed.
// Two sound bootstraps differ by chance: an end has a standard deviation of about 0.01 falls on ordinary
// data, and up to about 0.05 when a few heats have very many falls. The rule lets the two differ by 0.05,
// so on such data they may lie further apart with neither at fault. An end that is nearer to zero than this
// noise may fall on either side of it. The rule gives no verdict when the two upper ends do.
// The ends are order statistics of the resampled means: the 250th smallest and the 250th largest. That is
// 2.5% of 10,000 counted from each end, so at least 2.5% of the resamples lie at or beyond each end and
// swapping on and off mirrors the interval exactly. Nothing is interpolated: each end is the mean of a
// resample that was drawn, and whether it is below zero is decided on its whole-number sum.
//
// The mark passes when the upper end is below zero unpaced and at 30 frames. Exits 0 on a pass, 1 on a
// miss and 2 without a verdict: when the pairs are not exactly those of the block, when the folder is read
// for information only (--from below HELD_OUT of held-out.mjs, --seeds other than 100, another --arm or
// --course, the plan of a rehearsal), or when anything unforeseen happens, such as output that cannot be
// written.
// The figures of the courses of --also never change the verdict. A fault in their pairs, or a setting that
// the rule is not for, is printed in their place. Any other fault named above, within a cell or between two,
// stops everything, whatever the course: a missing key and a heat without a turn do too.
import { readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { addCounts, engineCounts, engineLine, noCounts } from './engine-counts.mjs'
import { HELD_OUT } from './held-out.mjs'

const REGISTERED = { arm: 'trunks', course: 'rising-wolf', seeds: 100 }
const RULES = ['2', '3']
const PACINGS = ['unpaced', '30']
// The policy that compare.mjs races beside the minds under each rule set.
const CONTROLS = { 2: 'v2', 3: 'v3' }
// The last seed that a block labelled tuning may hold.
const TUNING = 100
const RESAMPLES = 10000
const TAIL = 250
const RANDOM_SEED = 20261223
const NEAR = 0.05

// What compare.mjs records for the mind the game opens and the default field. Any other value raced
// something the rule does not name.
const FIXED = {
  riders: '8',
  difficulty: 'normal',
  senses: 'on',
  map: 'on',
  learning: 'off',
  candidate: 'off',
  mind: 'built',
  knows: 'saw',
  teach: 'strikes',
}
// Settings that say which heats a cell has, which arms are beside them and where it wrote.
const PER_CELL = [
  'courses',
  'rules',
  'fps',
  'seeds',
  'seed-start',
  'ablate',
  'split',
  'json',
  'save-baseline',
]
// Settings that every key of a baseline.json is made from, beside the seeds, and those that no key is.
const IN_KEY = ['courses', 'riders', 'rules', 'difficulty', 'senses', 'map', 'learning', 'fps']
const NOT_IN_KEY = ['ablate', 'split', 'json', 'save-baseline']

class Fault extends Error {}
const need = (ok, message) => {
  if (!ok) throw new Fault(message)
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isWhole = (v) => Number.isSafeInteger(v) && v >= 0
const pace = (fps) => (fps === 'unpaced' ? fps : fps + ' fps')

// SplitMix32: a Weyl sequence through the 32-bit finalizer of MurmurHash3.
export function splitMix32(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x9e3779b9) >>> 0
    let z = state
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b)
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35)
    return (z ^ (z >>> 16)) >>> 0
  }
}

// xoshiro128** 1.1 (Blackman and Vigna) from its four words of state.
export function xoshiro128(a, b, c, d) {
  const turn = (x, k) => (x << k) | (x >>> (32 - k))
  return () => {
    const result = Math.imul(turn(Math.imul(b, 5), 7), 9) >>> 0
    const t = b << 9
    c ^= a
    d ^= b
    b ^= c
    a ^= d
    c ^= t
    d = turn(d, 11)
    return result
  }
}

// A whole number below n, each equally likely: draws past the last full multiple of n are thrown away.
function below(next, n) {
  const limit = 2 ** 32 - (2 ** 32 % n)
  let x = next()
  while (x >= limit) x = next()
  return x % n
}

// seeds: one list a seed with the differences of its pairs, every list equally long.
export function pairedInterval(seeds) {
  const sums = seeds.map((pairs) => pairs.reduce((s, x) => s + x, 0))
  const n = sums.length
  const each = seeds[0].length
  const pairs = n * each
  const sum = sums.reduce((s, x) => s + x, 0)

  const fill = splitMix32(RANDOM_SEED)
  const next = xoshiro128(fill(), fill(), fill(), fill())
  const drawn = new Float64Array(RESAMPLES)
  for (let r = 0; r < RESAMPLES; r++) {
    let total = 0
    for (let i = 0; i < n; i++) total += sums[below(next, n)]
    drawn[r] = total
  }
  drawn.sort()
  const low = drawn[TAIL - 1]
  const high = drawn[RESAMPLES - TAIL]

  const mean = sum / pairs
  const spread = sums.reduce((s, x) => s + (x / each - mean) ** 2, 0)
  const error = Math.sqrt(spread / (n - 1) / n)
  const interval = [low / pairs, high / pairs]
  const normal = [mean - 1.96 * error, mean + 1.96 * error]
  return {
    seeds: n,
    pairs,
    sum,
    mean,
    interval,
    normal,
    normalFar: interval.some((end, i) => Math.abs(end - normal[i]) > NEAR),
    belowZero: high < 0,
  }
}

function load(folder, name, file) {
  try {
    return JSON.parse(readFileSync(join(folder, name, file), 'utf8'))
  } catch (error) {
    throw new Fault(`cannot read ${file} of cell ${name}: ${error.message}`)
  }
}

// What a plan says a cell raced, by the rule planCells follows. Null when it has no such cell.
function planned(plan, { rules, fps, courses, 'seed-start': start }, label) {
  const has = (list, value) => Array.isArray(list) && list.map(String).includes(value)
  if (!isObject(plan) || !Array.isArray(plan.blocks) || !has(plan.rules, rules)) return null
  const at = plan.blocks.findIndex((block) => String(block?.start) === start && block.label === label)
  if (at < 0) return null
  // What a block says for itself comes before what the plan says for all of them.
  const block = { ...plan, ...plan.blocks[at] }
  if (!has(block.fps, fps) || !has(block.courses, courses)) return null
  // The repeat arm is left out of unpaced cells, and only the first block splits a field.
  const arms = (list) =>
    (list ?? []).filter((arm) => arm !== 'repeat' || fps !== 'unpaced').join(',') || undefined
  return {
    ...plan.flags,
    seeds: block.seeds,
    ablate: arms(block.ablate),
    split: arms(at === 0 ? plan.split : []),
  }
}

// One cell, once its three files agree with each other. Whether it is wanted is decided later.
function readCell(folder, name) {
  const measure = load(folder, name, 'measure.json')
  const saved = load(folder, name, 'report.json')
  const heats = load(folder, name, 'baseline.json')
  need(/^[0-9a-f]{40}$/.test(measure?.commit), `cell ${name} does not name its commit`)
  for (const key of ['code', 'race'])
    need(
      typeof measure[key] === 'string' && /^[0-9a-f]{64}$/.test(measure[key]),
      `cell ${name} has no ${key} key of 64 hex digits in its measure.json`,
    )
  need(!measure.experiment, `cell ${name} is of an experiment, not of a comparison`)
  need(
    measure.cell?.name === name,
    `folder ${name} holds the cell ${measure.cell?.name}, not the one it is named for`,
  )
  const { settings, seeds, report, control } = saved ?? {}
  need(isObject(settings), `cell ${name} does not record its settings`)
  const { args, label } = measure.cell
  need(Array.isArray(args) && args.length % 2 === 0, `cell ${name} does not record its arguments in pairs`)
  const given = new Set()
  for (let i = 0; i < args.length; i += 2) {
    need(/^--./.test(args[i]), `cell ${name} has the argument ${args[i]} where an option belongs`)
    const key = args[i].slice(2)
    given.add(key)
    need(
      String(settings[key]) === String(args[i + 1]),
      `cell ${name} raced --${key} ${settings[key]}, not ${args[i + 1]} as its measure.json says`,
    )
  }
  for (const key of ['courses', 'rules', 'fps', 'seeds', 'seed-start', 'ablate', 'split'])
    need(
      given.has(key) || (['ablate', 'split'].includes(key) && settings[key] === undefined),
      `the measure.json of cell ${name} does not say --${key}`,
    )

  const { rules, fps, courses: course } = settings
  need(
    /^[^,]+$/.test(course),
    `cell ${name} has --courses ${course}, and a cell of the judged run holds one course`,
  )
  need(RULES.includes(rules), `cell ${name} raced rules ${rules}: only rules 2 and 3 can be read`)
  need([...PACINGS, '60'].includes(fps), `cell ${name} has an unknown pacing: ${fps}`)
  need(control === CONTROLS[rules], `cell ${name} raced rules ${rules} against the control ${control}`)

  const start = settings['seed-start']
  const { plan } = measure
  for (const [key, what] of Object.entries({ second: 'a second block', sixty: 'a 60-frame follow-up' }))
    need(
      plan?.[key] === undefined,
      `cell ${name} is of plan ${plan?.id}, ${what}, which races no pair of learning on and off`,
    )
  const plans = planned(plan, settings, label)
  need(
    plans,
    `the plan of cell ${name} has no cell of rules ${rules}, ${pace(fps)}, ${course}, block ${label} at ${start}`,
  )
  for (const [key, value] of Object.entries(plans))
    need(
      String(settings[key]) === String(value),
      `cell ${name} raced --${key} ${settings[key]}, not ${value} as its plan says`,
    )
  for (const key of Object.keys(plan.flags ?? {}))
    need(given.has(key), `the measure.json of cell ${name} does not say --${key}`)
  const named = `${plan.id}-r${rules}-${fps}-${course}-${start}-${settings.learning}`
  need(name === named, `cell ${name} holds what a cell named ${named} would`)

  for (const key of ['seeds', 'seed-start'])
    need(/^[1-9]\d*$/.test(settings[key]), `cell ${name} has --${key} ${settings[key]}, not a plain number`)
  const count = Number(settings.seeds)
  need(
    Array.isArray(seeds) &&
      seeds.length === count &&
      seeds.every((seed, i) => isWhole(seed) && seed === Number(start) + i),
    `cell ${name} does not report the ${count} seeds from ${start} that it was given`,
  )
  need(
    label !== 'tuning' || Number(start) + count - 1 <= TUNING,
    `cell ${name} is labelled tuning, and its seeds from ${start} are not`,
  )
  need(
    Array.isArray(report) && report.length === 1 && report[0]?.course === course && report[0].seeds === count,
    `cell ${name} does not report ${count} seeds of ${course} and nothing else`,
  )
  const rows = heats?.baseline
  need(
    Array.isArray(rows) && rows.length === 1 && Array.isArray(rows[0]) && rows[0].every(isObject),
    `cell ${name} did not save the heats of one course`,
  )
  const { key } = heats
  need(/^[0-9a-f]{64}$/.test(key), `the baseline.json of cell ${name} has no key as compare.mjs makes it`)
  const arms = typeof settings.ablate === 'string' ? settings.ablate.split(',') : []
  need(new Set(arms).size === arms.length, `cell ${name} names an arm twice: ${settings.ablate}`)
  // A heat that is not there is found where the pairs are made.
  for (const row of rows[0])
    for (const column of ['mind', ...arms].filter((column) => isObject(row[column])))
      need(
        isWhole(row[column].turns) && row[column].turns > 0,
        `cell ${name}, seed ${row.seed}: the heat of ${column} counts ${JSON.stringify(row[column].turns) ?? 'no'} turns, so it was raced without its minds`,
      )
  const counted = ['mind', ...arms].map((column) => {
    const raced = rows[0].filter((row) => isObject(row[column]))
    const { counts, fault } = engineCounts('cell ' + name, raced, [column])
    need(!fault, fault)
    return counts
  })
  const engine = counted.reduce(addCounts)
  const { commit, code, race } = measure
  return {
    ...{ name, commit, code, race, plan, settings, course, rules, fps, seeds, arms, key, engine },
    report: report[0],
    rows: rows[0],
  }
}

// Whether each baseline.json can be the one its cell raced, as far as the keys of other cells tell.
function checkKeys(cells) {
  const heats = ({ settings, seeds }) => JSON.stringify([IN_KEY.map((key) => settings[key]), seeds])
  const inputs = ({ commit, settings }) =>
    JSON.stringify([
      commit,
      Object.entries(settings)
        .filter(([key]) => !NOT_IN_KEY.includes(key))
        .sort(),
    ])
  const known = cells.map((cell) => ({ ...cell, heats: heats(cell), inputs: inputs(cell) }))
  for (const [i, cell] of known.entries())
    for (const other of known.slice(0, i)) {
      const names = `cell ${other.name} and cell ${cell.name}`
      if (cell.key === other.key)
        need(
          cell.heats === other.heats,
          `${names} raced different heats, but their baseline.json have one key`,
        )
      else
        need(
          cell.inputs !== other.inputs,
          `${names} raced the same heats, but their baseline.json have two keys`,
        )
    }
}

function checkSettings({ name, settings }) {
  for (const [key, value] of Object.entries(FIXED))
    need(
      settings[key] === value,
      `cell ${name} raced --${key} ${settings[key]}, and the rule is for ${key} ${value}`,
    )
  for (const key of Object.keys(settings))
    need(
      Object.hasOwn(FIXED, key) || PER_CELL.includes(key),
      `cell ${name} has a setting the rule does not know: ${key} ${settings[key]}`,
    )
}

// The falls on and off of each heat of one course of a cell, as { seed, on, off }.
function cellPairs(cell, arm) {
  const { name, settings, seeds, report, rows } = cell
  checkSettings(cell)
  const pairs = rows.map((row) => {
    const { seed } = row
    need(isWhole(seed) && seed > 0, `cell ${name} has a heat without a seed`)
    need(isObject(row.v2), `cell ${name} has no heat of the control for seed ${seed}`)
    const falls = (key, learning) => {
      const heat = row[key]
      need(isObject(heat), `cell ${name} has no heat with learning ${learning} for seed ${seed}`)
      need(
        isWhole(heat.falls),
        `cell ${name}, seed ${seed}, learning ${learning}: ${JSON.stringify(heat.falls)} is not a count of falls`,
      )
      need(
        heat.riders === Number(settings.riders),
        `cell ${name}, seed ${seed}, learning ${learning}: a field of ${heat.riders}, not ${settings.riders}`,
      )
      // compare.mjs groups the same falls by their cause.
      const causes = isObject(heat.fallsByCause) ? Object.values(heat.fallsByCause).flat().length : 'no'
      need(
        causes === heat.falls,
        `cell ${name}, seed ${seed}, learning ${learning}: ${heat.falls} falls, but ${causes} falls by cause`,
      )
      const { trunksKnown: known } = heat
      // Of the arms, only the registered one is known to learn of no trunk.
      if (key === 'mind' || key === REGISTERED.arm)
        need(
          learning === 'on' ? isObject(known) : known === null,
          `cell ${name}, seed ${seed}, learning ${learning}: trunksKnown is ${JSON.stringify(known)}, so the heat is not one with learning ${learning}`,
        )
      return heat.falls
    }
    return { seed, on: falls('mind', 'on'), off: falls(arm, 'off') }
  })
  need(
    seeds.length === pairs.length && seeds.every((seed, i) => seed === pairs[i].seed),
    `cell ${name} reports other seeds than it saved`,
  )
  // The report rounds to a thousandth. This catches a file of another run beside this one.
  const sides = [
    ['on', report.mind?.fallsPerHeat],
    ['off', report.ablations?.[arm]?.off?.fallsPerHeat],
  ]
  for (const [side, reported] of sides) {
    const mean = pairs.reduce((s, p) => s + p[side], 0) / pairs.length
    need(
      Number.isFinite(reported) && Math.abs(reported - mean) < 0.00051,
      `cell ${name} reports ${JSON.stringify(reported)} falls a heat with learning ${side}, but its saved heats give ${mean}`,
    )
  }
  return pairs
}

// The falls on minus off of each seed of one course at one pacing, one map a rule set. Throws a Fault when a
// seed is there twice or is none of the block.
function differences(cells, { course, fps, arm, from, count }) {
  const last = from + count - 1
  return RULES.map((rules) => {
    const where = `${course}, ${pace(fps)}, rules ${rules}`
    const falls = new Map()
    for (const cell of cells.filter((c) => c.course === course && c.fps === fps && c.rules === rules))
      for (const { seed, on, off } of cellPairs(cell, arm)) {
        need(!falls.has(seed), `${where}: seed ${seed} is there twice`)
        need(seed >= from && seed <= last, `${where}: seed ${seed} is outside the block ${from} to ${last}`)
        falls.set(seed, on - off)
      }
    return falls
  })
}

// The figures of one course at one pacing. Throws a Fault unless its pairs are exactly the block's.
function figures(cells, asked) {
  const { course, fps, arm, from, count } = asked
  const where = `${course}, ${pace(fps)}`
  const last = from + count - 1
  need(
    cells.some((cell) => cell.course === course && cell.fps === fps),
    `${where}: no cell has this pacing with the arm ${arm}`,
  )
  const byRules = differences(cells, asked)
  const [two, three] = byRules
  const block = Array.from({ length: count }, (_, i) => from + i)
  for (const seed of block) {
    const has = byRules.map((falls) => falls.has(seed))
    need(
      has[0] === has[1],
      `${where}: seed ${seed} was raced under rules ${has[0] ? 2 : 3} and not under rules ${has[0] ? 3 : 2}`,
    )
    need(has[0], `${where}: seed ${seed} of the block ${from} to ${last} is missing`)
  }
  const alone = byRules.map((falls, i) => {
    const sum = block.reduce((s, seed) => s + falls.get(seed), 0)
    return { rules: Number(RULES[i]), pairs: count, sum, mean: sum / count }
  })
  return { fps, ...pairedInterval(block.map((seed) => [two.get(seed), three.get(seed)])), alone }
}

// Every cell of the folder must be of one commit and one plan, read or not.
function checkRun([first, ...rest]) {
  for (const { name, commit, code, race, plan } of rest) {
    need(
      commit === first.commit,
      `cell ${first.name} was raced by commit ${first.commit} and cell ${name} by commit ${commit}`,
    )
    // Both keys are worked out from the files of the commit.
    need(
      code === first.code && race === first.race,
      `cell ${first.name} and cell ${name} are of one commit and have different code keys`,
    )
    need(
      plan.id === first.plan.id,
      `cell ${first.name} is of plan ${first.plan.id} and cell ${name} of plan ${plan.id}`,
    )
    need(
      JSON.stringify(plan) === JSON.stringify(first.plan),
      `cell ${first.name} and cell ${name} hold different plans under the id ${plan.id}`,
    )
  }
}

export function pairedCheck(folder, { from, count, arm, course, also }) {
  let entries
  try {
    entries = readdirSync(folder, { withFileTypes: true })
  } catch (error) {
    throw new Fault(`cannot read the folder ${folder}: ${error.message}`)
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : 1))
  const passedOver = []
  const all = []
  const cells = []
  // Cells at 60 frames are not judged. Those of the judged course are held to the same block.
  const sixty = []
  for (const entry of entries) {
    const over = (why) => passedOver.push({ name: entry.name, why })
    // fetch-measure.mjs unpacks into a hidden folder first.
    if (entry.name.startsWith('.')) over('hidden')
    else if (entry.isFile()) over('not a folder')
    else {
      const cell = readCell(folder, entry.name)
      // Without its heats, which may be many.
      all.push({ ...cell, rows: null, report: null })
      if (![course, ...also].includes(cell.course)) over('course ' + cell.course)
      else if (cell.fps === '60') {
        over('60 fps')
        if (cell.arms.includes(arm)) sixty.push(cell)
      } else if (!cell.arms.includes(arm)) over(`does not race the arm ${arm}`)
      else {
        cells.push(cell)
        const others = cell.arms.filter((name) => name !== arm)
        if (typeof cell.settings.split === 'string') others.push('split ' + cell.settings.split)
        if (others.length) over('only its other arms: ' + others.join(', '))
      }
    }
  }
  checkKeys(all)
  checkRun(all)
  const judgedCells = cells.filter((cell) => cell.course === course)
  need(judgedCells.length, `no cell of ${folder} races ${course} with the arm ${arm}`)
  const judged = PACINGS.map((fps) => figures(cells, { course, fps, arm, from, count }))
  differences(sixty, { course, fps: '60', arm, from, count })

  const beside = also.map((name) => {
    const own = cells.filter((cell) => cell.course === name)
    if (!own.length) return { course: name, absent: true }
    const pacings = PACINGS.map((fps) => {
      try {
        return figures(cells, { course: name, fps, arm, from, count })
      } catch (error) {
        if (error instanceof Fault) return { fps, fault: error.message }
        throw error
      }
    })
    return { course: name, pacings }
  })

  const information = []
  if (from < HELD_OUT) information.push(`seed ${from} is below ${HELD_OUT}, so the block is not held out`)
  if (count !== REGISTERED.seeds) information.push(`${count} seeds, and the rule is for ${REGISTERED.seeds}`)
  if (arm !== REGISTERED.arm) information.push(`arm ${arm}, and the rule is for ${REGISTERED.arm}`)
  if (course !== REGISTERED.course)
    information.push(`course ${course}, and the rule is for ${REGISTERED.course}`)
  const { id, rehearsal } = judgedCells[0].plan
  if (rehearsal) information.push(`plan ${id} is a rehearsal, which judges nothing`)
  return {
    verdict: information.length ? null : judged.every((p) => p.belowZero) ? 'PASS' : 'MISS',
    information,
    commit: judgedCells[0].commit,
    arm,
    from,
    to: from + count - 1,
    course,
    pacings: judged,
    also: beside,
    engine: all.map((cell) => cell.engine).reduce(addCounts, noCounts()),
    passedOver,
  }
}

function show(result) {
  const out = []
  if (result.information.length)
    out.push('INFORMATION ONLY, NOT A REGISTERED BLOCK', ...result.information.map((why) => '  ' + why), '')
  out.push(
    `Falls a heat, learning on minus off (arm ${result.arm}), seeds ${result.from} to ${result.to}`,
    'commit ' + result.commit,
    `The block is the one --from names. Check in the register that seed ${result.from} is its first.`,
  )
  const print = ({ course, pacings, absent }, role) => {
    out.push('', `${course} (${role})`)
    if (absent) out.push('  not in this folder')
    for (const p of pacings ?? []) {
      if (p.fault) {
        out.push(`  ${pace(p.fps)}: NOT COMPUTED. ${p.fault}`)
        continue
      }
      out.push(
        `  ${pace(p.fps)}: ${p.seeds} seeds, ${p.pairs} pairs`,
        `    mean ${p.mean} (sum ${p.sum} over ${p.pairs})`,
        `    95% interval ${p.interval.join(' to ')}`,
        ...p.alone.map((a) => `    rules ${a.rules} alone: mean ${a.mean} (sum ${a.sum} over ${a.pairs})`),
        `    normal approximation ${p.normal.join(' to ')}`,
      )
      if (p.normalFar)
        out.push(`    WARNING: an end of the normal approximation is more than ${NEAR} from the bootstrap's`)
    }
  }
  print(result, result.information.length ? 'not judged here' : 'judged')
  for (const course of result.also) print(course, 'beside it, never judged')
  if (result.passedOver.length) {
    out.push('', 'Passed over:')
    for (const { name, why } of result.passedOver) out.push(`  ${name}: ${why}`)
  }
  const ends = result.pacings.map((p) => `${p.interval[1]} ${pace(p.fps)}`).join(' and ')
  out.push(
    '',
    engineLine(result.engine),
    '',
    result.verdict === null
      ? 'No verdict: information only.'
      : `${result.verdict}: the upper end is ${ends}, and must be below zero at both.`,
  )
  return out.join('\n')
}

function options(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      from: { type: 'string' },
      seeds: { type: 'string', default: String(REGISTERED.seeds) },
      arm: { type: 'string', default: REGISTERED.arm },
      course: { type: 'string', default: REGISTERED.course },
      also: { type: 'string', default: 'garden-wall,numa-woods' },
      json: { type: 'boolean', default: false },
    },
  })
  need(positionals.length === 1, 'name exactly one results folder')
  need(values.from !== undefined, '--from is not given: name the first seed of the registered block')
  const whole = (key, least) => {
    const n = /^[1-9]\d*$/.test(values[key]) ? Number(values[key]) : NaN
    need(n >= least && n <= 0xffffffff, `--${key} must be a whole number of ${least} or more`)
    return n
  }
  const from = whole('from', 1)
  // One seed has no spread, so there is no interval from it.
  const count = whole('seeds', 2)
  // These name columns of a heat that are not arms.
  need(!['seed', 'v2', 'mind', 'split', ''].includes(values.arm), `--arm ${values.arm} is not an arm`)
  const also = values.also.split(',').filter((name) => name && name !== values.course)
  return {
    folder: positionals[0],
    given: { from, count, arm: values.arm, course: values.course, also: [...new Set(also)] },
  }
}

// What the command prints and exits with, so that a test can ask without starting a process.
export function answer(argv) {
  const json = argv.includes('--json')
  try {
    const { folder, given } = options(argv)
    const result = pairedCheck(folder, given)
    return {
      status: { PASS: 0, MISS: 1 }[result.verdict] ?? 2,
      stdout: (json ? JSON.stringify(result) : show(result)) + '\n',
      stderr: '',
    }
  } catch (error) {
    // Exit 1 means a miss, so nothing unforeseen may end with it either.
    const fault = error instanceof Fault || String(error.code).startsWith('ERR_PARSE_ARGS')
    return {
      status: 2,
      stdout: json ? JSON.stringify({ verdict: null, fault: error.message }) + '\n' : '',
      stderr: `No verdict: ${fault ? error.message : error.stack}\n`,
    }
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Node ends with 1 on an error that nothing catches, and 1 is a miss. An error in writing comes here too.
  process.on('uncaughtException', (error) => {
    try {
      process.stderr.write(`No verdict: ${error.stack}\n`)
    } finally {
      process.exit(2)
    }
  })
  const { status, stdout, stderr } = answer(process.argv.slice(2))
  // The verdict stands only once all of it is written.
  process.exitCode = 2
  const write = (stream, text, then) => (text ? stream.write(text, (error) => error || then()) : then())
  write(process.stdout, stdout, () => write(process.stderr, stderr, () => (process.exitCode = status)))
}
