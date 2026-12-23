// The second computation of the on-against-off interval, from small made-up result folders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { pairedInterval, xoshiro128 } from '../scripts/relate/paired-check.mjs'

const script = fileURLToPath(new URL('../scripts/relate/paired-check.mjs', import.meta.url))
const FROM = 900001
const near = (a, b, within = 1e-12) =>
  assert.ok(Math.abs(a - b) <= within, `${a} is not within ${within} of ${b}`)
const thousandth = (v) => Math.round(v * 1000) / 1000
// Learning saves a fall in most heats and costs one in some.
const helps = ({ seed, rules }) => ({ on: 9 + ((seed * 7 + rules) % 3), off: 11 })

// Writes a folder as fetch-measure.mjs leaves it: one course a cell, rules 2 and 3 at each pacing.
// `falls` gives the falls of a pair. `change(cell)` edits what one cell holds, before its report is made
// from it, and `after(files)` edits the three files.
function results(t, options = {}) {
  const {
    courses = ['rising-wolf'],
    from = FROM,
    count = 100,
    fps = ['unpaced', '30'],
    ablate = 'trunks',
    falls = helps,
    change = () => {},
    after = () => {},
  } = options
  const folder = mkdtempSync(join(tmpdir(), 'paired-check-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  for (const course of courses)
    for (const pacing of fps)
      for (const rules of [2, 3]) {
        const cell = {
          name: `demo-${course}-r${rules}-${pacing}-${from}-off`,
          course,
          fps: pacing,
          rules,
          commit: 'a'.repeat(40),
          settings: {
            courses: course,
            seeds: String(count),
            'seed-start': String(from),
            ablate,
            fps: pacing,
            learning: 'off',
            candidate: 'off',
            riders: '8',
            rules: String(rules),
            difficulty: 'normal',
            senses: 'on',
            map: 'on',
            json: true,
            'save-baseline': 'baseline.json',
            mind: 'built',
            knows: 'saw',
            teach: 'strikes',
          },
          rows: Array.from({ length: count }, (_, i) => {
            const { on, off } = falls({ seed: from + i, i, rules, fps: pacing, course })
            const arms = ablate.split(',').map((arm) => [arm, { falls: off, riders: 8 }])
            return {
              seed: from + i,
              v2: { falls: 12, riders: 8 },
              mind: { falls: on, riders: 8 },
              ...Object.fromEntries(arms),
            }
          }),
        }
        if (change(cell) === false) continue
        const { settings, rows } = cell
        const average = (key) => ({
          fallsPerHeat: thousandth(rows.reduce((s, r) => s + (r[key]?.falls ?? 0), 0) / rows.length),
        })
        const given = ['seeds', 'seed-start', 'rules', 'fps', 'courses', 'ablate']
        const files = {
          'measure.json': {
            commit: cell.commit,
            plan: { id: 'demo-' + course },
            cell: { name: cell.name, label: 'held', args: given.flatMap((k) => ['--' + k, settings[k]]) },
          },
          'report.json': {
            control: rules === 2 ? 'v2' : 'v3',
            settings,
            seeds: rows.map((r) => r.seed),
            report: [
              {
                course,
                seeds: rows.length,
                mind: average('mind'),
                ablations: Object.fromEntries(
                  settings.ablate.split(',').map((arm) => [arm, { off: average(arm) }]),
                ),
              },
            ],
          },
          'baseline.json': { key: 'k', baseline: [rows] },
        }
        after(files, cell)
        mkdirSync(join(folder, cell.name))
        for (const [file, value] of Object.entries(files))
          if (value !== null)
            writeFileSync(
              join(folder, cell.name, file),
              typeof value === 'string' ? value : JSON.stringify(value),
            )
      }
  return folder
}

const run = (folder, ...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, folder, ...args], {
    encoding: 'utf8',
  })
  return { status, stdout, stderr }
}
const check = (folder, ...args) => run(folder, '--from', String(FROM), ...args)
const json = (result) => JSON.parse(result.stdout)
const first = (cell) => cell.rules === 2 && cell.fps === 'unpaced'

test('the generator is xoshiro128**', () => {
  // By hand from the state 1, 2, 3, 4: 2 * 5 turned left by 7, times 9, is 11520.
  const next = xoshiro128(1, 2, 3, 4)
  assert.deepEqual([next(), next(), next()], [11520, 0, 5927040])
})

