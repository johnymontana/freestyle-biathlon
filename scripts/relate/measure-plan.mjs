// Validates scripts/relate/measure-plan.json, the plan of one paired comparison on CI runners, and
// decides whether an event starts it (.github/workflows/mind-frames.yml).
//   node scripts/relate/measure-plan.mjs [--before <commit>] [--base <commit>]
//     checks the committed plan at HEAD and lists its cells. With --before it also makes the checks
//     a push from that commit would meet. Run it before pushing a plan.
//   node scripts/relate/measure-plan.mjs --ci
//     decides from the workflow's environment and writes the matrix to GITHUB_OUTPUT.
// A push starts a comparison only when it changes a plan that was already there. The plan is
// untrusted input: every value is checked here and reaches compare.mjs as a separate argument.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { lines } from '../../src/geo.js'
import { comparisonArms, seedList } from './comparison-plan.mjs'

export const PLAN = 'scripts/relate/measure-plan.json'
export const LEDGER = 'scripts/relate/held-out-blocks.json'

// Seeds for tuning and exploring, and the first seed a held-out block may use.
const TUNING = 100
const HELD_OUT = 100001
// A cell of 100 seeds takes about an hour. Add a block for more seeds, not a longer cell.
const SEEDS = 100
const CELLS = 36

const RULES = [2, 3]
const FPS = ['unpaced', 60, 30]
const FLAGS = {
  difficulty: ['normal', 'none'],
  learning: ['on', 'off'],
  map: ['on', 'off'],
  riders: [2, 3, 4, 5, 6, 7, 8],
  senses: ['on', 'off'],
}
const KEYS = ['id', 'purpose', 'blocks', 'seeds', 'rules', 'fps', 'courses', 'ablate', 'flags']

const need = (ok, message) => {
  if (!ok) throw new Error(message)
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isName = (v) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9-]{0,39}$/.test(v)
// Printable ASCII on one line, so a note can't forge a workflow command in the log.
const isNote = (v) => typeof v === 'string' && /^[ -~]{1,300}$/.test(v)
const isSeed = (n) => Number.isInteger(n) && n > 0 && n <= 0xffffffff
const only = (value, keys, where) => {
  need(isObject(value), where + ' must be an object')
  for (const key of Object.keys(value)) need(keys.includes(key), where + ' has an unknown key: ' + key)
}
const choices = (list, allowed, where) => {
  need(Array.isArray(list) && list.length > 0, where + ' must be a list with at least one entry')
  need(new Set(list).size === list.length, where + ' repeats an entry')
  for (const v of list) need(allowed.includes(v), `${where} has an unknown entry: ${JSON.stringify(v)}`)
}
const span = ({ start, seeds }) => `${start}-${start + seeds - 1}`
const overlap = (a, b) => a.start < b.start + b.seeds && b.start < a.start + a.seeds

export function checkLedger(ledger) {
  need(Array.isArray(ledger), LEDGER + ' must be a list')
  for (const entry of ledger) {
    only(entry, ['start', 'seeds', 'date', 'plan', 'measured'], 'a held-out block')
    need(isSeed(entry.start) && isSeed(entry.seeds), 'a held-out block needs a first seed and a count')
    need(isSeed(entry.start + entry.seeds - 1), 'a held-out block must stay within 32-bit seeds')
    need(/^\d{4}-\d\d-\d\d$/.test(entry.date), `held-out block ${span(entry)} needs a date`)
    need(entry.plan === null || isName(entry.plan), `held-out block ${span(entry)} needs a plan id or null`)
    need(isNote(entry.measured), `held-out block ${span(entry)} must say what it measured`)
  }
  return ledger
}

function refuseSpent(block, ledger, id = null) {
  for (const entry of ledger)
    if (overlap(block, entry))
      need(
        id !== null && entry.plan === id,
        `seeds ${span(block)} overlap the spent block ${span(entry)} (${entry.measured})`,
      )
}

