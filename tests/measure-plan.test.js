// The plan behind the paired comparison on CI, and the decision to run it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import { selectCells } from '../scripts/relate/fetch-measure.mjs'
import {
  COMPARISON_COURSES,
  DEFAULTS,
  LEDGER,
  PLAN,
  checkLedger,
  checkPlan,
  decide,
  dispatchPlan,
  marksGaps,
  openRepo,
  planCells,
} from '../scripts/relate/measure-plan.mjs'

const root = new URL('../', import.meta.url)
const load = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const spent = load(LEDGER)
const tuning = { label: 'tuning', start: 1 }
const plan = (changes) => ({
  id: 'p1-first',
  blocks: [tuning],
  seeds: 100,
  rules: [2, 3],
  fps: ['unpaced', 60],
  courses: ['logan-pass', 'rising-wolf'],
  ablate: ['map', 'repeat'],
  ...changes,
})
const entry = (start, id = 'p1-first', seeds = 100) => ({
  start,
  seeds,
  date: '2026-12-22',
  plan: id,
  measured: 'A test',
})
const held = (start) => ({ blocks: [tuning, { label: 'held-out', start }] })

test('the committed plan and list of spent blocks are valid', () => {
  checkPlan(load(PLAN), spent)
  for (const start of [500001, 700001, 931001]) assert.ok(spent.some((b) => b.start === start))
})

test('a plan expands to one cell for each ruleset, frame rate and block', () => {
  const cells = planCells(checkPlan(plan({ flags: { senses: 'off', riders: 4 } }), spent))
  assert.deepEqual(
    cells.map((c) => c.name),
    [
      'p1-first-r2-unpaced-1-off',
      'p1-first-r2-60-1-off',
      'p1-first-r3-unpaced-1-off',
      'p1-first-r3-60-1-off',
    ],
  )
  const shared = ['--courses', 'logan-pass,rising-wolf']
  const flags = ['--senses', 'off', '--riders', '4']
  const first = ['--seeds', '100', '--seed-start', '1', '--rules', '2', '--fps']
  // A repeat of a deterministic unpaced heat would only cost time.
  assert.deepEqual(cells[0].args, [...first, 'unpaced', ...shared, '--ablate', 'map', ...flags])
  assert.deepEqual(cells[1].args, [...first, '60', ...shared, '--ablate', 'map,repeat', ...flags])
  assert.ok(!planCells(plan({ ablate: ['repeat'] }))[0].args.includes('--ablate'))
})

test('seeds outside the tuning range must be a fresh block that names the plan', () => {
  assert.ok(checkPlan(plan(held(940001)), [...spent, entry(940001)]))
  const refused = (blocks, ledger, message) =>
    assert.throws(() => checkPlan(plan(blocks), ledger), message, JSON.stringify(blocks))
  refused(held(940001), spent, /record block 940001-940100/)
  refused(held(940001), [...spent, entry(940001, 'another')], /overlap the spent block/)
  refused(held(940001), [...spent, entry(940001, 'p1-first', 10)], /record block/)
  for (const start of [500001, 499902, 500010, 700001, 700100, 931001, 931050])
    refused(held(start), [...spent, entry(start)], /overlap the spent block/)
  for (const start of [101, 20001, 100000]) refused(held(start), spent, /must start above 100000/)
  for (const start of [2, 20001, 940001])
    refused({ blocks: [{ label: 'tuning', start }] }, spent, /tuning block must stay within/)
  for (const start of [0, -1, 1.5, '1', null, 2 ** 32]) refused(held(start), spent, /32-bit integer/)
  refused(held(2 ** 32 - 1), spent, /32-bit/)
  const pair = [entry(940001), entry(940051)]
  const both = [
    { label: 'a', start: 940001 },
    { label: 'b', start: 940051 },
  ]
  refused({ blocks: both }, pair, /overlap/)
  refused({ blocks: [tuning, tuning] }, spent, /same label/)
})