test('two seeds give the mean and the interval worked out by hand', (t) => {
  // Differences -2 and -3 on the first seed, 0 and 1 on the second: -4 over 4 pairs. A resample draws
  // the first seed twice, one of each, or the second twice: sums -10, -4 and 2, a quarter, a half and a
  // quarter of the time. The ends are therefore -10 / 4 and 2 / 4.
  const falls = ({ i, rules }) =>
    [
      { on: rules === 2 ? 3 : 2, off: 5 },
      { on: rules === 2 ? 4 : 6, off: rules === 2 ? 4 : 5 },
    ][i]
  const folder = results(t, { count: 2, falls })
  const { status, stdout } = check(folder, '--seeds', '2', '--json')
  assert.equal(status, 2)
  const { pacings, verdict } = JSON.parse(stdout)
  assert.equal(verdict, null)
  assert.deepEqual(
    pacings.map((p) => p.fps),
    ['unpaced', '30'],
  )
  for (const p of pacings) {
    assert.deepEqual([p.seeds, p.pairs, p.sum, p.mean], [2, 4, -4, -1])
    assert.deepEqual(p.interval, [-2.5, 0.5])
    assert.deepEqual(p.alone, [
      { rules: 2, pairs: 2, sum: -2, mean: -1 },
      { rules: 3, pairs: 2, sum: -2, mean: -1 },
    ])
    // Seed means -2.5 and 0.5: their standard error is 1.5.
    near(p.normal[0], -3.94)
    near(p.normal[1], 1.94)
    assert.equal(p.normalFar, true)
  }
  const text = check(folder, '--seeds', '2').stdout
  assert.match(
    text,
    /unpaced: 2 seeds, 4 pairs\n {4}mean -1 \(sum -4 over 4\)\n {4}95% interval -2\.5 to 0\.5\n/,
  )
  assert.match(text, /WARNING: an end of the normal approximation is more than 0\.05/)
})

test('the resamples draw seeds and take both pairs of each', (t) => {
  // Both pairs of a seed are equal, so 200 pairs hold only what 100 say.
  const folder = results(t, { falls: ({ i }) => ({ on: 10 + ((i * 37) % 9), off: 15 }) })
  const [p] = json(check(folder, '--json')).pacings
  const values = Array.from({ length: 100 }, (_, i) => ((i * 37) % 9) - 5)
  const mean = values.reduce((s, x) => s + x, 0) / 100
  const deviation = Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / 99)
  const bySeed = (2 * 1.96 * deviation) / Math.sqrt(100)
  const byPair = (2 * 1.96 * deviation) / Math.sqrt(200)
  const width = p.interval[1] - p.interval[0]
  near(p.mean, mean)
  near(p.normal[1] - p.normal[0], bySeed, 1e-9)
  near(width / bySeed, 1, 0.06)
  assert.ok(width / byPair > 1.3, `the interval is ${width / byPair} times that of single pairs`)
  assert.equal(p.normalFar, false)
})

test('pairs of a seed that cancel leave an interval without width', () => {
  const p = pairedInterval(Array.from({ length: 100 }, (_, i) => [i % 7, -(i % 7)]))
  assert.deepEqual([p.sum, p.mean, ...p.interval], [0, 0, 0, 0])
  assert.equal(p.belowZero, false)
})

test('swapping on and off mirrors the mean, and a folder gives the same bytes twice', (t) => {
  const folder = results(t, { courses: ['rising-wolf', 'garden-wall'] })
  const once = [check(folder), check(folder, '--json')]
  assert.deepEqual([check(folder), check(folder, '--json')], once)
  const swapped = results(t, {
    falls: (heat) => {
      const { on, off } = helps(heat)
      return { on: off, off: on }
    },
  })
  const [a] = json(once[1]).pacings
  const [b] = json(check(swapped, '--json')).pacings
  assert.equal(b.sum, -a.sum)
  assert.equal(b.mean, -a.mean)
})

test('the mark passes below zero at both pacings, and exits 0', (t) => {
  const { status, stdout, stderr } = check(results(t))
  assert.equal(status, 0, stderr)
  assert.doesNotMatch(stdout, /INFORMATION/)
  assert.match(stdout, /unpaced: 100 seeds, 200 pairs/)
  assert.match(stdout, /30 fps: 100 seeds, 200 pairs/)
  assert.match(stdout, /\nPASS: /)
})

test('an upper end above zero or at zero at one pacing alone misses, and exits 1', (t) => {
  for (const at of ['unpaced', '30']) {
    const noisy = results(t, {
      falls: (heat) => (heat.fps === at ? { on: heat.i % 2 ? 14 : 8, off: 11 } : helps(heat)),
    })
    const { status, stdout } = check(noisy)
    assert.equal(status, 1)
    assert.match(stdout, /\nMISS: /)
    const level = results(t, { falls: (heat) => (heat.fps === at ? { on: 11, off: 11 } : helps(heat)) })
    const result = check(level, '--json')
    assert.equal(result.status, 1)
    const { verdict, pacings } = json(result)
    assert.equal(verdict, 'MISS')
    assert.deepEqual(pacings.find((p) => p.fps === at).interval, [0, 0])
    assert.equal(pacings.find((p) => p.fps !== at).belowZero, true)
  }
})

