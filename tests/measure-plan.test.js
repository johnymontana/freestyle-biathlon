// The plan behind the paired comparison on CI, and the decision to run it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import { lines } from '../src/geo.js'
import { codeKeys } from '../scripts/relate/code-key.mjs'
import { selectCells } from '../scripts/relate/fetch-measure.mjs'
import { fillPlan } from '../scripts/relate/fill-plan.mjs'
import {
  COMPARISON_COURSES,
  DEFAULTS,
  LEDGER,
  PLAN,
  checkLedger,
  checkPlan,
  decide,
  decideRun,
  ledgerHistory,
  dispatchPlan,
  github,
  marksGaps,
  openRepo,
  otherFirsts,
  planBlocks,
  planCells,
  tellFirsts,
} from '../scripts/relate/measure-plan.mjs'

const root = new URL('../', import.meta.url)
const load = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
// A ledger of its own. The live one grows with every block that is registered, and no test may fail for
// that: mending it would change the code key, and bar the second block of the plan that was registered.
const spent = [
  [500001, 10],
  [700001, 100],
  [910001, 100],
  [931001, 100],
].map(([start, seeds]) => ({ start, seeds, date: '2026-12-22', plan: null, measured: 'An earlier block' }))
const tuning = { label: 'tuning', start: 1 }
const plan = (changes) => ({
  id: 'p1-first',
  blocks: [tuning],
  seeds: 100,
  rules: [2, 3],
  fps: ['unpaced', 60],
  courses: ['logan-pass', 'rising-wolf'],
  ablate: ['trunks', 'repeat'],
  ...changes,
})
const KEYS = { code: 'c'.repeat(64), race: 'e'.repeat(64) }
// A range that can carry a verdict names the keys of the code it is for.
const entry = (start, id = 'p1-first', seeds = 100, keys = KEYS) => ({
  start,
  seeds,
  date: '2026-12-22',
  plan: id,
  measured: 'A test',
  ...(seeds >= 400 && keys),
})
// A plan's cells on one course, whose names leave the course out.
const single = (changes) => plan({ courses: ['logan-pass'], ...changes })
const held = (start) => ({ blocks: [tuning, { label: 'held-out', start }] })

test('the committed plan and list of spent blocks are valid', () => {
  checkPlan(load(PLAN), load(LEDGER))
  // Blocks that were raced before plans had ids stay listed.
  for (const { start, seeds } of spent)
    assert.ok(load(LEDGER).some((b) => b.start === start && b.seeds === seeds))
})

test('a plan expands to one cell for each ruleset, block, frame rate and course', () => {
  const cells = planCells(checkPlan(plan({ flags: { senses: 'off', riders: 4 } }), spent))
  assert.deepEqual(
    cells.map((c) => c.name),
    [2, 3].flatMap((rules) =>
      ['unpaced', 60].flatMap((fps) =>
        ['logan-pass', 'rising-wolf'].map((course) => `p1-first-r${rules}-${fps}-${course}-1-off`),
      ),
    ),
  )
  const flags = ['--senses', 'off', '--riders', '4']
  const first = ['--seeds', '100', '--seed-start', '1', '--rules', '2', '--fps']
  // A repeat of a deterministic unpaced heat would only cost time.
  assert.deepEqual(cells[1].args, [
    ...[...first, 'unpaced', '--courses', 'rising-wolf', '--ablate', 'trunks'],
    ...flags,
  ])
  assert.deepEqual(cells[2].args, [
    ...[...first, '60', '--courses', 'logan-pass', '--ablate', 'trunks,repeat'],
    ...flags,
  ])
  assert.ok(!planCells(plan({ ablate: ['repeat'] }))[0].args.includes('--ablate'))
})

const ALL = lines.map((line) => line.id)
// The final measurement: all courses and pacings on the first block, the judged cells on the others.
const final = (changes) =>
  plan({
    blocks: [1, 2, 3, 4].map((i) => ({
      label: 'held-out-' + i,
      start: 939901 + 100 * i,
      ...(i === 1 && { fps: ['unpaced', 60, 30], courses: ALL, ablate: ['trunks'] }),
    })),
    fps: ['unpaced', 30],
    courses: COMPARISON_COURSES,
    ablate: [],
    ...changes,
  })
const wide = (keys) => [...spent, entry(940001, 'p1-first', 400, keys)]

test('a block can race pacings and courses of its own', () => {
  const cells = planCells(checkPlan(final(), wide()))
  assert.equal(cells.length, 2 * (3 * 14 + 3 * 2 * 5))
  assert.equal(new Set(cells.map((c) => c.name)).size, cells.length)
  const on = (label) => cells.filter((c) => c.label === label)
  const values = (list, key) => [...new Set(list.map(({ args }) => args[args.indexOf('--' + key) + 1]))]
  assert.deepEqual(values(on('held-out-1'), 'courses'), ALL)
  assert.deepEqual(values(on('held-out-1'), 'fps'), ['unpaced', '60', '30'])
  assert.deepEqual(values(on('held-out-2'), 'courses'), COMPARISON_COURSES)
  assert.deepEqual(values(on('held-out-2'), 'fps'), ['unpaced', '30'])
  assert.equal(marksGaps(final(), wide()).join(), '')

  const block = (changes) => () => checkPlan(plan({ blocks: [{ ...tuning, ...changes }] }), spent)
  assert.throws(block({ fps: [45] }), /block tuning: fps has an unknown entry/)
  assert.throws(block({ fps: [] }), /block tuning: fps must be a list/)
  assert.throws(block({ fps: 30 }), /block tuning: fps must be a list/)
  assert.throws(block({ fps: [30, 30] }), /block tuning: fps repeats an entry/)
  assert.throws(block({ courses: ['nowhere'] }), /block tuning: courses has an unknown entry/)
  assert.throws(block({ courses: 'logan-pass' }), /block tuning: courses must be a list/)
  assert.throws(block({ courses: ['logan-pass', 'logan-pass'] }), /block tuning: courses repeats/)
})

test('a plan has no more cells than one matrix can start', () => {
  const many = (blocks, changes) => {
    const list = Array.from({ length: blocks }, (_, i) => ({ label: 'b' + i, start: 940001 + 100 * i }))
    const ledger = list.map((b) => entry(b.start))
    return checkPlan(final({ blocks: list, fps: ['unpaced', 60, 30], ...changes }), ledger)
  }
  // 2 rulesets, 2 pacings and 4 courses on 16 blocks.
  const most = { fps: ['unpaced', 30], courses: ALL.slice(0, 4) }
  assert.equal(planCells(many(16, most)).length, 256)
  assert.throws(() => many(17, most), /272 cells, and GitHub starts at most 256 jobs from one matrix/)
  // The runner gets all cells in one variable, which Linux holds to 128 KiB, and GitHub cuts the name of
  // a job at 100 characters.
  const longest = [...ALL].sort((a, b) => b.length - a.length)[0]
  const id = 'x'.repeat(40)
  const wordy = final({
    id,
    rules: [2],
    courses: ALL.toSorted((a, b) => b.length - a.length).slice(0, 8),
    // The longest list there can be: trunks is refused beside knows-own, as the same heats.
    ablate: ['knows-own', 'knows-down', 'knows-marks', 'teach-falls', 'present', 'placebo', 'repeat'],
    flags: DEFAULTS,
    blocks: Array.from({ length: 16 }, (_, i) => ({
      label: 'b'.repeat(38) + i,
      start: 4294960001 + 100 * i,
    })),
  })
  const cells = planCells(
    checkPlan(
      wordy,
      wordy.blocks.map((b) => entry(b.start, id)),
    ),
  )
  assert.equal(cells.length, 256)
  assert.ok(Buffer.byteLength('CELLS=' + JSON.stringify(cells)) < 128 * 1024)
  const name = cells.find((c) => c.name.includes('unpaced-' + longest)).name
  assert.ok(`compare (${name})`.length <= 100, name)
})

test('split arms run on the first block only, and a plan without them is as before', () => {
  const blocks = [tuning, { label: 'b', start: 940001 }]
  const ledger = [...spent, entry(940001)]
  const cells = (changes) => planCells(checkPlan(single({ blocks, ...changes }), ledger))
  const before = cells({})
  assert.deepEqual(cells({ split: [] }), before)
  const split = cells({ split: ['trunks', 'repeat'] })
  assert.deepEqual(
    split.map((c) => c.name),
    before.map((c) => c.name),
  )
  for (const [i, { args }] of split.entries()) {
    const at = args.indexOf('--split')
    if (i % 4 > 1) assert.deepEqual(args, before[i].args)
    else {
      // The repeat of an unpaced heat is left out, as in the feature arms.
      assert.equal(args[at + 1], i % 2 ? 'trunks,repeat' : 'trunks')
      assert.deepEqual(args.toSpliced(at, 2), before[i].args)
    }
  }
  assert.ok(!cells({ split: ['repeat'] })[0].args.includes('--split'))
})

