// Validates scripts/relate/measure-plan.json, the plan of one paired comparison on CI runners, and
// decides whether an event starts it (.github/workflows/mind-frames.yml).
//   node scripts/relate/measure-plan.mjs [--before <commit>] [--base <commit>]
//     checks the committed plan at HEAD and lists its cells. With --before it also makes the checks
//     a push from that commit would meet. Run it before pushing a plan, after `git fetch`. Needs a
//     clone with its full history. --base defaults to origin/main.
//   node scripts/relate/measure-plan.mjs --ci
//     decides from the workflow's environment and writes the matrix to GITHUB_OUTPUT.
// A push starts a comparison only when its last commit is an ordinary one that changes a plan that
// was already there, and nothing else but the ledger. A merge never does. Plan ids and held-out seeds are used once, so they are looked
// up in every earlier version of the plan and the ledger, on this branch and on every other one. A branch
// can be rewound or deleted, so the workflow also asks GitHub what its earlier runs raced.
// The plan is untrusted input: every value is checked here and reaches compare.mjs as a separate
// argument.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { lines } from '../../src/geo.js'
import { LEDGER, PLAN, codeKeys } from './code-key.mjs'
import { HELD_OUT } from './held-out.mjs'
import { comparisonArms, seedList, splitArms } from './comparison-plan.mjs'

export { LEDGER, PLAN }

// Seeds for tuning and exploring. A held-out block starts at HELD_OUT or above, and guardSeed keeps every
// other race out of there.
const TUNING = 100
// A runner takes at most this many seeds. Add a block for more seeds, not a longer cell.
const SEEDS = 100
// The most jobs GitHub starts from one matrix.
const CELLS = 256

// The courses the outcome marks are judged on (#430, decision 11). A plan may race others, which are
// reported and never judged. A manual start races these.
export const COMPARISON_COURSES = ['logan-pass', 'rising-wolf', 'lake-mcdonald', 'garden-wall', 'numa-woods']
// The held-out seeds the outcome marks are judged on, for a second block too.
export const MARK_SEEDS = 400
// The pacings that are judged. The race at 60 drawn frames a second is the unpaced race, event for event.
// marks.mjs checks that on the first of the held-out seeds, this many, and the unpaced verdicts then stand
// for it. The same seeds race every course and the arm without tree learning, which are reported.
const JUDGED_FPS = ['unpaced', 30]
const CHECK_SEEDS = 100
// A rehearsal races the whole registered shape on this many seeds, the first few of them in place of the
// first hundred. It tries the chain from the gate to marks.mjs and judges nothing.
export const REHEARSAL = { marks: 10, check: 3 }
// The mind without tree learning. marks.mjs never judges it.
export const REPORTED_ARM = 'trunks'
// A cell that misses may be raced on one more registered block and judged on both together, for at most
// this many cells of a run (#430, decision 14). That counts the 60 fps cells once they are judged.
export const SECOND_CELLS = 2
// What compare.mjs races when a plan leaves a flag out.
export const DEFAULTS = { difficulty: 'normal', learning: 'off', map: 'on', riders: 8, senses: 'on' }
// The mind that is judged, as compare.mjs records the one the game opens. No plan can set these, and they
// are written out, not imported: a later change of the game's mind must not change what the marks judge.
export const RACED = Object.freeze({ candidate: 'off', mind: 'built', knows: 'saw', teach: 'strikes' })

// Held-out seeds run only from a pull request into this branch. GitHub allows one of those per branch,
// so one push can't start them twice.
const BASE = 'main'

const COURSES = lines.map((line) => line.id)
const RULES = [2, 3]
const FPS = ['unpaced', 60, 30]
const FLAGS = {
  difficulty: ['normal', 'none'],
  learning: ['off'],
  map: ['on', 'off'],
  riders: [2, 3, 4, 5, 6, 7, 8],
  senses: ['on', 'off'],
}
const KEYS = [
  ...['id', 'purpose', 'blocks', 'seeds', 'rules', 'fps', 'courses', 'ablate', 'split', 'flags'],
  'rehearsal',
]
// A plan for a second block races the cells it lists, so it has no rulesets, pacings, courses or arms.
const SECOND_KEYS = ['id', 'purpose', 'blocks', 'seeds', 'flags', 'second']
// Nor has the plan that races 60 fps on every seed of a block, once a heat of it was not the unpaced one.
const SIXTY_KEYS = ['id', 'purpose', 'blocks', 'seeds', 'flags', 'sixty']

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
const isKey = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)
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

// The plan's blocks with its default seeds, arms, pacings and courses filled in.
export const planBlocks = ({ blocks, seeds, ablate = [], fps, courses }) =>
  blocks.map((block) => ({ seeds, ablate, fps, courses, ...block }))