test('other courses are printed and never change the verdict', (t) => {
  const courses = ['rising-wolf', 'garden-wall']
  const worse = (course) => (heat) => (heat.course === course ? { on: 20, off: 11 } : helps(heat))
  const passed = check(results(t, { courses, falls: worse('garden-wall') }), '--json')
  assert.equal(passed.status, 0, passed.stderr)
  const { also } = json(passed)
  assert.equal(also[0].course, 'garden-wall')
  assert.equal(also[0].pacings[0].mean, 9)
  assert.deepEqual(also[1], { course: 'numa-woods', absent: true })
  assert.equal(check(results(t, { courses, falls: worse('rising-wolf') })).status, 1)

  // A fault in one of them takes the place of its figures.
  const change = (cell) => {
    if (cell.course === 'garden-wall' && cell.fps === '30') cell.commit = 'b'.repeat(40)
  }
  const { status, stdout } = check(results(t, { courses, change }))
  assert.equal(status, 0)
  assert.match(stdout, /garden-wall \(beside it, never judged\)\n {2}unpaced: 100 seeds/)
  assert.match(stdout, /30 fps: NOT COMPUTED\. .*was raced by commit a+ and cell .* by commit b+/)
})

test('60 frames, other arms and other courses are passed over and listed', (t) => {
  const folder = results(t, {
    courses: ['rising-wolf', 'logan-pass'],
    fps: ['unpaced', '60', '30'],
    ablate: 'trunks,placebo',
    falls: (heat) => (heat.fps === '60' ? { on: 90, off: 1 } : helps(heat)),
  })
  mkdirSync(join(folder, '.part-x'))
  writeFileSync(join(folder, 'notes.txt'), '')
  const { status, stdout, stderr } = check(folder)
  assert.equal(status, 0, stderr)
  const over = stdout.slice(stdout.indexOf('Passed over:'))
  assert.match(over, /rising-wolf-r2-60-900001-off: 60 fps/)
  assert.match(over, /logan-pass-r2-30-900001-off: course logan-pass/)
  assert.match(over, /rising-wolf-r2-30-900001-off: only its other arms: placebo/)
  assert.match(over, /\.part-x: hidden/)
  assert.match(over, /notes\.txt: not a folder/)
})

test('a block that is not held out, or of another size, is information only', (t) => {
  const low = results(t, { from: 20001 })
  const { status, stdout } = run(low, '--from', '20001')
  assert.equal(status, 2)
  assert.match(stdout, /^INFORMATION ONLY, NOT A REGISTERED BLOCK\n/)
  assert.match(stdout, /95% interval/)
  assert.doesNotMatch(stdout, /PASS|MISS/)

  const short = check(results(t, { count: 12 }), '--seeds', '12')
  assert.equal(short.status, 2)
  assert.match(short.stdout, /^INFORMATION ONLY, NOT A REGISTERED BLOCK\n {2}12 seeds/)
  assert.match(short.stdout, /12 seeds, 24 pairs/)
})

test('another arm or judged course is information only', (t) => {
  const folder = results(t, { courses: ['rising-wolf', 'garden-wall'], ablate: 'trunks,placebo' })
  for (const args of [
    ['--arm', 'placebo'],
    ['--course', 'garden-wall'],
  ]) {
    const { status, stdout, stderr } = check(folder, ...args)
    assert.equal(status, 2, stderr)
    assert.match(stdout, /^INFORMATION ONLY, NOT A REGISTERED BLOCK\n/)
  }
})