test('seeds outside the tuning range must be a fresh block that names the plan', () => {
  assert.ok(checkPlan(plan(held(940001)), [...spent, entry(940001)]))
  const refused = (blocks, ledger, message) =>
    assert.throws(() => checkPlan(plan(blocks), ledger), message, JSON.stringify(blocks))
  refused(held(940001), spent, /record block 940001-940100/)
  refused(held(940001), [...spent, entry(940001, 'another')], /overlap the spent block/)
  refused(held(940001), [...spent, entry(940001, 'p1-first', 10)], /record block/)
  for (const start of [500001, 699902, 500010, 700001, 700100, 931001, 931050])
    refused(held(start), [...spent, entry(start)], /overlap the spent block/)
  for (const start of [101, 20001, 100000, 100001, 500000])
    refused(held(start), [...spent, entry(start)], /must start above 500000/)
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
    block('held-out-1', 940001, { ablate: ['trunks', 'repeat'] }),
    block('held-out-2', 940101),
    block('held-out-3', 940201),
    block('held-out-4', 940301),
  ]
  const range = [...spent, entry(940001, 'p1-first', 400)]
  const wide = (blocks, ledger = range) => checkPlan(single({ blocks, ablate: [] }), ledger)
  const cells = planCells(wide([tuning, ...four]))
  assert.equal(cells.length, 20)
  const ablate = ({ args }) => args[args.indexOf('--ablate') + 1]
  assert.equal(ablate(cells.find((c) => c.name === 'p1-first-r2-60-logan-pass-940001-off')), 'trunks,repeat')
  assert.equal(ablate(cells.find((c) => c.name === 'p1-first-r2-unpaced-logan-pass-940001-off')), 'trunks')
  // No arms means no option: compare.mjs refuses an empty list.
  assert.equal(cells.filter((c) => c.args.includes('--ablate')).length, 4)

  // Blocks of other lengths, in any order, and two ranges of one plan.
  const uneven = [block('b', 940051, { seeds: 50 }), block('a', 940001, { seeds: 50 })]
  assert.deepEqual(
    planCells(wide([...uneven, ...four.slice(1)]))
      .slice(0, 6)
      .filter((_, i) => i % 2)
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
    { ablate: 'trunks' },
    { ablate: ['trunks,placebo'] },
    { ablate: ['nothing'] },
    { ablate: ['learning'] },
    ...['trunks', null, ['nothing'], ['trunks', 'trunks'], ['learning'], ['trunks,placebo']].map((split) => ({
      split,
    })),
    { ablate: ['present'], flags: { map: 'off' } },
    { split: ['trunks'], flags: { learning: 'on' } },
    { blocks: [{ ...tuning, split: ['trunks'] }] },
    { flags: { split: 'trunks' } },
    { flags: { baseline: '/etc/passwd' } },
    { flags: { workers: '64' } },
    { flags: { learning: 'on; id' } },
    { flags: [] },
    { blocks: [] },
    ...[0, 101, '5', null].map((seeds) => ({ blocks: [{ ...tuning, seeds }] })),
    ...['trunks', null, ['nothing'], ['trunks', 'trunks']].map((ablate) => ({
      blocks: [{ ...tuning, ablate }],
    })),
    { blocks: [{ ...tuning, rules: [2] }] },
    { blocks: [{ label: '`id`', start: 1 }] },
  ]
  for (const changes of wrong)
    assert.throws(() => checkPlan(plan(changes), spent), Error, JSON.stringify(changes))
  for (const bad of [
    null,
    {},
    [{ ...entry(940001), date: 'today' }],
    [{ ...entry(940001), date: ['2026-12-22'] }],
    [{ ...entry(940001), seeds: 0 }],
    [{ ...entry(940001), measured: 'a ##[group]b' }],
    [{ ...entry(940001), measured: '::notice::b' }],
    [{ ...entry(940001), secondOf: 'a b' }],
    [{ ...entry(940001), secondOf: null }],
  ])
    assert.throws(() => checkLedger(bad))
})

test('each check of a plan and a ledger refuses by its own words', () => {
  const plans = [
    [{ seeds: 101, blocks: [{ ...tuning, seeds: 5 }] }, /^seeds must be 1 to 100$/],
    [{ blocks: [{ label: '`id`', start: 940001 }] }, /a block needs a label of letters, digits and hyphens/],
  ]
  for (const [changes, message] of plans)
    assert.throws(() => checkPlan(plan(changes), [...spent, entry(940001)]), { message }, String(message))
  const ledgers = [
    [{}, /must be a list/],
    [[{ ...entry(4294967290), seeds: 10 }], /must stay within 32-bit seeds/],
    [[{ ...entry(940001), plan: 'a b' }], /needs a plan id or null/],
    [[{ ...entry(940001), plan: undefined }], /needs a plan id or null/],
  ]
  for (const [ledger, message] of ledgers)
    assert.throws(() => checkLedger(ledger), { message }, String(message))
  assert.throws(() => dispatchPlan('940001', '5x', spent), /the run id must be a number/)
})

test('no plan sets learning on, whatever its arms', () => {
  const why = /^flags\.learning cannot be on: no mind in this build keeps what it learned from one heat/
  const flags = { learning: 'on' }
  for (const ablate of [[], ['trunks']])
    assert.throws(() => checkPlan(plan({ ablate, flags }), spent), { message: why })
  assert.throws(() => checkPlan(second({ flags }), [...wide(), secondEntry()]), { message: why })
  assert.throws(() => checkPlan(sixtyPlan({ flags }), wide()), { message: why })
  assert.ok(checkPlan(plan({ ablate: [], flags: { learning: 'off' } }), spent))
})

test('a plan may race only the arms that compare.mjs would race for the judged mind', () => {
  // Each switches off what this mind leaves off, or sets what it has: the runner would refuse it after the
  // block was registered.
  for (const arm of ['map', 'knowledge', 'payoffs', 'what-if', 'knows-saw', 'teach-strikes']) {
    const twice = new RegExp(arm + ' .* race the same heats twice')
    assert.throws(() => checkPlan(plan({ ablate: [arm] }), spent), twice, arm)
    assert.throws(() => checkPlan(plan({ blocks: [{ ...tuning, ablate: [arm] }] }), spent), twice, arm)
    assert.throws(() => checkPlan(plan({ split: [arm] }), spent), twice, arm)
  }
  assert.throws(() => checkPlan(plan({ ablate: ['entry'] }), spent), /entry requires --candidate on/)
  for (const arm of ['trunks', 'knows-own', 'knows-marks', 'teach-falls', 'present', 'placebo', 'repeat'])
    assert.ok(checkPlan(plan({ ablate: [arm] }), spent), arm)
  assert.ok(checkPlan(plan({ split: ['trunks', 'placebo'] }), spent))
  // A manual start races no arm the plan would be refused.
  const byHand = dispatchPlan('940001', '51', spent)
  assert.ok(checkPlan(byHand, [...spent, entry(940001, byHand.id)]))
})

test('a plan id cannot pass for an experiment', () => {
  for (const id of ['exp-a', 'exp-', 'exp-example'])
    assert.throws(
      () => checkPlan(plan({ id }), spent),
      /cannot start with exp-, which marks an experiment/,
      id,
    )
  for (const id of ['exp', 'expo-1', 'p1-exp-a']) assert.ok(checkPlan(plan({ id }), spent), id)
})

test('a dispatched run races the comparison courses and refuses spent seeds', () => {
  const cells = planCells(dispatchPlan('940001', '51', spent))
  assert.equal(cells.length, 60)
  assert.equal(cells[0].name, 'dispatch-51-r2-unpaced-logan-pass-1-off')
  assert.ok(cells[0].args.includes('trunks'))
  assert.ok(cells[5].args.includes('trunks,repeat'))
  assert.deepEqual(
    cells.slice(0, 5).map(({ args }) => args[args.indexOf('--courses') + 1]),
    COMPARISON_COURSES,
  )
  assert.ok(dispatchPlan('500011', '51', spent))
  for (const start of ['', '1', '100', '0940001', '94e4', '1; id', '4294967197', '931001'])
    assert.throws(() => dispatchPlan(start, '51', spent), Error, start)
  // The plan's own rule: above 500000, so never the verification pool or a seed of the repository's own tests.
  for (const start of ['101', '20001', '20900', '99999', '100000', '100001', '500000'])
    assert.throws(() => dispatchPlan(start, '51', spent), /above 500000/, start)
  assert.throws(() => dispatchPlan('940001', '51', spent, [entry(940100)]), /overlap the spent block/)
})

test('the settings a plan leaves out are the ones compare.mjs races', () => {
  const source = readFileSync(new URL('scripts/relate/compare.mjs', root), 'utf8')
  for (const [name, value] of Object.entries(DEFAULTS))
    assert.ok(source.includes(`${name}: { type: 'string', default: '${value}' }`), name)
})

test('a plan is told what the outcome marks would lack', () => {
  assert.deepEqual(COMPARISON_COURSES, [
    'logan-pass',
    'rising-wolf',
    'lake-mcdonald',
    'garden-wall',
    'numa-woods',
  ])
  const gaps = (changes, l = wide()) => marksGaps(final(changes), l).join('; ')
  // One block with changes of its own.
  const at = (i, changes) => ({
    blocks: final().blocks.map((block, k) => (k === i ? { ...block, ...changes } : block)),
  })
  assert.equal(gaps({}), '')
  assert.equal(gaps({ flags: DEFAULTS }), '')
  assert.equal(gaps({ flags: { ...DEFAULTS, learning: 'on' } }), 'learning off (this plan sets on)')
  assert.match(gaps({ seeds: 99 }), /^400 held-out seeds \(this plan has 396\)/)
  const five = { blocks: [...final().blocks, { label: 'held-out-5', start: 940401 }] }
  assert.equal(gaps(five), '400 held-out seeds (this plan has 500)')
  assert.match(gaps({}, [entry(940001, 'p1-first', 200), entry(940201, 'p1-first', 200)]), /^one registered/)
  assert.equal(gaps({ rules: [2] }), 'rules 3')
  assert.equal(gaps(at(2, { fps: [30] })), 'unpaced in held-out-3')
  assert.equal(gaps(at(3, { fps: ['unpaced', 60] })), '30 fps in held-out-4')
  assert.equal(gaps({ fps: ['unpaced'] }), '30 fps in held-out-2 and held-out-3 and held-out-4')
  for (const course of COMPARISON_COURSES) {
    const courses = COMPARISON_COURSES.filter((c) => c !== course)
    assert.equal(gaps(at(1, { courses })), course + ' in held-out-2')
    const all = planBlocks(final()).map((b) => ({ ...b, courses: b.courses.filter((c) => c !== course) }))
    assert.equal(gaps({ courses, blocks: all }), course)
    // The 60 fps check covers every comparison course.
    const [one, ...rest] = planBlocks(final())
    const half = { ...one, label: 'x', courses: one.courses.filter((c) => c !== course) }
    assert.equal(
      gaps({ blocks: [half, ...rest] }),
      `${course} in x; 60 fps on the first 100 held-out seeds of ${course} (this plan has 0 of them)`,
    )
  }
  // It is on the first 100 seeds of the range, however many others race at 60 fps.
  const sixty = ['unpaced', 60, 30]
  const plain = planBlocks(final()).map((b) => ({ ...b, fps: ['unpaced', 30] }))
  const on = (...list) => gaps({ blocks: plain.map((b, i) => (list.includes(i) ? { ...b, fps: sixty } : b)) })
  assert.equal(on(0), '')
  assert.equal(on(0, 1, 2, 3), '')
  for (const list of [[], [1], [2], [3], [1, 2, 3]]) {
    // The first block races the reported courses too, so they lack a pacing as well.
    const lacks = on(...list).split('; ')
    assert.match(lacks.pop(), /^the reported courses at all three pacings/)
    assert.deepEqual(
      lacks,
      COMPARISON_COURSES.map(
        (c) => `60 fps on the first 100 held-out seeds of ${c} (this plan has 0 of them)`,
      ),
    )
  }
  const halves = (...paced) =>
    final().blocks.toSpliced(
      0,
      1,
      { ...final().blocks[0], label: 'a', seeds: 50, fps: sixty },
      { ...final().blocks[0], label: 'b', start: 940051, seeds: 50, fps: paced },
    )
  assert.equal(gaps({ blocks: halves(...sixty) }), '')
  // The hundred ends at the hundredth seed: seeds 2 to 101 are 99 of them.
  const [one, two, ...others] = final().blocks
  const shifted = [
    { ...one, label: 'a', seeds: 1, fps: ['unpaced', 30] },
    { ...one, label: 'b', start: 940002 },
    { ...two, start: 940102, seeds: 99 },
    ...others,
  ]
  assert.match(
    gaps({ blocks: shifted }),
    /^60 fps on the first 100 held-out seeds of logan-pass \(this plan has 99 of them\)/,
  )
  // The arm without tree learning is asked for on every one of them.
  const partly = final().blocks.toSpliced(
    0,
    1,
    { ...one, label: 'a', seeds: 99 },
    { ...one, label: 'b', start: 940100, seeds: 1, ablate: [] },
  )
  assert.equal(gaps({ blocks: partly }), 'the arm trunks on the first 100 held-out seeds')
  // So are the courses that are only reported, at every pacing, and the arm without tree learning.
  const reported = /^the reported courses at all three pacings on the first 100 held-out seeds: iceberg-lake$/
  const most = ALL.filter((c) => c !== 'iceberg-lake')
  assert.match(gaps(at(0, { courses: most })), reported)
  // Racing it on the next hundred does not make up for that.
  assert.match(
    gaps({
      blocks: at(0, { courses: most }).blocks.with(1, {
        ...plain[1],
        ...final().blocks[0],
        label: 'x',
        start: 940101,
      }),
    }),
    reported,
  )
  assert.equal(gaps(at(0, { ablate: ['placebo'] })), 'the arm trunks on the first 100 held-out seeds')
  assert.equal(
    gaps({ ...at(0, { ablate: [] }), ablate: ['trunks'] }),
    'the arm trunks on the first 100 held-out seeds',
  )
  // Half of the first seeds and all of the next hundred are not the first hundred.
  const late = halves('unpaced', 30).map((b) => (b.start === 940101 ? { ...b, fps: sixty } : b))
  for (const blocks of [halves('unpaced', 30), late]) {
    assert.equal(gaps({ blocks }).split('; ').length, 6)
    assert.match(gaps({ blocks }), /^60 fps on the first 100 .* of logan-pass \(this plan has 50 of them\)/)
  }
  assert.equal(
    gaps({ flags: { riders: 4, map: 'off', senses: 'off', difficulty: 'none' } }).split('; ').length,
    4,
  )
})

