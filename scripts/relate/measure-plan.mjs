// Validates scripts/relate/measure-plan.json, the plan of one paired comparison on CI runners, and
// decides whether an event starts it (.github/workflows/mind-frames.yml).
//   node scripts/relate/measure-plan.mjs [--before <commit>] [--base <commit>]
//     checks the committed plan at HEAD and lists its cells. With --before it also makes the checks
//     a push from that commit would meet. Run it before pushing a plan, after `git fetch`. Needs a
//     clone with its full history. --base defaults to origin/main.
//   node scripts/relate/measure-plan.mjs --ci
//     decides from the workflow's environment and writes the matrix to GITHUB_OUTPUT.
// A push starts a comparison only when its last commit is an ordinary one that changes a plan that
// was already there. A merge never does. Plan ids and held-out seeds are used once, so they are looked
// up in every earlier version of the plan and the ledger, on this branch and on every other one. A branch
// can be rewound or deleted, so the workflow also asks GitHub what its earlier runs raced.
// The plan is untrusted input: every value is checked here and reaches compare.mjs as a separate
// argument.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { lines } from '../../src/geo.js'
import { comparisonArms, seedList, splitArms } from './comparison-plan.mjs'

export const PLAN = 'scripts/relate/measure-plan.json'
export const LEDGER = 'scripts/relate/held-out-blocks.json'

// Seeds for tuning and exploring, and the first seed a held-out block may use.
const TUNING = 100
const HELD_OUT = 100001
// A cell of 100 seeds takes about an hour. Add a block for more seeds, not a longer cell.
const SEEDS = 100
const CELLS = 36

// The courses the outcome marks are judged on (#430). A manual start races them too.
export const COMPARISON_COURSES = ['logan-pass', 'rising-wolf', 'lake-mcdonald']
// The held-out seeds the outcome marks are judged on.
const MARK_SEEDS = 400
// What compare.mjs races when a plan leaves a flag out.
export const DEFAULTS = { difficulty: 'normal', learning: 'off', map: 'on', riders: 8, senses: 'on' }

// Held-out seeds run only from a pull request into this branch. GitHub allows one of those per branch,
// so one push can't start them twice.
const BASE = 'main'

const RULES = [2, 3]
const FPS = ['unpaced', 60, 30]
const FLAGS = {
  difficulty: ['normal', 'none'],
  learning: ['on', 'off'],
  map: ['on', 'off'],
  riders: [2, 3, 4, 5, 6, 7, 8],
  senses: ['on', 'off'],
}
const KEYS = ['id', 'purpose', 'blocks', 'seeds', 'rules', 'fps', 'courses', 'ablate', 'split', 'flags']

