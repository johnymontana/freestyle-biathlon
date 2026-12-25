// Validates scripts/relate/experiment-plan.json, a comparison on tuning seeds that a work branch runs
// on CI runners, and decides whether a push starts it (.github/workflows/relate-experiment.yml).
//   node scripts/relate/experiment-plan.mjs --branch claude/relate-exp-<name>
//     says what pushing HEAD to that branch would start. Run it before pushing.
//   node scripts/relate/experiment-plan.mjs --ci
//     decides from the workflow's environment and writes the matrix to GITHUB_OUTPUT.
//   node scripts/relate/experiment-plan.mjs --check
//     fails unless report.json and baseline.json hold exactly the seeds of the cell in CELL.
// An experiment explores, and marks.mjs gives no verdict on one: use measure-plan.mjs for that. New
// arms and flags are allowed, as measuring them is the point, so they are checked as plain tokens. The
// arms of compare.mjs must also be ones that the branch's own comparison-plan.mjs races.
// The plan is untrusted input and never supplies an argument itself.
// The seed limit binds the plan, not the branch's code. A plan can't hand a program a held-out seed in
// any form that Number() reads, and --check rejects results that name other seeds. But a branch runs the
// code it commits, and code with a seed written in it could race that seed and report others. Only
// reading the code finds that.
// This file runs without installed packages, so the job that decides installs nothing.
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import * as module from 'node:module'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { lines } from '../../src/geo.js'

// comparison-plan.mjs reads what the arms switch from the game's own modules, one of which imports three
// and uses it only to draw. An empty module takes the place of a package that is not installed.
const absent = module.registerHooks?.({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || /^[./]|^\w+:/.test(specifier)) throw error
      return { url: 'data:text/javascript,', format: 'module', shortCircuit: true }
    }
  },
})
const { columnMind, comparisonArms, splitArms } = await import('./comparison-plan.mjs')
absent?.deregister()

export const PLAN = 'scripts/relate/experiment-plan.json'
// The committed example. Putting it back after an experiment must not start one.
export const EXAMPLE = 'exp-example'

const TUNING = { first: 1, last: 100 }
// For checking a finished choice once, on a branch that says so.
const VERIFY = { first: 20001, last: 29999 }
const SEEDS = 100
const CELLS = 24
const RULES = [2, 3]
const FPS = ['unpaced', 60, 30]
const FRAMES = [1, 4, 6]
const RACE = ['blocks', 'seeds', 'rules', 'fps', 'courses', 'ablate', 'split', 'flags', 'script']
const KEYS = ['id', 'purpose', ...RACE, 'frames']
// Options that planCells or the workflow sets. Any other name with "seed" in it is refused too.
const RESERVED = [
  'save-baseline',
  'baseline',
  'json',
  'workers',
  'courses',
  'rules',
  'fps',
  'ablate',
  'split',
]

// heat-runner.mjs builds a pursuit start from an earlier heat on the seed plus 100000, a held-out seed.
// quality.mjs races one for --format all. The plan's flags cannot ask for one. A script that asks by itself is not found here, only by reading it.
const PURSUIT = 'a pursuit start, which first races a heat on the seed plus 100000, a held-out seed'