const cellA = { course: 'garden-wall', rules: 2, fps: 'unpaced' }
const cellB = { course: 'numa-woods', rules: 3, fps: 30 }
const second = (changes, cells = [cellA, cellB]) => ({
  id: 'p1-second',
  blocks: [0, 1, 2, 3].map((i) => ({ label: 'second-' + i, start: 950001 + 100 * i })),
  seeds: 100,
  second: { of: 'p1-first', cells },
  ...changes,
})
const secondEntry = (changes) => ({
  ...entry(950001, 'p1-second', 400),
  secondOf: 'p1-first',
  ...changes,
})

test('a second plan races the listed cells and nothing else', () => {
  const ledger = [...wide(), secondEntry()]
  const cells = planCells(checkPlan(second({ flags: { learning: 'off' } }), ledger))
  assert.deepEqual(
    cells.map((c) => c.name),
    [950001, 950101, 950201, 950301].flatMap((start) => [
      `p1-second-r2-unpaced-garden-wall-${start}-off`,
      `p1-second-r3-30-numa-woods-${start}-off`,
    ]),
  )
  assert.deepEqual(cells[1].args, [
    ...['--seeds', '100', '--seed-start', '950001', '--rules', '3', '--fps', '30'],
    ...['--courses', 'numa-woods', '--learning', 'off'],
  ])
  assert.equal(planCells(checkPlan(second({}, [cellB]), ledger)).length, 4)
  // The first plan is still valid beside the entry of its second block.
  assert.ok(checkPlan(final(), ledger))
})

test('a second plan is refused unless it is the one decision 14 allows', () => {
  const ledger = [...wide(), secondEntry()]
  const no = (changes, message, l = ledger) =>
    assert.throws(() => checkPlan(second(changes), l), message, JSON.stringify(changes))
  const cells = (list, message) => no({ second: { of: 'p1-first', cells: list } }, message)
  cells([cellA, cellB, { ...cellA, rules: 3 }], /must list 1 to 2 cells/)
  cells([], /must list 1 to 2 cells/)
  cells(cellA, /must list 1 to 2 cells/)
  cells([cellA, { ...cellA }], /lists a cell twice/)
  for (const changes of [
    { course: 'iceberg-lake' },
    { rules: 1 },
    { rules: '2' },
    { fps: 45 },
    { fps: '30' },
  ])
    cells([{ ...cellA, ...changes }], /a cell that is not judged/)
  cells([{ ...cellA, seeds: 5 }], /unknown key: seeds/)
  cells([null], /must be an object/)
  no({ second: { of: 'p1-first', cells: [cellA], more: 1 } }, /second has an unknown key/)
  no({ second: null }, /second must be an object/)
  no({ second: { of: '$(id)', cells: [cellA] } }, /second\.of must be the id/)

  const of = (id) => ({ second: { of: id, cells: [cellA] } })
  no(of('p1-second'), /second block of itself/)
  no(of('nowhere'), /must name a plan with one range of 400 seeds/)
  no({}, /must name a plan with one range of 400 seeds/, [entry(940001, 'p1-first', 100), secondEntry()])
  no({}, /must name a plan with one range/, [...ledger, entry(960001)])
  no({}, /must name a plan with one range of 400/, [entry(940001, 'p1-first', 500), secondEntry()])
  no({}, /p1-first is itself a second block, and there is no third/, [
    { ...entry(940001, 'p1-first', 400), secondOf: 'p1-zero' },
    secondEntry(),
  ])
  const rival = { ...entry(970001, 'p1-rival', 400), secondOf: 'p1-first' }
  no({}, /already has a second block, raced by plan p1-rival/, [...ledger, rival])
  no({}, /record one range of 400 seeds for plan p1-second/, wide())
  no({}, /with "secondOf": "p1-first"/, [...wide(), entry(950001, 'p1-second', 400)])
  no({}, /record one range of 400/, [
    ...wide(),
    secondEntry({ seeds: 200 }),
    secondEntry({ start: 950201, seeds: 200 }),
  ])

  const { blocks } = second()
  const four = /4 held-out blocks of 100 seeds and no other/
  no({ blocks: blocks.slice(1) }, four)
  no({ blocks: [tuning, ...blocks] }, four)
  no({ blocks: [...blocks.slice(1), { ...blocks[0], seeds: 50 }] }, four)
  no({ blocks: [...blocks.slice(1), { label: 'x', start: 960001 }] }, /record block 960001-960100/)
  for (const key of ['rules', 'fps', 'courses', 'ablate', 'split'])
    no({ [key]: final()[key] ?? ['trunks'] }, new RegExp('a second plan has an unknown key: ' + key))
  for (const key of ['fps', 'courses', 'ablate'])
    no({ blocks: [{ ...blocks[0], [key]: [] }, ...blocks.slice(1)] }, /a block has an unknown key/)
  // A plan can't hide that its range is a second block.
  assert.throws(
    () => checkPlan(final({ id: 'p1-second', blocks }), ledger),
    /has plan p1-second as the second block of p1-first, so it needs "second"/,
  )
})

const sixtyPlan = (changes) => ({
  id: 'p1-sixty',
  blocks: [0, 1, 2, 3].map((i) => ({ label: 'sixty-' + i, start: 940001 + 100 * i })),
  seeds: 100,
  sixty: { of: 'p1-first' },
  ...changes,
})

test('a 60 fps follow-up races the judged courses at 60 fps on the block of its first plan', () => {
  const cells = planCells(checkPlan(sixtyPlan({ flags: { learning: 'off' } }), wide()))
  assert.deepEqual(
    cells.map((c) => c.name),
    [940001, 940101, 940201, 940301].flatMap((start) =>
      [2, 3].flatMap((rules) =>
        COMPARISON_COURSES.map((course) => `p1-sixty-r${rules}-60-${course}-${start}-off`),
      ),
    ),
  )
  assert.deepEqual(cells[0].args, [
    ...['--seeds', '100', '--seed-start', '940001', '--rules', '2', '--fps', '60'],
    ...['--courses', 'logan-pass', '--learning', 'off'],
  ])

  const no = (changes, message, l = wide()) =>
    assert.throws(() => checkPlan(sixtyPlan(changes), l), message, JSON.stringify(changes))
  for (const key of ['rules', 'fps', 'courses', 'ablate', 'split'])
    no({ [key]: final()[key] ?? ['trunks'] }, new RegExp('a 60 fps follow-up has an unknown key: ' + key))
  no({ second: { of: 'p1-first', cells: [cellA] } }, /a second plan has an unknown key: sixty/)
  no({ sixty: { of: 'p1-first', cells: [cellA] } }, /sixty has an unknown key: cells/)
  no({ sixty: null }, /sixty must be an object/)
  no({ sixty: { of: '$(id)' } }, /sixty\.of must be the id/)
  no({ sixty: { of: 'p1-sixty' } }, /60 fps follow-up of itself/)
  no({ sixty: { of: 'nowhere' } }, /sixty\.of must name a plan with one range of 400 seeds/)
  no({}, /sixty\.of must name a plan with one range/, [...spent, entry(940001)])
  no({}, /p1-first is a second block/, [{ ...entry(940001, 'p1-first', 400), secondOf: 'p1-zero' }])
  no({}, /may not have an entry for it/, [...wide(), entry(950001, 'p1-sixty', 400)])
  const { blocks } = sixtyPlan()
  const four = /a 60 fps follow-up has 4 held-out blocks of 100 seeds and no other/
  no({ blocks: blocks.slice(1) }, four)
  no({ blocks: [tuning, ...blocks.slice(1)] }, four)
  no({ blocks: blocks.with(0, { ...blocks[0], seeds: 50 }) }, four)
  no(
    { blocks: blocks.with(0, { label: 'x', start: 960001 }) },
    /record block 960001-960100 for plan p1-first/,
  )
  no({ blocks: blocks.with(0, { label: 'x', start: 960001 }) }, /overlap the spent block 960001-960400/, [
    ...wide(),
    entry(960001, 'p1-other', 400),
  ])
  no({ blocks: blocks.with(0, { ...blocks[0], fps: [60] }) }, /a block has an unknown key: fps/)
})