test('one registered range can span several blocks, which must cover all of it', () => {
  const block = (label, start, more) => ({ label, start, ...more })
  const four = [
    block('held-out-1', 940001, { ablate: ['map', 'repeat'] }),
    block('held-out-2', 940101),
    block('held-out-3', 940201),
    block('held-out-4', 940301),
  ]
  const range = [...spent, entry(940001, 'p1-first', 400)]
  const wide = (blocks, ledger = range) => checkPlan(plan({ blocks, ablate: [] }), ledger)
  const cells = planCells(wide([tuning, ...four]))
  assert.equal(cells.length, 20)
  const ablate = ({ args }) => args[args.indexOf('--ablate') + 1]
  assert.equal(ablate(cells.find((c) => c.name === 'p1-first-r2-60-940001-off')), 'map,repeat')
  assert.equal(ablate(cells.find((c) => c.name === 'p1-first-r2-unpaced-940001-off')), 'map')
  // No arms means no option: compare.mjs refuses an empty list.
  assert.equal(cells.filter((c) => c.args.includes('--ablate')).length, 4)

  // Blocks of other lengths, in any order, and two ranges of one plan.
  const uneven = [block('b', 940051, { seeds: 50 }), block('a', 940001, { seeds: 50 })]
  assert.deepEqual(
    planCells(wide([...uneven, ...four.slice(1)]))
      .slice(0, 3)
      .map((c) => c.args.slice(0, 4).join(' ')),
    ['--seeds 50 --seed-start 940051', '--seeds 50 --seed-start 940001', '--seeds 100 --seed-start 940101'],
  )
  assert.ok(wide([...four, block('b', 950001)], [...range, entry(950001)]))

  const refused = (blocks, message, ledger) => assert.throws(() => wide(blocks, ledger), message)
  refused(four.slice(0, 3), /no block covers seeds 940301-940400/)
  refused(four.slice(1), /no block covers seeds 940001-940100/)
  refused([four[0], four[1], four[3]], /no block covers seeds 940201-940300/)
  refused([tuning], /no block covers seeds 940001-940400/)
  refused([...four.slice(0, 3), block('c', 940300)], /overlap/)
  refused([...four, block('c', 940401)], /record block 940401-940500/)
  refused([...four.slice(0, 3), block('c', 940302)], /record block 940302-940401/)
  refused(four, /overlapping ranges/, [...range, entry(940301)])
  // One seed in common with a spent range is enough, at either end or inside it.
  for (const seed of [940001, 940150, 940400])
    refused(four, /overlap the spent block/, [...range, entry(seed, 'another', 1)])
})

test('a plan holds only known fields and values', () => {
  const wrong = [
    { id: 'a b' },
    { id: '-a' },
    { id: '$(id)' },
    { id: 'a'.repeat(41) },
    { purpose: 'one\n::error::two' },
    { purpose: '::error::two' },
    { purpose: 'one ##[add-mask]two' },
    { purpose: 'one [two]' },
    { extra: 1 },
    { seeds: 101 },
    { seeds: '10' },
    { rules: [1] },
    { rules: ['2'] },
    { rules: [2, 2] },
    { rules: [] },
    { fps: ['45'] },
    { courses: ['nowhere'] },
    { courses: 'logan-pass' },
    { ablate: 'map' },
    { ablate: ['map,payoffs'] },
    { ablate: ['nothing'] },
    { ablate: ['learning'] },
    { flags: { baseline: '/etc/passwd' } },
    { flags: { workers: '64' } },
    { flags: { learning: 'on; id' } },
    { flags: [] },
    { blocks: [] },
    ...[0, 101, '5', null].map((seeds) => ({ blocks: [{ ...tuning, seeds }] })),
    ...['map', null, ['nothing'], ['map', 'map']].map((ablate) => ({ blocks: [{ ...tuning, ablate }] })),
    { blocks: [{ ...tuning, rules: [2] }] },
    { blocks: [{ label: '`id`', start: 1 }] },
  ]
  for (const changes of wrong)
    assert.throws(() => checkPlan(plan(changes), spent), Error, JSON.stringify(changes))
  const many = Array.from({ length: 10 }, (_, i) => ({ label: 'b' + i, start: 940001 + 100 * i }))
  assert.throws(
    () =>
      checkPlan(
        plan({ blocks: many }),
        many.map((b) => entry(b.start)),
      ),
    /40 cells/,
  )
  for (const bad of [
    null,
    {},
    [{ ...entry(940001), date: 'today' }],
    [{ ...entry(940001), date: ['2026-12-22'] }],
    [{ ...entry(940001), seeds: 0 }],
    [{ ...entry(940001), measured: 'a ##[group]b' }],
    [{ ...entry(940001), measured: '::notice::b' }],
  ])
    assert.throws(() => checkLedger(bad))
})