export const heldOutBlocks = (plan) => planBlocks(plan).filter((block) => block.label !== 'tuning')

const ENTRY = [
  ...['start', 'seeds', 'date', 'plan', 'measured', 'secondOf', 'code', 'race', 'after', 'reason'],
  'rehearsal',
]
// The least there must be to say about why a first block was raced again.
const REASON = 20

export function checkLedger(ledger) {
  need(Array.isArray(ledger), LEDGER + ' must be a list')
  for (const entry of ledger) {
    only(entry, ENTRY, 'a held-out block')
    need(isSeed(entry.start) && isSeed(entry.seeds), 'a held-out block needs a first seed and a count')
    need(isSeed(entry.start + entry.seeds - 1), 'a held-out block must stay within 32-bit seeds')
    need(
      typeof entry.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(entry.date),
      `held-out block ${span(entry)} needs a date`,
    )
    need(entry.plan === null || isName(entry.plan), `held-out block ${span(entry)} needs a plan id or null`)
    need(isNote(entry.measured), `held-out block ${span(entry)} must say what it measured in plain text`)
    need(
      entry.secondOf === undefined || isName(entry.secondOf),
      `held-out block ${span(entry)}: secondOf must be the id of the first plan`,
    )
    need(
      entry.rehearsal === undefined ||
        (entry.rehearsal === true && entry.seeds === REHEARSAL.marks && entry.secondOf === undefined),
      `held-out block ${span(entry)}: a rehearsal has "rehearsal": true and ${REHEARSAL.marks} seeds, and settles no other plan`,
    )
    // Which code a block that can carry a verdict was registered for.
    const { code, race, after, reason } = entry
    need(
      (isKey(code) && isKey(race)) || (entry.seeds < MARK_SEEDS && code === undefined && race === undefined),
      `held-out block ${span(entry)} needs the "code" and "race" that node scripts/relate/code-key.mjs prints`,
    )
    need(
      after === undefined || (isName(after) && isFirst(entry)),
      `held-out block ${span(entry)}: after must be the id of the plan of an earlier first block`,
    )
    need(
      (after === undefined) === (reason === undefined),
      `held-out block ${span(entry)}: after and reason stand together, the block raced before and why again`,
    )
    need(
      reason === undefined || (isNote(reason) && plain(reason) === reason && reason.trim().length >= REASON),
      `held-out block ${span(entry)}: reason must say in at least ${REASON} characters of plain text why the block after ${after} was needed`,
    )
  }
  return ledger
}

// A range that is, or was meant to be, the first of a verdict.
const isFirst = ({ seeds, secondOf }) => seeds >= MARK_SEEDS && secondOf === undefined

// The other first blocks there have been, for the plan whose ledger entry is `own`. `entries` are those of
// every version of the ledger that is known, so one that was edited or taken out still counts. Throws when
// one of them raced the same racing code, unless the ledger says which, in `after`, and why: a miss is not
// raced again until it passes. An entry without a key counts as the same code. `starting` is a plan that is
// about to race, so no other block can have come after it. `precedes(own, block)` is whether history listed
// `own` first: a block that was refused after it, and never raced, takes no verdict from it.
export function otherFirsts(own, entries, { starting = false, precedes = () => false } = {}) {
  // A plan id is used once, so another range under the same id never raced.
  const others = entries.filter((entry) => isFirst(entry) && entry.plan !== own.plan)
  const blocks = [...Map.groupBy(others, span).entries()].map(([seeds, versions]) => {
    const same = versions.find((v) => !isKey(v.race) || v.race === own.race)
    const { plan, code = null, race = null } = same ?? versions[0]
    const { after = null, reason = null } = versions.find((v) => v.after) ?? {}
    return { plan, seeds, code, race, same: Boolean(same), after, reason }
  })
  // Every plan that `after` leads to from one, itself left out.
  const before = ({ plan, after }) => {
    const found = new Set()
    for (let id = after; id && id !== plan && !found.has(id);) {
      found.add(id)
      id = blocks.find((block) => block.plan === id)?.after
    }
    return found
  }
  const named = before(own)
  need(
    !own.after || blocks.some((block) => block.plan === own.after),
    `plan ${own.plan} is registered after plan ${own.after}, which has no first block in ${LEDGER}`,
  )
  for (const block of blocks) {
    block.later =
      !starting &&
      !named.has(block.plan) &&
      (before(block).has(own.plan) || (block.same && precedes(own, block)))
    need(
      !block.same || block.later || named.has(block.plan),
      `plan ${own.plan} is a new first block for racing code that already had one: plan ${block.plan} on seeds ` +
        `${block.seeds}, race key ${block.race ?? 'not recorded'}. What that block showed stands. Only if it was ` +
        `left without a verdict may the ledger entry of plan ${own.plan} name it in "after", with a "reason"`,
    )
  }
  return blocks
}