test('results are chosen by the exact plan id from one run', () => {
  const list = [
    { name: 'p1-r2-60-1-off', run: 5 },
    { name: 'p1-r3-60-1-off', run: 9 },
    { name: 'p1-b-r2-60-1-off', run: 12 },
    { name: 'r2-60-1-off', run: 3 },
    { name: 'p1-new-r2-60-lake-mcdonald-940001-off', run: 7 },
    { name: 'p1-new-r3-unpaced-numa-woods-940001-on', run: 7 },
    { name: 'coverage-1', run: 9 },
  ]
  const names = (...args) => selectCells(list, ...args).map((a) => a.name)
  assert.deepEqual(names('p1'), ['p1-r3-60-1-off'])
  assert.deepEqual(names('p1', 5), ['p1-r2-60-1-off'])
  assert.deepEqual(names(undefined, 3), ['r2-60-1-off'])
  assert.deepEqual(names('p'), [])
  assert.equal(names('p1-new').length, 2)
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
    // The keys of the code checked out here, whatever its plan and ledger say.
    keys: () => codeKeys(origin, 'HEAD'),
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
  const turnedCourses = repo.commit({ [PLAN]: { ...one, courses: one.courses.toReversed() } })
  assert.match(push(repo, before, turnedCourses).why, /did not change/)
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

  // Listed for this very plan, but in an earlier push: what became of it since is not known.
  const early = repo.commit({ [LEDGER]: [...spent, entry(980001, 'ten')] })
  const ten = repo.commit({ [PLAN]: plan({ id: 'ten', ...held(980001) }) })
  assert.throws(() => at(early, ten), /overlap the spent block 980001-980100/)

  // The block may be recorded in an earlier commit of the push, but only for this plan.
  repo.commit({ [LEDGER]: [...spent, entry(960001, 'eight')] })
  const eight = repo.commit({ [PLAN]: plan({ id: 'eight', ...held(960001) }) })
  assert.equal(at(ten, eight).run, true)
  repo.commit({ [LEDGER]: [...spent, entry(970001, 'other')] })
  const nine = repo.commit({
    [PLAN]: plan({ id: 'nine', ...held(970001) }),
    [LEDGER]: [...spent, entry(970001, 'nine')],
  })
  assert.throws(() => at(eight, nine), /overlap the spent block/)
})

test('a second block starts once, after a push that registered the first', (t) => {
  const repo = history(t)
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const keys = repo.keys()
  const first = repo.commit({ [PLAN]: final(), [LEDGER]: wide(keys) })
  assert.equal(push(repo, before, first).run, true)
  const both = [...wide(keys), secondEntry(keys)]
  const next = repo.commit({ [PLAN]: second(), [LEDGER]: both })
  assert.equal(push(repo, first, next).run, true)
  // The first plan was never raced: this push registers both.
  assert.throws(() => push(repo, before, next), /p1-first was not registered before this push/)

  const use = (from, files, message) => {
    const head = repo.commit(files)
    assert.throws(() => push(repo, from, head), message)
  }
  const more = [0, 1, 2, 3].map((i) => ({ label: 'more-' + i, start: 960001 + 100 * i }))
  const of = (id) => ({ id: 'p1-more', blocks: more, second: { of: id, cells: [cellA] } })
  const register = (id) => ({ ...entry(960001, 'p1-more', 400, keys), secondOf: id })
  // Another second block, with the entry of the first one taken out of the ledger.
  use(
    next,
    { [PLAN]: second(of('p1-first')), [LEDGER]: [...wide(keys), register('p1-first')] },
    /p1-first already had a second block/,
  )
  // A third block, with the word that its first plan is a second one taken out.
  use(
    next,
    {
      [PLAN]: second(of('p1-second')),
      [LEDGER]: [...wide(keys), entry(950001, 'p1-second', 400, keys), register('p1-second')],
    },
    /p1-second is itself a second block, and there is no third/,
  )
})

// A repository in which the first plan was pushed on branch `pr`, with the plan and ledger of a later push.
function afterFirst(t, changes, starts = true) {
  const repo = history(t)
  repo.commit({ 'src/a.js': '1', 'docs/b.md': 'b' })
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const keys = repo.keys()
  const first = repo.commit({ [PLAN]: final(changes), [LEDGER]: wide(keys) })
  if (starts) assert.equal(push(repo, before, first).run, true)
  return {
    repo,
    keys,
    first,
    // The decision on a push of one plan commit on top of `from`, after a commit of `files`.
    next(files, from = first, code) {
      repo.branch('pr', from)
      if (code) repo.commit(code)
      const head = repo.commit(typeof files === 'function' ? files() : files)
      return push(repo, from, head)
    },
  }
}

test('a 60 fps follow-up spends no seed, and starts once on the code of its first plan', async (t) => {
  const { repo, keys, first, next } = afterFirst(t)
  const started = next({ [PLAN]: sixtyPlan() })
  assert.equal(started.run, true)
  assert.equal(planCells(started.plan).length, 40)
  const sixty = repo.git('rev-parse', 'HEAD')
  // It is raced once, whatever its id and wherever the first one was pushed.
  assert.throws(
    () => next({ [PLAN]: sixtyPlan({ id: 'p1-sixty-2' }) }, sixty),
    /plan p1-first already had its 60 fps follow-up, plan p1-sixty: it is raced once/,
  )
  // Any change of the code, even of a document, and other settings.
  for (const files of [{ 'src/a.js': '2' }, { 'docs/b.md': 'c' }])
    assert.throws(
      () => next({ [PLAN]: sixtyPlan() }, first, files),
      /entry of plan p1-sixty is for other code/,
    )
  assert.throws(
    () => next({ [PLAN]: sixtyPlan({ flags: { senses: 'off' } }) }),
    /plan p1-first set senses on and plan p1-sixty sets off/,
  )
  // No other plan races those seeds again, and the follow-up no others.
  assert.throws(() => next({ [PLAN]: final({ id: 'p1-again' }) }), /overlap the spent block 940001-940400/)
  const elsewhere = { ...entry(950001, 'p1-first', 400, keys) }
  assert.throws(
    () =>
      next({
        [PLAN]: sixtyPlan({ blocks: sixtyPlan().blocks.map((b, i) => ({ ...b, start: 950001 + 100 * i })) }),
        [LEDGER]: [...spent, elsewhere],
      }),
    /record block 940001-940100 for plan p1-first/,
  )

  // An earlier ledger gave the block to another plan, which this one does not say.
  repo.branch('pr', first)
  repo.commit({ [LEDGER]: [...spent, { ...entry(940001, 'p1-other', 400, keys) }] })
  const taken = repo.commit({ [LEDGER]: wide(keys) })
  assert.throws(() => next({ [PLAN]: sixtyPlan() }, taken), /overlap the spent block 940001-940400/)

  // GitHub's list: the first plan's run may have raced these seeds, and no other run.
  repo.branch('pr', sixty)
  const at = (runs) => run(repo, { BEFORE: first, HEAD: sixty }, runs)
  const lost = 'e'.repeat(40)
  assert.equal((await at([{ id: 40, head: lost, jobs: [cell('p1-first', 940101)] }])).run, true)
  await assert.rejects(at([{ id: 40, head: lost, jobs: [cell('p1-x', 940101)] }]), /overlap the spent block/)
  await assert.rejects(at([{ id: 40, head: lost, jobs: [cell('p1-sixty', 940101)] }]), /was already used by/)

  // A plan that raced 60 fps on every seed needs none.
  const all = final().blocks.map((b) => ({ ...b, fps: ['unpaced', 60, 30] }))
  const whole = afterFirst(t, { blocks: all })
  assert.throws(() => whole.next({ [PLAN]: sixtyPlan() }), /raced 60 fps on all 400 seeds already/)
})

test('a commit that changes more than the plan and the ledger starts nothing', (t) => {
  const repo = history(t)
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent, 'src/relate/think.js': '1' })
  repo.branch('pr')
  const no = (files, message) => {
    repo.branch('pr', before)
    const head = repo.commit({ [PLAN]: plan({ id: 'two' }), ...files })
    assert.throws(() => push(repo, before, head), message)
  }
  const alone = /: commit the plan and the ledger alone/
  no({ 'src/relate/think.js': '2' }, /the commit of the plan also changes src\/relate\/think\.js: commit/)
  no({ 'docs/new.md': '' }, alone)
  no({ a: '', b: '', c: '', d: '' }, /also changes a, b, c and 1 more files: commit/)
  // A file moved or taken away counts too.
  repo.branch('pr', before)
  repo.git('rm', '--quiet', 'src/relate/think.js')
  const gone = repo.commit({ [PLAN]: plan({ id: 'two' }) })
  assert.throws(() => push(repo, before, gone), alone)
  // This is said before the keys, which such a commit would have to name wrongly.
  repo.branch('pr', before)
  const keyed = { [PLAN]: final(), [LEDGER]: wide(repo.keys()), 'src/relate/think.js': '2' }
  assert.throws(() => push(repo, before, repo.commit(keyed)), alone)
  // The same code in a commit before it is fine.
  repo.branch('pr', before)
  repo.commit({ 'src/relate/think.js': '2' })
  const both = { [PLAN]: plan({ id: 'two', ...held(940001) }), [LEDGER]: [...spent, entry(940001, 'two')] }
  assert.equal(push(repo, before, repo.commit(both)).run, true)
})

test('more than a hundred held-out seeds are raced in the whole registered shape or not at all', (t) => {
  const repo = history(t)
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const at = (p, ...entries) => {
    repo.branch('pr', before)
    return push(repo, before, repo.commit({ [PLAN]: p, [LEDGER]: [...spent, ...entries] }))
  }
  const range = (start, seeds) => entry(start, 'p1-first', seeds, repo.keys())
  const no = (lacks, p, ...entries) =>
    assert.throws(
      () => at(p, ...entries),
      new RegExp(`must have the whole shape that marks\\.mjs judges, and it lacks ${lacks}`),
    )
  const { blocks } = final()
  const with4 = (changes) => final({ blocks: blocks.with(3, { ...blocks[3], ...changes }) })
  no('one registered range', final(), range(940001, 200), range(940201, 200))
  no('400 held-out seeds \\(this plan has 399\\)', with4({ seeds: 99 }), range(940001, 399))
  no('unpaced in held-out-4', with4({ fps: [30] }), range(940001, 400))
  no('the arm trunks', final({ blocks: blocks.with(0, { ...blocks[0], ablate: [] }) }), range(940001, 400))
  no(
    'the reported courses',
    final({ blocks: blocks.with(0, { ...blocks[0], courses: COMPARISON_COURSES }) }),
    range(940001, 400),
  )
  // One seed more than a hundred, over two blocks.
  const small = (seeds) =>
    plan({ blocks: [tuning, { label: 'a', start: 940001 }, { label: 'b', start: 940101, seeds }] })
  no('400 held-out seeds \\(this plan has 101\\)', small(1), range(940001, 101))
  // A hundred may have any shape, as the arms always had, and the whole shape starts.
  assert.equal(at(plan(held(940001)), range(940001, 100)).run, true)
  assert.equal(at(final(), range(940001, 400)).run, true)
})