test('a dispatched run keeps its twelve cells and refuses spent seeds', () => {
  const cells = planCells(dispatchPlan('940001', '51', spent))
  assert.equal(cells.length, 12)
  assert.equal(cells[0].name, 'dispatch-51-r2-unpaced-1-off')
  assert.ok(cells[0].args.includes('map,knowledge,payoffs,what-if'))
  assert.ok(cells[2].args.includes('map,knowledge,payoffs,what-if,repeat'))
  assert.deepEqual(cells[0].args[cells[0].args.indexOf('--courses') + 1], COMPARISON_COURSES.join(','))
  assert.ok(dispatchPlan('100001', '51', spent))
  for (const start of ['', '1', '100', '0940001', '94e4', '1; id', '4294967197', '931001'])
    assert.throws(() => dispatchPlan(start, '51', spent), Error, start)
  // The plan's own rule: above 100000, so never the verification pool.
  for (const start of ['101', '20001', '20900', '99999', '100000'])
    assert.throws(() => dispatchPlan(start, '51', spent), /above 100000/, start)
  assert.throws(() => dispatchPlan('940001', '51', spent, [entry(940100)]), /overlap the spent block/)
})

test('the settings a plan leaves out are the ones compare.mjs races', () => {
  const source = readFileSync(new URL('scripts/relate/compare.mjs', root), 'utf8')
  for (const [name, value] of Object.entries(DEFAULTS))
    assert.ok(source.includes(`${name}: { type: 'string', default: '${value}' }`), name)
})

test('a plan is told what the outcome marks would lack', () => {
  const blocks = [0, 1, 2, 3].map((i) => ({ label: 'h' + i, start: 940001 + 100 * i }))
  const full = plan({ blocks, fps: ['unpaced', 60, 30], courses: COMPARISON_COURSES })
  const ledger = [...spent, entry(940001, 'p1-first', 400)]
  const gaps = (changes, l = ledger) => marksGaps({ ...full, ...changes }, l).join('; ')
  assert.equal(gaps({}), '')
  assert.equal(gaps({ flags: { ...DEFAULTS, learning: 'on' } }), '')
  assert.equal(gaps({ courses: [...COMPARISON_COURSES, 'iceberg-lake'] }), '')
  assert.match(gaps({ seeds: 99 }), /^400 held-out seeds \(this plan has 396\)$/)
  assert.match(gaps({}, [entry(940001, 'p1-first', 200), entry(940201, 'p1-first', 200)]), /^one registered/)
  assert.equal(gaps({ rules: [2], fps: [60] }), 'rules 3; unpaced; 30 fps')
  for (const course of COMPARISON_COURSES)
    assert.equal(gaps({ courses: COMPARISON_COURSES.filter((c) => c !== course) }), course)
  assert.equal(
    gaps({ flags: { riders: 4, map: 'off', senses: 'off', difficulty: 'none' } }).split('; ').length,
    4,
  )
})

test('results are chosen by the exact plan id from one run', () => {
  const list = [
    { name: 'p1-r2-60-1-off', run: 5 },
    { name: 'p1-r3-60-1-off', run: 9 },
    { name: 'p1-b-r2-60-1-off', run: 12 },
    { name: 'r2-60-1-off', run: 3 },
    { name: 'coverage-1', run: 9 },
  ]
  const names = (...args) => selectCells(list, ...args).map((a) => a.name)
  assert.deepEqual(names('p1'), ['p1-r3-60-1-off'])
  assert.deepEqual(names('p1', 5), ['p1-r2-60-1-off'])
  assert.deepEqual(names(undefined, 3), ['r2-60-1-off'])
  assert.deepEqual(names('p'), [])
})