// What a first block must be told of others before it is judged. Throws when it may not be judged. marks.mjs and
// learning-mark.mjs both ask here, so they can't take different blocks for the first. `history` is what
// ledgerHistory found, or null when only the one ledger is known.
export const heardFirsts = (own, ledger, history) =>
  otherFirsts(own, [...ledger, ...(history?.entries ?? [])], { precedes: history?.precedes })

// The entry of the first block of a racing code: the one that heardFirsts lets be judged and that is no retry.
// Null when there is none, or when history does not say which of two it is.
export function firstBlock(race, ledger, history) {
  // The ledger comes first and history is newest first, so this takes the last word on each plan.
  const latest = [...Map.groupBy([...ledger, ...(history?.entries ?? [])], ({ plan }) => plan).values()]
  const isJudged = (entry) => {
    try {
      heardFirsts({ ...entry, race }, ledger, history)
      return true
    } catch {
      return false
    }
  }
  // Of two blocks for the same code at most one is judged without a reason: history can't list both first.
  const mine = ({ race: key }) => !isKey(key) || key === race
  const first = latest.find(([e]) => isFirst(e) && e.after === undefined && mine(e) && isJudged(e))
  return first?.[0] ?? null
}

// The other held-out plans that the ledger or its history lists, for a first block, one line each and those on
// its racing code first. Each showed something of the marks before this block or beside it: the learned trees
// are judged on a hundred seeds. They judge nothing and bar nothing. Blocks without a plan's id are left out,
// as are the second block of this one and the first blocks, which tellFirsts names.
export function tellOthers(own, entries) {
  const others = entries.filter(
    (e) => isName(e.plan) && e.plan !== own.plan && e.secondOf !== own.plan && !isFirst(e),
  )
  return [...Map.groupBy(others, span).values()]
    .map((versions) => {
      // Any version of an entry may tell what a later one leaves out.
      const said = (key) => versions.find((e) => e[key])?.[key]
      const [{ plan, start, seeds }] = versions
      const what = said('rehearsal')
        ? 'Rehearsal'
        : said('secondOf')
          ? `Second block of ${said('secondOf')}`
          : 'Held-out plan'
      const same = said('race') === own.race
      const code = said('code')
        ? `on ${same ? 'this' : 'other'} racing code, code key ${said('code')}`
        : 'its code not recorded'
      return { same, line: `${what}: plan ${plan}, seeds ${start} to ${start + seeds - 1}, ${code}` }
    })
    .toSorted((a, b) => b.same - a.same)
    .map(({ line }) => line)
}

// Everything that a first block's verdict must be read with, in the words that belong in the pull request.
export const notesOn = (own, ledger, history) => [
  ...tellFirsts(own, heardFirsts(own, ledger, history)),
  ...tellOthers(own, [...ledger, ...(history?.entries ?? [])]),
]

// Those blocks in words, the ones on the same racing code first. The reasons are quoted word for word.
export function tellFirsts({ plan, race, after, reason }, blocks) {
  const why = (id, text) => ` The ledger's reason for plan ${id}: "${text}"`
  return blocks
    .toSorted((a, b) => b.same - a.same)
    .map((block) => {
      const keys = `Its code key is ${block.code ?? 'not recorded'} and its race key ${block.race ?? 'not recorded'}.`
      const where = `plan ${block.plan}, seeds ${block.seeds}`
      if (block.later && !block.reason)
        return `Registered later: ${where}, for the same racing code and without a reason. History lists plan ${plan} first. Check on GitHub that plan ${block.plan} never raced. ${keys}`
      if (block.later)
        return `RACED AGAIN LATER: ${where}, is another first block on this racing code. ${keys}${why(block.plan, block.reason)}`
      const text = block.same
        ? `SECOND FIRST BLOCK: ${where}, was registered before plan ${plan} for the same racing code. ${keys}`
        : `Earlier first block: ${where}, for other racing code than the ${race} of plan ${plan}. ${keys}`
      return (
        text +
        (after === block.plan ? why(plan, reason) : '') +
        (block.after ? why(block.plan, block.reason) : '')
      )
    })
}

// The entry of the one range that a verdict on a plan would rest on.
export const entryOf = (plan, ledger) =>
  ledger.find((entry) => entry.plan === ownerOf(plan) && entry.seeds >= MARK_SEEDS)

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

// The plan whose ledger entry covers a plan's seeds. A 60 fps follow-up races the block of its first plan.
export const ownerOf = ({ id, sixty }) => sixty?.of ?? id

