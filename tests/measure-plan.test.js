// The plan behind the paired comparison on CI, and the decision to run it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import { selectCells } from '../scripts/relate/fetch-measure.mjs'
import {
  LEDGER,
  PLAN,
  checkLedger,
  checkPlan,
  decide,
  dispatchPlan,
  gitReader,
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
  for (const bad of [null, {}, [{ ...entry(940001), date: 'today' }], [{ ...entry(940001), seeds: 0 }]])
    assert.throws(() => checkLedger(bad))
})

test('a dispatched run keeps its twelve cells and refuses spent seeds', () => {
  const cells = planCells(dispatchPlan('940001', '51', spent))
  assert.equal(cells.length, 12)
  assert.equal(cells[0].name, 'dispatch-51-r2-unpaced-1-off')
  assert.ok(cells[0].args.includes('map,knowledge,payoffs,what-if'))
  assert.ok(cells[2].args.includes('map,knowledge,payoffs,what-if,repeat'))
  for (const start of ['', '1', '100', '0940001', '94e4', '1; id', '4294967197', '931001'])
    assert.throws(() => dispatchPlan(start, '51', spent), Error, start)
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

// Events against real commits, read through a shallow clone as the workflow has.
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
  git(origin, 'init', '--quiet')
  git(origin, 'config', 'uploadpack.allowAnySHA1InWant', 'true') // as GitHub allows
  let clones = 0
  return {
    commit(files) {
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(origin, path)), { recursive: true })
        writeFileSync(join(origin, path), typeof content === 'string' ? content : JSON.stringify(content))
      }
      git(origin, 'add', '-A')
      git(origin, 'commit', '--quiet', '--allow-empty', '--no-gpg-sign', '-m', 'c')
      return git(origin, 'rev-parse', 'HEAD')
    },
    clone() {
      const to = join(dir, 'clone' + clones++)
      git(dir, 'clone', '--quiet', '--depth=1', pathToFileURL(origin).href, to)
      return to
    },
  }
}

const event = (changes) => ({
  EVENT: 'pull_request',
  ACTION: 'synchronize',
  REPO: 'a/b',
  HEAD_REPO: 'a/b',
  ...changes,
})

test('only a push that changes the plan starts a comparison', (t) => {
  const repo = history(t)
  const base = repo.commit({ 'a.txt': '0' })
  const added = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  const at = (before, head, changes = {}) =>
    decide(
      event({ BEFORE: before, HEAD: head, BASE: base, ...changes }),
      gitReader(repo.clone(), { fetch: true }),
    )
  assert.match(at(base, added).why, /added the plan file/)

  const code = repo.commit({ 'a.txt': '1' })
  assert.match(at(added, code).why, /did not change/)
  const spaced = repo.commit({ [PLAN]: JSON.stringify(plan({ id: 'one' }), null, 2) })
  assert.match(at(code, spaced).why, /did not change/)

  // The plan changes in the first of two commits in one push.
  repo.commit({ [PLAN]: plan({ id: 'two' }) })
  const head = repo.commit({ 'a.txt': '2' })
  const go = at(spaced, head)
  assert.equal(go.run, true)
  assert.equal(go.plan.id, 'two')
  assert.match(at(spaced, head, { BASE: head }).why, /came from the base/)
  for (const ACTION of ['opened', 'reopened']) assert.equal(at(spaced, head, { ACTION }).run, false)
  for (const HEAD_REPO of ['fork/b', '']) assert.match(at(spaced, head, { HEAD_REPO }).why, /fork/)
  assert.equal(at(spaced, head, { EVENT: 'push' }).run, false)
  for (const BEFORE of ['f'.repeat(40), '', '--upload-pack=id']) {
    const unknown = at(BEFORE, head)
    assert.equal(unknown.run, false)
    assert.equal(unknown.warn, true)
  }

  const kept = repo.commit({ [PLAN]: plan({ id: 'two', seeds: 5 }) })
  assert.throws(() => at(head, kept), /kept its id/)
  const broken = repo.commit({ [PLAN]: '{' })
  assert.throws(() => at(kept, broken), SyntaxError)
  const mended = repo.commit({ [PLAN]: plan({ id: 'three' }) })
  assert.equal(at(broken, mended).run, true)
})

test('a held-out block runs once, in the push that records it', (t) => {
  const repo = history(t)
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  const push = (id, ledger) => repo.commit({ [PLAN]: plan({ id, ...held(940001) }), [LEDGER]: ledger })
  const at = (from, head) =>
    decide(event({ BEFORE: from, HEAD: head, BASE: before }), gitReader(repo.clone(), { fetch: true }))
  const used = push('two', [...spent, entry(940001, 'two')])
  assert.equal(at(before, used).run, true)
  const again = push('three', [...spent, entry(940001, 'two')])
  assert.throws(() => at(used, again), /overlap the spent block/)
  // A range is spent whole, so a later block may not start inside it either.
  const wide = repo.commit({ [PLAN]: plan({ id: 'four' }), [LEDGER]: [...spent, entry(950001, 'x', 400)] })
  const inside = repo.commit({
    [PLAN]: plan({ id: 'five', ...held(950301) }),
    [LEDGER]: [...spent, entry(950301, 'five')],
  })
  assert.throws(() => at(wide, inside), /overlap the spent block 950001-950400/)
  // Reassigning or deleting the old entry in the same push does not free the block.
  const renamed = push('three', [...spent, entry(940001, 'three')])
  assert.throws(() => at(used, renamed), /overlap the spent block/)
})

test('the workflow passes the plan through the environment and reads only', (t) => {
  const { jobs, on, permissions } = parse(
    readFileSync(new URL('.github/workflows/mind-frames.yml', root), 'utf8'),
  )
  assert.deepEqual(permissions, { contents: 'read' })
  for (const path of [PLAN, 'scripts/relate/measure-plan.mjs'])
    assert.ok(on.pull_request.paths.includes(path))
  for (const job of Object.values(jobs))
    for (const step of job.steps) {
      assert.ok(!step.run?.includes('${{'), 'expression inside a shell command: ' + step.name)
      if (step.uses) assert.match(step.uses, /@[0-9a-f]{40}$/)
      if (step.uses?.startsWith('actions/checkout')) assert.equal(step.with['persist-credentials'], false)
    }

  // The decision as the workflow makes it, with the outputs it hands to the matrix.
  const repo = history(t)
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  const head = repo.commit({ [PLAN]: plan({ id: 'two' }) })
  const cwd = repo.clone()
  const output = join(cwd, 'output')
  const script = fileURLToPath(new URL('scripts/relate/measure-plan.mjs', root))
  const step = jobs.plan.steps.find((s) => s.id === 'decide')
  assert.match(step.run, /measure-plan\.mjs --ci$/)
  const env = { ...event({ BEFORE: before, HEAD: head, BASE: before }), GITHUB_OUTPUT: output }
  for (const key of Object.keys(event({ BEFORE: '', HEAD: '', BASE: '' }))) assert.ok(key in step.env, key)
  execFileSync(process.execPath, [script, '--ci'], { cwd, env: { ...process.env, ...env }, stdio: 'ignore' })
  const outputs = Object.fromEntries(
    readFileSync(output, 'utf8')
      .trim()
      .split('\n')
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
  )
  assert.equal(outputs.run, 'true')
  assert.equal(JSON.parse(outputs.plan).id, 'two')
  assert.equal(JSON.parse(outputs.matrix).include.length, 4)
})