const need = (ok, message) => {
  if (!ok) throw new Error(message)
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isName = (v) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9-]{0,39}$/.test(v)
// Notes are printed in the workflow's log, where the runner obeys `::command::` at the start of a line
// and `##[command]` anywhere in one. Without square brackets or a double colon a note holds neither.
const isNote = (v) => typeof v === 'string' && /^(?!.*::)[A-Za-z0-9 .,:;()'/#&+%=_-]{1,300}$/.test(v)
// The same for text that failed its checks and is quoted in a message.
const plain = (text) =>
  String(text)
    .replace(/[^ -~]+/g, ' ')
    .replace(/:(?=:)/g, ': ')
    .replace(/#(?=#|\[)/g, '# ')
const isSeed = (n) => Number.isInteger(n) && n > 0 && n <= 0xffffffff
const only = (value, keys, where) => {
  need(isObject(value), where + ' must be an object')
  for (const key of Object.keys(value)) need(keys.includes(key), where + ' has an unknown key: ' + key)
}
const isCount = (n) => Number.isInteger(n) && n >= 1 && n <= SEEDS
const choices = (list, allowed, where) => {
  need(Array.isArray(list) && list.length > 0, where + ' must be a list with at least one entry')
  need(new Set(list).size === list.length, where + ' repeats an entry')
  for (const v of list) need(allowed.includes(v), `${where} has an unknown entry: ${JSON.stringify(v)}`)
}
export const span = ({ start, seeds }) => `${start}-${start + seeds - 1}`
const overlap = (a, b) => a.start < b.start + b.seeds && b.start < a.start + a.seeds
const within = (a, b) => a.start >= b.start && a.start + a.seeds <= b.start + b.seeds

// The plan's blocks with its default seeds and arms filled in.
export const planBlocks = (plan) =>
  plan.blocks.map((block) => ({ seeds: plan.seeds, ablate: plan.ablate, ...block }))
export const heldOutBlocks = (plan) => planBlocks(plan).filter((block) => block.label !== 'tuning')

export function checkLedger(ledger) {
  need(Array.isArray(ledger), LEDGER + ' must be a list')
  for (const entry of ledger) {
    only(entry, ['start', 'seeds', 'date', 'plan', 'measured'], 'a held-out block')
    need(isSeed(entry.start) && isSeed(entry.seeds), 'a held-out block needs a first seed and a count')
    need(isSeed(entry.start + entry.seeds - 1), 'a held-out block must stay within 32-bit seeds')
    need(
      typeof entry.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(entry.date),
      `held-out block ${span(entry)} needs a date`,
    )
    need(entry.plan === null || isName(entry.plan), `held-out block ${span(entry)} needs a plan id or null`)
    need(isNote(entry.measured), `held-out block ${span(entry)} must say what it measured in plain text`)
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

// The plan's held-out blocks must cover each range the ledger gives it: a range is registered once,
// however many runners share it, and none of it is left for a second look. Blocks don't overlap.
function checkRanges(id, blocks, ledger) {
  const ranges = ledger.filter((entry) => entry.plan === id)
  for (const block of blocks) {
    refuseSpent(block, ledger, id)
    need(
      ranges.some((range) => within(block, range)),
      `record block ${span(block)} for plan ${id} in ${LEDGER} in the same push`,
    )
  }
  for (const [i, range] of ranges.entries()) {
    for (const other of ranges.slice(0, i))
      need(!overlap(range, other), `plan ${id} has overlapping ranges: ${span(other)} and ${span(range)}`)
    let next = range.start
    for (const block of blocks.filter((b) => overlap(b, range)).sort((a, b) => a.start - b.start)) {
      need(block.start === next, `no block covers seeds ${next}-${block.start - 1} of range ${span(range)}`)
      next += block.seeds
    }
    const end = range.start + range.seeds
    need(next === end, `no block covers seeds ${next}-${end - 1} of range ${span(range)}`)
  }
}

// A held-out block belongs to the one plan its ledger entry names. Requiring the entry means the
// commit that uses a block also records it, and any later plan is refused.
export function checkPlan(plan, ledger) {
  checkLedger(ledger)
  only(plan, KEYS, 'the plan')
  need(isName(plan.id), 'id must be 1 to 40 letters, digits and hyphens')
  need(
    !plan.id.startsWith('exp-'),
    'id cannot start with exp-, which marks an experiment: fetch-measure.mjs finds both kinds by id alone',
  )
  need(
    plan.purpose === undefined || isNote(plan.purpose),
    'purpose must be one line of plain text without brackets',
  )
  need(isCount(plan.seeds), `seeds must be 1 to ${SEEDS}`)
  choices(plan.rules, RULES, 'rules')
  choices(plan.fps, FPS, 'fps')
  choices(
    plan.courses,
    lines.map((l) => l.id),
    'courses',
  )
  const { flags = {}, ablate, split = [] } = plan
  only(flags, Object.keys(FLAGS), 'flags')
  for (const [name, value] of Object.entries(flags)) choices([value], FLAGS[name], 'flags.' + name)
  const { learning = DEFAULTS.learning, map = DEFAULTS.map } = flags
  const isArms = (arms, where) =>
    need(Array.isArray(arms) && arms.every(isName), where + ' must be a list of arm names')
  const checkArms = (arms, where) => {
    isArms(arms, where)
    if (arms.length) comparisonArms({ ablate: arms.join(','), learning, map })
  }
  checkArms(ablate, 'ablate')
  isArms(split, 'split')
  if (split.length) splitArms({ split: split.join(','), learning, map })

  need(Array.isArray(plan.blocks) && plan.blocks.length > 0, 'blocks must be a list with at least one block')
  for (const block of plan.blocks) {
    only(block, ['label', 'start', 'seeds', 'ablate'], 'a block')
    need(isName(block.label), 'a block needs a label of letters, digits and hyphens')
    need(isSeed(block.start), `block ${block.label}: start must be a positive 32-bit integer`)
    const { seeds = plan.seeds, ablate: arms = ablate } = block
    need(isCount(seeds), `block ${block.label}: seeds must be 1 to ${SEEDS}`)
    checkArms(arms, `block ${block.label}: ablate`)
    seedList({ 'seed-start': block.start, seeds })
  }
  const blocks = planBlocks(plan)
  need(new Set(blocks.map((b) => b.label)).size === blocks.length, 'two blocks have the same label')
  for (const [i, block] of blocks.entries()) {
    for (const other of blocks.slice(0, i))
      need(!overlap(block, other), `blocks ${other.label} and ${block.label} overlap`)
    if (block.label === 'tuning') {
      need(block.start + block.seeds - 1 <= TUNING, `the tuning block must stay within seeds 1-${TUNING}`)
      continue
    }
    need(block.start >= HELD_OUT, `block ${block.label} is held out, so it must start above ${HELD_OUT - 1}`)
  }
  checkRanges(plan.id, heldOutBlocks(plan), ledger)
  const cells = plan.rules.length * plan.fps.length * blocks.length
  need(cells <= CELLS, `the plan has ${cells} cells, above the limit of ${CELLS}`)
  return plan
}

// One runner per cell. `args` are compare.mjs arguments, one to a string. Unpaced heats are
// deterministic, so the repeat arm runs only in the paced cells. Split arms run on the first block.
export function planCells(plan) {
  const { learning = 'off' } = plan.flags ?? {}
  return plan.rules.flatMap((rules) =>
    plan.fps.flatMap((fps) =>
      planBlocks(plan).map(({ label, start, seeds, ablate }, i) => {
        // compare.mjs races the control and the full mind alone when --ablate is left out.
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
          name: `${plan.id}-r${rules}-${fps}-${start}-${learning}`,
          label,
          args: Object.entries(options).flatMap(([key, value]) => ['--' + key, String(value)]),
        }
      }),
    ),
  )
}

// What a plan lacks of the shape the outcome marks are judged on. marks.mjs gives a verdict only when
// this is empty.
export function marksGaps(plan, ledger) {
  const gaps = []
  const seeds = heldOutBlocks(plan).reduce((n, block) => n + block.seeds, 0)
  if (seeds < MARK_SEEDS) gaps.push(`${MARK_SEEDS} held-out seeds (this plan has ${seeds})`)
  const ranges = ledger.filter((entry) => entry.plan === plan.id).length
  if (ranges !== 1) gaps.push(`one registered range (this plan has ${ranges})`)
  for (const rules of RULES) if (!plan.rules.includes(rules)) gaps.push('rules ' + rules)
  for (const fps of FPS) if (!plan.fps.includes(fps)) gaps.push(fps === 'unpaced' ? fps : fps + ' fps')
  for (const course of COMPARISON_COURSES) if (!plan.courses.includes(course)) gaps.push(course)
  // The marks hold for a plan with learning on or off, as it says.
  for (const [name, value] of Object.entries(plan.flags ?? {}))
    if (name !== 'learning' && value !== DEFAULTS[name])
      gaps.push(`${name} ${DEFAULTS[name]} (this plan sets ${value})`)
  return gaps
}

// The matrix behind the workflow_dispatch input: seeds 1-100 beside 100 held-out seeds. `used` is
// every ledger entry there has been.
export function dispatchPlan(start, run, ledger, used = []) {
  need(/^[1-9][0-9]{5,9}$/.test(start), `held-out-start must be a whole number above ${HELD_OUT - 1}`)
  const held = { label: 'held-out', start: Number(start) }
  need(held.start >= HELD_OUT, `held-out-start must be above ${HELD_OUT - 1}`)
  need(isSeed(held.start + 99), 'held-out-start must leave 100 seeds within 32 bits')
  need(/^\d{1,20}$/.test(run), 'the run id must be a number')
  refuseSpent({ ...held, seeds: 100 }, [...checkLedger(ledger), ...used])
  return {
    id: 'dispatch-' + run,
    blocks: [{ label: 'tuning', start: 1 }, held],
    seeds: 100,
    rules: RULES,
    fps: FPS,
    courses: COMPARISON_COURSES,
    ablate: ['map', 'knowledge', 'payoffs', 'what-if', 'repeat'],
  }
}

// One form for every way to write the same plan. Only the order of the courses can change a result:
// with learning on, riders carry what they learned from one to the next.
function canonical(value, key) {
  if (Array.isArray(value)) {
    const list = value.map((v) => canonical(v))
    return key === 'courses' ? list : list.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))
  }
  if (!isObject(value)) return value
  return Object.keys(value)
    .sort()
    .map((k) => [k, canonical(value[k], k)])
}
const parsed = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}
const same = (a, b) => {
  if (a === null || b === null) return a === b
  const [x, y] = [parsed(a), parsed(b)]
  if (x === undefined || y === undefined) return a === b
  return JSON.stringify(canonical(x)) === JSON.stringify(canonical(y))
}

