// The experiments that a work branch starts on CI, and the decision to run one.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import {
  EXAMPLE,
  PLAN,
  checkPlan,
  checkResults,
  decide,
  gitRepo,
  isExperimentBranch,
  plain,
  planCells,
} from '../scripts/relate/experiment-plan.mjs'
import { columnMind, comparisonArms, splitArms } from '../scripts/relate/comparison-plan.mjs'
import { findCells, selectCells } from '../scripts/relate/fetch-measure.mjs'

const root = new URL('../', import.meta.url)
const BRANCH = 'claude/relate-exp-test'
const VERIFY = 'claude/relate-exp-verify-test'
const tuning = { label: 'tuning', start: 1 }
const plan = (changes) => ({
  id: 'exp-one',
  blocks: [tuning],
  seeds: 100,
  rules: [2, 3],
  fps: ['unpaced', 60],
  courses: ['logan-pass', 'rising-wolf'],
  ablate: ['trunks', 'repeat'],
  ...changes,
})
const block = (start, seeds = 100) => ({ blocks: [{ label: 'b', start, seeds }] })

test('the committed plan is valid', () => {
  assert.ok(checkPlan(JSON.parse(readFileSync(new URL(PLAN, root), 'utf8')), BRANCH))
})

test('a plan expands to one cell for each ruleset, frame rate, block and slowdown', () => {
  const flags = { learning: 'off', 'new-weight': 0.5 }
  const cells = planCells(checkPlan(plan({ flags, frames: [1, 6], ablate: ['new-arm', 'repeat'] }), BRANCH))
  assert.deepEqual(
    cells.map((c) => c.name),
    [
      'exp-one-r2-unpaced-1',
      'exp-one-r2-60-1',
      'exp-one-r3-unpaced-1',
      'exp-one-r3-60-1',
      'exp-one-frames-1',
      'exp-one-frames-6',
    ],
  )
  const shared = ['--courses', 'logan-pass,rising-wolf', '--ablate']
  const first = ['--seeds', '100', '--seed-start', '1', '--rules', '2', '--fps']
  const last = ['--learning', 'off', '--new-weight', '0.5']
  assert.equal(cells[0].script, 'compare')
  assert.deepEqual(cells[0].args, [...first, 'unpaced', ...shared, 'new-arm', ...last])
  assert.deepEqual(cells[1].args, [...first, '60', ...shared, 'new-arm,repeat', ...last])
  assert.deepEqual(cells[5], { name: 'exp-one-frames-6', frames: 6 })
  assert.ok(!planCells(plan({ ablate: [] }))[0].args.includes('--ablate'))
  assert.equal(planCells(checkPlan({ id: 'exp-f', frames: [4] }, BRANCH)).length, 1)
  assert.equal(planCells(plan({ script: 'split' }))[0].script, 'split')
})

test('a plan can set how the candidate learns of trunks and race the other ways as arms', () => {
  const flags = {
    candidate: 'on',
    knows: 'down',
    teach: 'strikes',
    payoffs: 'off',
    late: 'on',
    entry: 'off',
    learning: 'off',
  }
  // knows-own races the heats of trunks, so it has a plan of its own below.
  const levels = ['knows-saw', 'knows-marks', 'knows-heard']
  const ablate = [
    'trunks',
    ...levels,
    'teach-falls',
    'late-off',
    'entry-clear',
    'entry-chase',
    'entry-all',
    'present',
  ]
  // The arms of each cell, as compare.mjs reads them.
  const armsOf = (settings) =>
    planCells(checkPlan(plan(settings), BRANCH)).map(({ args }) => {
      const pairs = args.flatMap((a, i) => (i % 2 ? [] : [[a.slice(2), args[i + 1]]]))
      return comparisonArms({ map: 'on', ...Object.fromEntries(pairs) })
    })
  for (const arms of armsOf({ flags, ablate })) assert.deepEqual(Object.keys(arms), ['mind', ...ablate])
  const own = ['knows-own', ...ablate.slice(1)]
  for (const arms of armsOf({ flags, ablate: own })) assert.deepEqual(Object.keys(arms), ['mind', ...own])
  assert.throws(() => armsOf({ flags, ablate: ['trunks', 'knows-own'] }), /Keep trunks/)
  for (const wrong of [
    { flags: { ...flags, knows: 'marks,heard;' } },
    { flags: { ...flags, entry: 'clear;off' } },
    { flags: { ...flags, late: '20001' } },
    { flags: { ...flags, 'knows-seed': 'marks' } },
    { flags, ablate: ['knows=saw'] },
    { flags, ablate: ['knows-saw', 'knows-saw'] },
  ])
    assert.throws(() => checkPlan(plan(wrong), BRANCH), Error, JSON.stringify(wrong))
  // The plan's check knows no arm by name. The comparison refuses an arm that is the candidate itself
  // before it races a heat.
  for (const name of ['knows-down', 'teach-strikes', 'payoffs', 'late-on', 'entry-off', 'entry'])
    assert.throws(() => armsOf({ flags, ablate: [name] }), /race the same heats twice/, name)
  const chase = { ...flags, entry: 'chase' }
  for (const arms of armsOf({ flags: chase, ablate: ['entry-clear', 'entry-off'] }))
    assert.deepEqual(Object.keys(arms), ['mind', 'entry-clear', 'entry-off'])
  assert.throws(() => armsOf({ flags: chase, ablate: ['entry-chase'] }), /race the same heats twice/)
})