// A held-out block belongs to the one plan its ledger entry names. Requiring the entry means the
// commit that uses a block also records it, and any later plan is refused.
export function checkPlan(plan, ledger) {
  checkLedger(ledger)
  only(plan, KEYS, 'the plan')
  need(isName(plan.id), 'id must be 1 to 40 letters, digits and hyphens')
  need(plan.purpose === undefined || isNote(plan.purpose), 'purpose must be one line of plain text')
  need(Number.isInteger(plan.seeds) && plan.seeds >= 1 && plan.seeds <= SEEDS, `seeds must be 1 to ${SEEDS}`)
  choices(plan.rules, RULES, 'rules')
  choices(plan.fps, FPS, 'fps')
  choices(
    plan.courses,
    lines.map((l) => l.id),
    'courses',
  )
  const { flags = {}, ablate } = plan
  only(flags, Object.keys(FLAGS), 'flags')
  for (const [name, value] of Object.entries(flags)) choices([value], FLAGS[name], 'flags.' + name)
  need(Array.isArray(ablate) && ablate.every(isName), 'ablate must be a list of arm names')
  if (ablate.length)
    comparisonArms({
      ablate: ablate.join(','),
      learning: flags.learning ?? 'off',
      map: flags.map ?? 'on',
    })

  need(Array.isArray(plan.blocks) && plan.blocks.length > 0, 'blocks must be a list with at least one block')
  const blocks = plan.blocks.map((block) => {
    only(block, ['label', 'start'], 'a block')
    need(isName(block.label), 'a block needs a label of letters, digits and hyphens')
    need(isSeed(block.start), `block ${block.label}: start must be a positive 32-bit integer`)
    seedList({ 'seed-start': block.start, seeds: plan.seeds })
    return { ...block, seeds: plan.seeds }
  })
  need(new Set(blocks.map((b) => b.label)).size === blocks.length, 'two blocks have the same label')
  for (const [i, block] of blocks.entries()) {
    for (const other of blocks.slice(0, i))
      need(!overlap(block, other), `blocks ${other.label} and ${block.label} overlap`)
    if (block.label === 'tuning') {
      need(block.start + block.seeds - 1 <= TUNING, `the tuning block must stay within seeds 1-${TUNING}`)
      continue
    }
    need(block.start >= HELD_OUT, `block ${block.label} is held out, so it must start above ${HELD_OUT - 1}`)
    refuseSpent(block, ledger, plan.id)
    need(
      ledger.some((e) => e.plan === plan.id && e.start === block.start && e.seeds === block.seeds),
      `record block ${span(block)} for plan ${plan.id} in ${LEDGER} in the same push`,
    )
  }
  const cells = plan.rules.length * plan.fps.length * blocks.length
  need(cells <= CELLS, `the plan has ${cells} cells, above the limit of ${CELLS}`)
  return plan
}

// One runner per cell. `args` are compare.mjs arguments, one to a string. Unpaced heats are
// deterministic, so the repeat arm runs only in the paced cells.
export function planCells(plan) {
  const { learning = 'off' } = plan.flags ?? {}
  return plan.rules.flatMap((rules) =>
    plan.fps.flatMap((fps) =>
      plan.blocks.map(({ label, start }) => {
        const arms = plan.ablate.filter((arm) => arm !== 'repeat' || fps !== 'unpaced')
        const options = {
          seeds: plan.seeds,
          'seed-start': start,
          rules,
          fps,
          courses: plan.courses.join(','),
          ...(arms.length && { ablate: arms.join(',') }),
          ...plan.flags,
        }
        return {
          name: `${plan.id}-r${rules}-${fps}-${start}-${learning}`,
          label,
          args: Object.entries(options).flatMap(([key, value]) => ['--' + key, String(value)]),
        }
      }),
    ),
  )
}

// The matrix behind the workflow_dispatch input: seeds 1-100 beside 100 held-out seeds.
export function dispatchPlan(start, run, ledger) {
  need(/^[1-9][0-9]{2,9}$/.test(start), 'held-out-start must be a whole number above 100')
  const held = { label: 'held-out', start: Number(start) }
  need(held.start > 100 && isSeed(held.start + 99), 'held-out-start must leave 100 seeds within 32 bits')
  need(/^\d{1,20}$/.test(run), 'the run id must be a number')
  refuseSpent({ ...held, seeds: 100 }, checkLedger(ledger))
  return {
    id: 'dispatch-' + run,
    blocks: [{ label: 'tuning', start: 1 }, held],
    seeds: 100,
    rules: RULES,
    fps: FPS,
    courses: ['logan-pass', 'rising-wolf', 'lake-mcdonald'],
    ablate: ['map', 'knowledge', 'payoffs', 'what-if', 'repeat'],
  }
}

const same = (a, b) => {
  try {
    return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b))
  } catch {
    return a === b
  }
}