// Whether an earlier version of the plan file had this id. One that doesn't parse may still name it.
const carries = (text, id) => {
  const plan = parsed(text)
  return plan === undefined ? text.includes(JSON.stringify(id)) : plan?.id === id
}
// The blocks an earlier ledger lists. One that doesn't parse can't have started a run, and the
// versions around it hold what it held.
const listed = (text) => {
  const ledger = parsed(text)
  return Array.isArray(ledger) ? ledger.filter((entry) => isSeed(entry?.start) && isSeed(entry?.seeds)) : []
}

// Whether the plan at `head` should run after a push from `before`. `repo` is an openRepo, `base` the
// tip of the base branch and `others` the tips of every branch but the one pushed.
export function pushedPlan({ before, head, base, others, repo }) {
  const no = (why, warn = false) => ({ run: false, why, warn })
  repo.needHistory([before, head, base, ...others])
  if (!repo.isAncestor(before, head))
    return no('the push rewrote history, so what ran before it is not known', true)
  const text = repo.read(head, PLAN)
  if (text === null) return no('there is no plan')
  const old = repo.read(before, PLAN)
  // Merging the branch that introduces the file must not start hours of work.
  if (old === null) return no('this push added the plan file; change it in a later push to start a run')
  if (same(text, old)) return no('the plan did not change in this push')
  // A merge brings plans that may have run elsewhere, so only a commit that writes one counts.
  const parents = repo.parents(head)
  if (parents.length !== 1) return no('the push ends in a merge, and a merge never starts a run')
  if (same(text, repo.read(parents[0], PLAN)))
    return no('the last commit of the push does not change the plan; commit the plan last', true)
  if (same(text, repo.read(base, PLAN))) return no('the plan came from the base branch')
  if (others.some((tip) => repo.isAncestor(head, tip)))
    return no('another branch already has this commit, so its plan may have run there', true)

  const ledger = JSON.parse(repo.read(head, LEDGER) ?? 'null')
  const plan = checkPlan(JSON.parse(text), ledger)
  need(!carries(old, plan.id), `the plan changed but kept its id, ${plan.id}: give it a new one`)
  // The ordinary commits that end the push. A merge below them may have brought plans that ran, so
  // it and all other history count as earlier.
  const own = repo.lastCommits(head, [before, ...others])
  const earlier = (path) => repo.versions([head, ...others], path, own)
  for (const version of earlier(PLAN))
    need(
      !carries(version.text, plan.id),
      `plan id ${plan.id} was already used at ${version.commit.slice(0, 7)}: give the plan a new one`,
    )
  const used = earlier(LEDGER).flatMap(({ text }) => listed(text))
  // A commit of this push may register the block for this plan, but not for another one first.
  const now = own.flatMap((commit) => listed(repo.read(commit, LEDGER) ?? '[]'))
  for (const block of heldOutBlocks(plan)) {
    refuseSpent(block, used)
    refuseSpent(block, now, plan.id)
  }
  return { run: true, why: 'the plan changed in the last commit of this push', plan, ledger }
}