// Checks the plan that a second plan or a 60 fps follow-up names, and returns its ledger entry.
function checkFirst(id, of, where, ledger) {
  need(isName(of), where + '.of must be the id of the first plan')
  need(
    of !== id,
    `a plan cannot be the ${where === 'second' ? 'second block' : '60 fps follow-up'} of itself`,
  )
  const first = ledger.filter((entry) => entry.plan === of)
  need(
    first.length === 1 && first[0].seeds === MARK_SEEDS,
    `${where}.of must name a plan with one range of ${MARK_SEEDS} seeds in ${LEDGER}, and ${of} has none`,
  )
  return first[0]
}
const checkFour = (blocks, what) =>
  need(
    blocks.length === MARK_SEEDS / SEEDS &&
      blocks.every((block) => block.label !== 'tuning' && block.seeds === SEEDS),
    `${what} has ${MARK_SEEDS / SEEDS} held-out blocks of ${SEEDS} seeds and no other`,
  )

// The 60 fps follow-up (#430): the five judged courses under both rulesets at 60 fps, on the seeds of the
// first plan. They are registered already and no new seed is spent, so it has no entry of its own.
function checkSixty({ id, sixty, blocks }, ledger) {
  only(sixty, ['of'], 'sixty')
  const { of } = sixty
  const first = checkFirst(id, of, 'sixty', ledger)
  need(first.secondOf === undefined, `plan ${of} is a second block, and a 60 fps follow-up is of a first one`)
  need(
    !ledger.some((entry) => entry.plan === id),
    `plan ${id} races the block of plan ${of}, so ${LEDGER} may not have an entry for it`,
  )
  checkFour(blocks, 'a 60 fps follow-up')
}

// The rule for a second block (#430, decision 14). The ledger entry of a second block names the first plan
// in `secondOf`. That is how a third block, or another second one, is known without the earlier plans.
function checkSecond({ id, second, blocks }, ledger) {
  only(second, ['of', 'cells'], 'second')
  const { of, cells } = second
  need(
    Array.isArray(cells) && cells.length >= 1 && cells.length <= SECOND_CELLS,
    `second.cells must list 1 to ${SECOND_CELLS} cells: with more misses no second block applies`,
  )
  for (const cell of cells) {
    only(cell, ['course', 'rules', 'fps'], 'a cell of the second block')
    need(
      COMPARISON_COURSES.includes(cell.course) && RULES.includes(cell.rules) && FPS.includes(cell.fps),
      'second.cells has a cell that is not judged: ' + JSON.stringify(cell),
    )
  }
  const keys = cells.map(({ course, rules, fps }) => [course, rules, fps].join())
  need(new Set(keys).size === keys.length, 'second.cells lists a cell twice')

  const first = checkFirst(id, of, 'second', ledger)
  need(first.secondOf === undefined, `plan ${of} is itself a second block, and there is no third`)
  const other = ledger.find((entry) => entry.secondOf === of && entry.plan !== id)
  need(!other, `plan ${of} already has a second block, raced by plan ${other?.plan}`)
  const own = ledger.filter((entry) => entry.plan === id)
  need(
    own.length === 1 && own[0].seeds === MARK_SEEDS && own[0].secondOf === of,
    `record one range of ${MARK_SEEDS} seeds for plan ${id} in ${LEDGER}, with "secondOf": "${of}"`,
  )
  checkFour(blocks, 'a second plan')
}