// Events against real commits, read through a full clone as the workflow has.
function history(t) {
  const dir = mkdtempSync(join(tmpdir(), 'measure-plan-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  const origin = join(dir, 'origin')
  mkdirSync(origin)
  git(origin, 'init', '--quiet', '-b', 'main')
  let clones = 0
  const head = () => git(origin, 'rev-parse', 'HEAD')
  return {
    git: (...args) => git(origin, ...args),
    commit(files) {
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(origin, path)), { recursive: true })
        writeFileSync(join(origin, path), typeof content === 'string' ? content : JSON.stringify(content))
      }
      git(origin, 'add', '-A')
      git(origin, 'commit', '--quiet', '--allow-empty', '--no-gpg-sign', '-m', 'c')
      return head()
    },
    // Makes a branch, at a commit or here, or moves an existing one, and checks it out.
    branch(name, at = 'HEAD') {
      git(origin, 'checkout', '--quiet', '-B', name, at)
    },
    checkout(name) {
      git(origin, 'checkout', '--quiet', name)
    },
    merge(...args) {
      git(origin, 'merge', '--quiet', '--no-edit', '--no-gpg-sign', ...args)
      return head()
    },
    clone(...args) {
      const to = join(dir, 'clone' + clones++)
      git(dir, 'clone', '--quiet', ...args, pathToFileURL(origin).href, to)
      return to
    },
  }
}

const event = (changes) => ({
  EVENT: 'pull_request',
  ACTION: 'synchronize',
  REPO: 'a/b',
  HEAD_REPO: 'a/b',
  HEAD_REF: 'pr',
  BASE_REF: 'main',
  RUN_ATTEMPT: '1',
  ...changes,
})
// The decision on a push to branch `pr` of a pull request into `main`.
const push = (repo, before, head, changes) =>
  decide(event({ BEFORE: before, HEAD: head, ...changes }), openRepo(repo.clone()))

test('only a push whose last commit changes the plan starts a comparison', (t) => {
  const repo = history(t)
  const base = repo.commit({ 'a.txt': '0' })
  repo.branch('pr')
  const added = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  const at = (...args) => push(repo, ...args)
  assert.match(at(base, added).why, /added the plan file/)

  const code = repo.commit({ 'a.txt': '1' })
  assert.match(at(added, code).why, /did not change/)

  // Code first, then the plan, in one push.
  repo.commit({ 'a.txt': '2' })
  const head = repo.commit({ [PLAN]: plan({ id: 'two' }) })
  const go = at(code, head)
  assert.equal(go.run, true)
  assert.equal(go.plan.id, 'two')
  for (const ACTION of ['opened', 'reopened', 'edited', ''])
    assert.equal(at(code, head, { ACTION }).run, false)
  for (const HEAD_REPO of ['fork/b', '']) assert.match(at(code, head, { HEAD_REPO }).why, /fork/)
  assert.equal(at(code, head, { EVENT: 'push' }).run, false)
  assert.match(at(code, head, { RUN_ATTEMPT: '2' }).why, /re-run/)
  for (const BEFORE of ['f'.repeat(40), '0'.repeat(40), '', '--upload-pack=id']) {
    const unknown = at(BEFORE, head)
    assert.equal(unknown.run, false)
    assert.equal(unknown.warn, true)
  }
  assert.match(at(code, head, { BASE_REF: 'gone' }).why, /base branch/)
  const shallow = decide(event({ BEFORE: code, HEAD: head }), openRepo(repo.clone('--depth=2', '-b', 'pr')))
  assert.equal(shallow.run, false)

  // The plan changes, but another commit follows it.
  repo.commit({ [PLAN]: plan({ id: 'three' }) })
  const after = repo.commit({ 'a.txt': '3' })
  assert.match(at(head, after).why, /commit the plan last/)
  assert.equal(at(head, after).warn, true)

  const kept = repo.commit({ [PLAN]: plan({ id: 'three', seeds: 5 }) })
  assert.throws(() => at(after, kept), /kept its id/)
  const broken = repo.commit({ [PLAN]: '{' })
  assert.throws(() => at(kept, broken), SyntaxError)
  const mended = repo.commit({ [PLAN]: plan({ id: 'four' }) })
  assert.equal(at(broken, mended).run, true)
  repo.git('rm', '--quiet', PLAN)
  assert.match(at(mended, repo.commit({})).why, /no plan/)
})