test('a plan can race the built mind with its arms and settings, and slips nothing through them', () => {
  const ablate = ['trunks', 'knows-marks', 'teach-falls', 'present']
  const armsOf = (settings) =>
    planCells(checkPlan(plan(settings), BRANCH)).map(({ args }) => {
      const pairs = args.flatMap((a, i) => (i % 2 ? [] : [[a.slice(2), args[i + 1]]]))
      return comparisonArms({ map: 'on', mind: 'built', ...Object.fromEntries(pairs) })
    })
  const flags = { learning: 'off' }
  for (const arms of armsOf({ flags, ablate })) {
    assert.deepEqual(Object.keys(arms), ['mind', ...ablate])
    assert.deepEqual([arms.mind.knows, arms.mind.teach, arms.mind.trunks], ['saw', 'strikes', null])
  }
  for (const arms of armsOf({ flags: { ...flags, knows: 'marks', teach: 'falls' }, ablate: ['trunks'] }))
    assert.deepEqual([arms.mind.knows, arms.mind.teach, arms.trunks.knows], ['marks', 'falls', 'none'])
  const old = { flags: { ...flags, mind: 'present' }, ablate: ['map', 'knowledge', 'payoffs', 'what-if'] }
  for (const arms of armsOf(old)) assert.equal(arms.mind.routes, true)
  // As with the candidate, the comparison and not the plan's check refuses an arm that changes nothing.
  for (const name of ['knows-saw', 'teach-strikes', 'map'])
    assert.throws(() => armsOf({ flags, ablate: [name] }), /race the same heats twice/, name)
  for (const wrong of [
    { flags: { ...flags, mind: 'present\n::error::x' } },
    { flags: { ...flags, knows: 'saw --seed-list 931001' } },
    { flags: { ...flags, knows: '931001' } },
    { flags: { ...flags, teach: '0xE34B9' } },
    { flags: { ...flags, 'seed-list': '931001' } },
    { flags, ablate: ['trunks,present'] },
    { flags, ablate: ['knows-931001'] },
    { flags, ablate: ['trunks', '--seed-start'] },
    { flags, ablate: [...ablate, 'trunks'] },
  ])
    assert.throws(() => checkPlan(plan(wrong), BRANCH), Error, JSON.stringify(wrong))
})

test('split arms run on the first block only, and may be new', () => {
  const blocks = [
    { ...tuning, seeds: 50 },
    { label: 'b', start: 51, seeds: 50 },
  ]
  const cells = (changes) => planCells(checkPlan(plan({ blocks, ...changes }), BRANCH))
  const before = cells({})
  assert.deepEqual(cells({ split: [] }), before)
  for (const [i, { name, args }] of cells({ split: ['new-arm', 'repeat'] }).entries()) {
    assert.equal(name, before[i].name)
    const at = args.indexOf('--split')
    assert.equal(at >= 0, i < 4)
    if (at < 0) assert.deepEqual(args, before[i].args)
    else {
      assert.equal(args[at + 1], i % 2 ? 'new-arm,repeat' : 'new-arm')
      assert.deepEqual(args.toSpliced(at, 2), before[i].args)
    }
  }
})

test('only tuning seeds can be reached, or the verification pool on a branch for it', () => {
  for (const [start, seeds] of [
    [1, 100],
    [100, 1],
    [51, 50],
  ])
    for (const branch of [BRANCH, VERIFY]) assert.ok(checkPlan(plan(block(start, seeds)), branch))
  for (const [start, seeds] of [
    [20001, 100],
    [20900, 100],
    [29900, 100],
  ]) {
    assert.ok(checkPlan(plan(block(start, seeds)), VERIFY))
    assert.throws(() => checkPlan(plan(block(start, seeds)), BRANCH), /may only use seeds 1-100$/)
  }
  // The pool needs a name after "verify-".
  for (const branch of [
    'claude/relate-exp-verify',
    'claude/relate-exp-verify-',
    'claude/relate-exp-a-verify-b',
  ])
    assert.throws(() => checkPlan(plan(block(20001)), branch), /may only use seeds 1-100$/)
  for (const [start, seeds] of [
    [2, 100],
    [101, 1],
    [0, 1],
    [-5, 10],
    [1.5, 1],
    ['1', 1],
    [null, 1],
    [20000, 2],
    [29901, 100],
    [30000, 1],
    [100001, 1],
    [500001, 1],
    [931001, 1],
    [2 ** 32 + 1, 1],
  ])
    for (const branch of [BRANCH, VERIFY])
      assert.throws(() => checkPlan(plan(block(start, seeds)), branch), /may only use seeds/, String(start))
  // A block takes the plan's count when it has none.
  assert.throws(() => checkPlan(plan({ blocks: [{ label: 'b', start: 2 }] }), BRANCH), /may only use seeds/)
})