// Whether the plan at head should run after a push from `before`. `read(commit, path)` gives a
// file's text, or null where the commit has no such file.
export function pushedPlan({ before, head, base, read }) {
  const no = (why) => ({ run: false, why })
  const text = read(head, PLAN)
  if (text === null) return no('there is no plan')
  const old = read(before, PLAN)
  // Merging the branch that introduces the file must not start hours of work.
  if (old === null) return no('this push added the plan file; change it in a later push to start a run')
  if (same(text, old)) return no('the plan did not change in this push')
  const theirs = base && read(base, PLAN)
  if (theirs && same(text, theirs)) return no('the plan came from the base branch')

  const plan = checkPlan(JSON.parse(text), JSON.parse(read(head, LEDGER) ?? 'null'))
  let previous = null
  try {
    previous = JSON.parse(old)
  } catch {} // the push before this one had a broken plan
  need(previous?.id !== plan.id, `the plan changed but kept its id, ${plan.id}: give it a new one`)
  // The ledger before this push knows nothing of the blocks unless they were used, even if this
  // push edits their entries.
  const known = JSON.parse(read(before, LEDGER) ?? '[]')
  for (const block of plan.blocks)
    if (block.label !== 'tuning') refuseSpent({ ...block, seeds: plan.seeds }, known)
  return { run: true, why: 'the plan changed in this push', plan }
}

class Unreadable extends Error {}

export function gitReader(cwd, { fetch = false } = {}) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    })
  const has = (commit) => {
    try {
      git('cat-file', '-e', commit + '^{commit}')
      return true
    } catch {
      return false
    }
  }
  return (commit, path) => {
    if (!/^[0-9a-f]{40}$/.test(commit)) throw new Unreadable('not a commit id: ' + JSON.stringify(commit))
    if (!has(commit) && fetch)
      try {
        git('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', commit)
      } catch {} // reported below
    if (!has(commit)) throw new Unreadable('cannot read commit ' + commit)
    return git('ls-tree', '--name-only', commit, '--', path) ? git('show', `${commit}:${path}`) : null
  }
}

// The workflow's decision. An invalid plan throws and fails the job. A commit that can't be read,
// as after some force pushes, leaves the change unknown, so nothing runs.
export function decide(env, read) {
  const no = (why, warn = false) => ({ run: false, why, warn })
  if (env.EVENT === 'workflow_dispatch') {
    if (!env.HELD_OUT_START) return no('held-out-start is empty')
    const plan = dispatchPlan(env.HELD_OUT_START, env.RUN_ID, JSON.parse(read(env.HEAD, LEDGER) ?? 'null'))
    return { run: true, why: 'requested by hand', plan }
  }
  if (env.EVENT !== 'pull_request') return no('not a pull request')
  if (!env.REPO || env.HEAD_REPO !== env.REPO) return no('the pull request comes from a fork')
  if (env.ACTION !== 'synchronize') return no('only a push to an open pull request starts a comparison')
  try {
    return pushedPlan({ before: env.BEFORE, head: env.HEAD, base: env.BASE, read })
  } catch (error) {
    if (error instanceof Unreadable) return no(error.message, true)
    throw error
  }
}

function show({ run, why, plan }, commit) {
  console.log(`${run ? 'Comparison' : 'No comparison'}: ${why}.`)
  if (!run) return
  console.log('commit ' + commit)
  console.log('plan ' + JSON.stringify(plan))
  for (const cell of planCells(plan)) console.log(`${cell.name}: compare.mjs ${cell.args.join(' ')}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: { ci: { type: 'boolean' }, before: { type: 'string' }, base: { type: 'string' } },
  })
  const cwd = process.cwd()
  try {
    if (values.ci) {
      const { env } = process
      const result = decide(env, gitReader(cwd, { fetch: true }))
      if (result.warn) console.log('::warning::The comparison plan was not considered: ' + result.why)
      show(result, env.HEAD)
      const out = [`run=${result.run}`]
      if (result.run)
        out.push(
          'plan=' + JSON.stringify(result.plan),
          'matrix=' + JSON.stringify({ include: planCells(result.plan) }),
        )
      appendFileSync(env.GITHUB_OUTPUT, out.join('\n') + '\n')
    } else {
      const commit = (ref) =>
        execFileSync('git', ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], {
          cwd,
          encoding: 'utf8',
        }).trim()
      const read = gitReader(cwd)
      const head = commit('HEAD')
      const result = values.before
        ? pushedPlan({ before: commit(values.before), head, base: values.base && commit(values.base), read })
        : {
            run: true,
            why: 'the plan is valid (add --before to check a push)',
            plan: checkPlan(JSON.parse(read(head, PLAN)), JSON.parse(read(head, LEDGER))),
          }
      show(result, head)
    }
  } catch (error) {
    console.error('Refused: ' + error.message)
    process.exitCode = 1
  }
}