test('writing the same plan another way is no change', (t) => {
  const repo = history(t)
  const one = plan({ id: 'one', flags: { map: 'on', senses: 'off' }, ...held(940001) })
  const ledger = [...spent, entry(940001, 'one')]
  let before = repo.commit({ [PLAN]: one, [LEDGER]: ledger })
  repo.branch('pr')
  const turned = (v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v)
            .reverse()
            .map(([k, x]) => [k, turned(x)]),
        )
      : v
  for (const text of [
    JSON.stringify(one, null, 2),
    JSON.stringify(turned(one)),
    JSON.stringify({ ...one, blocks: one.blocks.map(turned) }),
    JSON.stringify({ ...one, rules: [3, 2], fps: [60, 'unpaced'], blocks: one.blocks.toReversed() }),
  ]) {
    const head = repo.commit({ [PLAN]: text })
    assert.match(push(repo, before, head).why, /did not change/)
    before = head
  }
  // The order of the courses decides what a rider has learned before each.
  const courses = repo.commit({ [PLAN]: { ...one, id: 'two', blocks: [tuning], courses: ['rising-wolf'] } })
  assert.equal(push(repo, before, courses).run, true)
})

test('a plan id is used once, for tuning blocks too', (t) => {
  const repo = history(t)
  repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const two = repo.commit({ [PLAN]: plan({ id: 'two' }) })
  const again = repo.commit({ [PLAN]: plan({ id: 'one', seeds: 9 }) })
  assert.throws(() => push(repo, two, again), /one was already used/)
  // Across a version that doesn't parse, which may itself name an id.
  const broken = repo.commit({ [PLAN]: '{ "id": "three",' })
  const mended = repo.commit({ [PLAN]: plan({ id: 'two', seeds: 7 }) })
  assert.throws(() => push(repo, broken, mended), /two was already used/)
  assert.throws(() => push(repo, broken, repo.commit({ [PLAN]: plan({ id: 'three' }) })), /kept its id/)
  // Used on the base branch, since replaced there, and never merged here.
  repo.checkout('main')
  repo.commit({ [PLAN]: plan({ id: 'main-1' }) })
  repo.commit({ [PLAN]: plan({ id: 'main-2' }) })
  repo.checkout('pr')
  const from = repo.git('rev-parse', 'HEAD')
  const taken = repo.commit({ [PLAN]: plan({ id: 'main-1' }) })
  assert.throws(() => push(repo, from, taken), /main-1 was already used/)
  // A copy of the base branch's own plan is no news either.
  const copied = repo.commit({ [PLAN]: plan({ id: 'main-2' }) })
  assert.match(push(repo, from, copied).why, /came from the base/)
  // A slip mended before the push has used nothing.
  repo.commit({ [PLAN]: plan({ id: 'five', seeds: 3 }) })
  assert.equal(push(repo, copied, repo.commit({ [PLAN]: plan({ id: 'five', seeds: 4 }) })).run, true)
})

test('a held-out block runs once, in the push that records it', (t) => {
  const repo = history(t)
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const write = (id, ledger) => repo.commit({ [PLAN]: plan({ id, ...held(940001) }), [LEDGER]: ledger })
  const at = (...args) => push(repo, ...args)
  const used = write('two', [...spent, entry(940001, 'two')])
  assert.equal(at(before, used).run, true)
  const again = write('three', [...spent, entry(940001, 'two')])
  assert.throws(() => at(used, again), /overlap the spent block/)
  // A range is spent whole, so a later block may not start inside it either.
  const wide = repo.commit({ [PLAN]: plan({ id: 'four' }), [LEDGER]: [...spent, entry(950001, 'x', 400)] })
  const inside = repo.commit({
    [PLAN]: plan({ id: 'five', ...held(950301) }),
    [LEDGER]: [...spent, entry(950301, 'five')],
  })
  assert.throws(() => at(wide, inside), /overlap the spent block 950001-950400/)
  // Reassigning or deleting the old entry in the same push does not free the block.
  const renamed = write('six', [...spent, entry(940001, 'six')])
  assert.throws(() => at(used, renamed), /overlap the spent block/)

  // Nor does deleting it in one push and registering the block again in a later one.
  const deleted = repo.commit({ [LEDGER]: spent.filter((b) => b.start !== 931001) })
  assert.match(at(renamed, deleted).why, /did not change/)
  const back = repo.commit({
    [PLAN]: plan({ id: 'seven', ...held(931001) }),
    [LEDGER]: [...spent.filter((b) => b.start !== 931001), entry(931001, 'seven')],
  })
  assert.throws(() => at(deleted, back), /overlap the spent block 931001-931100/)
  assert.throws(() => at(renamed, back), /overlap the spent block 931001-931100/)

  // The block may be recorded in an earlier commit of the push, but only for this plan.
  repo.commit({ [LEDGER]: [...spent, entry(960001, 'eight')] })
  const eight = repo.commit({ [PLAN]: plan({ id: 'eight', ...held(960001) }) })
  assert.equal(at(back, eight).run, true)
  repo.commit({ [LEDGER]: [...spent, entry(970001, 'other')] })
  const nine = repo.commit({
    [PLAN]: plan({ id: 'nine', ...held(970001) }),
    [LEDGER]: [...spent, entry(970001, 'nine')],
  })
  assert.throws(() => at(eight, nine), /overlap the spent block/)
})