class Unreadable extends Error {}
const FULL_FETCH = "git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'"

// The repository's history as the decision needs it. It fetches nothing: the workflow checks out
// every branch in full.
export function openRepo(cwd) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 2 ** 28,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  const list = (...args) =>
    git(...args)
      .split('\n')
      .filter(Boolean)
  const read = (commit, path) =>
    git('ls-tree', '--name-only', commit, '--', path) ? git('show', `${commit}:${path}`) : null
  return {
    read,
    needHistory(commits) {
      for (const commit of commits) {
        if (!/^[0-9a-f]{40}$/.test(commit)) throw new Unreadable('not a commit id: ' + JSON.stringify(commit))
        try {
          git('cat-file', '-e', commit + '^{commit}')
        } catch {
          throw new Unreadable('cannot read commit ' + commit)
        }
      }
      if (git('rev-parse', '--is-shallow-repository').trim() !== 'false')
        throw new Unreadable('this clone lacks earlier history; run ' + FULL_FETCH)
    },
    // The tips of the branches on GitHub, by name.
    branches() {
      const prefix = 'refs/remotes/origin/'
      return new Map(
        list('for-each-ref', '--format=%(objectname) %(refname) %(symref)', prefix)
          .map((line) => line.split(' '))
          .filter(([, , symref]) => !symref)
          .map(([commit, ref]) => [ref.slice(prefix.length), commit]),
      )
    },
    parents: (commit) => git('rev-list', '--parents', '-n', '1', commit).trim().split(' ').slice(1),
    isAncestor(a, b) {
      try {
        git('merge-base', '--is-ancestor', a, b)
        return true
      } catch (error) {
        if (error.status === 1) return false
        throw error
      }
    },
    // The commits from `commit` back to the first merge, without the history of `not`.
    lastCommits(commit, not) {
      const line = list('rev-list', '--first-parent', '--parents', commit, '--not', ...not)
      const ids = line.map((entry) => entry.split(' '))
      const merge = ids.findIndex((entry) => entry.length !== 2)
      return ids.slice(0, merge < 0 ? ids.length : merge).map(([id]) => id)
    },
    // Every commit in the history of `tips`.
    commits: (tips) => new Set(list('rev-list', ...tips)),
    // Every text a file has had in the history of `tips` and of any tag, except in the commits of `not`.
    versions: (tips, path, not) =>
      list('rev-list', '--full-history', ...tips, '--tags', '--', path)
        .filter((commit) => !not.includes(commit))
        .map((commit) => ({ commit, text: read(commit, path) }))
        .filter(({ text }) => text !== null),
  }
}