const need = (ok, message) => {
  if (!ok) throw new Error(message)
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isToken = (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v)
const isValue = (v) =>
  ['string', 'number'].includes(typeof v) && /^[A-Za-z0-9][A-Za-z0-9.,_-]{0,79}$/.test(String(v))
// A flag or arm of a new program could be read as a seed. No held-out seed is this small, and settings
// rarely need more. Decimals are not whole numbers, so 0.123456 is fine. Exponents and hexadecimal are
// refused whatever their size, also with a bare point (1.e6). Octal and binary digits read as a decimal number
// larger than their value. Whatever else Number() reads as more, Infinity for one, is refused by its value.
const LARGEST = 20000
const holdsSeed = (v) =>
  /\d\.?e[+-]?\d|0x[\da-f]/i.test(v) ||
  String(v)
    .split(',')
    .some((n) => Number(n) > LARGEST) ||
  (String(v).match(/(?<!\d|\d\.)\d+/g) ?? []).some((n) => Number(n) > LARGEST)
const SEEDLIKE = `a number above ${LARGEST}, an exponent or a hexadecimal number`
const isCount = (n) => Number.isInteger(n) && n >= 1 && n <= SEEDS
const only = (value, keys, where) => {
  need(isObject(value), where + ' must be an object')
  for (const key of Object.keys(value)) need(keys.includes(key), where + ' has an unknown key: ' + key)
}
const choices = (list, allowed, where) => {
  need(Array.isArray(list) && list.length > 0, where + ' must be a list with at least one entry')
  need(new Set(list).size === list.length, where + ' repeats an entry')
  for (const v of list) need(allowed.includes(v), `${where} has an unknown entry: ${JSON.stringify(v)}`)
}
const checkArms = (arms, where) => {
  need(Array.isArray(arms) && arms.every(isToken), where + ' must be a list of lower-case arm names')
  need(new Set(arms).size === arms.length, where + ' repeats an arm')
  need(!arms.some(holdsSeed), `${where} cannot hold ${SEEDLIKE}`)
}

export const isExperimentBranch = (branch) => /^claude\/relate-exp-[A-Za-z0-9._/-]+$/.test(branch)
const mayVerify = (branch) => /^claude\/relate-exp-verify-[A-Za-z0-9._/-]+$/.test(branch)

function checkRace(plan, branch) {
  for (const key of ['blocks', 'seeds', 'rules', 'fps', 'courses', 'ablate'])
    need(plan[key] !== undefined, 'the plan needs ' + key)
  need(isCount(plan.seeds), `seeds must be 1 to ${SEEDS}`)
  choices(plan.rules, RULES, 'rules')
  choices(plan.fps, FPS, 'fps')
  const ids = lines.map((l) => l.id)
  choices(plan.courses, ids, 'courses')
  checkArms(plan.ablate, 'ablate')
  if (plan.split !== undefined) checkArms(plan.split, 'split')
  const { flags = {}, script = 'compare' } = plan
  need(isObject(flags), 'flags must be an object')
  for (const [name, value] of Object.entries(flags)) {
    need(isToken(name), 'a flag name must be lower-case letters, digits and hyphens: ' + name)
    need(!RESERVED.includes(name) && !name.includes('seed'), `flags cannot set ${name}`)
    need(isValue(value), `flags.${name} must be a short plain value`)
    need(![name, value].some(holdsSeed), `flags.${name} cannot hold ${SEEDLIKE}`)
    need(
      name !== 'start' && !/format/i.test(name) && ![name, value].some((v) => /pursuit/i.test(v)),
      `flags.${name} could ask for ${PURSUIT}`,
    )
  }
  need(isToken(script), 'script must be the bare name of a script in scripts/relate')

  need(Array.isArray(plan.blocks) && plan.blocks.length > 0, 'blocks must be a list with at least one block')
  const ranges = mayVerify(branch) ? [TUNING, VERIFY] : [TUNING]
  const allowed = ranges.map((r) => `${r.first}-${r.last}`).join(' or ')
  const taken = new Map()
  for (const block of plan.blocks) {
    only(block, ['label', 'start', 'seeds', 'ablate'], 'a block')
    const { label, start, seeds = plan.seeds, ablate = plan.ablate } = block
    need(isToken(label), 'a block needs a label of lower-case letters, digits and hyphens')
    need(isCount(seeds), `block ${label}: seeds must be 1 to ${SEEDS}`)
    checkArms(ablate, `block ${label}: ablate`)
    need(
      Number.isInteger(start) && ranges.some((r) => start >= r.first && start + seeds - 1 <= r.last),
      `block ${label}: an experiment on this branch may only use seeds ${allowed}`,
    )
    for (let seed = start; seed < start + seeds; seed++) {
      need(!taken.has(seed), `blocks ${taken.get(seed)} and ${label} overlap`)
      taken.set(seed, label)
    }
  }
}

export function checkPlan(plan, branch) {
  only(plan, KEYS, 'the plan')
  const { id, purpose, frames } = plan
  need(isToken(id) && /^exp-./.test(id), 'id must be exp- and then lower-case letters, digits and hyphens')
  need(
    purpose === undefined ||
      (typeof purpose === 'string' && /^[ -~]{1,300}$/.test(purpose) && !/::|##\[/.test(purpose)),
    'purpose must be one line of plain text, without a double colon or a double hash before a bracket',
  )
  if (frames !== undefined) choices(frames, FRAMES, 'frames')
  // A plan without races has none of their settings, so nothing in it is silently ignored.
  if (frames === undefined || RACE.some((key) => plan[key] !== undefined)) checkRace(plan, branch)
  const cells = planCells(plan).length
  need(cells <= CELLS, `the plan has ${cells} cells, above the limit of ${CELLS}`)
  return plan
}

// One runner per cell. A race cell has the program and its `args`, one to a string, to which the
// workflow adds the workers and the output files. Split arms run on the first block. A frames cell has
// the page's slowdown.
export function planCells(plan) {
  const races = (plan.blocks ?? []).flatMap(({ label, start, seeds = plan.seeds, ablate = plan.ablate }, i) =>
    plan.rules.flatMap((rules) =>
      plan.fps.map((fps) => {
        // Unpaced heats are deterministic, so repeating them would only cost time.
        const raced = (list) => list.filter((arm) => arm !== 'repeat' || fps !== 'unpaced')
        const arms = raced(ablate)
        const split = raced((i === 0 && plan.split) || [])
        const options = {
          seeds,
          'seed-start': start,
          rules,
          fps,
          courses: plan.courses.join(','),
          ...(arms.length && { ablate: arms.join(',') }),
          ...(split.length && { split: split.join(',') }),
          ...plan.flags,
        }
        return {
          name: `${plan.id}-r${rules}-${fps}-${start}`,
          label,
          script: plan.script ?? 'compare',
          args: Object.entries(options).flatMap(([key, value]) => ['--' + key, String(value)]),
        }
      }),
    ),
  )
  return [
    ...races,
    ...(plan.frames ?? []).map((rate) => ({ name: `${plan.id}-frames-${rate}`, frames: rate })),
  ]
}

// Throws what compare.mjs would throw at the arms of a race cell, which costs a runner for each cell once
// the plan has started. Another program's arms are its own.
export function checkRacedArms({ script, args }) {
  if (script !== 'compare') return
  const given = Object.fromEntries(args.flatMap((arg, i) => (i % 2 ? [] : [[arg.slice(2), args[i + 1]]])))
  const values = { map: 'on', learning: 'off', ...given }
  values.mind = columnMind(values)
  comparisonArms(values)
  splitArms(values)
}

const parse = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

// Whether a push of `head` to `branch` starts its plan. Only the last commit counts, so merging or
// rebasing other work never does. It may change nothing but the plan. `repo` reads commits. An invalid plan throws and fails the job.
export function decide({ EVENT, BRANCH, HEAD }, repo) {
  const no = (why) => ({ run: false, why })
  if (EVENT !== 'push') return no('not a push')
  if (!isExperimentBranch(BRANCH ?? '')) return no('the branch is not named claude/relate-exp-<name>')
  const parents = repo.parents(HEAD)
  if (parents.length > 1) return no('the last commit is a merge')
  if (!parents.length) return no('the last commit has no parent')
  const text = repo.read(HEAD, PLAN)
  if (text === null) return no('there is no experiment plan')
  const old = repo.read(parents[0], PLAN)
  const before = old === null ? undefined : parse(old)
  const now = parse(text)
  if (text === old || (now !== undefined && JSON.stringify(now) === JSON.stringify(before)))
    return no('the last commit does not change the experiment plan')

  need(now !== undefined, PLAN + ' is not valid JSON')
  const plan = checkPlan(now, BRANCH)
  if (plan.blocks) {
    const path = `scripts/relate/${plan.script ?? 'compare'}.mjs`
    const source = repo.read(HEAD, path)
    need(source !== null, path + ' is not in this commit as an ordinary file')
    // Finds a script written without these arguments in mind. Whether it obeys them, --check tells.
    need(source.includes('seed-start'), path + ' does not take --seed-start')
    planCells(plan).forEach(checkRacedArms)
  }
  if (old === null) return no('the last commit adds the plan file. Change its id in a later commit to start')
  if (plan.id === before?.id) return no(`the plan changed but kept its id, ${plan.id}`)
  if (plan.id === EXAMPLE) return no('this is the example plan')
  // Code that changes together with the plan was never pushed, so never checked, before it is raced.
  const [other] = repo.changed(parents[0], HEAD).filter((path) => path !== PLAN)
  need(!other, `the last commit changes ${other} beside the plan. Commit the plan on its own, last`)
  return { run: true, why: 'the last commit gives the plan a new id', plan }
}

// Whether a race cell's results hold its seeds, in order, both in the report and in each course's
// heats. This also stops a program that ran without racing from leaving a green, empty cell.
export function checkResults({ args }, report, baseline) {
  const option = (name) => args[args.indexOf('--' + name) + 1]
  const start = Number(option('seed-start'))
  const wanted = Array.from({ length: Number(option('seeds')) }, (_, i) => start + i).join()
  const same = (seeds) => Array.isArray(seeds) && seeds.join() === wanted
  need(same(report?.seeds), "report.json does not list exactly this cell's seeds")
  const heats = baseline?.baseline
  need(
    Array.isArray(heats) &&
      heats.length === option('courses').split(',').length &&
      heats.every((rows) => Array.isArray(rows) && same(rows.map((row) => row?.seed))),
    "baseline.json does not hold exactly this cell's seeds for each course",
  )
}

export function gitRepo(cwd) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 2 ** 26,
    })
  return {
    // From the commit itself: in a shallow clone `git log` shows its oldest commits without parents.
    parents: (commit) =>
      git('cat-file', 'commit', commit)
        .split('\n\n', 1)[0]
        .split('\n')
        .filter((line) => line.startsWith('parent '))
        .map((line) => line.slice(7)),
    // Every file that differs between two commits, a renamed one under both names.
    changed: (from, to) =>
      git('diff-tree', '-r', '-z', '--no-renames', '--name-only', from, to).split('\0').filter(Boolean),
    // Null for a symbolic link or a folder too: git would show the link's target or a list of names.
    read: (commit, path) =>
      /^100(644|755) blob /.test(git('ls-tree', commit, '--', path))
        ? git('show', `${commit}:${path}`)
        : null,
  }
}

