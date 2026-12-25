// The registered result for learned trees (#430), from made-up result folders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { interval, percentile, readLearning, render } from '../scripts/relate/learning-mark.mjs'
import { DEFAULTS, RACED, planCells } from '../scripts/relate/measure-plan.mjs'

const script = fileURLToPath(new URL('../scripts/relate/learning-mark.mjs', import.meta.url))
// Labels of made-up rows. No heat is raced on them.
const START = 999000001
const CODE = 'c'.repeat(64)
const RACE = 'e'.repeat(64)
const plan = {
  id: 'demo',
  blocks: [
    { label: 'tuning', start: 1, seeds: 1 },
    {
      label: 'held-out-1',
      start: START,
      ablate: ['trunks'],
      fps: ['unpaced', 60, 30],
      courses: ['rising-wolf', 'garden-wall', 'numa-woods'],
    },
    ...[100, 200, 300].map((k) => ({ label: 'held-out-' + (1 + k / 100), start: START + k })),
  ],
  seeds: 100,
  rules: [2, 3],
  fps: ['unpaced'],
  courses: ['rising-wolf'],
  ablate: [],
}
const entry = {
  ...{ start: START, seeds: 400, date: '2026-12-23', plan: 'demo', measured: 'A test' },
  ...{ code: CODE, race: RACE },
}
const ledger = [entry]
// The plan with its first block changed.
const withFirst = (changes) => ({
  ...plan,
  blocks: plan.blocks.map((block) => (block.start === START ? { ...block, ...changes } : block)),
})
// What only the heat of a mind leaves in its row.
const minded = { turns: 700, intents: 30, errors: 0, recordsUnread: 0, late: 0, missed: 0 }
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const round = (v) => Math.round(v * 1000) / 1000