test('a plan holds only known fields and plain values', () => {
  const wrong = [
    { id: 'p1-final' },
    { id: 'exp-' },
    { id: 'exp-A' },
    { id: 'exp-$(id)' },
    { id: 'exp-' + 'a'.repeat(37) },
    { purpose: 'one\n::error::two' },
    { purpose: 'see ::error::two' },
    { purpose: 'see ##[error]two' },
    { args: ['--seed-list', '931001'] },
    { seeds: 101 },
    { seeds: undefined },
    { rules: [1] },
    { rules: ['2'] },
    { fps: ['45'] },
    { fps: [] },
    { courses: ['nowhere'] },
    { courses: 'logan-pass' },
    { ablate: 'map' },
    { ablate: ['map,payoffs'] },
    { ablate: ['--seed-list'] },
    { ablate: ['map', 'map'] },
    { ablate: undefined },
    ...['map', null, ['map,payoffs'], ['--seed-list'], ['map', 'map'], ['from-931001']].map((split) => ({
      split,
    })),
    { blocks: [{ ...tuning, split: ['map'] }] },
    { blocks: undefined, frames: [1], split: ['map'] },
    { flags: [] },
    ...[
      ...['seeds', 'seed-start', 'seed-list', 'save-baseline', 'baseline', 'json', 'workers'],
      ...['courses', 'rules', 'fps', 'ablate', 'split', 'other-seeds', 'Map', '-map', 'map=on', 'a b', ''],
    ].map((name) => ({ flags: { [name]: '5' } })),
    ...['on; id', '--seed-list', '-1', 'a=b', '$(id)', '', 'a\nb', true, null, ['on'], {}, 1e21, '../x'].map(
      (value) => ({ flags: { map: value } }),
    ),
    // A new program could take these for seeds.
    ...[931001, '931001', '1,931001', 'x20001', 'from.931001', '9.31001e5', '0931001'].map((value) => ({
      flags: { 'first-block': value },
    })),
    { flags: { 'from-931001': 'on' } },
    { ablate: ['from-931001'] },
    { blocks: [{ ...tuning, ablate: ['from-931001'] }] },
    ...['../compare', 'compare.mjs', '/bin/sh', 'a b', '', '-e', 1].map((script) => ({ script })),
    ...[[2], ['4'], [4, 4], [], 4].map((frames) => ({ frames })),
    { blocks: [] },
    { blocks: undefined, frames: [1] },
    { blocks: [{ ...tuning, 'seed-list': '931001' }] },
    { blocks: [{ ...tuning, label: '`id`' }] },
    { blocks: [{ ...tuning, seeds: 0 }] },
    { blocks: [{ ...tuning, ablate: ['a b'] }] },
    {
      blocks: [
        { ...tuning, seeds: 50 },
        { ...tuning, label: 'b', start: 50, seeds: 2 },
      ],
    },
  ]
  for (const changes of wrong)
    assert.throws(() => checkPlan(plan(changes), BRANCH), Error, JSON.stringify(changes))
  for (const bad of [null, [], 'exp-one', { id: 'exp-one' }]) assert.throws(() => checkPlan(bad, BRANCH))

  for (const value of [20000, 0.123456, '0.25,0.931001', 'v2', 'lane-3'])
    assert.ok(checkPlan(plan({ flags: { 'new-weight': value } }), BRANCH), String(value))

  // Every way to write a held-out seed that Number() reads, alone and inside an arm or a flag name.
  for (const seed of [20001, 500001, 700001, 910001, 931001, 931100]) {
    const [hex, octal, binary] = [16, 8, 2].map((base) => seed.toString(base))
    for (const text of [
      ...[`${seed}`, `00${seed}`, `${seed}.0`, `${seed / 1e5}e5`, `${seed}e0`, `${seed}0e-1`],
      ...[`0x${hex}`, `0X${hex.toUpperCase()}`, `0x000${hex}`, `0o${octal}`, `0O${octal}`, `0b${binary}`],
    ]) {
      assert.equal(Number(text), seed)
      for (const changes of [
        { flags: { 'first-block': text } },
        { flags: { 'first-block': '1,' + text } },
        ...(/^[a-z0-9]+$/.test(text)
          ? [
              { ablate: ['x' + text] },
              { blocks: [{ ...tuning, ablate: [text] }] },
              { flags: { ['x' + text]: 1 } },
            ]
          : []),
      ])
        assert.throws(() => checkPlan(plan(changes), BRANCH), /cannot hold/, JSON.stringify(changes))
    }
  }
  assert.ok(checkPlan(plan({ ablate: ['payoffs-10x', 'x0'] }), BRANCH))

  const parts = (n) => Array.from({ length: n }, (_, i) => ({ label: 'b' + i, start: 1 + i, seeds: 1 }))
  assert.ok(checkPlan(plan({ blocks: parts(6) }), BRANCH))
  assert.throws(() => checkPlan(plan({ blocks: parts(6), frames: [1] }), BRANCH), /25 cells/)
})

test('a refusal cannot put a workflow command in the log', () => {
  const text = plain('Refused: a\n::error::b ###[error]c :::: d')
  assert.doesNotMatch(text, /\n|::|##\[/)
  // The cleaning must not change what a refusal of ours says.
  assert.throws(
    () => checkPlan(plan({ purpose: 'a::b' }), BRANCH),
    ({ message }) => plain(message) === message && /double colon/.test(message),
  )
})

// Stands for the default program, which must be in the commit too.
const COMPARE = { 'scripts/relate/compare.mjs': "'seed-start'" }

// Commits in a scratch repository, read through a clone as shallow as the workflow's.
function history(t) {
  const dir = mkdtempSync(join(tmpdir(), 'experiment-plan-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  const origin = join(dir, 'origin')
  mkdirSync(origin)
  git(origin, 'init', '--quiet', '-b', 'work')
  let clones = 0
  return {
    git: (...args) => git(origin, ...args),
    commit(files) {
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(origin, path)), { recursive: true })
        writeFileSync(join(origin, path), typeof content === 'string' ? content : JSON.stringify(content))
      }
      git(origin, 'add', '-A')
      git(origin, 'commit', '--quiet', '--allow-empty', '--no-gpg-sign', '-m', 'c')
      return git(origin, 'rev-parse', 'HEAD')
    },
    link(target, path) {
      symlinkSync(target, join(origin, path))
    },
    clone() {
      const to = join(dir, 'clone' + clones++)
      git(dir, 'clone', '--quiet', '--depth=2', pathToFileURL(origin).href, to)
      return to
    },
  }
}