// A refusal can quote the plan, which must not reach the log as a workflow command.
export const plain = (text) =>
  text
    .replace(/[^ -~]/g, ' ')
    .replace(/:{2,}/g, ':')
    .replace(/#{2,}\[/g, '#[')

function main() {
  const { values } = parseArgs({
    options: { ci: { type: 'boolean' }, check: { type: 'boolean' }, branch: { type: 'string' } },
  })
  if (values.check) {
    const read = (file) => {
      const value = parse(readFileSync(file, 'utf8'))
      need(value !== undefined, file + ' is empty or not valid JSON')
      return value
    }
    checkResults(JSON.parse(process.env.CELL), read('report.json'), read('baseline.json'))
    return
  }
  need(values.ci || values.branch, 'usage: experiment-plan.mjs --branch claude/relate-exp-<name>')
  const repo = gitRepo(process.cwd())
  const head = () => execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const env = values.ci ? process.env : { EVENT: 'push', BRANCH: values.branch, HEAD: head() }
  const { run, why, plan } = decide(env, repo)
  console.log(plain(`${run ? 'Experiment' : 'No experiment'}: ${why}.`))
  const cells = run ? planCells(plan) : []
  if (run) console.log(`commit ${env.HEAD}\nplan ${JSON.stringify(plan)}`)
  for (const { name, script, args } of cells)
    console.log(`${name}: ${script ? `${script}.mjs ${args.join(' ')}` : 'pnpm test:frames'}`)
  if (values.ci) {
    const out = [`run=${run}`]
    if (run) out.push('plan=' + JSON.stringify(plan), 'matrix=' + JSON.stringify({ include: cells }))
    appendFileSync(env.GITHUB_OUTPUT, out.join('\n') + '\n')
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    console.error(plain('Refused: ' + error.message))
    process.exitCode = 1
  }
}