// A held-out block belongs to the one plan its ledger entry names. Requiring the entry means the
// commit that uses a block also records it, and any later plan is refused.
export function checkPlan(plan, ledger) {
  checkLedger(ledger)
  const second = isObject(plan) && plan.second !== undefined
  const sixty = isObject(plan) && !second && plan.sixty !== undefined
  // Either one races cells that the plan it names fixes.
  const follows = second || sixty
  only(
    plan,
    second ? SECOND_KEYS : sixty ? SIXTY_KEYS : KEYS,
    second ? 'a second plan' : sixty ? 'a 60 fps follow-up' : 'the plan',
  )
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
  const { flags = {} } = plan
  only(flags, Object.keys(FLAGS), 'flags')
  for (const [name, value] of Object.entries(flags)) choices([value], FLAGS[name], 'flags.' + name)
  const { learning = DEFAULTS.learning, map = DEFAULTS.map } = flags
  const isArms = (arms, where) =>
    need(Array.isArray(arms) && arms.every(isName), where + ' must be a list of arm names')
  // What the plan sets for every block, and a block may set for itself.
  const checkRace = ({ fps, courses, ablate }, where = '') => {
    choices(fps, FPS, where + 'fps')
    choices(courses, COURSES, where + 'courses')
    isArms(ablate, where + 'ablate')
    // As compare.mjs will read them, with the mind it races: an arm it refuses would fail on the runner,
    // after the block is spent.
    if (ablate.length) comparisonArms({ ablate: ablate.join(','), learning, map, mind: RACED.mind })
  }
  need(plan.rehearsal === undefined || plan.rehearsal === true, 'rehearsal must be true or left out')
  if (!follows) {
    choices(plan.rules, RULES, 'rules')
    checkRace(plan)
    const { split = [] } = plan
    isArms(split, 'split')
    if (split.length) splitArms({ split: split.join(','), learning, map, mind: RACED.mind })
  }

  need(Array.isArray(plan.blocks) && plan.blocks.length > 0, 'blocks must be a list with at least one block')
  for (const block of plan.blocks) {
  // compare.mjs refuses it before any heat, so every cell would fail after the block was registered.
  need(
    flags.learning !== 'on',
    'flags.learning cannot be on: no mind in this build keeps what it learned from one heat to the next',
  )
    only(block, ['label', 'start', 'seeds', ...(follows ? [] : ['ablate', 'fps', 'courses'])], 'a block')
    need(isName(block.label), 'a block needs a label of letters, digits and hyphens')
    need(isSeed(block.start), `block ${block.label}: start must be a positive 32-bit integer`)
    const { seeds = plan.seeds } = block
    need(isCount(seeds), `block ${block.label}: seeds must be 1 to ${SEEDS}`)
    if (!follows) checkRace({ ...plan, ...block }, `block ${block.label}: `)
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
  if (second) checkSecond({ ...plan, blocks }, ledger)
  else if (sixty) checkSixty({ ...plan, blocks }, ledger)
  else {
    const of = ledger.find((entry) => entry.plan === plan.id && entry.secondOf !== undefined)?.secondOf
    need(of === undefined, `${LEDGER} has plan ${plan.id} as the second block of ${of}, so it needs "second"`)
  }
  need(
    Boolean(plan.rehearsal) === ledger.some((entry) => entry.plan === plan.id && entry.rehearsal === true),
    `plan ${plan.id} and its entry in ${LEDGER} must both say "rehearsal": true, or neither`,
  )
  checkRanges(ownerOf(plan), heldOutBlocks(plan), ledger)
  const cells = planCells(plan).length
  need(cells <= CELLS, `the plan has ${cells} cells, and GitHub starts at most ${CELLS} jobs from one matrix`)
  return plan
}

// One runner per cell: a ruleset, a pacing and a course on one block. The course is in the name, so no two
// cells share one. `args` are compare.mjs arguments, one to a string. Unpaced heats are deterministic, so
// the repeat arm runs only in the paced cells. Split arms run on the first block. With learning on, a
// rider starts every cell with nothing learned, so nothing carries from one course to the next.
export function planCells(plan) {
  const { learning = DEFAULTS.learning } = plan.flags ?? {}
  const cells =
    plan.second?.cells ??
    (plan.sixty && RULES.flatMap((rules) => COMPARISON_COURSES.map((course) => ({ rules, course, fps: 60 }))))
  const raced = cells
    ? planBlocks(plan).flatMap((block) => cells.map((cell) => ({ ...block, ...cell })))
    : plan.rules.flatMap((rules) =>
        planBlocks(plan).flatMap((block, i) =>
          block.fps.flatMap((fps) =>
            block.courses.map((course) => ({
              ...block,
              rules,
              fps,
              course,
              split: (!i && plan.split) || [],
            })),
          ),
        ),
      )
  return raced.map(({ label, start, seeds, rules, fps, course, ablate, split = [] }) => {
    // compare.mjs races the control and the full mind alone when --ablate is left out.
    const arms = (list) => list.filter((arm) => arm !== 'repeat' || fps !== 'unpaced').join(',')
    const options = {
      seeds,
      'seed-start': start,
      rules,
      fps,
      courses: course,
      ...(arms(ablate) && { ablate: arms(ablate) }),
      ...(arms(split) && { split: arms(split) }),
      ...plan.flags,
    }
    return {
      name: `${plan.id}-r${rules}-${fps}-${course}-${start}-${learning}`,
      label,
      args: Object.entries(options).flatMap(([key, value]) => ['--' + key, String(value)]),
    }
  })
}

// What a plan lacks of the shape the outcome marks are judged on. marks.mjs gives a verdict only when
// this is empty.
// `marks` and `check` are smaller for a rehearsal, whose plan must have the same shape on fewer seeds.
export function marksGaps(plan, ledger, { marks = MARK_SEEDS, check = CHECK_SEEDS } = {}) {
  const gaps = []
  const blocks = heldOutBlocks(plan)
  const count = (list) => list.reduce((n, block) => n + block.seeds, 0)
  const seeds = count(blocks)
  if (seeds !== marks) gaps.push(`${marks} held-out seeds (this plan has ${seeds})`)
  const ranges = ledger.filter((entry) => entry.plan === plan.id)
  if (ranges.length !== 1) gaps.push(`one registered range (this plan has ${ranges.length})`)
  for (const rules of RULES) if (!plan.rules.includes(rules)) gaps.push('rules ' + rules)
  // Every held-out block races every judged cell.
  const everywhere = (name, has) => {
    const without = blocks.filter((block) => !has(block)).map((block) => block.label)
    if (!without.length) return
    gaps.push(name + (without.length < blocks.length ? ' in ' + without.join(' and ') : ''))
  }
  for (const fps of JUDGED_FPS)
    everywhere(fps === 'unpaced' ? fps : fps + ' fps', (block) => block.fps.includes(fps))
  for (const course of COMPARISON_COURSES) everywhere(course, (block) => block.courses.includes(course))
  // The rest of the registered shape is raced on the first seeds of the range, and on no others in their
  // place: which seeds these are was said before any was raced.
  const start = Math.min(...(ranges.length ? ranges : blocks).map((r) => r.start))
  const first = { start, seeds: check }
  const early = blocks.filter((block) => overlap(block, first))
  // How many of the first seeds are in blocks that `has` holds for.
  const covered = (has) =>
    early
      .filter(has)
      .reduce((n, b) => n + Math.min(b.start + b.seeds, start + check) - Math.max(b.start, start), 0)
  const on = `on the first ${check} held-out seeds`
  for (const course of COMPARISON_COURSES) {
    // A course that no block races is named above.
    if (!blocks.some((block) => block.courses.includes(course))) continue
    const checked = covered((block) => block.courses.includes(course) && block.fps.includes(60))
    if (checked < check) gaps.push(`60 fps ${on} of ${course} (this plan has ${checked} of them)`)
  }
  const others = COURSES.filter((course) => !COMPARISON_COURSES.includes(course))
  const missing = others.filter(
    (course) =>
      covered((block) => block.courses.includes(course) && FPS.every((fps) => block.fps.includes(fps))) <
      check,
  )
  if (missing.length) gaps.push(`the reported courses at all three pacings ${on}: ${missing.join(' and ')}`)
  if (covered((block) => block.ablate.includes(REPORTED_ARM)) < check)
    gaps.push(`the arm ${REPORTED_ARM} ${on}`)
  for (const [name, value] of Object.entries(plan.flags ?? {}))
    if (value !== DEFAULTS[name]) gaps.push(`${name} ${DEFAULTS[name]} (this plan sets ${value})`)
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
    ablate: ['trunks', 'repeat'],
  }
}