const at = (repo, changes) => {
  const cwd = repo.clone()
  const HEAD = repo.git('rev-parse', 'HEAD')
  return decide({ EVENT: 'push', BRANCH, HEAD, ...changes }, gitRepo(cwd))
}

test('only a last commit that gives the plan a new id starts an experiment', (t) => {
  const repo = history(t)
  const none = (message) => {
    const result = at(repo)
    assert.equal(result.run, false)
    assert.match(result.why, message)
  }
  repo.commit({ 'a.txt': '0', ...COMPARE })
  none(/no parent/)
  repo.commit({ 'a.txt': '1' })
  none(/no experiment plan/)
  repo.commit({ [PLAN]: plan() })
  none(/adds the plan file/)
  repo.commit({ 'a.txt': '2' })
  none(/does not change/)
  repo.commit({ [PLAN]: JSON.stringify(plan(), null, 2) })
  none(/does not change/)
  repo.commit({ [PLAN]: plan({ seeds: 5 }) })
  none(/kept its id/)

  repo.commit({ [PLAN]: plan({ id: 'exp-two' }) })
  const go = at(repo)
  assert.equal(go.run, true)
  assert.equal(go.plan.id, 'exp-two')
  for (const EVENT of ['pull_request', 'workflow_dispatch', undefined])
    assert.equal(at(repo, { EVENT }).run, false)
  for (const name of ['main', 'claude/relate-decisions', 'claude/relate-exp-', 'x/claude/relate-exp-a', ''])
    assert.match(at(repo, { BRANCH: name }).why, /not named/, name)
  assert.ok(isExperimentBranch('claude/relate-exp-a/b'))

  // The plan changed, but not in the last commit.
  repo.commit({ 'a.txt': '3' })
  none(/does not change/)
  repo.commit({ [PLAN]: plan({ id: EXAMPLE }) })
  none(/example/)

  repo.commit({ [PLAN]: '{ "id": "::error::"' })
  assert.throws(() => at(repo), /not valid JSON/)
  repo.commit({ 'a.txt': '4' })
  none(/does not change/)
  for (const seed of [101, 20001, 931001]) {
    repo.commit({ [PLAN]: plan({ id: 'exp-s' + seed, ...block(seed, 1) }) })
    assert.throws(() => at(repo), /may only use seeds/)
  }
  // An invalid plan is noticed even when it would start nothing.
  repo.commit({ [PLAN]: plan({ id: 'exp-s931001', seeds: 0 }) })
  assert.throws(() => at(repo), /seeds must be/)
  repo.git('rm', '--quiet', PLAN)
  repo.commit({})
  none(/no experiment plan/)
})

test('a merge that brings a plan starts nothing', (t) => {
  const repo = history(t)
  repo.commit({ [PLAN]: plan(), ...COMPARE })
  repo.git('checkout', '--quiet', '-b', 'side')
  repo.commit({ [PLAN]: plan({ id: 'exp-side' }) })
  assert.equal(at(repo).run, true)
  repo.git('checkout', '--quiet', 'work')
  repo.commit({ 'a.txt': '1' })
  repo.git('merge', '--quiet', '--no-ff', '--no-gpg-sign', '-m', 'm', 'side')
  assert.match(at(repo).why, /is a merge/)
})

test('another script must be in the commit and take the seeds it is given', (t) => {
  const repo = history(t)
  repo.commit({ [PLAN]: plan() })
  const path = 'scripts/relate/split.mjs'
  repo.commit({ [PLAN]: plan({ id: 'exp-a', script: 'split' }) })
  assert.throws(() => at(repo), /split\.mjs is not in this commit/)
  repo.commit({ [path]: 'race()' })
  repo.commit({ [PLAN]: plan({ id: 'exp-b', script: 'split' }) })
  assert.throws(() => at(repo), /does not take --seed-start/)
  repo.commit({ [path]: "'seed-start'" })
  repo.commit({ [PLAN]: plan({ id: 'exp-c', script: 'split' }) })
  assert.equal(at(repo).run, true)

  // git shows a link's target and a folder's file names, which can hold the text too.
  const swap = (id, make) => {
    repo.git('rm', '-r', '--quiet', path)
    make()
    repo.commit({ [PLAN]: plan({ id, script: 'split' }) })
    assert.throws(() => at(repo), /split\.mjs is not in this commit as an ordinary file/)
  }
  swap('exp-d', () => repo.link('../../seed-start/x.mjs', path))
  swap('exp-e', () => repo.commit({ [path + '/seed-start']: 'x' }))

  // The default program has the same rule, which a plan without races doesn't need.
  const [compare] = Object.keys(COMPARE)
  repo.commit({ [PLAN]: plan({ id: 'exp-f' }) })
  assert.throws(() => at(repo), /compare\.mjs is not in this commit as an ordinary file/)
  repo.commit({ [PLAN]: { id: 'exp-g', frames: [1] } })
  assert.equal(at(repo).run, true)
  repo.link('../../seed-start/x.mjs', compare)
  repo.commit({ [PLAN]: plan({ id: 'exp-h' }) })
  assert.throws(() => at(repo), /compare\.mjs is not in this commit as an ordinary file/)
  repo.git('rm', '--quiet', compare)
  repo.commit(COMPARE)
  repo.commit({ [PLAN]: plan({ id: 'exp-i' }) })
  assert.equal(at(repo).run, true)
})