const only = (edit) => ({
  change: (cell) => {
    if (first(cell)) edit(cell)
  },
})
const setting = (key, value) => only((cell) => (cell.settings[key] = value))
const refusals = [
  [
    'a seed under one rule set and not the other',
    only((cell) => cell.rows.splice(4, 1)),
    /seed 900005 was raced under rules 3 and not under rules 2/,
  ],
  [
    'a seed with learning on and not off',
    only((cell) => delete cell.rows[2].trunks),
    /no heat with learning off for seed 900003/,
  ],
  [
    'a seed with learning off and not on',
    only((cell) => delete cell.rows[2].mind),
    /no heat with learning on for seed 900003/,
  ],
  ['fewer seeds', { count: 99 }, /seed 900100 of the block 900001 to 900100 is missing/],
  ['more seeds', { count: 101 }, /seed 900101 is outside the block 900001 to 900100/],
  ['a seed twice', only((cell) => (cell.rows[1] = cell.rows[0])), /seed 900001 is there twice/],
  [
    'a seed outside the block',
    only((cell) => (cell.rows[0].seed = 900500)),
    /seed 900500 is outside the block 900001 to 900100/,
  ],
  ['a missing pacing', { fps: ['unpaced'] }, /rising-wolf, 30 fps: no cell has this pacing/],
  [
    'a missing rule set',
    { change: (cell) => cell.rules === 2 },
    /seed 900001 was raced under rules 2 and not under rules 3/,
  ],
  ['no cell of the judged course', { courses: ['garden-wall'] }, /no cell of .* races rising-wolf/],
  ['no cell with the arm', { ablate: 'placebo' }, /races rising-wolf with the arm trunks/],
  [
    'cells of different commits',
    only((cell) => (cell.commit = 'b'.repeat(40))),
    /by commit a+ and cell .*-r2-unpaced-.* by commit b+/,
  ],
  ['no commit', only((cell) => (cell.commit = 'main')), /does not name its commit/],
  ['another difficulty', setting('difficulty', 'none'), /raced --difficulty none/],
  ['another field size', setting('riders', '4'), /raced --riders 4/],
  ['another mind', setting('knows', 'own'), /raced --knows own/],
  ['a setting the rule does not know', setting('payoffs', 'on'), /does not know: payoffs on/],
  [
    'a pair with two field sizes',
    only((cell) => (cell.rows[0].trunks.riders = 7)),
    /seed 900001, learning off: a field of 7, not 8/,
  ],
  ['a cell of several courses', setting('courses', 'rising-wolf,garden-wall'), /raced several courses/],
  ['another rule set', setting('rules', '4'), /raced rules 4/],
  ['an unknown pacing', setting('fps', '45'), /unknown pacing: 45/],
  ...[-1, 1.5, '9', null].map((falls) => [
    `falls of ${JSON.stringify(falls)}`,
    only((cell) => (cell.rows[0].mind.falls = falls)),
    /seed 900001, learning on: .* is not a count of falls/,
  ]),
  ...['measure.json', 'report.json', 'baseline.json'].flatMap((file) =>
    [null, '{"half'].map((value) => [
      `${file} ${value === null ? 'missing' : 'cut short'}`,
      {
        after: (files, cell) => {
          if (first(cell)) files[file] = value
        },
      },
      new RegExp(`cannot read ${file} of cell demo-rising-wolf-r2-unpaced`),
    ]),
  ),
  [
    'a cell in a folder of another name',
    {
      after: (files, cell) => {
        if (first(cell)) files['measure.json'].cell.name = 'other'
      },
    },
    /holds the cell other/,
  ],
  [
    'settings that differ from measure.json',
    {
      after: (files, cell) => {
        if (first(cell)) files['measure.json'].cell.args[5] = '3'
      },
    },
    /raced --rules 2, not 3/,
  ],
  [
    'a report of other seeds',
    {
      after: (files, cell) => {
        if (first(cell)) files['report.json'].seeds.reverse()
      },
    },
    /reports other seeds than it saved/,
  ],
  [
    'a report of other falls',
    {
      after: (files, cell) => {
        if (first(cell)) files['report.json'].report[0].ablations.trunks.off.fallsPerHeat = 12
      },
    },
    /reports 12 falls a heat with learning off/,
  ],
]
test('no verdict on anything but the registered shape', { concurrency: 4 }, async (t) => {
  const refused = refusals.map(([name, options, message]) =>
    t.test(name, async (t) => {
      const args = [script, results(t, options), '--from', String(FROM)]
      const error = await promisify(execFile)(process.execPath, args).then(
        () => assert.fail('it exited 0'),
        (error) => error,
      )
      assert.equal(error.code, 2)
      assert.equal(error.stdout, '')
      assert.match(error.stderr, /^No verdict: /)
      assert.match(error.stderr, message)
    }),
  )
  await Promise.all(refused)
})

test('no verdict: a command that is not complete', (t) => {
  const folder = results(t, { count: 2 })
  for (const [args, message] of [
    [[folder], /--from is not given/],
    [[folder, '--from', '9e5'], /--from must be a whole number/],
    [[folder, '--from', '900001', '--seeds', '1'], /--seeds must be a whole number of 2 or more/],
    [[folder, '--from', '900001', '--arm', 'v2'], /--arm v2 is not an arm/],
    [[folder, '--from', '900001', '--form'], /--form/],
    [[join(folder, 'none'), '--from', '900001'], /cannot read the folder/],
  ]) {
    const { status, stderr } = run(...args)
    assert.equal(status, 2)
    assert.match(stderr, message)
  }
  const { status, stdout } = run(folder, '--json')
  assert.equal(status, 2)
  assert.deepEqual(Object.keys(JSON.parse(stdout)), ['verdict', 'fault'])
})