test('no merge starts a comparison, wherever its plan ran before', (t) => {
  const repo = history(t)
  const use = (id, start) =>
    repo.commit({ [PLAN]: plan({ id, ...held(start) }), [LEDGER]: [...spent, entry(start, id)] })
  const root = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const before = repo.commit({ 'a.txt': '1' })
  const none = (from, head, why = /a merge never starts a run/) => {
    const result = push(repo, from, head)
    assert.equal(result.run, false)
    assert.match(result.why, why)
  }

  // The base branch ran a plan, and later moves on to another.
  repo.checkout('main')
  use('main-1', 940001)
  repo.checkout('pr')
  const merged = repo.merge('main')
  none(before, merged)
  repo.checkout('main')
  repo.commit({ [PLAN]: plan({ id: 'main-2' }) })
  none(before, merged)

  // A block the base branch's ledger lists for another plan, on a branch that never merged it.
  repo.branch('pr', before)
  const taken = use('mine', 940001)
  assert.throws(() => push(repo, before, taken), /overlap the spent block 940001-940100/)

  // A side branch that ran its plan, merged with and without other changes here.
  repo.branch('side', root)
  const side = use('side-1', 950001)
  repo.branch('pr', before)
  none(before, repo.merge('side'))
  repo.branch('pr', root)
  none(root, repo.merge('--no-ff', 'side'))
  // Fast-forwarded to it, there is no merge commit, but the other branch has the same commit.
  repo.branch('pr', root)
  assert.equal(repo.merge('--ff-only', 'side'), side)
  none(root, side, /another branch already has this commit/)
  // With a new plan on top, its block stays spent.
  assert.throws(() => push(repo, root, use('side-2', 950001)), /overlap the spent block/)

  // The side branch is gone, but the merge brought its history.
  repo.branch('pr', before)
  repo.merge('side')
  repo.git('branch', '--quiet', '-D', 'side')
  assert.throws(() => push(repo, before, use('late', 950001)), /overlap the spent block 950001-950100/)
  const id = repo.commit({ [PLAN]: plan({ id: 'side-1' }), [LEDGER]: spent })
  assert.throws(() => push(repo, before, id), /side-1 was already used/)
  // The same with the side branch as the first parent of the merge.
  repo.branch('pr', side)
  repo.merge(before)
  const late = { [PLAN]: plan({ id: 'side-1', seeds: 50, ...held(950001) }) }
  late[LEDGER] = [...spent, entry(950001, 'side-1', 50)]
  assert.throws(() => push(repo, before, repo.commit(late)), /side-1 was already used/)
  // A fresh block after a merge in the same push starts.
  repo.branch('pr', before)
  repo.merge('main')
  assert.equal(push(repo, before, use('fresh', 980001)).run, true)
})

test('a push that rewrote history starts nothing', (t) => {
  const repo = history(t)
  const root = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const old = repo.commit({ [PLAN]: plan({ id: 'two' }) })
  repo.branch('kept') // so that the old commit can still be read
  repo.branch('pr', root)
  repo.commit({ 'a.txt': '1' })
  const head = repo.commit({ [PLAN]: plan({ id: 'three' }) })
  const result = push(repo, old, head)
  assert.equal(result.run, false)
  assert.match(result.why, /rewrote history/)
  repo.git('branch', '--quiet', '-D', 'kept')
  assert.match(push(repo, old, head).why, /cannot read commit/)
})