test('a plan starts only from a commit of its own, and the refusal names the other file', (t) => {
  const repo = history(t)
  const think = 'src/relate/think.js'
  repo.commit({ [PLAN]: plan(), [think]: '1', ...COMPARE })
  const refused = (id, files, name) => {
    repo.commit({ [PLAN]: plan({ id }), ...files })
    assert.throws(
      () => at(repo),
      ({ message }) => message.includes(`changes ${name} beside the plan`),
    )
    // The same commit starts nothing elsewhere, so an ordinary push of it must not fail.
    assert.equal(at(repo, { BRANCH: 'claude/relate-other' }).run, false)
  }
  refused('exp-code', { [think]: '2' }, think)
  refused('exp-new', { 'notes.txt': 'n' }, 'notes.txt')
  // A file that only moved or went changes the code too.
  repo.git('mv', think, 'src/relate/thought.js')
  refused('exp-moved', {}, think)
  repo.git('rm', '--quiet', 'notes.txt')
  refused('exp-gone', {}, 'notes.txt')
  // Code beside a plan that keeps its id, or beside the example, starts nothing and is no error.
  repo.commit({ [PLAN]: plan({ id: 'exp-gone', seeds: 5 }), 'a.txt': '1' })
  assert.match(at(repo).why, /kept its id/)
  repo.commit({ [PLAN]: plan({ id: EXAMPLE }), 'a.txt': '2' })
  assert.match(at(repo).why, /example/)
  repo.commit({ [PLAN]: plan({ id: 'exp-alone' }) })
  assert.equal(at(repo).run, true)
})

test('a number above the limit is refused in every form that Number() reads', () => {
  const tried = (value) => () => checkPlan(plan({ flags: { first: value } }), BRANCH)
  const large = ['1.e6', '6.e5', '1.E6', '1.0e6', '2e6', 2e6, '600001.5', '20000.5', '20001', 'Infinity']
  // One entry of a list is a number of its own to a program that splits it.
  const inList = ['1,1.e6', '1,Infinity', '1,.6e6', '7,600001,8']
  // An exponent or a hexadecimal number, whatever its size.
  const small = ['1.e-6', '1e2', '0x92']
  for (const value of [...large, ...inList, ...small])
    assert.throws(
      tried(value),
      /flags\.first cannot hold a number above 20000, an exponent or/,
      String(value),
    )
  // Number() reads a sign or blanks around it too, and no value may hold any.
  for (const value of [
    '+600001',
    '-600001',
    ' 600001',
    '600001 ',
    '\t600001',
    '-Infinity',
    '1.e+6',
    1e21,
    -5,
  ])
    assert.throws(tried(value), /flags\.first must be a short plain value/, String(value))
  // Within the limit, or no number to Number().
  const harmless = [
    20000,
    '20000.0',
    '1.600001',
    '0b1111',
    '0o17',
    'infinity',
    'NaN',
    'e6',
    '1e',
    '1_000_000',
  ]
  for (const value of harmless) {
    assert.ok(tried(value)(), String(value))
    assert.ok(!(Number(value) > 20000), String(value))
  }
})

test('a plan cannot ask for a pursuit start, which races a held-out seed', () => {
  for (const flags of [
    { start: 'pursuit' },
    { start: 'mass' },
    { pursuit: 'par' },
    { 'with-pursuit': 'on' },
    { starts: 'mass,pursuit' },
    { formats: 'Pursuit' },
    // quality.mjs --format all races every format, a pursuit among them.
    { format: 'all' },
    { format: 'race' },
    { 'heat-format': 'all' },
  ])
    assert.throws(
      () => checkPlan(plan({ flags }), BRANCH),
      /could ask for a pursuit start/,
      JSON.stringify(flags),
    )
  for (const flags of [{ learning: 'off' }, { starts: 'mass' }, { 'start-gap': 2 }])
    assert.ok(checkPlan(plan({ flags }), BRANCH))
})

test('a plan whose arms compare.mjs refuses starts nothing, and says what compare.mjs would', (t) => {
  const repo = history(t)
  repo.commit({ [PLAN]: plan(), ...COMPARE, 'scripts/relate/split.mjs': "'seed-start'" })
  let n = 0
  const starts = (changes) => {
    repo.commit({ [PLAN]: plan({ id: 'exp-n' + n++, ...changes }) })
    return at(repo).run
  }
  const present = { mind: 'present' }
  const dead = ['map', 'knowledge', 'payoffs', 'what-if']
  for (const name of dead) {
    const why = new RegExp(`^--ablate ${name} would race the same heats twice: .* is off by default now`)
    assert.throws(() => starts({ ablate: ['trunks', name] }), { message: why }, name)
  }
  assert.throws(
    () => starts({ ablate: ['map'], flags: { candidate: 'on' } }),
    /--ablate map .* in the candidate/,
  )
  assert.throws(() => starts({ split: ['map'] }), /^Error: --split map would race the same heats twice/)
  // A block's own arms are raced in place of the plan's.
  const later = { label: 'b', start: 51, seeds: 50, ablate: ['map'] }
  assert.throws(() => starts({ blocks: [{ ...tuning, seeds: 50 }, later] }), /--ablate map/)
  assert.throws(() => starts({ ablate: ['trunks', 'knows-own'] }), /trunks and knows-own .*Keep trunks/)
  assert.throws(() => starts({ ablate: ['no-such-arm'] }), /--ablate expects distinct names from/)
  // No mind remembers from heat to heat, whatever its arms, so learning on fails in every cell.
  for (const flags of [{}, present, { candidate: 'on' }])
    for (const ablate of [[], ['repeat']]) {
      const why = /^Error: --learning on cannot race: no mind in this build keeps/
      assert.throws(() => starts({ ablate, flags: { ...flags, learning: 'on' } }), why)
      assert.equal(starts({ ablate, flags: { ...flags, learning: 'off' } }), true)
    }
  // The mind that has those parts races them, and another program's arms are its own.
  assert.equal(starts({ ablate: dead, flags: present }), true)
  assert.equal(starts({ ablate: ['map', 'new-arm'], script: 'split' }), true)
})