// The workflow's decision. An invalid plan throws and fails the job. Where the history can't be read
// the change or what ran before it is unknown, so nothing runs.
export function decide(env, repo) {
  const no = (why, warn = false) => ({ run: false, why, warn })
  const manual = env.EVENT === 'workflow_dispatch'
  if (manual) {
    if (!env.HELD_OUT_START) return no('held-out-start is empty')
  } else {
    if (env.EVENT !== 'pull_request') return no('not a pull request')
    if (!env.REPO || env.HEAD_REPO !== env.REPO) return no('the pull request comes from a fork')
    if (env.ACTION !== 'synchronize') return no('only a push to an open pull request starts a comparison')
  }
  // "Re-run all jobs" repeats the event. "Re-run failed jobs" leaves this job alone if it passed.
  if ((env.RUN_ATTEMPT ?? '1') !== '1') return no('this job is a re-run, and a plan runs once', true)
  try {
    const branches = repo.branches()
    if (manual) {
      const tips = [env.HEAD, ...branches.values()]
      repo.needHistory(tips)
      const used = repo.versions(tips, LEDGER, []).flatMap(({ text }) => listed(text))
      const ledger = JSON.parse(repo.read(env.HEAD, LEDGER) ?? 'null')
      const plan = dispatchPlan(env.HELD_OUT_START, env.RUN_ID, ledger, used)
      return { run: true, why: 'requested by hand', plan, ledger }
    }
    const base = branches.get(env.BASE_REF)
    if (!base) return no('cannot read the base branch', true)
    const others = [...branches].filter(([name]) => name !== env.HEAD_REF).map(([, commit]) => commit)
    const result = pushedPlan({ before: env.BEFORE, head: env.HEAD, base, others, repo })
    if (result.run && env.BASE_REF !== BASE && heldOutBlocks(result.plan).length)
      return no(`held-out seeds run only from a pull request into ${BASE}`, true)
    return result
  } catch (error) {
    if (error instanceof Unreadable) return no(error.message, true)
    throw error
  }
}