test('a manual start reads every ledger too', (t) => {
  const repo = history(t)
  repo.commit({ [LEDGER]: [...spent, entry(960001, 'gone')] })
  const head = repo.commit({ [LEDGER]: spent })
  repo.branch('other')
  repo.commit({ [LEDGER]: [...spent, entry(970001, 'elsewhere')] })
  const start = (HELD_OUT_START, changes) =>
    decide(
      { EVENT: 'workflow_dispatch', HEAD: head, RUN_ID: '51', RUN_ATTEMPT: '1', HELD_OUT_START, ...changes },
      openRepo(repo.clone()),
    )
  assert.equal(start('980001').run, true)
  assert.equal(start('980001', { RUN_ATTEMPT: '2' }).run, false)
  assert.equal(start('').run, false)
  for (const spentStart of ['931001', '960050', '969950']) {
    assert.throws(() => start(spentStart), /overlap the spent block/)
  }
  assert.throws(() => start('20001'), /above 100000/)
})

const workflow = () => parse(readFileSync(new URL('.github/workflows/mind-frames.yml', root), 'utf8'))
const script = fileURLToPath(new URL('scripts/relate/measure-plan.mjs', root))

test('the workflow passes the plan through the environment and reads only', (t) => {
  const { jobs, on, permissions } = workflow()
  assert.deepEqual(permissions, { contents: 'read' })
  assert.ok(!('pull_request_target' in on))
  for (const path of [PLAN, 'scripts/relate/measure-plan.mjs'])
    assert.ok(on.pull_request.paths.includes(path))
  for (const job of Object.values(jobs))
    for (const step of job.steps) {
      assert.ok(!step.run?.includes('${{'), 'expression inside a shell command: ' + step.name)
      if (step.uses) assert.match(step.uses, /@[0-9a-f]{40}$/)
      if (step.uses?.startsWith('actions/checkout')) assert.equal(step.with['persist-credentials'], false)
    }
  assert.equal(jobs.plan.steps[0].with['fetch-depth'], 0)

  // The decision as the workflow makes it, with the outputs it hands to the matrix.
  const repo = history(t)
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const head = repo.commit({ [PLAN]: plan({ id: 'two' }) })
  const cwd = repo.clone()
  const output = join(cwd, 'output')
  const step = jobs.plan.steps.find((s) => s.id === 'decide')
  assert.match(step.run, /measure-plan\.mjs --ci$/)
  const env = { ...event({ BEFORE: before, HEAD: head }), GITHUB_OUTPUT: output }
  for (const key of Object.keys(event({ BEFORE: '', HEAD: '' }))) assert.ok(key in step.env, key)
  execFileSync(process.execPath, [script, '--ci'], { cwd, env: { ...process.env, ...env }, stdio: 'ignore' })
  const outputs = Object.fromEntries(
    readFileSync(output, 'utf8')
      .trim()
      .split('\n')
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
  )
  assert.equal(outputs.run, 'true')
  assert.equal(JSON.parse(outputs.plan).id, 'two')
  assert.deepEqual(
    JSON.parse(outputs.names),
    JSON.parse(outputs.cells).map((cell) => cell.name),
  )
  assert.equal(JSON.parse(outputs.names).length, 4)
  for (const name of Object.keys(outputs))
    assert.equal(jobs.plan.outputs[name], '${{ steps.decide.outputs.' + name + ' }}')

  // A person's own check before pushing agrees.
  const local = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' })
  execFileSync('git', ['checkout', '--quiet', head], { cwd })
  execFileSync('git', ['update-ref', 'refs/remotes/origin/pr', before], { cwd })
  assert.match(local('--before', 'origin/pr').stdout, /^Comparison: the plan changed in the last commit/)
})

test('a refused plan cannot put a workflow command in the log', (t) => {
  for (const text of [
    '{"id":"x","##[add-mask]y":1}',
    '{"id":"x","a\\n::add-mask::y":1}',
    '##[group]x',
    JSON.stringify(plan({ id: 'x', ablate: [], courses: ['##[group]\n::error::y'] })),
    JSON.stringify(plan({ id: 'x', purpose: '##[group]y' })),
  ]) {
    const repo = history(t)
    const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
    repo.branch('pr')
    const head = repo.commit({ [PLAN]: text })
    const cwd = repo.clone()
    const env = {
      ...process.env,
      ...event({ BEFORE: before, HEAD: head }),
      GITHUB_OUTPUT: join(cwd, 'output'),
    }
    const { status, stdout, stderr } = spawnSync(process.execPath, [script, '--ci'], {
      cwd,
      env,
      encoding: 'utf8',
    })
    assert.equal(status, 1, stdout)
    assert.match(stderr, /^Refused: /)
    assert.doesNotMatch(stdout + stderr, /##\[|::/)
  }
})