test('the job that decides needs no installed package', (t) => {
  const repo = history(t)
  repo.commit({ [PLAN]: plan(), ...COMPARE })
  repo.commit({ [PLAN]: plan({ id: 'exp-two' }) })
  const bare = mkdtempSync(join(tmpdir(), 'experiment-bare-'))
  t.after(() => rmSync(bare, { recursive: true, force: true }))
  const code = (path) => !path.includes('assets') && ['', '.js', '.mjs', '.json'].includes(extname(path))
  for (const dir of ['src', 'scripts/relate'])
    cpSync(new URL(dir, root), join(bare, dir), { recursive: true, filter: code })
  writeFileSync(join(bare, 'package.json'), '{ "type": "module" }')
  const gate = (cwd) =>
    spawnSync(process.execPath, [join(bare, 'scripts/relate/experiment-plan.mjs'), '--branch', BRANCH], {
      cwd,
      encoding: 'utf8',
    })
  const go = gate(repo.clone())
  assert.equal(go.status, 0, go.stderr)
  assert.match(go.stdout, /^Experiment: /)
  repo.commit({ [PLAN]: plan({ id: 'exp-three', ablate: ['map'] }) })
  const refused = gate(repo.clone())
  assert.equal(refused.status, 1)
  assert.match(refused.stderr, /^Refused: --ablate map would race the same heats twice/)
})

test('every cell of the committed plan names arms that compare.mjs races', () => {
  const committed = checkPlan(JSON.parse(readFileSync(new URL(PLAN, root), 'utf8')), BRANCH)
  const races = planCells(committed).filter((cell) => cell.script === 'compare')
  assert.ok(races.length)
  for (const { name, args } of races) {
    const pairs = args.flatMap((a, i) => (i % 2 ? [] : [[a.slice(2), args[i + 1]]]))
    const given = { map: 'on', ...Object.fromEntries(pairs) }
    const values = { ...given, mind: columnMind(given) }
    assert.deepEqual(Object.keys(comparisonArms(values)), ['mind', ...values.ablate.split(',')], name)
    splitArms(values)
  }
})

test('the results of a race cell must hold exactly its seeds', () => {
  const [cell] = planCells(plan(block(20, 3)))
  const heats = (...seeds) => seeds.map((seed) => ({ seed, v2: {} }))
  const saved = (...rows) => ({ baseline: rows })
  const good = heats(20, 21, 22)
  checkResults(cell, { seeds: [20, 21, 22] }, saved(good, good))
  for (const seeds of [[20, 21], [20, 21, 22, 931001], [931001, 931002, 931003], [21, 20, 22], [], undefined])
    assert.throws(() => checkResults(cell, { seeds }, saved(good, good)), /report\.json does not list/)
  for (const report of [null, [], ['--seeds', '3']])
    assert.throws(() => checkResults(cell, report, saved(good, good)), /report\.json does not list/)
  // The report can name the right seeds while the heats are others.
  const other = heats(20, 21, 931001)
  for (const wrong of [
    ...[saved(good, other), saved(other, good), saved(good), saved(good, good, good), saved(good, [])],
    ...[saved(good, heats(20, 21)), saved(good, null), saved(good, [null]), saved(), {}, null],
  ])
    assert.throws(() => checkResults(cell, { seeds: [20, 21, 22] }, wrong), /baseline\.json does not hold/)
})

test('results are found on any page, by exact id from the newest run', () => {
  const [one, two, frames] = ['exp-a-r2-60-1', 'exp-a-r3-unpaced-20001', 'exp-a-frames-4']
  assert.deepEqual(
    selectCells(
      [one, frames, 'exp-a-b-r2-60-1', 'exp-a-r2-60-1-notes', 'a-frames-4', 'exp-a-frames-5'].map((name) => ({
        name,
        run: 1,
      })),
      'exp-a',
    ).map((a) => a.name),
    [one, frames],
  )

  let next = 1000
  const full = (...cells) => [
    ...cells.map(([name, run]) => ({ id: next--, name, run })),
    ...Array.from({ length: 100 - cells.length }, () => ({ id: next--, name: 'coverage-1', run: 99 })),
  ]
  const find = (pages, planned = () => [one, two], ...rest) => {
    let read = 0
    const page = (n) => {
      read = n
      assert.ok(n <= pages.length, 'read past the last page')
      return pages[n - 1]
    }
    const names = findCells(page, planned, ...rest).map((a) => a.name)
    return { read, names }
  }
  const last = [{ id: 1, name: 'coverage-2', run: 1 }]
  // Nothing on the first page, and the cells across the next two. The fourth is not needed.
  const pages = [full(), full([one, 7]), full([two, 7], [one, 5]), full(), last]
  assert.deepEqual(find(pages, undefined, 'exp-a'), { read: 3, names: [one, two] })
  // A cell still missing, or a plan that can't be read, means reading to the end.
  assert.deepEqual(
    find(pages, () => [one, two, frames], 'exp-a'),
    { read: 5, names: [one, two] },
  )
  assert.deepEqual(
    find(pages, () => null, 'exp-a'),
    { read: 5, names: [one, two] },
  )
  assert.deepEqual(find(pages, undefined, 'exp-b'), { read: 5, names: [] })
  assert.deepEqual(find(pages, undefined, undefined, 5), { read: 5, names: [one] })
  // The end can be an empty page, and an artifact can move to the next page between two reads.
  assert.deepEqual(find([full(), []], undefined, 'exp-a'), { read: 2, names: [] })
  const first = full([one, 7])
  assert.deepEqual(find([first, [first[0]]], undefined, 'exp-a').names, [one])
})