// Writes a folder as fetch-measure.mjs leaves it. `gap(heat)` is on minus off for the k-th seed of a block,
// for { k, rules, fps, course }. `edit(cell)` changes what one cell saved, before its report is made.
function results(t, { gap = () => -1, plan: p = plan, ledger: l = ledger, edit = () => {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'learning-mark-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const cell of planCells(p)) {
    const pairs = cell.args.flatMap((a, i) => (i % 2 ? [] : [[a.slice(2), cell.args[i + 1]]]))
    const given = { ...DEFAULTS, ...RACED, ...Object.fromEntries(pairs) }
    const settings = Object.fromEntries(Object.entries(given).map(([k, v]) => [k, String(v)]))
    Object.assign(settings, { json: true, 'save-baseline': 'baseline.json' })
    const { rules, fps } = settings
    const courses = settings.courses.split(',')
    const saved = {
      name: cell.name,
      settings,
      measure: { commit: 'a'.repeat(40), code: CODE, race: RACE, plan: structuredClone(p), cell },
      switches: { mind: { knows: 'saw' }, arms: settings.ablate ? { trunks: { knows: 'none' } } : {} },
      baseline: courses.map((course) =>
        Array.from({ length: +settings.seeds }, (_, k) => ({
          seed: +settings['seed-start'] + k,
          v2: { falls: 25, trunksKnown: null },
          mind: { falls: 20 + gap({ k, rules, fps, course }), ...minded, trunksKnown: { saw: 1 } },
          ...(settings.ablate && { trunks: { falls: 20, ...minded, trunksKnown: null } }),
        })),
      ),
    }
    edit(saved)
    const falls = (rows, key) => ({ fallsPerHeat: round(mean(rows.map((r) => r[key]?.falls))) })
    const report = saved.baseline.map((rows, i) => ({
      course: courses[i],
      mind: falls(rows, 'mind'),
      ablations: settings.ablate ? { trunks: { off: falls(rows, 'trunks') } } : {},
    }))
    mkdirSync(join(dir, cell.name))
    const write = (file, data) => writeFileSync(join(dir, cell.name, file), JSON.stringify(data))
    write('measure.json', saved.measure)
    write('baseline.json', { baseline: saved.baseline })
    write('report.json', {
      settings,
      switches: saved.switches,
      seeds: saved.baseline[0].map((r) => r.seed),
      report,
    })
  }
  writeFileSync(join(dir, 'ledger.json'), JSON.stringify(l))
  return dir
}
// With --ledger the tool says that it judges nothing, exits 10 for a pass and 11 for a miss, and says so again
// in its last line. The tests here read 0, 1 and the line without that, once it is seen to.
function run(dir, ...args) {
  const all = [script, dir, '--ledger', join(dir, 'ledger.json'), ...args]
  const { status, stdout, stderr } = spawnSync(process.execPath, all, { encoding: 'utf8' })
  assert.ok(![0, 1].includes(status), `a trial exited ${status}`)
  if (args.includes('--json') && stdout) {
    const { trial, verdict } = JSON.parse(stdout)
    assert.deepEqual([trial, verdict], [true, null])
  } else if (stdout) assert.match(stdout, /^TRIAL, no verdict to report: /m)
  const judged = { 10: 'PASS', 11: 'MISS' }[status]
  if (judged && !args.includes('--json')) {
    const said = new RegExp(`^TRIAL, not a verdict: (?=${judged}: .*\\n$)`, 'm')
    assert.match(stdout, said)
    return { status: status - 10, stdout: stdout.replace(said, ''), stderr, raw: stdout }
  }
  return { status: judged ? status - 10 : status, stdout, stderr }
}
const judged = (result) => result.results.filter((r) => r.course === 'rising-wolf')

test('a difference below zero at both pacings passes, and the same folder prints the same twice', (t) => {
  // Half the seeds 3 fewer falls and half 1 more, under both rulesets: a mean of -1. The two heats of a seed
  // say the same, so the standard error is 2 / √100 and not 2 / √200.
  const dir = results(t, { gap: ({ k }) => (k % 2 ? 1 : -3) })
  const text = run(dir)
  assert.equal(text.status, 0, text.stderr)
  assert.match(text.stdout, /PASS: learned trees lower falls on rising-wolf at both pacings/)
  assert.match(
    text.stdout,
    /\| rising-wolf \| unpaced \| 200 \| 19\.000 \| 20\.000 \| -1\.000 \|.*\| pass \|/,
  )
  assert.match(text.stdout, /\| garden-wall \| 30 fps \| 200 \|.*\| not judged \|/)
  assert.match(text.stdout, /seeds 999000001-999000100/)
  assert.equal(run(dir).stdout, text.stdout)

  const result = readLearning(dir, ledger)
  assert.equal(render(result), text.raw.trim())
  assert.deepEqual(JSON.parse(run(dir, '--json').stdout), result)
  assert.equal(result.results.length, 6)
  for (const { heats, on, off, difference, interval: range } of result.results) {
    assert.deepEqual([heats, on, off, difference], [200, 19, 20, -1])
    const reach = 1.96 * Math.sqrt(4 / 100)
    assert.ok(Math.abs(range[0] + 1 + reach) < 0.03 && Math.abs(range[1] + 1 - reach) < 0.03, String(range))
  }
})

test('no difference, and one the wrong way, miss', (t) => {
  for (const gap of [({ k }) => (k % 2 ? 1 : -1), () => 2]) {
    const { status, stdout } = run(results(t, { gap }))
    assert.equal(status, 1)
    assert.match(stdout, /\| MISS \|/)
    assert.match(stdout, /^MISS: /m)
  }
})

test('an interval that ends at zero misses', (t) => {
  // Three heats of two seeds with one fall fewer. About one draw in eight holds neither seed.
  const dir = results(t, { gap: ({ k, rules }) => (k < 2 - (rules === '3') ? -1 : 0) })
  const result = readLearning(dir, ledger)
  for (const { difference, interval: range, pass } of judged(result)) {
    assert.ok(Math.abs(difference + 0.015) < 1e-12)
    assert.ok(range[0] < 0)
    assert.equal(range[1], 0)
    assert.equal(pass, false)
  }
  assert.equal(run(dir).status, 1)
})

test('a pass at one pacing only is a miss', (t) => {
  for (const good of ['unpaced', '30']) {
    const dir = results(t, { gap: ({ k, fps }) => (fps === good ? -1 : k % 2 ? 1 : -1) })
    const result = readLearning(dir, ledger)
    assert.deepEqual(
      judged(result).map((r) => r.pass),
      ['unpaced', '30'].map((fps) => fps === good),
    )
    assert.equal(result.pass, false)
    assert.equal(run(dir).status, 1)
  }
})

test('the rulesets are judged together, not each on its own', (t) => {
  // 42 heats with two falls more and 58 with two fewer: 100 are too few to tell that from zero.
  const two = Array.from({ length: 100 }, (_, k) => (k % 50 < 21 ? 2 : -2))
  // As many under the other ruleset, on seeds that have nothing to do with those.
  const three = two.map((_, k) => two[(k * 7) % 100])
  for (const one of [two, three]) {
    assert.equal(mean(one), -0.32)
    assert.ok(interval(one.map((d) => [d]))[1] >= 0)
  }
  const gap = ({ k, rules }) => (rules === '2' ? two : three)[k]
  assert.ok(readLearning(results(t, { gap }), ledger).pass)
  // The same heats on the same seeds under both rulesets are no more evidence than one ruleset's.
  assert.ok(!readLearning(results(t, { gap: ({ k }) => two[k] }), ledger).pass)
  // One ruleset that gains can also hide one that loses.
  const mixed = readLearning(results(t, { gap: ({ rules }) => (rules === '2' ? -3 : 1) }), ledger)
  assert.equal(judged(mixed)[0].difference, -1)
  assert.ok(mixed.pass)
})

test('other courses, 60 fps and later blocks never change the verdict', (t) => {
  const verdict = readLearning(results(t), ledger)
  assert.ok(verdict.pass)
  const gap = ({ fps, course }) => (course === 'garden-wall' || fps === '60' ? 5 : -1)
  const edit = ({ settings, baseline }) => {
    if (settings['seed-start'] === String(START + 100)) for (const row of baseline.flat()) row.mind.falls = 99
  }
  const other = readLearning(results(t, { gap, edit }), ledger)
  assert.ok(other.pass)
  assert.deepEqual(judged(other), judged(verdict))
  assert.deepEqual(
    other.results.filter((r) => r.course === 'garden-wall').map((r) => [r.difference, r.pass]),
    [
      [5, null],
      [5, null],
    ],
  )
})

test('the percentile lies between two neighbours, and equal differences have no width', () => {
  assert.equal(percentile([10, 20, 30, 40, 50], 0.5), 30)
  assert.equal(percentile([10, 20, 30, 40, 50], 0.025), 11)
  assert.equal(percentile([10, 20, 30, 40, 50], 0.975), 49)
  assert.deepEqual(interval(Array(100).fill([-2, -2])), [-2, -2])
  // A seed is drawn whole: here each one's two differences cancel, so no draw can move the mean.
  assert.deepEqual(interval(Array.from({ length: 100 }, (_, k) => [k, -k])), [0, 0])
})

test('results that do not carry the registered comparison give no verdict', (t) => {
  const refused = (message, options, l = ledger) =>
    assert.throws(() => readLearning(results(t, options), l), message)
  const cell = (test, change) => ({ edit: (saved) => test(saved.settings) && change(saved) })
  // The first cell of the block with the arm, under rules 2 unpaced.
  const first = (s) => s['seed-start'] === String(START) && s.rules === '2' && s.fps === 'unpaced'
  const at = (change) => cell(first, change)

  refused(/rules 3, unpaced did not race the arm trunks/, { plan: { ...plan, rules: [2] } })
  refused(/rules 2, 30 fps did not race the arm trunks/, { plan: withFirst({ fps: ['unpaced', 60] }) })
  // Only a later block raced the arm.
  refused(/lacks rising-wolf and garden-wall and numa-woods/, {
    plan: {
      ...plan,
      blocks: plan.blocks.map((block) => ({
        ...block,
        ablate: [block.start > START ? 'trunks' : 'placebo'],
      })),
    },
  })
  refused(
    /rules 2, unpaced has seed 999000100 missing/,
    at(({ baseline }) => baseline.forEach((rows) => rows.pop())),
  )
  refused(
    /rules 2, unpaced has seed 999000002 twice/,
    at(({ baseline }) => baseline.forEach((rows) => (rows[2].seed = START + 1))),
  )
  refused(
    /has seed 999000100 missing/,
    at(({ baseline }) => baseline.forEach((rows) => (rows[99].seed = 999000150))),
  )
  refused(/races seeds beside the first 100/, {
    plan: {
      ...plan,
      blocks: [
        { ...plan.blocks[1], seeds: 50 },
        { ...plan.blocks[1], label: 'b', start: START + 50 },
        ...[150, 250].map((k) => ({ label: 'b' + k, start: START + k })),
        { label: 'c', start: START + 350, seeds: 50 },
      ],
    },
  })
  refused(
    /raced different commits/,
    at(({ measure }) => (measure.commit = 'b'.repeat(40))),
  )
  refused(
    /raced different code/,
    at(({ measure }) => (measure.code = 'b'.repeat(64))),
  )
  refused(
    /raced different code/,
    at(({ measure }) => (measure.race = 'b'.repeat(64))),
  )
  for (const key of ['code', 'race'])
    refused(/does not have the keys of its code/, { edit: ({ measure }) => delete measure[key] })
  refused(
    /hold different plans/,
    at(({ measure }) => (measure.plan.purpose = 'Edited')),
  )
  for (const [key, value] of [
    ['mind', 'present'],
    ['candidate', 'on'],
    ['knows', 'marks'],
    ['teach', 'falls'],
    ['riders', '4'],
    ['new', 'x'],
    ['mind', undefined],
  ])
    refused(
      new RegExp(`raced --${key} ${value}, not `),
      at(({ settings }) => (settings[key] = value)),
    )
  refused(/sets riders 4, and this is judged at 8/, { plan: { ...plan, flags: { riders: 4 } } })
  refused(
    /lacks the falls of seed 999000001/,
    at(({ baseline }) => baseline.forEach((rows) => delete rows[0].trunks)),
  )
  refused(/record block 999000001-999000100/, {}, [])
  // The registered rule prints two courses beside Rising Wolf.
  for (const [courses, lacks] of [
    [['rising-wolf', 'garden-wall'], 'numa-woods'],
    [['rising-wolf', 'numa-woods'], 'garden-wall'],
    [['rising-wolf'], 'garden-wall and numa-woods'],
    [['garden-wall', 'numa-woods'], 'rising-wolf'],
  ])
    refused(new RegExp(`lacks ${lacks}\\. `), { plan: withFirst({ courses }) })
  const more = {
    ...plan,
    blocks: [...plan.blocks, { label: 'more', start: START + 400 }],
  }
  const { code: _code, race: _race, ...short } = { ...entry, start: START + 400, seeds: 100 }
  refused(/needs one registered range, and has 2/, { plan: more }, [entry, short])

  const mixed = results(t)
  const name = planCells(plan).find(({ args }) => args.includes(String(START))).name
  const rows = Array.from({ length: 100 }, (_, k) => ({
    seed: START + k,
    mind: { falls: 1, ...minded, trunksKnown: { saw: 1 } },
    trunks: { falls: 20, ...minded, trunksKnown: null },
  }))
  writeFileSync(join(mixed, name, 'baseline.json'), JSON.stringify({ baseline: [rows] }))
  assert.throws(() => readLearning(mixed, ledger), /reports other falls with the trees on/)
  rmSync(join(mixed, name, 'baseline.json'))
  const { status, stdout, stderr } = run(mixed)
  assert.deepEqual([status, stdout], [2, ''])
  assert.match(stderr, /^No verdict: .*baseline\.json is missing/)
})

test('only the first block of the racing code is judged, and the refusal names that block', (t) => {
  const refused = (message, p, l) =>
    assert.throws(() => readLearning(results(t, { plan: p, ledger: l }), l), message)
  // The same plan under another id, on a later range.
  const later = (blocks = 4) => ({
    ...plan,
    id: 'v2',
    blocks: plan.blocks.slice(1, 1 + blocks).map((block) => ({ ...block, start: block.start + 400 })),
  })
  const at = (start, id, more) => ({ ...entry, start, plan: id, ...more })
  const first = /The first block of this racing code is plan demo, seeds 999000001-999000400/

  // A short range, as a retry of these 100 seeds alone would have.
  const { code: _code, race: _race, ...short } = at(START + 400, 'v2', { seeds: 200 })
  refused(first, later(2), [entry, short])
  refused(/plan v2 has no registered range of 400 seeds/, later(2), [entry, short])
  // A whole second range for the same code, with and without a word about the first.
  refused(/new first block for racing code that already had one: plan demo/, later(), [
    entry,
    at(START + 400, 'v2'),
  ])
  const again = { after: 'demo', reason: 'The first block was left without a verdict' }
  for (const message of [first, /plan v2 is a retry after plan demo/])
    refused(message, later(), [entry, at(START + 400, 'v2', again)])
  // A block that decision 14 allows for the marks against the control.
  const second = {
    id: 'v2',
    second: { of: 'demo', cells: [{ course: 'rising-wolf', rules: 2, fps: 30 }] },
    blocks: [400, 500, 600, 700].map((k) => ({ label: 'b' + k, start: START + k })),
    seeds: 100,
  }
  for (const message of [first, /plan v2 is the second block of plan demo/])
    refused(message, second, [entry, at(START + 400, 'v2', { secondOf: 'demo' })])
  // The 60 fps follow-up races the first block's own seeds, without the arm.
  const sixty = {
    id: 'v2',
    sixty: { of: 'demo' },
    blocks: [0, 100, 200, 300].map((k) => ({ label: 'b' + k, start: START + k })),
    seeds: 100,
  }
  refused(/plan v2 is the 60 fps follow-up of plan demo/, sixty, ledger)
  // The keys in the ledger are those of the code that raced.
  for (const key of ['code', 'race'])
    refused(/its ledger entry is for other code/, plan, [{ ...entry, [key]: 'b'.repeat(64) }])
  // A first block that was taken out of the ledger still counts where the history is known.
  const only = [at(START + 400, 'v2')]
  const gone = results(t, { plan: later(), ledger: only })
  assert.throws(() => readLearning(gone, only, { entries: ledger }), /already had one: plan demo/)

  // The first block keeps its verdict, with later blocks and those of other code told of first.
  const other = at(START + 800, 'old', { race: 'b'.repeat(64) })
  const all = [entry, at(START + 400, 'v2', again), other]
  const result = readLearning(results(t), all)
  assert.ok(result.pass)
  assert.deepEqual(result.results, readLearning(results(t), ledger).results)
  assert.match(
    render(result),
    /^RACED AGAIN LATER: plan v2[^]*Earlier first block: plan old[^]*Learned trees, plan demo/,
  )
})

test('a run whose engine failed gives no verdict, in any cell of the folder', (t) => {
  const refused = (message, edit) => {
    const { status, stdout, stderr } = run(results(t, { edit }))
    assert.deepEqual([status, stdout], [2, ''])
    assert.match(stderr, message)
  }
  const minds = (row) => [row.mind, row.trunks].filter(Boolean)
  const failed = { errors: 700, missed: 700, recordsUnread: 700 }
  refused(
    /^No verdict: demo-r2-30-garden-wall-999000001-off counts 70000 errors and 70000 unread decisions in the heats of mind, the first on seed 999000001: /,
    ({ baseline }) =>
      baseline.flat().forEach((row) => minds(row).forEach((heat) => Object.assign(heat, failed))),
  )
  // Judged, beside it, and a block that this mark passes over.
  for (const [name, column] of [
    ['demo-r3-30-rising-wolf-999000001-off', 'trunks'],
    ['demo-r2-unpaced-numa-woods-999000001-off', 'mind'],
    ['demo-r2-unpaced-rising-wolf-999000301-off', 'mind'],
  ]) {
    const at = (change) => (cell) => cell.name === name && change(cell.baseline[0])
    const no = (message, change) => refused(new RegExp(`${name} ${message}`), at(change))
    no(
      `counts 1 errors and 0 unread decisions in the heats of ${column}`,
      (rows) => (rows[5][column].errors = 1),
    )
    no(`counts 0 errors and 2 unread`, (rows) => (rows[5][column].recordsUnread = 2))
    no(`counts 1400 late and 0 missed decisions in the 70000 turns of ${column}`, (rows) =>
      rows.slice(0, 2).forEach((row) => (row[column].late = 700)),
    )
    no(`has nothing for errors in the heat of ${column}`, (rows) => delete rows[5][column].errors)
  }

  // What an engine that worked counted stands above the verdict.
  const edit = ({ name, baseline: [rows] }) => {
    if (name === 'demo-r2-30-rising-wolf-999000001-off')
      Object.assign(rows[0].mind, { late: 700, missed: 699 })
  }
  const { status, stdout, stderr } = run(results(t, { edit }))
  assert.equal(status, 0, stderr)
  assert.match(
    stdout,
    /^Engine of the minds, in all \d+ heats that have them: \d+ turns, 0 errors, 0 unread decisions, 700 late and 699 missed decisions\.\n\nPASS: /m,
  )
})

test('columns that are not what they claim to be are refused', (t) => {
  // Learning costs a fall a heat here, so columns that changed places would pass.
  const refused = (message, change) =>
    assert.throws(
      () =>
        readLearning(
          results(t, { gap: () => 1, edit: (cell) => cell.settings.ablate && change(cell) }),
          ledger,
        ),
      message,
    )
  const rows =
    (change) =>
    ({ baseline }) =>
      baseline.flat().forEach(change)
  refused(
    /has in the column mind a mind that learns of no tree, on seed 999000001/,
    rows((row) => ([row.mind, row.trunks] = [row.trunks, row.mind])),
  )
  refused(
    /has in the column mind a heat without minds, on seed 999000001/,
    rows((row) => (row.mind = row.v2)),
  )
  refused(
    /has in the column trunks a heat without minds/,
    rows((row) => (row.trunks = row.v2)),
  )
  refused(
    /has in the column trunks a mind that learns of trees/,
    rows((row) => (row.trunks = row.mind)),
  )
  refused(/raced the column mind with knows none, not saw/, ({ switches }) => (switches.mind.knows = 'none'))
  refused(
    /raced the column trunks with knows saw, not none/,
    ({ switches }) => (switches.arms.trunks.knows = 'saw'),
  )
  refused(/raced the column mind with knows undefined, not saw/, (cell) => delete cell.switches)
})

test('it reads what compare.mjs writes, and refuses it when one setting is altered', (t) => {
  // One tuning seed, raced once. Its row then stands for every seed of every cell. Only the settings that
  // say which cell it is are changed, so a setting compare.mjs gains fails here.
  const dir = results(t)
  const compare = fileURLToPath(new URL('../scripts/relate/compare.mjs', import.meta.url))
  const file = join(dir, 'raced.json')
  const args = ['--courses', 'rising-wolf', '--seeds', '1', '--ablate', 'trunks', '--workers', '1', '--json']
  const { settings, report, ...rest } = JSON.parse(
    execFileSync(process.execPath, [compare, ...args, '--save-baseline', file], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }),
  )
  const [[row]] = JSON.parse(readFileSync(file, 'utf8')).baseline
  for (const cell of planCells(plan)) {
    const own = Object.fromEntries(
      cell.args.flatMap((a, i) => (i % 2 ? [] : [[a.slice(2), cell.args[i + 1]]])),
    )
    const others = { ...settings }
    delete others.ablate
    const courses = own.courses.split(',')
    const seeds = Array.from({ length: +own.seeds }, (_, k) => +own['seed-start'] + k)
    const write = (name, data) => writeFileSync(join(dir, cell.name, name), JSON.stringify(data))
    write('baseline.json', { baseline: courses.map(() => seeds.map((seed) => ({ ...row, seed }))) })
    write('report.json', {
      ...rest,
      settings: { ...others, ...own },
      seeds,
      report: courses.map((course) => ({ ...report[0], course })),
    })
  }
  const result = readLearning(dir, ledger)
  for (const { on, off } of result.results) assert.deepEqual([on, off], [row.mind.falls, row.trunks.falls])
  const { name } = planCells(plan).find(({ args }) => args.includes('trunks'))
  const path = join(dir, name, 'report.json')
  const saved = JSON.parse(readFileSync(path, 'utf8'))
  writeFileSync(path, JSON.stringify({ ...saved, settings: { ...saved.settings, candidate: 'on' } }))
  assert.throws(() => readLearning(dir, ledger), /raced --candidate on, not off/)
})