// One form for every way to write the same plan. No order in it changes a heat, as each course has a
// runner of its own.
function canonical(value) {
  if (Array.isArray(value))
    return value.map(canonical).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))
  if (!isObject(value)) return value
  return Object.keys(value)
    .sort()
    .map((k) => [k, canonical(value[k])])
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

// Refuses a second plan or a 60 fps follow-up that marks.mjs could not judge with the results of its first
// plan, before it races. `first` is that plan as the history holds it, the newest version of its id, and
// `followed` whether it had a 60 fps follow-up.
function checkFollows(plan, first, followed, ledger) {
  const { of } = plan.second ?? plan.sixty
  need(first, `the history of ${PLAN} does not hold plan ${of}, so its settings are not known`)
  checkPlan(first, ledger)
  const gaps = marksGaps(first, ledger)
  need(!gaps.length, `plan ${of} gives no verdict, as it lacks ${gaps.join(', ')}`)
  const [one, two] = [first, plan].map(({ flags }) => ({ ...DEFAULTS, ...flags }))
  for (const key of Object.keys(DEFAULTS))
    need(
      one[key] === two[key],
      `plan ${of} set ${key} ${one[key]} and plan ${plan.id} sets ${two[key]}: marks.mjs judges them together only with the same settings`,
    )
  const everywhere = heldOutBlocks(first).every((block) => block.fps.includes(60))
  if (plan.sixty) need(!everywhere, `plan ${of} raced 60 fps on all ${MARK_SEEDS} seeds already`)
  else
    need(
      everywhere || followed || plan.second.cells.every(({ fps }) => fps !== 60),
      `plan ${of} has no 60 fps cells that are judged: race them on all ${MARK_SEEDS} seeds first, with a plan that has "sixty"`,
    )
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
  const versions = earlier(PLAN)
  for (const version of versions)
    need(
      !carries(version.text, plan.id),
      `plan id ${plan.id} was already used at ${version.commit.slice(0, 7)}: give the plan a new one`,
    )
  const used = earlier(LEDGER).flatMap(({ text }) => listed(text))
  // A commit of this push may register the block for this plan, but not for another one first.
  const now = own.flatMap((commit) => listed(repo.read(commit, LEDGER) ?? '[]'))
  for (const block of heldOutBlocks(plan)) {
    // Only a 60 fps follow-up races seeds again: those of the plan it names, and of no other.
    refuseSpent(block, used, plan.sixty?.of)
    refuseSpent(block, now, ownerOf(plan))
  }
  if (plan.second || plan.sixty) {
    // Entries that were edited or removed since still count.
    const { of } = plan.second ?? plan.sixty
    const first = used.filter((entry) => entry.plan === of)
    need(first.length > 0, `plan ${of} was not registered before this push, so it has nothing to settle`)
    need(!first.some((entry) => entry.secondOf), `plan ${of} is itself a second block, and there is no third`)
    const plans = versions.map(({ text }) => parsed(text)).filter(isObject)
    const follow = plans.find((other) => other.sixty?.of === of)
    if (plan.sixty)
      need(!follow, `plan ${of} already had its 60 fps follow-up, plan ${follow?.id}: it is raced once`)
    else need(!used.some((entry) => entry.secondOf === of), `plan ${of} already had a second block`)
    checkFollows(
      plan,
      plans.find(({ id }) => id === of),
      Boolean(follow),
      ledger,
    )
  }
  // More seeds than the arms ever need are a look at the marks. In any other form they would give no verdict,
  // and the first block after them would not be told of them.
  const held = heldOutBlocks(plan).reduce((n, block) => n + block.seeds, 0)
  if (!plan.second && !plan.sixty && held > SEEDS) {
    const gaps = marksGaps(plan, ledger)
    need(
      !gaps.length,
      `plan ${plan.id} holds ${held} held-out seeds. With more than ${SEEDS} it must have the whole shape that ` +
        `marks.mjs judges, and it lacks ${gaps.join(', ')}`,
    )
  }
  if (plan.rehearsal) {
    const gaps = marksGaps(plan, ledger, REHEARSAL)
    need(
      !gaps.length,
      `plan ${plan.id} rehearses another shape than the registered one: it lacks ${gaps.join(', ')}`,
    )
  }
  // The keys in the ledger are worked out before this commit, so no code may slip in with it.
  const also = repo.changed(head).filter((path) => ![PLAN, LEDGER].includes(path))
  need(
    !also.length,
    `the commit of the plan also changes ${also.slice(0, 3).join(', ')}${also.length > 3 ? ` and ${also.length - 3} more files` : ''}: commit the plan and the ledger alone`,
  )
  const keys = repo.keys(head)
  const range = entryOf(plan, ledger)
  // A smaller plan needs no keys. When it names them, a later first block is told what code it was on.
  const named = range ?? ledger.find((entry) => entry.plan === plan.id && entry.code)
  need(
    !named || (named.code === keys.code && named.race === keys.race),
    `the ledger entry of plan ${plan.id} is for other code than this commit holds. Its keys are ` +
      `"code": "${keys.code}", "race": "${keys.race}"`,
  )
  const { of } = plan.second ?? {}
  need(
    !of || entryOf({ id: of }, ledger).code === keys.code,
    `this commit holds other code than plan ${of} raced, so marks.mjs could not judge the two together`,
  )
  // Those of this push too, as marks.mjs will find them in the ledger.
  const entries = [...used, ...now, ...ledger]
  const firsts = range && !of && !plan.sixty ? otherFirsts(range, entries, { starting: true }) : []
  const told = range && !of && !plan.sixty ? tellOthers(range, entries) : []
  const why = 'the plan changed in the last commit of this push'
  return { run: true, why, plan, ledger, entries, keys, firsts, told }
}