test('an experiment gives no verdict on the outcome marks', (t) => {
  const script = fileURLToPath(new URL('scripts/relate/marks.mjs', root))
  const cases = [
    [plan({ ablate: [] }), BRANCH],
    [plan({ ablate: [], ...block(20001) }), VERIFY],
    [plan({ ablate: ['new-arm'], frames: [4] }), BRANCH],
    [{ id: 'exp-f', frames: [1, 4, 6] }, BRANCH],
  ]
  for (const [p, branch] of cases) {
    const dir = mkdtempSync(join(tmpdir(), 'experiment-marks-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    for (const cell of planCells(checkPlan(p, branch))) {
      mkdirSync(join(dir, cell.name))
      const write = (file, data) => writeFileSync(join(dir, cell.name, file), JSON.stringify(data))
      write('measure.json', { experiment: true, commit: 'a'.repeat(40), branch, plan: p, cell })
      if (cell.frames) continue
      // Results that would pass both marks.
      const settings = Object.fromEntries(
        cell.args.flatMap((arg, i) => (i % 2 ? [] : [[arg.slice(2), cell.args[i + 1]]])),
      )
      const seeds = Array.from({ length: +settings.seeds }, (_, i) => +settings['seed-start'] + i)
      const v2 = { falls: 20, overtakesPerKm: 10 }
      const heats = seeds.map((seed) => ({ seed, v2, mind: v2 }))
      const side = { fallsPerHeat: 20, overtakesPerKm: 10 }
      write('baseline.json', { baseline: p.courses.map(() => heats) })
      write('report.json', {
        settings,
        seeds,
        report: p.courses.map((course) => ({ course, v2: side, mind: side })),
      })
    }
    // Even with a ledger that lists the seeds for this plan.
    const ledger = join(dir, 'ledger.json')
    const start = p.blocks?.[0].start ?? 1
    const entry = { start, seeds: 100, date: '2026-12-23', plan: p.id, measured: 'A test' }
    for (const entries of [[], [entry]]) {
      writeFileSync(ledger, JSON.stringify(entries))
      const { status, stdout, stderr } = spawnSync(process.execPath, [script, dir, '--ledger', ledger], {
        encoding: 'utf8',
      })
      assert.equal(status, 2, stdout + stderr)
      assert.match(stderr, /^No verdict: /)
      assert.equal(stdout, '')
    }
  }
})

const load = (file) => parse(readFileSync(new URL('.github/workflows/' + file, root), 'utf8'))

test('the workflow reads only and takes values through the environment', () => {
  const { jobs, on, permissions } = load('relate-experiment.yml')
  assert.deepEqual(on, { push: { branches: ['claude/relate-exp-**'] } })
  assert.deepEqual(permissions, { contents: 'read' })
  const text = readFileSync(new URL('.github/workflows/mind-frames.yml', root), 'utf8')
  for (const job of Object.values(jobs)) {
    assert.equal(job.permissions, undefined)
    for (const step of job.steps) {
      assert.ok(!step.run?.includes('${{'), 'expression inside a shell command: ' + step.name)
      if (step.uses) assert.match(step.uses, /@[0-9a-f]{40}$/)
      if (step.uses) assert.ok(text.includes(step.uses), step.uses + ' is not the pin in mind-frames.yml')
      if (step.uses?.startsWith('actions/checkout')) assert.equal(step.with['persist-credentials'], false)
    }
  }
  assert.equal(jobs.cell['timeout-minutes'], 120)
  assert.equal(jobs.cell.strategy['fail-fast'], false)
  assert.equal(jobs.cell.strategy['max-parallel'], 10)
  assert.equal(jobs.cell.steps.at(-1).with['retention-days'], 14)

  // A frames cell must stay the same check as the measure job.
  const find = (steps, text) => steps.find((step) => step.run?.includes(text))
  const { measure } = load('mind-frames.yml').jobs
  const [ours, theirs] = [jobs.cell.steps, measure.steps].map((steps) => find(steps, 'pnpm test:frames'))
  const swap = (env) => JSON.stringify(env).replaceAll('matrix.rate', 'matrix.frames')
  assert.equal(JSON.stringify(ours.env), swap(theirs.env))
  assert.equal(find(jobs.cell.steps, 'playwright').run, find(measure.steps, 'playwright').run)
})

test('the steps of the workflow decide, and run a cell, as written', (t) => {
  const { jobs } = load('relate-experiment.yml')
  const repo = history(t)
  // A stand-in that shows what it was given.
  const split = `import { writeFileSync } from 'node:fs'
const args = process.argv.slice(2)
const first = Number(process.env.RACED ?? args[args.indexOf('--seed-start') + 1])
const seeds = [first, first + 1, first + 2]
const heats = seeds.map((seed) => ({ seed }))
writeFileSync('baseline.json', JSON.stringify({ baseline: [heats, heats] }))
if (!process.env.SILENT) console.log(JSON.stringify({ seeds, args }))`
  repo.commit({ 'package.json': { type: 'module' }, 'scripts/relate/split.mjs': split, [PLAN]: plan() })
  const run = (step, cwd, env) =>
    spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', step.run], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, ...env },
    })
  const step = jobs.plan.steps.find((s) => s.id === 'decide')
  assert.deepEqual(Object.keys(step.env), ['EVENT', 'BRANCH', 'HEAD'])
  const decideAt = (BRANCH) => {
    const cwd = repo.clone()
    const GITHUB_OUTPUT = join(cwd, 'output')
    // The scratch repository holds the plan alone, so run this tree's script on it.
    const result = run(
      { run: step.run.replace('scripts/relate', join(fileURLToPath(root), 'scripts/relate')) },
      cwd,
      { EVENT: 'push', BRANCH, HEAD: repo.git('rev-parse', 'HEAD'), GITHUB_OUTPUT },
    )
    const lines = existsSync(GITHUB_OUTPUT) ? readFileSync(GITHUB_OUTPUT, 'utf8').trim().split('\n') : []
    const outputs = Object.fromEntries(
      lines.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    )
    return { ...result, cwd, outputs }
  }
  const idle = decideAt(BRANCH)
  assert.equal(idle.status, 0, idle.stderr)
  assert.deepEqual(idle.outputs, { run: 'false' })
  assert.match(idle.stdout, /^No experiment: /)

  repo.commit({ [PLAN]: plan({ id: 'exp-bad', ...block(931001, 1) }) })
  const bad = decideAt(BRANCH)
  assert.equal(bad.status, 1)
  assert.deepEqual(bad.outputs, {})
  assert.match(bad.stderr, /^Refused: .*may only use seeds 1-100/)

  const wanted = plan({ id: 'exp-two', script: 'split', purpose: `It's "$(id)" \\ here`, ...block(20001, 3) })
  repo.commit({ [PLAN]: wanted })
  assert.equal(decideAt(BRANCH).status, 1)
  const go = decideAt(VERIFY)
  assert.equal(go.status, 0, go.stderr)
  assert.equal(go.outputs.run, 'true')
  const [cell] = JSON.parse(go.outputs.matrix).include
  const env = { BRANCH: VERIFY, PLAN: go.outputs.plan, CELL: JSON.stringify(cell, null, 2) }
  const [record, race] = [/measure\.json/, /--save-baseline/].map((text) =>
    jobs.cell.steps.find((s) => text.test(s.run)),
  )
  // As above, the check is this tree's.
  const check = 'scripts/relate/experiment-plan.mjs --check'
  assert.ok(race.run.trimEnd().endsWith('node ' + check), 'the check must be the last command of the step')
  const raceHere = { run: race.run.replace(check, join(fileURLToPath(root), check)) }
  // Without a report, or with other seeds, the step fails, so the upload finds no successful race.
  for (const [extra, why] of [
    [{ SILENT: '1' }, /^Refused: report\.json is empty/],
    [{ RACED: '5' }, /^Refused: report\.json does not list/],
  ]) {
    const result = run(raceHere, go.cwd, { ...env, ...extra })
    assert.equal(result.status, 1)
    assert.match(result.stderr, why)
  }
  assert.ok(jobs.cell.steps.at(-1).if.includes("steps.race.outcome == 'success'"))
  for (const s of [record, raceHere]) {
    const result = run(s, go.cwd, env)
    assert.equal(result.status, 0, result.stderr)
  }
  const read = (file) => JSON.parse(readFileSync(join(go.cwd, file), 'utf8'))
  const commit = repo.git('rev-parse', 'HEAD')
  assert.deepEqual(read('measure.json'), { experiment: true, commit, branch: VERIFY, plan: wanted, cell })
  assert.deepEqual(read('report.json').args, [
    ...cell.args,
    ...['--workers', '3', '--save-baseline', 'baseline.json', '--json'],
  ])
})