test('a rehearsal starts, bars no first block and stands in for none', (t) => {
  const repo = history(t)
  repo.commit({ 'src/a.js': '1' })
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const date = '2026-12-23'
  const fill = (kind, more) => fillPlan(kind, { date, keys: repo.keys(), ...more })
  const rehearse = (more) => fill('rehearsal', { id: 'try', start: 940001, ...more })
  // A push on top of `from`, with the ledger before it.
  const at = (from, { plan: p, entry: e }, ledger = spent, code) => {
    repo.branch('pr', from)
    if (code) repo.commit(code)
    return push(repo, from, repo.commit({ [PLAN]: p, [LEDGER]: [...ledger, e] }))
  }
  const tried = rehearse()
  const started = at(before, tried)
  assert.deepEqual([started.run, started.firsts, started.told], [true, [], []])
  assert.equal(planCells(started.plan).length, 144)
  const after = repo.git('rev-parse', 'HEAD')

  // A first block on the same code, with a line about it, and one on other code without.
  const first = () => fill('first', { id: 'p1-first', start: 950001 })
  const same = at(after, first(), [...spent, tried.entry])
  assert.deepEqual(
    [same.run, same.firsts, same.told],
    [
      true,
      [],
      [`Rehearsal: plan try, seeds 940001 to 940010, on this racing code, code key ${tried.entry.code}`],
    ],
  )
  const block = repo.git('rev-parse', 'HEAD')
  const both = [...spent, tried.entry, first().entry]
  repo.branch('pr', after)
  repo.commit({ 'src/a.js': '2' })
  const onOther = at(after, first(), [...spent, tried.entry], { 'src/a.js': '2' })
  assert.deepEqual(onOther.told, [
    `Rehearsal: plan try, seeds 940001 to 940010, on other racing code, code key ${tried.entry.code}`,
  ])
  // A rehearsal after a first block, on its code too.
  repo.branch('pr', block)
  assert.equal(at(block, rehearse({ id: 'try-2', start: 960001 }), both).run, true)
  // It needs no keys, and then its code is not known. Keys that it names must be right.
  const { code, race, ...bare } = tried.entry
  assert.equal(at(before, { ...tried, entry: bare }).run, true)
  const unkeyed = repo.git('rev-parse', 'HEAD')
  assert.deepEqual(at(unkeyed, first(), [...spent, bare]).told, [
    'Rehearsal: plan try, seeds 940001 to 940010, its code not recorded',
  ])
  const no = (message, ...args) => assert.throws(() => at(...args), message)
  no(/is for other code than this commit/, before, {
    ...tried,
    entry: { ...tried.entry, race: 'd'.repeat(64) },
  })

  // A rehearsal cut down by hand to a hundred seeds, with no word of what it is, shows the learned trees. It
  // starts, and the first block after it is told, on whatever code. So is one that names its code.
  const { rehearsal: _flag, ...whole } = tried.plan
  const hundred = { ...whole, blocks: [{ ...whole.blocks[0], seeds: 100 }] }
  const { rehearsal: _mark, code: _code, race: _race, ...cut } = { ...tried.entry, seeds: 100 }
  assert.equal(at(before, { plan: hundred, entry: cut }).run, true)
  const looked = repo.git('rev-parse', 'HEAD')
  const line = 'Held-out plan: plan try, seeds 940001 to 940100, '
  assert.deepEqual(at(looked, first(), [...spent, cut]).told, [line + 'its code not recorded'])
  // Its entry taken out since.
  assert.deepEqual(at(looked, first()).told, [line + 'its code not recorded'])
  const keyed = { ...cut, ...repo.keys() }
  assert.equal(at(before, { plan: hundred, entry: keyed }).run, true)
  const from = repo.git('rev-parse', 'HEAD')
  assert.deepEqual(at(from, first(), [...spent, keyed]).told, [
    `${line}on this racing code, code key ${keyed.code}`,
  ])
  assert.throws(
    () => at(before, { plan: hundred, entry: { ...keyed, race: 'd'.repeat(64) } }),
    /is for other code than this commit/,
  )
  // The gate prints them, before it says that it starts.
  const twice = at(after, first(), [...spent, tried.entry, { ...cut, start: 960001, plan: 'look' }])
  const lines = [
    `Rehearsal: plan try, seeds 940001 to 940010, on this racing code, code key ${tried.entry.code}`,
    'Held-out plan: plan look, seeds 960001 to 960100, its code not recorded',
  ]
  assert.deepEqual(twice.told, lines)
  const clone = repo.clone()
  execFileSync('git', ['checkout', '--quiet', 'origin/pr'], { cwd: clone })
  execFileSync('git', ['update-ref', 'refs/remotes/origin/pr', after], { cwd: clone })
  const { stdout, stderr } = spawnSync(process.execPath, [script, '--before', 'origin/pr'], {
    cwd: clone,
    encoding: 'utf8',
  })
  assert.deepEqual(
    stdout.split('\n').slice(0, 3),
    [...lines, 'Comparison: the plan changed in the last commit of this push.'],
    stderr,
  )

  // Its seeds are spent, and none of a registered block are free for it.
  no(/overlap the spent block 940001-940010/, after, fill('first', { id: 'p1-x', start: 940010 }), [
    ...spent,
    tried.entry,
  ])
  for (const start of [949992, 950001, 950400])
    no(/overlap the spent block 950001-950400/, block, rehearse({ id: 'try-3', start }), both)
  // Nothing is judged with it.
  const settles = {
    [PLAN]: second({ second: { of: 'try', cells: [cellA] } }),
    [LEDGER]: [...spent, tried.entry, secondEntry({ secondOf: 'try' })],
  }
  repo.branch('pr', after)
  const head = repo.commit(settles)
  assert.throws(() => push(repo, after, head), /second\.of must name a plan with one range of 400 seeds/)
  no(
    /registered after plan try, which has no first block/,
    after,
    fill('first', { id: 'p1-y', start: 950001, after: 'try', reason: 'The rehearsal was no first block.' }),
    [...spent, tried.entry],
  )

  // It has the whole shape, and its plan and entry say what it is.
  const { blocks } = tried.plan
  const changed = (changes) => ({ ...tried, plan: { ...tried.plan, ...changes } })
  no(
    /rehearses another shape .* it lacks the arm trunks on the first 3/,
    before,
    changed({ blocks: blocks.with(0, { ...blocks[0], ablate: [] }) }),
  )
  no(
    /it lacks the reported courses at all three pacings on the first 3/,
    before,
    changed({ blocks: blocks.with(0, { ...blocks[0], courses: ALL.slice(0, -1) }) }),
  )
  no(/must both say "rehearsal": true, or neither/, before, changed({ rehearsal: undefined }))
  no(/rehearsal must be true or left out/, before, changed({ rehearsal: 'yes' }))
  const { rehearsal, ...plainEntry } = bare
  no(/must both say "rehearsal": true, or neither/, before, { ...tried, entry: plainEntry })
  for (const wrong of [{ seeds: 11 }, { rehearsal: false }, { secondOf: 'p1-first' }])
    no(/a rehearsal has "rehearsal": true and 10 seeds, and settles no other plan/, before, {
      ...tried,
      entry: { ...bare, ...wrong },
    })
})

test('a second plan that could never be judged does not start', (t) => {
  const { repo, keys, first, next } = afterFirst(t)
  const files = (changes, cells, k = keys) => ({
    [PLAN]: second(changes, cells),
    [LEDGER]: [...wide(keys), secondEntry(k)],
  })
  assert.equal(next(files()).run, true)
  // Other riders or another setting than the first plan.
  assert.throws(() => next(files({ flags: { riders: 4 } })), /set riders 8 and plan p1-second sets 4/)
  assert.throws(() => next(files({ flags: { senses: 'off' } })), /set senses on and plan p1-second sets off/)
  assert.equal(next(files({ flags: DEFAULTS })).run, true)
  // Other code. Its own entry names that code, so only the first plan's tells.
  for (const code of [{ 'src/a.js': '2' }, { 'docs/b.md': 'c' }])
    assert.throws(
      () => next(() => files({}, undefined, repo.keys()), first, code),
      /this commit holds other code than plan p1-first raced/,
    )
  // The block was registered in a push without its plan, so nothing says what it was to race.
  const bare = history(t)
  bare.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  bare.branch('pr')
  const only = bare.commit({ [LEDGER]: wide(bare.keys()) })
  const head = bare.commit(files({}, undefined, bare.keys()))
  assert.throws(() => push(bare, only, head), /does not hold plan p1-first, so its settings are not known/)
  // A first plan that lacks part of the shape has no verdict to settle.
  // The gate starts no such plan now, but an older history may hold one.
  assert.throws(
    () => afterFirst(t, { rules: [2] }),
    /with more than 100 it must have the whole shape.* lacks rules 3$/i,
  )
  const short = afterFirst(t, { rules: [2] }, false)
  assert.throws(
    () => short.next(files({}, undefined, short.keys)),
    /p1-first gives no verdict, as it lacks rules 3/,
  )

  // A 60 fps cell is judged only once 60 fps was raced on all 400 seeds.
  const paced = [{ course: 'numa-woods', rules: 3, fps: 60 }]
  assert.throws(() => next(files({}, paced)), /plan p1-first has no 60 fps cells that are judged/)
  next({ [PLAN]: sixtyPlan() })
  const sixty = repo.git('rev-parse', 'HEAD')
  const go = next(files({}, paced), sixty)
  assert.equal(go.run, true)
  assert.deepEqual(
    planCells(go.plan).map((c) => c.name.slice(0, 26)),
    Array(4).fill('p1-second-r3-60-numa-woods'),
  )
  const all = final().blocks.map((b) => ({ ...b, fps: ['unpaced', 60, 30] }))
  const whole = afterFirst(t, { blocks: all })
  assert.equal(whole.next(files({}, paced, whole.keys)).run, true)
})