// The name planCells gives a cell, as GitHub shows its job, or the older `compare (2, 60, 940001)` that a
// manual start from an old branch still gets.
const CELL = /^compare \((?:(.+)-r\d+-(?:unpaced|\d+)-(\d+)-(?:on|off)|\d, (?:unpaced|\d+), (\d+))\)$/
// The run-name of a manual start in the workflow.
const TITLE = /^Held-out seeds from (\d{6,10})$/

// Refuses a plan whose id or held-out seeds an earlier run of the workflow raced. `known` holds the
// commits whose plan and ledger decide() read: a run of any other commit was on a branch since rewound or
// deleted. `get` reads one path of GitHub's API. Throws Unreadable where the answer isn't certain.
export async function checkRuns({ env, plan, known, get }) {
  const all = async (path, key) => {
    const items = []
    for (let page = 1; ; page++) {
      const body = await get(`${path}per_page=100&page=${page}`)
      if (!Array.isArray(body?.[key])) throw new Unreadable('cannot read the earlier runs')
      items.push(...body[key])
      if (body[key].length < 100) {
        if (items.length < body.total_count) throw new Unreadable('the list of earlier runs is incomplete')
        return items
      }
    }
  }
  const actions = `/repos/${env.REPO}/actions/`
  const runs = await all(actions + 'workflows/mind-frames.yml/runs?', 'workflow_runs')
  const own = Number(env.RUN_ID)
  if (!runs.some((run) => run.id === own)) throw new Unreadable('GitHub does not list this run yet')
  const refuse = (start, where) => {
    for (const block of heldOutBlocks(plan)) refuseSpent(block, [{ start, seeds: SEEDS, measured: where }])
  }
  // Of two runs that start together, the later one gives way. A fork's runs never compare.
  for (const run of runs.filter((r) => r.id < own && r.head_repository?.full_name === env.REPO)) {
    const manual = run.event === 'workflow_dispatch'
    if (env.EVENT === 'pull_request' && !manual && run.head_sha === env.HEAD)
      throw new Unreadable(`run ${run.id} already read this commit`)
    // Nothing in the repository records a manual start.
    if (!manual && known.has(run.head_sha)) continue
    const jobs = await all(`${actions}runs/${run.id}/jobs?filter=all&`, 'jobs')
    const compared = jobs.filter((job) => job.name.startsWith('compare'))
    if (!compared.length && run.status !== 'completed') {
      const [, start] = (manual && TITLE.exec(run.display_title)) || []
      if (!start) throw new Unreadable(`run ${run.id} has not decided yet what it races`)
      refuse(Number(start), 'run ' + run.id)
    }
    for (const job of compared.filter((j) => j.conclusion !== 'skipped')) {
      const cell = CELL.exec(job.name)
      if (!cell) throw new Unreadable(`cannot tell which seeds run ${run.id} raced`)
      const [, id, start, old] = cell
      need(id !== plan.id, `plan id ${id} was already used by run ${run.id}: give the plan a new one`)
      refuse(Number(start ?? old), 'run ' + run.id)
    }
  }
}