test('the documented wait ends when the run does, and when there is none', () => {
  const guide = readFileSync(new URL('CONTRIBUTING.md', root), 'utf8')
  const wait = /```sh\n( +sha=[^]*?)```/.exec(guide)[1]
  // `answers` are what gh prints for each try, or FAIL. The last one repeats.
  const run = (...answers) => {
    // zsh, the shell of macOS, keeps this name for itself.
    const stubs = `readonly status
sleep() { echo slept >&2; }
git() { echo abc; }
gh() { case "$2" in *head_sha=abc) ;; *) exit 9 ;; esac
  case "$try" in ${answers.map((a, i) => `${i + 1 < answers.length ? i + 1 : '*'}) a=${a} ;;`).join(' ')} esac
  [ "$a" = FAIL ] && return 1
  echo "$a"; }
`
    const { stdout, stderr } = spawnSync('bash', ['-c', stubs + wait], { encoding: 'utf8' })
    return [stdout.trim(), stderr.split('slept').length - 1]
  }
  assert.deepEqual(run("''", 'queued', 'FAIL', 'in_progress', 'completed'), ['completed', 4])
  assert.deepEqual(run("''"), ['no run found', 9])
  assert.deepEqual(run('FAIL'), ['no run found', 9])
  assert.deepEqual(run('in_progress', 'FAIL'), ['in_progress', 480])
})