test('the same racing code gets no new first block, unless the ledger says why', (t) => {
  const repo = history(t)
  repo.commit({ 'src/a.js': '1', 'src/a.css': '', 'docs/b.md': 'b' })
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const first = repo.commit({ [PLAN]: final(), [LEDGER]: wide(repo.keys()) })
  const started = push(repo, before, first)
  assert.deepEqual([started.run, started.firsts, started.keys], [true, [], repo.keys()])
  const old = wide(repo.keys())

  const blocks = final().blocks.map((b, i) => ({ ...b, start: 950001 + 100 * i }))
  const retry = (changes, keys = repo.keys()) => ({
    [PLAN]: final({ id: 'p1-retry', blocks }),
    [LEDGER]: [...old, { ...entry(950001, 'p1-retry', 400, keys), ...changes }],
  })
  // Each on top of the first plan, after a commit of its own when `files` are given.
  const at = (files, write) => {
    repo.branch('pr', first)
    if (files) repo.commit(files)
    return push(repo, first, repo.commit(write()))
  }
  const again =
    /plan p1-retry is a new first block for racing code that already had one: plan p1-first on seeds 940001-940400/
  assert.throws(() => at(null, retry), again)
  // The entry of the first block is taken out, or edited, in this push or an earlier one.
  const own = () => retry()[LEDGER].at(-1)
  assert.throws(() => at(null, () => ({ ...retry(), [LEDGER]: [...spent, own()] })), again)
  assert.throws(() => at({ [LEDGER]: spent }, () => ({ ...retry(), [LEDGER]: [...spent, own()] })), again)
  const edited = () => ({ ...retry(), [LEDGER]: [...spent, { ...old.at(-1), race: 'f'.repeat(64) }, own()] })
  assert.throws(() => at(null, edited), again)
  // An edit to a document or a style changes the code key and not the race key.
  const { code, race } = repo.keys()
  for (const files of [{ 'docs/b.md': 'b ' }, { 'src/a.css': ' ' }, { 'scripts/relate/x/README.md': 'x' }]) {
    assert.throws(() => at(files, retry), again, Object.keys(files)[0])
    assert.notEqual(repo.keys().code, code)
    assert.equal(repo.keys().race, race)
  }
  // A race key that differs in one digit is another key.
  const close = race.slice(0, 63) + (race.endsWith('0') ? '1' : '0')
  repo.branch('pr', before)
  const near = repo.commit({ [LEDGER]: [...spent, { ...old.at(-1), race: close }] })
  const beside = repo.commit({ ...retry(), [LEDGER]: [...spent, { ...old.at(-1), race: close }, own()] })
  assert.deepEqual(
    push(repo, near, beside).firsts.map((b) => b.same),
    [false],
  )
  // One that an earlier commit of the push listed and its last one leaves out.
  repo.branch('pr', before)
  repo.commit({ [LEDGER]: old })
  const without = repo.commit({ ...retry(), [LEDGER]: [...spent, own()] })
  assert.throws(() => push(repo, before, without), again)
  // Two first blocks for one racing code, registered in the same push.
  repo.branch('pr', before)
  repo.commit({ [LEDGER]: old })
  assert.throws(() => push(repo, before, repo.commit(retry())), again)

  // A change to what is raced allows one, and the earlier block is named.
  const other = at({ 'src/a.js': '2' }, retry)
  assert.equal(other.run, true)
  assert.deepEqual(
    other.firsts.map((b) => [b.plan, b.seeds, b.race, b.same]),
    [['p1-first', '940001-940400', race, false]],
  )
  // The keys must be those of the code that the push holds.
  assert.throws(() => at({ 'src/a.js': '2' }, () => retry({}, { code, race })), /is for other code than this/)
  // Each key counts. A wrong race key would make this code pass for other racing code.
  for (const key of ['code', 'race'])
    assert.throws(
      () => at(null, () => retry({ [key]: 'd'.repeat(64) })),
      /is for other code than this commit/,
    )
  for (const key of ['code', 'race'])
    assert.throws(() => at(null, () => retry({ [key]: undefined })), /needs the "code" and "race" that/)

  // To the last digit.
  const nearly = (key) => key.slice(0, 63) + (key.endsWith('0') ? '1' : '0')
  for (const [key, value] of Object.entries({ code, race }))
    assert.throws(() => at(null, () => retry({ [key]: nearly(value) })), /is for other code than this commit/)

  const reason = 'Half of the runners were lost, so there was no verdict.'
  const after = 'p1-first'
  assert.throws(() => at(null, () => retry({ after })), /after and reason stand together/)
  assert.throws(() => at(null, () => retry({ reason })), /after and reason stand together/)
  for (const short of ['too short', ' '.repeat(25), 'nineteen characters', 'a [link] to the broken run', 7])
    assert.throws(() => at(null, () => retry({ after, reason: short })), /reason must say in at least 20/)
  assert.throws(
    () => at(null, () => retry({ after: 'p1-none', reason })),
    /p1-none, which has no first block/,
  )
  assert.throws(() => at(null, () => retry({ after: 'a b', reason })), /after must be the id/)
  const told = at(null, () => retry({ after, reason }))
  assert.equal(told.run, true)
  assert.equal(told.firsts[0].same, true)
  // Naming the new plan in the old entry is no way round it.
  const turned = () => ({
    ...retry(),
    [LEDGER]: [...spent, { ...old.at(-1), after: 'p1-retry', reason }, own()],
  })
  assert.throws(() => at(null, turned), again)

  // The gate prints it before anything else.
  at(null, () => retry({ after, reason }))
  const cwd = repo.clone()
  execFileSync('git', ['checkout', '--quiet', 'origin/pr'], { cwd })
  execFileSync('git', ['update-ref', 'refs/remotes/origin/pr', first], { cwd })
  const { stdout, stderr } = spawnSync(process.execPath, [script, '--before', 'origin/pr'], {
    cwd,
    encoding: 'utf8',
  })
  assert.equal(
    stdout.split('\n')[0],
    `SECOND FIRST BLOCK: plan p1-first, seeds 940001-940400, was registered before plan p1-retry for the same racing code. Its code key is ${code} and its race key ${race}. The ledger's reason for plan p1-retry: "${reason}"`,
    stderr,
  )
  assert.match(stdout, new RegExp(`^code ${code}\nrace ${race}$`, 'm'))
  assert.match(stdout, /^144 cells$/m)
})

test('marks.mjs finds the blocks that a ledger no longer lists', (t) => {
  const repo = history(t)
  repo.commit({ [LEDGER]: wide() })
  repo.commit({ [LEDGER]: spent })
  repo.branch('side')
  repo.commit({ [LEDGER]: [...spent, entry(950001, 'p1-side', 400)] })
  repo.checkout('main')
  const plans = ledgerHistory(openRepo(repo.clone())).entries.map((e) => e.plan)
  assert.ok(plans.includes('p1-first') && plans.includes('p1-side'))
  assert.throws(() => ledgerHistory(openRepo(repo.clone('--depth=1'))), /lacks earlier history/)
})

test('of two first blocks the one that history listed first keeps its verdict', (t) => {
  const repo = history(t)
  const [own, late] = [entry(940001, 'p1-first', 400), entry(950001, 'p1-late', 400)]
  const root = repo.commit({ [LEDGER]: spent })
  const listing = (...entries) => repo.commit({ [LEDGER]: [...spent, ...entries] })
  // What each block hears of the other, or why it has no verdict.
  const judged = () => {
    const { entries, precedes } = ledgerHistory(openRepo(repo.clone()))
    return [own, late].map((one) => {
      try {
        return tellFirsts(one, otherFirsts(one, entries, { precedes })).join()
      } catch (error) {
        return error.message
      }
    })
  }
  const barred = /is a new first block for racing code that already had one/
  const kept =
    /^Registered later: plan p1-late, seeds 950001-950400, for the same racing code and without a reason\. History lists plan p1-first first\. Check on GitHub that plan p1-late never raced\. /

  // The gate refused p1-late, whose entry stays or is taken out again.
  const first = listing(own)
  listing(own, late)
  for (const more of [null, [own], [late]]) {
    if (more) listing(...more)
    const [a, b] = judged()
    assert.match(a, kept)
    assert.match(b, barred)
  }
  // The order says nothing of a block for other racing code.
  repo.branch('main', first)
  listing(own, { ...late, race: 'f'.repeat(64) })
  assert.match(judged()[0], /^Earlier first block: plan p1-late, .* for other racing code/)
  // Its seeds listed first, but for another plan, do not make a plan the first.
  repo.branch('main', root)
  listing({ ...own, plan: 'p1-x', race: 'f'.repeat(64) })
  listing(late)
  listing(own, late)
  assert.match(judged()[0], barred)
  // Listed in one commit, neither came first.
  repo.branch('main', root)
  listing(own, late)
  for (const text of judged()) assert.match(text, barred)
  // Nor on two branches that know nothing of each other.
  repo.branch('main', root)
  listing(own)
  repo.branch('side', root)
  repo.commit({ [LEDGER]: [...spent, late], 'z.txt': '' })
  for (const text of judged()) assert.match(text, barred)
  // The first one's entry was lost and put back after the other: only its reason mends that.
  repo.branch('side', root)
  repo.git('branch', '--quiet', '-D', 'main')
  listing(late)
  listing(late, own)
  assert.match(judged()[0], barred)
  const reason = 'Refused by the gate, so it never raced.'
  listing({ ...late, after: 'p1-first', reason }, own)
  assert.match(judged()[0], /^RACED AGAIN LATER: plan p1-late, .*Refused by the gate, so it never raced/)
  assert.ok(first)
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
  assert.throws(() => start('20001'), /above 500000/)
})