// What history says of the ledger, for marks.mjs, which judges from a checkout: every entry that any version
// has had, and whether one block was listed before another.
export function ledgerHistory(repo) {
  const tips = [repo.head(), ...repo.branches().values()]
  repo.needHistory(tips)
  const versions = repo
    .versions(tips, LEDGER, [])
    .map(({ commit, text }) => ({ commit, entries: listed(text) }))
  return {
    entries: versions.flatMap(({ entries }) => entries),
    // Every commit that lists the block comes after one that lists `own`. Two blocks can't both come first,
    // and of two that no such order parts, neither does.
    precedes(own, block) {
      const listing = (seeds, plan) =>
        versions.filter(({ entries }) => entries.some((e) => span(e) === seeds && (!plan || e.plan === plan)))
      const before = listing(span(own), own.plan)
      const after = listing(block.seeds)
      return (
        after.length > 0 &&
        after.every((a) => before.some((b) => b.commit !== a.commit && repo.isAncestor(b.commit, a.commit)))
      )
    },
  }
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
    head: () => git('rev-parse', 'HEAD').trim(),
    keys: (commit) => codeKeys(cwd, commit),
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
    // The files that an ordinary commit changes.
    changed: (commit) =>
      git('diff-tree', '-r', '-z', '--no-commit-id', '--name-only', '--no-renames', commit)
        .split('\0')
        .filter(Boolean),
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
      return { run: true, why: 'requested by hand', plan, ledger, entries: [...used, ...ledger] }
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

// The name planCells gives a cell, as GitHub shows its job, without its course in older runs, or the still
// older `compare (2, 60, 940001)` that a manual start from an old branch gets.
const CELL =
  /^compare \((?:(.+)-r\d+-(?:unpaced|\d+)-(?:[a-z-]+-)?(\d+)-(?:on|off)|\d, (?:unpaced|\d+), (\d+))\)$/
// The run-name of a manual start in the workflow.
const TITLE = /^Held-out seeds from (\d{6,10})$/

// Refuses a plan whose id or held-out seeds an earlier run of the workflow raced. `known` holds the
// commits whose plan and ledger decide() read: a run of any other commit was on a branch since rewound or
// deleted, and its ledger entry may be gone with it. `entries` are those of every ledger that decide() read. `get` reads one path of GitHub's API. Throws Unreadable where the answer isn't certain.
export async function checkRuns({ env, plan, entries = [], known, get }) {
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
      // A 60 fps follow-up races the seeds of its first plan again, and of no other.
      if (plan.sixty && id === plan.sixty.of) continue
      need(id !== plan.id, `plan id ${id} was already used by run ${run.id}: give the plan a new one`)
      refuse(Number(start ?? old), 'run ' + run.id)
    }
    if (heldOutBlocks(plan).length) checkLost(run, compared, entries)
  }
}