// decide(), then the check against earlier runs, which only a plan that would start needs.
export async function decideRun(env, repo, get) {
  const result = decide(env, repo)
  if (!result.run) return result
  const branches = [...repo.branches()].filter(([name]) => name !== env.HEAD_REF).map(([, tip]) => tip)
  const tips = env.EVENT === 'workflow_dispatch' ? [env.HEAD, ...branches] : [env.BEFORE, ...branches]
  try {
    await checkRuns({ env, plan: result.plan, known: repo.commits(tips), get })
    return result
  } catch (error) {
    if (error instanceof Unreadable) return { run: false, why: error.message, warn: true }
    throw error
  }
}

// Reads GitHub's API with the workflow's token. A refused plan costs its seeds, so a slip is retried.
export const github =
  ({ GITHUB_API_URL, GITHUB_TOKEN }, wait = 2000) =>
  async (path) => {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(GITHUB_API_URL + path, {
          headers: { accept: 'application/vnd.github+json', authorization: 'Bearer ' + GITHUB_TOKEN },
          signal: AbortSignal.timeout(20000),
        })
        if (!response.ok) throw new Error('status ' + response.status)
        return await response.json()
      } catch (error) {
        if (attempt === 4) throw new Unreadable('cannot read the earlier runs: ' + error.message)
        await new Promise((resolve) => setTimeout(resolve, wait * attempt))
      }
    }
  }

function show({ run, why, plan, ledger }, commit) {
  console.log(plain(`${run ? 'Comparison' : 'No comparison'}: ${why}.`))
  if (!run) return
  console.log('commit ' + commit)
  console.log('plan ' + JSON.stringify(plan))
  for (const cell of planCells(plan)) console.log(`${cell.name}: compare.mjs ${cell.args.join(' ')}`)
  const gaps = heldOutBlocks(plan).length ? marksGaps(plan, ledger) : []
  if (gaps.length) console.log('marks.mjs will give no verdict on this plan. It lacks: ' + gaps.join(', '))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: { ci: { type: 'boolean' }, before: { type: 'string' }, base: { type: 'string' } },
  })
  const cwd = process.cwd()
  const repo = openRepo(cwd)
  try {
    if (values.ci) {
      const { env } = process
      const result = await decideRun(env, repo, github(env))
      if (result.warn) console.log('::warning::The comparison plan was not considered: ' + plain(result.why))
      show(result, env.HEAD)
      const out = [`run=${result.run}`]
      if (result.run)
        out.push(
          'plan=' + JSON.stringify(result.plan),
          'cells=' + JSON.stringify(planCells(result.plan)),
          'names=' + JSON.stringify(planCells(result.plan).map((cell) => cell.name)),
        )
      appendFileSync(env.GITHUB_OUTPUT, out.join('\n') + '\n')
    } else {
      const commit = (ref) =>
        execFileSync('git', ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], {
          cwd,
          encoding: 'utf8',
        }).trim()
      const head = commit('HEAD')
      const check = () => {
        const ledger = JSON.parse(repo.read(head, LEDGER))
        const plan = checkPlan(JSON.parse(repo.read(head, PLAN)), ledger)
        return { run: true, why: 'the plan is valid (add --before to check a push)', plan, ledger }
      }
      // Here nothing is pushed yet, so every branch on GitHub counts as earlier history.
      const result = values.before
        ? pushedPlan({
            before: commit(values.before),
            head,
            base: commit(values.base ?? 'origin/main'),
            others: [...repo.branches().values()],
            repo,
          })
        : check()
      show(result, head)
      if (values.before && result.run)
        console.log('Not checked here: the earlier runs on GitHub. The workflow reads them after the push.')
    }
  } catch (error) {
    console.error('Refused: ' + plain(error.message))
    process.exitCode = 1
  }
}