// GitHub's list of workflow runs and their jobs, as `get` reads it. A run's `jobs` are names, raced
// unless it is `skipped`.
const actions = (runs) => async (path) => {
  const url = new URL(path, 'http://x')
  const page = (list) => list.slice(100 * (url.searchParams.get('page') - 1)).slice(0, 100)
  const id = /\/runs\/(\d+)\/jobs$/.exec(url.pathname)?.[1]
  if (id) {
    const { jobs = [], conclusion = 'success' } = runs.find((r) => r.id === Number(id))
    return { total_count: jobs.length, jobs: page(jobs.map((name) => ({ name, conclusion }))) }
  }
  assert.equal(url.pathname, '/repos/a/b/actions/workflows/mind-frames.yml/runs')
  const list = runs.map(
    ({ id, head, event = 'pull_request', status = 'completed', from = 'a/b', title }) => ({
      id,
      head_sha: head,
      event,
      status,
      display_title: title,
      head_repository: { full_name: from },
    }),
  )
  return { total_count: list.length, workflow_runs: page(list) }
}
async function serve(t, get) {
  const server = createServer(async (request, response) => {
    assert.equal(request.headers.authorization, 'Bearer secret')
    response.end(JSON.stringify(await get(request.url)))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}
// The whole decision in run 50, after the runs in `runs`.
const run = (repo, changes, runs) =>
  decideRun(
    event({ RUN_ID: '50', ...changes }),
    openRepo(repo.clone()),
    actions([{ id: 50, head: changes.HEAD }, ...runs]),
  )
const cell = (id, start) => `compare (${id}-r2-60-logan-pass-${start}-off)`
const used = (id, start) => ({
  [PLAN]: plan({ id, ...held(start) }),
  [LEDGER]: [...spent, entry(start, id)],
})

test('a run whose commit left every branch still spends its id and seeds', async (t) => {
  const repo = history(t)
  const root = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const BEFORE = repo.commit({ 'a.txt': '1' })
  const lost = repo.commit(used('lost', 940001))
  const ran = [{ id: 40, head: lost, jobs: ['plan', cell('lost', 1), cell('lost', 940001)] }]
  assert.equal((await run(repo, { BEFORE, HEAD: lost }, [])).run, true)

  // Rewound, and the same commit pushed again.
  const again = await run(repo, { BEFORE, HEAD: lost }, ran)
  assert.equal(again.run, false)
  assert.equal(again.warn, true)
  assert.match(again.why, /run 40 already read this commit/)

  // Rewound, then the block under a new id, or the id with other seeds.
  const fresh = (files) => {
    repo.branch('pr', BEFORE)
    return { BEFORE, HEAD: repo.commit(files) }
  }
  await assert.rejects(run(repo, fresh(used('new', 940051)), ran), /overlap the spent block 940001-940100/)
  await assert.rejects(run(repo, fresh({ [PLAN]: plan({ id: 'lost' }) }), ran), /lost was already used/)
  // On top of the lost commit, which this push brings back.
  repo.branch('pr', lost)
  const edited = { BEFORE, HEAD: repo.commit({ [PLAN]: plan({ id: 'lost', seeds: 50 }), [LEDGER]: spent }) }
  await assert.rejects(run(repo, edited, ran), /lost was already used/)

  // A sub-branch ran its plan, was squashed or rebased into this one, and is gone.
  repo.branch('sub', BEFORE)
  const sub = repo.commit(used('sub', 950001))
  const ranSub = [{ id: 41, head: sub, jobs: [cell('sub', 950001)] }]
  repo.branch('pr', BEFORE)
  repo.git('merge', '--quiet', '--squash', 'sub')
  // With words of its own, or it would be the very commit that ran.
  repo.git('commit', '--quiet', '--no-gpg-sign', '-m', 'squashed')
  const squashed = repo.git('rev-parse', 'HEAD')
  repo.git('branch', '--quiet', '-D', 'sub')
  await assert.rejects(run(repo, { BEFORE, HEAD: squashed }, ranSub), /sub was already used/)
  // A squash that also carries other work is refused before GitHub is asked.
  repo.git('reset', '--quiet', '--soft', BEFORE)
  const carries = repo.commit({ 'b.txt': 'other work' })
  await assert.rejects(run(repo, { BEFORE, HEAD: carries }, ranSub), /also changes b\.txt/)

  // Earlier runs that raced nothing, belong to a fork, or came later spend nothing.
  const free = fresh(used('free', 960001))
  const start = async (...runs) => assert.equal((await run(repo, free, runs)).run, true)
  await start(...ran, ...ranSub)
  await start({ id: 42, head: lost, jobs: ['compare'], conclusion: 'skipped' })
  await start({ id: 42, head: lost, jobs: [cell('free', 960001)], from: 'fork/b' })
  await start({ id: 60, head: lost, jobs: [cell('free', 960001)] })
  await start({ id: 42, head: root, status: 'in_progress' })
  // The first cell is on a later page of a long list.
  const many = Array.from({ length: 250 }, (_, i) => ({ id: 1000 + i, head: root }))
  await start(...many)
  const deep = [...many, { id: 42, head: lost, jobs: [...Array(120).fill('plan'), cell('x', 960100)] }]
  await assert.rejects(run(repo, free, deep), /overlap the spent block/)
})

test('a first block whose commit is gone still bars a second one', async (t) => {
  const { repo, keys, first } = afterFirst(t)
  const ran = [
    { id: 40, head: first, jobs: ['plan', ...planCells(final()).map((c) => `compare (${c.name})`)] },
  ]
  const start = repo.git('rev-parse', first + '^')
  const retry = () => ({
    [PLAN]: final({
      id: 'p1-retry',
      blocks: final().blocks.map((b, i) => ({ ...b, start: 950001 + 100 * i })),
    }),
    [LEDGER]: [...spent, entry(950001, 'p1-retry', 400, keys)],
  })
  const lost = new RegExp(
    `run 40 raced plan p1-first on held-out seeds from 940001, and no ledger here lists it\\. Put its entry back in \\S+ before anything else, as it was at commit ${first}`,
  )
  // The branch was rewound, and an ordinary push followed.
  repo.branch('pr', start)
  const rewound = repo.commit({ [LEDGER]: [...spent] })
  const HEAD = repo.commit(retry())
  await assert.rejects(run(repo, { BEFORE: rewound, HEAD }, ran), lost)
  // Without the run that GitHub remembers, nothing tells of it.
  assert.deepEqual((await run(repo, { BEFORE: rewound, HEAD }, [])).firsts, [])
  // Another branch, after the first one was deleted.
  repo.branch('pr-2', start)
  repo.git('branch', '--quiet', '-D', 'pr')
  const BEFORE = repo.commit({ [LEDGER]: spent.toReversed() })
  const other = repo.commit(retry())
  const at = (changes, runs = ran) => run(repo, { HEAD_REF: 'pr-2', ...changes }, runs)
  await assert.rejects(at({ BEFORE, HEAD: other }), lost)
  // Cells that were skipped raced nothing.
  const skipped = [{ ...ran[0], conclusion: 'skipped' }]
  assert.equal((await at({ BEFORE, HEAD: other }, skipped)).run, true)
  // Under its id, but for other seeds.
  repo.branch('pr-2', BEFORE)
  const wrong = repo.commit({ [LEDGER]: [...spent, entry(960001, 'p1-first')] })
  const more = repo.commit({
    ...retry(),
    [LEDGER]: [...spent, entry(960001, 'p1-first'), retry()[LEDGER].at(-1)],
  })
  await assert.rejects(at({ BEFORE: wrong, HEAD: more }), lost)

  // Every block that it raced must be listed, not only its first.
  repo.branch('pr-2', BEFORE)
  const part = [...spent, entry(940001, 'p1-first')]
  const some = repo.commit({ [LEDGER]: part })
  const partly = repo.commit({ ...retry(), [LEDGER]: [...part, retry()[LEDGER].at(-1)] })
  await assert.rejects(at({ BEFORE: some, HEAD: partly }), lost)
  // Its seeds listed for another plan say nothing of this one.
  repo.branch('pr-2', BEFORE)
  const renamed = [...spent, entry(940001, 'p1-other', 400, { ...keys, race: 'f'.repeat(64) })]
  const from = repo.commit({ [LEDGER]: renamed })
  const under = repo.commit({ ...retry(), [LEDGER]: [...renamed, retry()[LEDGER].at(-1)] })
  await assert.rejects(at({ BEFORE: from, HEAD: under }), lost)

  // With the entry back, the block is named, and refused as any second first block is.
  repo.branch('pr-2', BEFORE)
  const back = repo.commit({ [LEDGER]: wide(keys) })
  const again = (changes) =>
    repo.commit({ ...retry(), [LEDGER]: [...wide(keys), { ...retry()[LEDGER].at(-1), ...changes }] })
  await assert.rejects(
    at({ BEFORE: back, HEAD: again() }),
    /already had one: plan p1-first on seeds 940001-940400/,
  )
  repo.branch('pr-2', back)
  const reason = 'The branch was rewound while its cells still ran.'
  const told = await at({ BEFORE: back, HEAD: again({ after: 'p1-first', reason }) })
  assert.deepEqual([told.run, told.firsts[0].plan], [true, 'p1-first'])

  // The refused retry was pushed before the entry came back, so it counts too, and naming p1-first alone is
  // refused. The run book's three steps: the entry back, a reason for the retry, and a block after the retry.
  repo.branch('pr-2', other)
  const refusedRetry = retry()[LEDGER].at(-1)
  const step1 = repo.commit({ [LEDGER]: [...wide(keys), refusedRetry] })
  const third = (after) => ({
    [PLAN]: final({
      id: 'p1-third',
      blocks: final().blocks.map((b, i) => ({ ...b, start: 960001 + 100 * i })),
    }),
    [LEDGER]: [
      ...JSON.parse(repo.git('show', 'HEAD:' + LEDGER)),
      { ...entry(960001, 'p1-third', 400, keys), after, reason: 'The first run was lost with its branch.' },
    ],
  })
  await assert.rejects(
    at({ BEFORE: step1, HEAD: repo.commit(third('p1-first')) }),
    /already had one: plan p1-retry on seeds 950001-950400/,
  )
  repo.branch('pr-2', step1)
  const why = 'Refused by the gate, so it never raced.'
  const step2 = repo.commit({
    [LEDGER]: [...wide(keys), { ...refusedRetry, after: 'p1-first', reason: why }],
  })
  const step3 = await at({ BEFORE: step2, HEAD: repo.commit(third('p1-retry')) })
  assert.equal(step3.run, true)
  assert.deepEqual(step3.firsts.map(({ plan: id }) => id).sort(), ['p1-first', 'p1-retry'])

  // A second plan waits for a lost run's entry too, and so does a manual start.
  const elsewhere = [
    {
      id: 39,
      head: 'd'.repeat(40),
      jobs: planCells(
        final({ id: 'p1-gone', blocks: final().blocks.map((b, i) => ({ ...b, start: 970001 + 100 * i })) }),
      ).map((c) => `compare (${c.name})`),
    },
  ]
  const gone = /run 39 raced plan p1-gone on held-out seeds from 970001, and no ledger here lists it/
  repo.branch('pr-2', first)
  const follows = repo.commit({ [PLAN]: second(), [LEDGER]: [...wide(keys), secondEntry(keys)] })
  assert.equal((await at({ BEFORE: first, HEAD: follows })).run, true)
  await assert.rejects(at({ BEFORE: first, HEAD: follows }, elsewhere), gone)
  const byHand = { EVENT: 'workflow_dispatch', HEAD: follows, HELD_OUT_START: '980001' }
  // It is told what the ledger lists, so a run that it lists is not taken for a lost one.
  assert.equal((await at(byHand, [{ ...ran[0], head: 'd'.repeat(40) }])).run, true)
  await assert.rejects(at(byHand, elsewhere), gone)

  // A lost follow-up at 60 fps has no entry to put back: its first plan's is enough.
  const sixty = planCells(sixtyPlan()).map((c) => `compare (${c.name})`)
  const follow = [...ran, { id: 41, head: 'e'.repeat(40), jobs: sixty }]
  repo.branch('pr-2', back)
  assert.equal((await at({ BEFORE: back, HEAD: again({ after: 'p1-first', reason }) }, follow)).run, true)
  // No held-out seed is raced by a tuning plan, so it does not wait for the entry.
  repo.branch('pr-2', BEFORE)
  assert.equal((await at({ BEFORE, HEAD: repo.commit({ [PLAN]: plan({ id: 'tune' }) }) })).run, true)
})

test('one push to two pull requests starts one comparison at most', async (t) => {
  const repo = history(t)
  const BEFORE = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('dev')
  repo.branch('pr')
  const HEAD = repo.commit(used('two', 940001))
  assert.equal((await run(repo, { BEFORE, HEAD }, [])).run, true)
  const dev = await run(repo, { BEFORE, HEAD, BASE_REF: 'dev' }, [])
  assert.equal(dev.run, false)
  assert.match(dev.why, /only from a pull request into main/)
  // Tuning seeds may use another base, still once.
  const next = { BEFORE: HEAD, HEAD: repo.commit({ [PLAN]: plan({ id: 'three' }) }), BASE_REF: 'dev' }
  assert.equal((await run(repo, next, [{ id: 51, head: next.HEAD }])).run, true)
  assert.match((await run(repo, next, [{ id: 49, head: next.HEAD }])).why, /already read this commit/)
})

test('a manual start spends its seeds for later starts of either kind', async (t) => {
  const repo = history(t)
  const BEFORE = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  const byHand = { EVENT: 'workflow_dispatch', HEAD: BEFORE, HELD_OUT_START: '940051' }
  const manual = { id: 40, head: BEFORE, event: 'workflow_dispatch' }
  const deciding = { ...manual, status: 'in_progress', title: 'Held-out seeds from 940001' }
  const spending = [
    { ...manual, jobs: [cell('dispatch-40', 1), cell('dispatch-40', 940001)] },
    { ...manual, jobs: ['compare (2, unpaced, 940001)'] },
    { ...manual, jobs: ['compare (dispatch-40-r2-60-940001-off)'] },
    deciding,
  ]
  const overlaps = /overlap the spent block 940001-940100 \(run 40\)/
  assert.equal((await run(repo, byHand, [])).run, true)
  for (const earlier of spending) await assert.rejects(run(repo, byHand, [earlier]), overlaps)
  assert.equal((await run(repo, { ...byHand, HELD_OUT_START: '970001' }, [deciding])).run, true)
  assert.match((await run(repo, byHand, [{ ...deciding, title: 'x' }])).why, /has not decided yet/)
  assert.match((await run(repo, byHand, [{ ...manual, jobs: ['compare (x)'] }])).why, /cannot tell which/)

  repo.branch('pr')
  const HEAD = repo.commit(used('two', 940001))
  assert.equal((await run(repo, { BEFORE, HEAD }, [])).run, true)
  for (const earlier of spending) await assert.rejects(run(repo, { BEFORE, HEAD }, [earlier]), overlaps)
  // The workflow writes the title this reads.
  assert.ok(workflow()['run-name'].includes("format('Held-out seeds from {0}', inputs.held-out-start)"))
})

test('nothing starts when the earlier runs cannot be read', async (t) => {
  const repo = history(t)
  const BEFORE = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  const env = event({ RUN_ID: '50', BEFORE, HEAD: repo.commit({ [PLAN]: plan({ id: 'two' }) }) })
  const clone = openRepo(repo.clone())
  const refused = async (get, why) => {
    const result = await decideRun(env, clone, get)
    assert.equal(result.run, false)
    assert.equal(result.warn, true)
    assert.match(result.why, why)
  }
  await refused(actions([]), /does not list this run/)
  await refused(async () => ({ message: 'Not Found' }), /cannot read the earlier runs/)
  await refused(async () => ({ total_count: 2, workflow_runs: [{ id: 50 }] }), /incomplete/)
  let tries = 0
  const failing = createServer((_, response) => {
    tries++
    response.writeHead(500).end()
  })
  failing.listen(0, '127.0.0.1')
  await once(failing, 'listening')
  t.after(() => failing.close())
  const url = 'http://127.0.0.1:' + failing.address().port
  await refused(github({ GITHUB_API_URL: url, GITHUB_TOKEN: 'secret' }, 1), /status 500/)
  assert.equal(tries, 4)
})

test('a block that only a tag still lists stays spent', (t) => {
  const repo = history(t)
  const before = repo.commit({ [PLAN]: plan({ id: 'one' }), [LEDGER]: spent })
  repo.branch('pr')
  repo.commit(used('tagged', 940001))
  repo.git('tag', 'v1')
  repo.git('tag', '-a', '-m', 'x', 'blob', 'HEAD:' + PLAN)
  repo.branch('pr', before)
  const head = repo.commit(used('new', 940001))
  assert.throws(() => push(repo, before, head), /overlap the spent block 940001-940100/)
})

test('a shallow clone is told how to fetch every branch', (t) => {
  const repo = history(t)
  const head = repo.commit({ 'a.txt': '1' })
  repo.commit({ 'a.txt': '2' })
  const tip = repo.git('rev-parse', 'HEAD')
  assert.throws(
    () => openRepo(repo.clone('--depth=1')).needHistory([tip]),
    /git fetch --unshallow origin '\+refs\/heads\/\*:refs\/remotes\/origin\/\*'/,
  )
  assert.doesNotThrow(() => openRepo(repo.clone()).needHistory([head, tip]))
})

const workflow = () => parse(readFileSync(new URL('.github/workflows/mind-frames.yml', root), 'utf8'))
const script = fileURLToPath(new URL('scripts/relate/measure-plan.mjs', root))

test('the workflow passes the plan through the environment and reads only', async (t) => {
  const { jobs, on, permissions } = workflow()
  assert.deepEqual(permissions, { contents: 'read' })
  assert.deepEqual(
    Object.entries(jobs).flatMap(([name, job]) => (job.permissions ? [[name, job.permissions]] : [])),
    [['plan', { contents: 'read', actions: 'read' }]],
  )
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
  const env = { ...event({ BEFORE: before, HEAD: head }), RUN_ID: '9', GITHUB_OUTPUT: output }
  const api = await serve(t, actions([{ id: 9, head }]))
  for (const key of Object.keys(event({ BEFORE: '', HEAD: '' }))) assert.ok(key in step.env, key)
  assert.ok('GITHUB_TOKEN' in step.env)
  const child = spawn(process.execPath, [script, '--ci'], {
    cwd,
    env: { ...process.env, ...env, GITHUB_API_URL: api, GITHUB_TOKEN: 'secret' },
    stdio: 'ignore',
  })
  assert.deepEqual(await once(child, 'exit'), [0, null])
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
  assert.equal(JSON.parse(outputs.names).length, 8)
  for (const name of Object.keys(outputs))
    assert.equal(jobs.plan.outputs[name], '${{ steps.decide.outputs.' + name + ' }}')

  // A person's own check before pushing agrees.
  const local = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' })
  execFileSync('git', ['checkout', '--quiet', head], { cwd })
  execFileSync('git', ['update-ref', 'refs/remotes/origin/pr', before], { cwd })
  assert.match(local('--before', 'origin/pr').stdout, /^Comparison: the plan changed in the last commit/)
})

const codeKey = (...args) => codeKeys(...args).code

test('the code key changes with any tracked file but the plan and the ledger', (t) => {
  const repo = history(t)
  const files = { 'src/a.js': '1', 'docs/b.md': 'b', [PLAN]: plan(), [LEDGER]: spent }
  repo.commit(files)
  const cwd = repo.clone()
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' })
  const first = codeKey(cwd)
  assert.match(first, /^[0-9a-f]{64}$/)
  const at = (changes) => {
    const commit = repo.commit(changes)
    git('fetch', '--quiet')
    git('checkout', '--quiet', commit)
    assert.equal(codeKey(cwd), codeKey(cwd, commit))
    return codeKey(cwd)
  }
  assert.equal(at({ [PLAN]: plan({ id: 'two' }), [LEDGER]: [] }), first)
  const keys = [
    first,
    at({ 'src/a.js': '2' }),
    at({ 'docs/b.md': 'c' }),
    at({ 'src/measure-plan.json': '1' }),
    at({ 'src/new é.js': '' }),
  ]
  repo.git('mv', 'src/a.js', 'src/c.js')
  keys.push(at({}))
  repo.git('update-index', '--chmod=+x', 'src/c.js')
  repo.git('commit', '--quiet', '--no-gpg-sign', '-m', 'mode')
  keys.push(codeKey(repo.clone()))
  assert.equal(new Set(keys).size, keys.length)
  // Putting everything back gives the first key again.
  repo.git('rm', '-r', '-f', '--quiet', '.')
  assert.equal(at(files), first)

  // Code that no commit holds has no key.
  writeFileSync(join(cwd, 'src/a.js'), '3')
  assert.throws(() => codeKey(cwd), /changes that HEAD does not hold/)
  git('checkout', '--quiet', '.')
  writeFileSync(join(cwd, 'src/extra.js'), '')
  assert.throws(() => codeKey(cwd), /changes that HEAD does not hold/)
})

test('a runner writes the keys of its code before anything else', () => {
  const { run } = workflow().jobs.compare.steps.find((step) => step.env?.CELLS)
  const at = (text) => run.indexOf(text)
  assert.ok(at('keys=$(node scripts/relate/code-key.mjs --json)') > 0)
  assert.ok(at('code-key.mjs') < at('measure.json'))
  assert.match(run, /--argjson keys "\$keys"/)
  assert.match(run, /'\{\$commit\} \+ \$keys \+ \{\$plan, \$cell\}'/)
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
