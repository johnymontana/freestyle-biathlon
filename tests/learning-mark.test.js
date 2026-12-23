// The registered result for learned trees (#430), from made-up result folders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILT_FLAGS } from '../scripts/relate/comparison-plan.mjs'
import { interval, percentile, readLearning, render } from '../scripts/relate/learning-mark.mjs'
import { DEFAULTS, planCells } from '../scripts/relate/measure-plan.mjs'

const script = fileURLToPath(new URL('../scripts/relate/learning-mark.mjs', import.meta.url))
const START = 940001
const plan = {
  id: 'demo',
  blocks: [
    { label: 'tuning', start: 1, seeds: 1 },
    { label: 'held-out-1', start: START, ablate: ['trunks'] },
    { label: 'held-out-2', start: START + 100 },
  ],
  seeds: 100,
  rules: [2, 3],
  fps: ['unpaced', 60, 30],
  courses: ['rising-wolf', 'garden-wall'],
  ablate: [],
}
const ledger = [{ start: START, seeds: 200, date: '2026-12-23', plan: 'demo', measured: 'A test' }]
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const round = (v) => Math.round(v * 1000) / 1000

// Writes a folder as fetch-measure.mjs leaves it. `gap(heat)` is on minus off for the k-th seed of a block,
// for { k, rules, fps, course }. `edit(cell)` changes what one cell saved, before its report is made.
function results(t, { gap = () => -1, plan: p = plan, edit = () => {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'learning-mark-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const cell of planCells(p)) {
    const pairs = cell.args.flatMap((a, i) => (i % 2 ? [] : [[a.slice(2), cell.args[i + 1]]]))
    const given = {
      ...DEFAULTS,
      candidate: 'off',
      mind: 'built',
      ...BUILT_FLAGS,
      ...Object.fromEntries(pairs),
    }
    const settings = Object.fromEntries(Object.entries(given).map(([k, v]) => [k, String(v)]))
    Object.assign(settings, { json: true, 'save-baseline': 'baseline.json' })
    const { rules, fps } = settings
    const courses = settings.courses.split(',')
    const saved = {
      name: cell.name,
      settings,
      measure: { commit: 'a'.repeat(40), plan: structuredClone(p), cell },
      baseline: courses.map((course) =>
        Array.from({ length: +settings.seeds }, (_, k) => ({
          seed: +settings['seed-start'] + k,
          mind: { falls: 20 + gap({ k, rules, fps, course }) },
          ...(settings.ablate && { trunks: { falls: 20 } }),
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
    write('report.json', { settings, seeds: saved.baseline[0].map((r) => r.seed), report })
  }
  writeFileSync(join(dir, 'ledger.json'), JSON.stringify(ledger))
  return dir
}
const run = (dir, ...args) =>
  spawnSync(process.execPath, [script, dir, '--ledger', join(dir, 'ledger.json'), ...args], {
    encoding: 'utf8',
  })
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
  assert.match(text.stdout, /seeds 940001-940100/)
  assert.equal(run(dir).stdout, text.stdout)

  const result = readLearning(dir, ledger)
  assert.equal(render(result), text.stdout.trim())
  assert.deepEqual(JSON.parse(run(dir, '--json').stdout), result)
  assert.equal(result.results.length, 4)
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
  refused(/rules 2, 30 fps did not race the arm trunks/, { plan: { ...plan, fps: ['unpaced', 60] } })
  refused(/rising-wolf, rules 2, unpaced did not race/, { plan: { ...plan, courses: ['garden-wall'] } })
  const arms = (one, two) => [
    plan.blocks[0],
    { ...plan.blocks[1], ablate: one },
    { ...plan.blocks[2], ablate: two },
  ]
  refused(/did not race the arm trunks on seeds 940001-940100/, {
    plan: { ...plan, blocks: arms(['placebo'], ['trunks']) },
  })
  refused(
    /rules 2, unpaced has seed 940100 missing/,
    at(({ baseline }) => baseline.forEach((rows) => rows.pop())),
  )
  refused(
    /rules 2, unpaced has seed 940002 twice/,
    at(({ baseline }) => baseline.forEach((rows) => (rows[2].seed = START + 1))),
  )
  refused(
    /has seed 940100 missing/,
    at(({ baseline }) => baseline.forEach((rows) => (rows[99].seed = 940150))),
  )
  refused(/races seeds beside the first 100/, {
    plan: {
      ...plan,
      blocks: [
        { label: 'a', start: START, seeds: 50, ablate: ['trunks'] },
        { label: 'b', start: START + 50, ablate: ['trunks'] },
        { label: 'c', start: START + 150, seeds: 50 },
      ],
    },
  })
  refused(
    /raced different commits/,
    at(({ measure }) => (measure.commit = 'b'.repeat(40))),
  )
  refused(
    /raced different code/,
    at(({ measure }) => (measure.code = 'b')),
  )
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
    /lacks the falls of seed 940001/,
    at(({ baseline }) => baseline.forEach((rows) => delete rows[0].trunks)),
  )
  refused(/record block 940001-940100/, {}, [])
  refused(/needs one registered range, and has 2/, {}, [
    { ...ledger[0], seeds: 100 },
    { ...ledger[0], start: START + 100, seeds: 100 },
  ])

  const mixed = results(t)
  const name = planCells(plan).find(({ args }) => args.includes(String(START))).name
  const rows = Array.from({ length: 100 }, (_, k) => ({
    seed: START + k,
    mind: { falls: 1 },
    trunks: { falls: 20 },
  }))
  const courses = planCells(plan)[0].args[planCells(plan)[0].args.indexOf('--courses') + 1].split(',')
  writeFileSync(join(mixed, name, 'baseline.json'), JSON.stringify({ baseline: courses.map(() => rows) }))
  assert.throws(() => readLearning(mixed, ledger), /reports other falls with the trees on/)
  rmSync(join(mixed, name, 'baseline.json'))
  const { status, stdout, stderr } = run(mixed)
  assert.deepEqual([status, stdout], [2, ''])
  assert.match(stderr, /^No verdict: .*baseline\.json is missing/)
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