// Refuses to go on while a run raced more than one block of held-out seeds for a plan that no ledger lists.
// Its results may be known, and otherFirsts can name only what is listed. One block is a hundred seeds at
// most, which is no look at a verdict.
function checkLost(run, compared, entries) {
  const cells = compared
    .filter((job) => job.conclusion !== 'skipped')
    .map((job) => CELL.exec(job.name))
    .filter((cell) => cell?.[1] && Number(cell[2]) >= HELD_OUT)
  for (const [id, list] of Map.groupBy(cells, ([, id]) => id)) {
    const starts = [...new Set(list.map(([, , start]) => Number(start)))].sort((a, b) => a - b)
    if (starts.length < 2) continue
    // A 60 fps follow-up has no entry of its own: it races the block of its first plan.
    const sixty = list.every(([name]) => /^-r\d+-60-/.test(name.slice(('compare (' + id).length)))
    const listing = entries.filter((entry) => entry.plan === id || (sixty && isFirst(entry)))
    need(
      starts.every((start) => listing.some((entry) => within({ start, seeds: 1 }, entry))),
      `run ${run.id} raced plan ${id} on held-out seeds from ${starts[0]}, and no ledger here lists it. Put its ` +
        `entry back in ${LEDGER} before anything else, as it was at commit ${run.head_sha}: its seeds, and the ` +
        '"code" and "race" that its measure.json files hold',
    )
  }
}

// decide(), then the check against earlier runs, which only a plan that would start needs.
export async function decideRun(env, repo, get) {
  const result = decide(env, repo)
  if (!result.run) return result
  const branches = [...repo.branches()].filter(([name]) => name !== env.HEAD_REF).map(([, tip]) => tip)
  const tips = env.EVENT === 'workflow_dispatch' ? [env.HEAD, ...branches] : [env.BEFORE, ...branches]
  try {
    const { plan, entries } = result
    await checkRuns({ env, plan, entries, known: repo.commits(tips), get })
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

function show({ run, why, plan, ledger, keys, firsts = [], told = [] }, commit) {
  if (run)
    for (const line of [...tellFirsts(entryOf(plan, ledger) ?? {}, firsts), ...told]) console.log(plain(line))
  console.log(plain(`${run ? 'Comparison' : 'No comparison'}: ${why}.`))
  if (!run) return
  console.log('commit ' + commit)
  if (keys) console.log(`code ${keys.code}\nrace ${keys.race}`)
  console.log('plan ' + JSON.stringify(plan))
  const cells = planCells(plan)
  for (const cell of cells) console.log(`${cell.name}: compare.mjs ${cell.args.join(' ')}`)
  console.log(cells.length + ' cells')
  for (const kind of ['second', 'sixty'])
    if (plan[kind]) {
      console.log(`marks.mjs judges this with the results of plan ${plan[kind].of}, by --${kind}`)
      return
    }
  const gaps = heldOutBlocks(plan).length ? marksGaps(plan, ledger) : []
  if (plan.rehearsal) console.log('This is a rehearsal, which judges nothing.')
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
