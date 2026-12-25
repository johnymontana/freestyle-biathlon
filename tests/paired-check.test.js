// The second computation of the on-against-off interval, from small made-up result folders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  answer,
  pairedCheck,
  pairedInterval,
  splitMix32,
  xoshiro128,
} from '../scripts/relate/paired-check.mjs'
// The tool imports nothing of the repository but two guards that work out no mark. These tests take the plan
// code, to build the cells that the workflow would race.
import { fillPlan } from '../scripts/relate/fill-plan.mjs'
import { checkPlan, planCells } from '../scripts/relate/measure-plan.mjs'

const script = fileURLToPath(new URL('../scripts/relate/paired-check.mjs', import.meta.url))
const FROM = 900001
const near = (a, b, within = 1e-12) =>
  assert.ok(Math.abs(a - b) <= within, `${a} is not within ${within} of ${b}`)
const thousandth = (v) => Math.round(v * 1000) / 1000
// A heat with this many falls. Falls at trees are counted beside all falls, and are fewer.
const heat = (falls, trunksKnown) => {
  const tree = Array.from({ length: Math.min(falls, 3) }, () => 0)
  const edge = Array.from({ length: falls - tree.length }, () => 0)
  return { falls, fallsByCause: { tree, edge }, treeFalls: tree.length, riders: 8, trunksKnown }
}
// As compare.mjs makes the key of a baseline.json: from the settings and the seeds, whatever the arms.
const keyOf = ({ ablate, split, json, 'save-baseline': file, ...settings }) =>
  createHash('sha256')
    .update(JSON.stringify(Object.entries(settings).sort()))
    .digest('hex')
// The keys of the code, as the ledger and measure.json name them.
const keysOf = { code: 'c'.repeat(64), race: 'd'.repeat(64) }
// A heat of minds counts the turns they took. One of the control has no such count.
// Beside it stands what went wrong in the engine, which is nothing.
const worked = { errors: 0, recordsUnread: 0, late: 0, missed: 0 }
const minded = (falls, trunksKnown) => ({ ...heat(falls, trunksKnown), turns: 2400, ...worked })
// Learning saves a fall in most heats and costs one in some.
const helps = ({ seed, rules }) => ({ on: 9 + ((seed * 7 + rules) % 3), off: 11 })

// Writes a folder as fetch-measure.mjs leaves it: rules 2 and 3 at each pacing and each start, a cell for
// each entry of `courses`, all of one plan. An entry with commas makes a cell of several courses, as older
// plans had. `starts` are the first seeds of the blocks, and `blocks` what the plan says of them. `falls`
// gives the falls of a pair. Only the arm trunks learns of no tree: any other arm races what the mind does.
// `change(cell)` edits what one cell holds, before its report is made from it (`rows` are the heats of its
// first course), and `after(files)` edits the three files. No heat is raced: the seeds are labels.
function results(t, options = {}) {
  const {
    courses = ['rising-wolf'],
    from = FROM,
    starts = [from],
    count = 100,
    blocks = starts.map((start, i) => ({ label: 'held-' + (i + 1), start })),
    fps = ['unpaced', '30'],
    ablate = 'trunks',
    falls = helps,
    change = () => {},
    after = () => {},
    folder = mkdtempSync(join(tmpdir(), 'paired-check-')),
    id = 'demo',
  } = options
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  writeFileSync(join(folder, 'README.txt'), 'Made-up rows. No heat was raced: the seeds are labels.\n')
  for (const course of courses)
    for (const pacing of fps)
      for (const rules of [2, 3])
        for (const [at, start] of starts.entries()) {
          const heats = course.split(',').map((course) =>
            Array.from({ length: count }, (_, i) => {
              const { on, off } = falls({ seed: start + i, i, rules, fps: pacing, course })
              const mind = minded(on, { crashed: 1, saw: 2 })
              const trunks = minded(off, null)
              const arms = ablate.split(',').map((arm) => [arm, arm === 'trunks' ? trunks : { ...mind }])
              return {
                seed: start + i,
                v2: heat(12, null),
                mind,
                ...Object.fromEntries(arms),
              }
            }),
          )
          const cell = {
            name: `${id}-r${rules}-${pacing}-${course}-${start}-off`,
            course,
            fps: pacing,
            rules,
            start,
            commit: 'a'.repeat(40),
            settings: {
              courses: course,
              seeds: String(count),
              'seed-start': String(start),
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
            heats,
            rows: heats[0],
          }
          if (change(cell) === false) continue
          const { settings } = cell
          const arms = settings.ablate?.split(',') ?? []
          const average = (rows, key) => ({
            fallsPerHeat: thousandth(rows.reduce((s, r) => s + (r[key]?.falls ?? 0), 0) / rows.length),
          })
          const given = ['seeds', 'seed-start', 'rules', 'fps', 'courses', 'ablate', 'split', 'learning']
          const files = {
            'measure.json': {
              commit: cell.commit,
              ...keysOf,
              plan: {
                id,
                blocks: structuredClone(blocks),
                seeds: count,
                rules: [2, 3],
                fps: fps.map((f) => (f === 'unpaced' ? f : Number(f))),
                courses: courses.flatMap((course) => course.split(',')),
                ablate: ablate.split(','),
                split: settings.split?.split(','),
                flags: { learning: settings.learning },
              },
              cell: {
                name: cell.name,
                label: blocks[at].label,
                args: given.filter((k) => settings[k] !== undefined).flatMap((k) => ['--' + k, settings[k]]),
              },
            },
            'report.json': {
              control: rules === 2 ? 'v2' : 'v3',
              settings,
              seeds: cell.rows.map((r) => r.seed),
              report: settings.courses.split(',').map((course, i) => ({
                course,
                seeds: heats[i].length,
                mind: average(heats[i], 'mind'),
                ablations: Object.fromEntries(arms.map((arm) => [arm, { off: average(heats[i], arm) }])),
              })),
            },
            'baseline.json': { key: keyOf(settings), baseline: heats },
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

// The command's exit code and output, without a process of its own.
const run = (...argv) => answer(argv)
const spawned = (...argv) =>
  new Promise((resolve) =>
    execFile(process.execPath, [script, ...argv], (error, stdout, stderr) =>
      resolve({ status: error ? error.code : 0, stdout, stderr }),
    ),
  )
const refused = ({ status, stdout, stderr }, message) => {
  assert.match(stderr, message)
  assert.match(stderr, /^No verdict: /)
  assert.deepEqual([status, stdout], [2, ''])
}
const check = (folder, ...args) => run(folder, '--from', String(FROM), ...args)
const json = (result) => JSON.parse(result.stdout)
// The figures themselves.
const direct = (folder, given) =>
  pairedCheck(folder, {
    from: FROM,
    count: 100,
    arm: 'trunks',
    course: 'rising-wolf',
    also: ['garden-wall', 'numa-woods'],
    ...given,
  })
const total = (falls, fps, course = 'rising-wolf', from = FROM) => {
  let sum = 0
  for (let i = 0; i < 100; i++)
    for (const rules of [2, 3]) {
      const { on, off } = falls({ seed: from + i, i, rules, fps, course })
      sum += on - off
    }
  return sum
}
const first = (cell) => cell.rules === 2 && cell.fps === 'unpaced'

test('the generator is xoshiro128**', () => {
  // By hand from the state 1, 2, 3, 4: 2 * 5 turned left by 7, times 9, is 11520.
  const next = xoshiro128(1, 2, 3, 4)
  assert.deepEqual([next(), next(), next()], [11520, 0, 5927040])
})

test('SplitMix32 fills the state from the registered seed', () => {
  // Worked out by a separate program in Python.
  const fill = splitMix32(20261223)
  assert.deepEqual([fill(), fill(), fill(), fill()], [701597248, 461220295, 401030923, 3121424262])
})

test('the ends are the 250th smallest and the 250th largest of 10,000 resamples', () => {
  // The same Python program gave these ends. Its resampled sums about the lower end, from the 248th, are
  // -15096, -15090, -15087, -15082 and -15073, and about the upper, from the 9,749th, -2562, -2560, -2550,
  // -2545 and -2544: no neighbour is equal, so a step to either side shows.
  const pairs = Array.from({ length: 100 }, (_, i) => [((i * i * 37) % 1009) - 600, ((i * 53) % 211) - 100])
  const p = pairedInterval(pairs)
  assert.equal(p.sum, -8801)
  assert.deepEqual(p.interval, [-15087 / 200, -2550 / 200])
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

test('swapping on and off mirrors the mean and the interval, and every interval starts anew', (t) => {
  const [a, paced] = json(check(results(t), '--json')).pacings
  // The falls do not depend on the pacing here, so the intervals may not either.
  assert.deepEqual({ ...paced, fps: 'unpaced' }, a)
  const swapped = results(t, {
    falls: (heat) => {
      const { on, off } = helps(heat)
      return { on: off, off: on }
    },
  })
  const [b] = json(check(swapped, '--json')).pacings
  assert.equal(b.sum, -a.sum)
  assert.equal(b.mean, -a.mean)
  assert.deepEqual(b.interval, [-a.interval[1], -a.interval[0]])
})

test('a folder gives the same bytes twice, and the command prints and exits as the checks here read it', async (t) => {
  const from = ['--from', String(FROM)]
  const good = results(t, { courses: ['rising-wolf', 'garden-wall'] })
  const level = results(t, { falls: () => ({ on: 11, off: 11 }) })
  const crash = results(t, { after: (files) => (files['measure.json'].plan.ablate = 'trunks') })
  const commands = [
    [0, good, ...from],
    [0, good, ...from, '--json'],
    [1, level, ...from],
    [2, good, ...from, '--arm', 'placebo'],
    [2, good],
    [2, crash, ...from],
  ]
  const printed = await Promise.all(commands.map(([, ...argv]) => spawned(...argv)))
  for (const [i, [status, ...argv]] of commands.entries()) {
    const result = printed[i]
    assert.equal(result.status, status, result.stderr)
    const answered = run(...argv)
    // The lines of a stack below the first say who called.
    if (argv[0] === crash) for (const r of [result, answered]) r.stderr = r.stderr.split('\n')[0]
    assert.deepEqual(result, answered)
  }
  // Exit 1 would read as a miss.
  refused(check(crash), /TypeError/)
})

test('the mean is not rounded', () => {
  assert.equal(pairedInterval([[-1], [0], [0]]).mean, -1 / 3)
})

test('an upper end one fall below zero is below zero', () => {
  // Four seeds of a hundred with one fall less: the smallest step that 200 pairs can make.
  const p = pairedInterval(Array.from({ length: 100 }, (_, i) => [i < 4 ? -1 : 0, 0]))
  assert.deepEqual([p.interval[1], p.belowZero], [-1 / 200, true])
})

test('the verdict is that of the bootstrap, not of the normal approximation', (t) => {
  // A few heats with many falls less, or more, pull the two upper ends to different sides of zero.
  for (const [few, others, much, little, upper, verdict] of [
    [8, 31, -11, 1, -0.01, 'PASS'],
    [8, 88, 6, -1, 0.01, 'MISS'],
  ]) {
    const difference = (i) => (i < few ? much : i < few + others ? little : 0)
    const folder = results(t, { falls: ({ i }) => ({ on: 20 + difference(i), off: 20 }) })
    const result = check(folder, '--json')
    for (const p of json(result).pacings) {
      assert.equal(p.interval[1], upper)
      assert.ok(p.normal[1] * upper < 0, `the normal upper end is ${p.normal[1]}`)
    }
    assert.equal(json(result).verdict, verdict)
    assert.equal(result.status, verdict === 'PASS' ? 0 : 1)
    assert.match(
      check(folder).stdout,
      new RegExp(`\\n${verdict}: the upper end is ${upper} unpaced and ${upper} 30 fps,`),
    )
  }
})

test('the mark passes below zero at both pacings, and exits 0', (t) => {
  const { status, stdout, stderr } = check(results(t))
  assert.equal(status, 0, stderr)
  assert.doesNotMatch(stdout, /INFORMATION/)
  assert.match(stdout, /\ncommit a{40}\n/)
  assert.match(stdout, /unpaced: 100 seeds, 200 pairs/)
  assert.match(stdout, /30 fps: 100 seeds, 200 pairs/)
  assert.match(stdout, /\nPASS: /)
})

test('an upper end above zero or at zero at one pacing alone misses, and exits 1', (t) => {
  for (const at of ['unpaced', '30']) {
    // Three falls more in one heat and four fewer in the next: a mean below zero that proves nothing.
    const noisy = check(
      results(t, {
        falls: (heat) => (heat.fps === at ? { on: heat.i % 2 ? 14 : 7, off: 11 } : helps(heat)),
      }),
      '--json',
    )
    assert.equal(noisy.status, 1)
    const unclear = json(noisy).pacings.find((p) => p.fps === at)
    assert.equal(json(noisy).verdict, 'MISS')
    assert.equal(unclear.mean, -0.5)
    assert.ok(unclear.interval[1] > 0, `the upper end is ${unclear.interval[1]}`)
    const level = results(t, { falls: (heat) => (heat.fps === at ? { on: 11, off: 11 } : helps(heat)) })
    const result = check(level, '--json')
    assert.equal(result.status, 1)
    const { verdict, pacings } = json(result)
    assert.equal(verdict, 'MISS')
    assert.deepEqual(pacings.find((p) => p.fps === at).interval, [0, 0])
    assert.equal(pacings.find((p) => p.fps !== at).belowZero, true)
  }
})

test('rules 2 and rules 3 are judged as one sample, not each alone', (t) => {
  // Every seed has the same difference, so each interval is a point. Rules `level` alone would miss and the
  // other rules alone would pass. The mean of the two decides, at both pacings or at one of them.
  for (const level of [2, 3])
    for (const [others, own, at, verdict] of [
      [-4, 0, ['unpaced', '30'], 'PASS'],
      [-1, 3, ['unpaced'], 'MISS'],
      [-1, 3, ['30'], 'MISS'],
    ]) {
      const falls = (heat) =>
        at.includes(heat.fps) ? { on: 9 + (heat.rules === level ? own : others), off: 9 } : helps(heat)
      const result = check(results(t, { falls }), '--json')
      const { verdict: said, pacings } = json(result)
      assert.deepEqual([said, result.status], [verdict, verdict === 'PASS' ? 0 : 1])
      const mean = (others + own) / 2
      for (const p of pacings.filter(({ fps }) => at.includes(fps))) {
        assert.deepEqual([p.mean, ...p.interval, p.belowZero], [mean, mean, mean, verdict === 'PASS'])
        assert.deepEqual(
          p.alone.map((a) => a.mean),
          level === 2 ? [own, others] : [others, own],
        )
      }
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
    if (cell.course === 'garden-wall' && cell.fps === '30') cell.settings.knows = 'own'
  }
  const { status, stdout } = check(results(t, { courses, change }))
  assert.equal(status, 0)
  assert.match(stdout, /garden-wall \(beside it, never judged\)\n {2}unpaced: 100 seeds/)
  assert.match(stdout, /30 fps: NOT COMPUTED\. cell .*-garden-wall-.* raced --knows own, and the rule is/)
})

test('every cell of the folder is of one commit and one plan, read or not', (t) => {
  // Two blocks of the plan, the second without the arm, three courses and all pacings.
  const starts = [FROM, FROM + 100]
  const blocks = [
    { label: 'held-1', start: FROM },
    { label: 'held-2', start: FROM + 100, ablate: [] },
  ]
  const change = ({ start, settings }) => {
    if (start !== FROM) delete settings.ablate
  }
  const made = {}
  const after = (files, cell) => (made[cell.name] = files['measure.json'])
  const courses = ['rising-wolf', 'garden-wall', 'logan-pass']
  const fps = ['unpaced', '60', '30']
  const folder = results(t, { starts, blocks, change, after, courses, fps })
  assert.equal(check(folder).status, 0)
  const edits = [
    [(m) => (m.commit = 'b'.repeat(40)), /raced by commit (a|b)+ and cell .* by commit (?!\1+$)/m],
    [(m) => (m.plan.purpose = 'another'), /hold different plans under the id demo/],
    [(m) => (m.code = 'e'.repeat(64)), /are of one commit and have different code keys/],
    [(m) => (m.race = 'e'.repeat(64)), /are of one commit and have different code keys/],
  ]
  // One cell of each kind that is printed or passed over. The first is the first of the folder.
  for (const cell of [
    `r2-30-garden-wall-${FROM}`,
    `r3-unpaced-garden-wall-${FROM}`,
    `r2-60-garden-wall-${FROM}`,
    `r2-unpaced-logan-pass-${FROM + 100}`,
    `r3-30-rising-wolf-${FROM + 100}`,
  ]) {
    const name = `demo-${cell}-off`
    const file = join(folder, name, 'measure.json')
    for (const [edit, message] of edits) {
      const own = structuredClone(made[name])
      edit(own)
      writeFileSync(file, JSON.stringify(own))
      const result = check(folder)
      refused(result, message)
      assert.match(result.stderr, new RegExp(`cell ${name} `))
    }
    writeFileSync(file, JSON.stringify(made[name]))
  }
  assert.equal(check(folder).status, 0)
})

// A folder with one cell of each kind that the tool reads: judged, printed beside it, and passed over for its
// pacing, for its course and for having no arm. The fault is planted in each in turn, at both rule sets.
function eachKind(t, plant) {
  const starts = [FROM, FROM + 10]
  const blocks = starts.map((start, i) => ({ label: 'held-' + i, start, ...(i && { ablate: [] }) }))
  const made = {}
  const folder = results(t, {
    ...{ starts, blocks, count: 10, fps: ['unpaced', '60', '30'] },
    courses: ['rising-wolf', 'garden-wall', 'logan-pass'],
    change: ({ start, settings, heats }) => {
      if (start === FROM) return
      delete settings.ablate
      for (const row of heats[0]) delete row.trunks
    },
    after: (files, cell) => (made[cell.name] = structuredClone(files)),
  })
  const ask = () => check(folder, '--seeds', '10')
  const sound = ask()
  assert.match(sound.stdout, /^INFORMATION ONLY/, sound.stderr)
  for (const rules of [2, 3])
    for (const [cell, arm] of [
      [`unpaced-rising-wolf-${FROM}`, true],
      [`30-rising-wolf-${FROM}`, true],
      [`unpaced-garden-wall-${FROM}`, true],
      [`30-garden-wall-${FROM}`, true],
      [`60-rising-wolf-${FROM}`, true],
      [`60-garden-wall-${FROM}`, true],
      [`30-logan-pass-${FROM}`, true],
      [`30-rising-wolf-${FROM + 10}`, false],
      [`unpaced-logan-pass-${FROM + 10}`, false],
    ]) {
      const name = `demo-r${rules}-${cell}-off`
      const write = (files) => {
        for (const file of ['measure.json', 'baseline.json'])
          writeFileSync(join(folder, name, file), JSON.stringify(files[file]))
      }
      plant({
        ...{ name, arm },
        refuses: (edit, message) => {
          const files = structuredClone(made[name])
          edit(files)
          write(files)
          const result = ask()
          refused(result, message)
          // One plain line that names the cell.
          assert.match(result.stderr, new RegExp(`^No verdict: cell ${name}[ ,].*\\n$`))
        },
      })
      write(made[name])
    }
  assert.deepEqual(ask(), sound)
}

test('every cell has both keys of its code, whether it is read or not', (t) => {
  eachKind(t, ({ refuses }) => {
    for (const key of ['code', 'race'])
      for (const edit of [
        (m) => delete m[key],
        (m) => (m[key] = null),
        (m) => (m[key] = 'zzz'),
        (m) => (m[key] = 'g'.repeat(64)),
        (m) => (m[key] = m[key].slice(1)),
        (m) => (m[key] = m[key] + '0'),
        (m) => (m[key] = m[key].toUpperCase()),
        (m) => (m[key] = [m[key]]),
      ])
        refuses(
          ({ 'measure.json': m }) => edit(m),
          new RegExp(` has no ${key} key of 64 hex digits in its measure\\.json$`, 'm'),
        )
  })
})

test('keys that every cell lacks, or that are the same nonsense in every cell, leave no verdict', (t) => {
  for (const [edit, missing] of [
    [(m) => ['code', 'race'].forEach((key) => delete m[key]), 'code'],
    [(m) => delete m.code, 'code'],
    [(m) => delete m.race, 'race'],
    [(m) => (m.code = m.race = 'zzz'), 'code'],
    [(m) => (m.code = 'zzz'), 'code'],
    [(m) => (m.race = 'zzz'), 'race'],
    [(m) => (m.race = ''), 'race'],
    [(m) => (m.race = m.commit), 'race'],
  ])
    refused(
      check(results(t, { after: (files) => edit(files['measure.json']) })),
      new RegExp(`cell demo-r2-30-rising-wolf-900001-off has no ${missing} key of 64 hex digits`),
    )
})

test('a heat in which the minds took no turn leaves no verdict, in any cell', (t) => {
  eachKind(t, ({ arm, refuses }) => {
    for (const column of arm ? ['mind', 'trunks'] : ['mind'])
      for (const [edit, said] of [
        [(heat) => (heat.turns = 0), '0'],
        [(heat) => delete heat.turns, 'no'],
        [(heat) => (heat.turns = null), 'null'],
        [(heat) => (heat.turns = '2400'), '"2400"'],
        [(heat) => (heat.turns = -1), '-1'],
      ])
        // One heat of the cell is enough, and it is not the first.
        refuses(
          ({ 'baseline.json': b }) => edit(b.baseline[0][3][column]),
          new RegExp(`, seed \\d+4: the heat of ${column} counts ${said} turns, so it was raced without its`),
        )
  })
})

test('minds that took no turn in any heat leave no verdict', (t) => {
  for (const columns of [['mind'], ['trunks'], ['mind', 'trunks']]) {
    const change = ({ rows }) => {
      for (const row of rows) for (const column of columns) row[column].turns = 0
    }
    refused(
      check(results(t, { change })),
      new RegExp(`seed 900001: the heat of ${columns[0]} counts 0 turns, so it was raced without its minds`),
    )
  }
  // Every arm of a cell is a mind, whichever is asked for.
  const change = ({ rows }) => {
    rows[7].placebo.turns = 0
  }
  refused(
    check(results(t, { ablate: 'trunks,placebo', change })),
    /seed 900008: the heat of placebo counts 0/,
  )
})

test('a heat in which each mind took a single turn is read', (t) => {
  const plain = check(results(t))
  assert.equal(plain.status, 0, plain.stderr)
  const change = ({ rows }) => {
    for (const row of rows) for (const column of ['mind', 'trunks']) if (row[column]) row[column].turns = 1
  }
  // Only the count of turns above the verdict tells the two apart.
  const once = check(results(t, { change }))
  assert.match(plain.stdout, / 800 heats that have them: 1920000 turns, /)
  assert.match(once.stdout, / 800 heats that have them: 800 turns, /)
  assert.deepEqual({ ...once, stdout: once.stdout.replace(' 800 turns,', ' 1920000 turns,') }, plain)
})

test('a run whose engine failed leaves no verdict, in any cell', (t) => {
  const failed = { errors: 700, missed: 700, recordsUnread: 700 }
  const minds = ({ mind, trunks }) => [mind, trunks].filter(Boolean)
  refused(
    check(
      results(t, {
        change: ({ rows }) =>
          rows.forEach((row) => minds(row).forEach((heat) => Object.assign(heat, failed))),
      }),
    ),
    /cell demo-r2-30-rising-wolf-900001-off counts 70000 errors and 70000 unread decisions in the heats of mind, the first on seed 900001/,
  )
  eachKind(t, ({ arm, refuses }) => {
    for (const column of arm ? ['mind', 'trunks'] : ['mind'])
      for (const [edit, said] of [
        [(heat) => (heat.errors = 1), `counts 1 errors and 0 unread decisions in the heats of ${column}, `],
        [
          (heat) => (heat.recordsUnread = 3),
          `counts 0 errors and 3 unread decisions in the heats of ${column}, `,
        ],
        [(heat) => (heat.late = heat.missed = 1e5), 'counts 100000 late and 100000 missed decisions in the '],
        [(heat) => delete heat.errors, `has nothing for errors in the heat of ${column} on seed `],
        [(heat) => (heat.late = '0'), `has "0" for late in the heat of ${column} on seed `],
        [(heat) => (heat.missed = -1), `has -1 for missed in the heat of ${column} on seed `],
        [
          (heat) => (heat.recordsUnread = null),
          `has null for recordsUnread in the heat of ${column} on seed `,
        ],
      ])
        refuses(({ 'baseline.json': b }) => edit(b.baseline[0][3][column]), new RegExp(said))
  })
})

test('what an engine that worked counted stands above the verdict', (t) => {
  const change = ({ rows, rules, fps }) => {
    if (rules === 3 && fps === '30') Object.assign(rows[4].trunks, { late: 40, missed: 2 })
  }
  const folder = results(t, { change })
  assert.match(
    check(folder).stdout,
    /\n\nEngine of the minds, in all 800 heats that have them: 1920000 turns, 0 errors, 0 unread decisions, 40 late and 2 missed decisions\.\n\nPASS: /,
  )
  assert.deepEqual(json(check(folder, '--json')).engine, {
    ...{ heats: 800, turns: 1920000, errors: 0, recordsUnread: 0, late: 40, missed: 2 },
  })
})

test('a heat of the control has no turns, and is read', (t) => {
  // As compare.mjs saves it there is no count. A count of none would say the same.
  const plain = check(results(t))
  assert.equal(plain.status, 0, plain.stderr)
  const change = ({ rows }) => {
    for (const row of rows) {
      assert.equal('turns' in row.v2, false)
      row.v2.turns = row.seed % 2 ? 0 : null
    }
  }
  assert.deepEqual(check(results(t, { change })), plain)
})

test('cells of a second plan beside a whole first block leave no verdict', (t) => {
  const beside = (options) => {
    const folder = results(t)
    results(t, { folder, count: 2, ...options })
    return check(folder)
  }
  for (const id of ['other', 'an-other'])
    for (const options of [
      { ablate: 'placebo', from: FROM + 100 },
      { courses: ['garden-wall'] },
      { courses: ['logan-pass'] },
      { fps: ['60'], from: FROM + 100 },
    ])
      refused(
        beside({ id, ...options }),
        id === 'other'
          ? /cell demo-.* is of plan demo and cell other-.* of plan other$/m
          : /cell an-other-.* is of plan an-other and cell demo-.* of plan demo$/m,
      )
})

test('the off side is the arm asked for, wherever it stands among the arms', (t) => {
  // placebo learns, so it falls as the mind does and its difference is nought.
  for (const ablate of ['trunks,placebo', 'placebo,trunks', 'placebo,trunks,present']) {
    const folder = results(t, { ablate })
    const result = direct(folder)
    assert.equal(result.verdict, 'PASS')
    for (const { fps, sum } of result.pacings) assert.equal(sum, total(helps, fps))
    assert.deepEqual(
      direct(folder, { arm: 'placebo' }).pacings.map((p) => p.sum),
      [0, 0],
    )
  }
})

test('each course is read from the cells of its own', (t) => {
  // As planCells puts each course of a plan in a cell of its own. Each has falls of its own.
  const own = { 'logan-pass': 30, 'garden-wall': 10, 'rising-wolf': 11, 'numa-woods': 12 }
  const falls = (heat) => ({ on: helps(heat).on, off: own[heat.course] })
  const courses = Object.keys(own)
  const result = direct(results(t, { courses, falls, fps: ['unpaced', '60', '30'] }))
  assert.equal(result.verdict, 'PASS')
  for (const { course, pacings } of [result, ...result.also])
    for (const { fps, sum } of pacings) assert.equal(sum, total(falls, fps, course))
  const why = (cell) => result.passedOver.find(({ name }) => name === `demo-${cell}-${FROM}-off`)?.why
  assert.equal(why('r2-30-logan-pass'), 'course logan-pass')
  assert.equal(why('r2-60-rising-wolf'), '60 fps')
  assert.equal(why('r2-60-garden-wall'), '60 fps')
  assert.equal(why('r2-30-garden-wall'), undefined)
})

test('a folder of an older plan is refused by name', (t) => {
  // Older plans put all their courses in one cell. The judged run does not, so no such cell is read, even
  // when nobody asked for its courses.
  refused(
    check(results(t, { courses: ['rising-wolf,garden-wall'] })),
    /cell demo-.* has --courses rising-wolf,garden-wall, and a cell of the judged run holds one course/,
  )
  const folder = results(t)
  results(t, { folder, courses: ['logan-pass,lake-mcdonald'] })
  refused(check(folder), /has --courses logan-pass,lake-mcdonald, and a cell/)
  // Nor did they name the course of a cell.
  const change = (cell) => {
    cell.name = cell.name.replace('-rising-wolf', '')
  }
  refused(
    check(results(t, { change })),
    /cell demo-r2-30-900001-off holds what a cell named demo-r2-30-rising-wolf-900001-off would/,
  )
})

test('the arm is raced on the first block of the registered seeds alone', (t) => {
  const starts = [0, 100, 200, 300].map((n) => FROM + n)
  const change = ({ start, settings, heats }) => {
    if (start === FROM) return
    delete settings.ablate
    for (const row of heats[0]) delete row.trunks
  }
  const blocks = starts.map((start, i) => ({ label: 'held-' + i, start, ...(i && { ablate: [] }) }))
  const result = direct(results(t, { starts, change, blocks }))
  assert.equal(result.verdict, 'PASS')
  assert.equal(result.passedOver.filter(({ why }) => why === 'does not race the arm trunks').length, 12)
  assert.throws(() => direct(results(t, { starts })), /seed 900101 is outside the block 900001 to 900100/)
  // The arm at 60 frames is not judged. It may not race other seeds all the same.
  const late = { starts: starts.slice(0, 2), fps: ['unpaced', '60', '30'] }
  const elsewhere = (cell) => (cell.fps === '60') === (cell.start !== FROM)
  assert.throws(
    () => direct(results(t, { ...late, change: elsewhere })),
    /rising-wolf, 60 fps, rules 2: seed 900101 is outside the block 900001 to 900100/,
  )
  // A block of 100 may be two of 50.
  assert.equal(direct(results(t, { starts: [FROM, FROM + 50], count: 50 })).verdict, 'PASS')
})

// A folder of every cell that planCells makes of a plan, once the repository's own check takes the plan.
function planFolder(t, plan, ledger, falls) {
  const seeds = plan.blocks.reduce((n, block) => n + (block.seeds ?? plan.seeds), 0)
  const entry = { start: FROM, seeds, date: '2026-12-23', plan: plan.id, measured: 'a test', ...keysOf }
  checkPlan(plan, ledger ?? [entry])
  return cellFolder(t, plan, falls)
}
function cellFolder(t, plan, falls = helps) {
  let folder
  for (const cell of planCells(plan)) {
    const given = {}
    for (let i = 0; i < cell.args.length; i += 2) given[cell.args[i].slice(2)] = cell.args[i + 1]
    folder = results(t, {
      folder,
      courses: [given.courses],
      starts: [Number(given['seed-start'])],
      count: Number(given.seeds),
      fps: [given.fps],
      ablate: given.ablate ?? 'none',
      falls,
      change: (own) => {
        if (String(own.rules) !== given.rules) return false
        own.name = cell.name
        Object.assign(own.settings, given)
        if (!given.ablate) delete own.settings.ablate
      },
      after: (files) => Object.assign(files['measure.json'], { plan, cell }),
    })
  }
  return folder
}
const plan = {
  id: 'judged',
  seeds: 100,
  rules: [2, 3],
  fps: ['unpaced', 60, 30],
  courses: ['rising-wolf', 'garden-wall'],
  ablate: [],
  flags: { learning: 'off' },
}

test('four blocks with the arm, the repeat and a split on the first alone', (t) => {
  const starts = [0, 100, 200, 300].map((n) => FROM + n)
  const blocks = starts.map((start, i) => ({ label: 'held-' + (i + 1), start }))
  blocks[0].ablate = ['trunks', 'repeat']
  const folder = planFolder(t, { ...plan, blocks, split: ['trunks'] })
  assert.doesNotThrow(() => direct(folder))
  const result = direct(folder)
  assert.equal(result.verdict, 'PASS')
  for (const { course, pacings } of [result, result.also[0]])
    for (const { fps, sum } of pacings) assert.equal(sum, total(helps, fps, course))
  const why = (cell) =>
    result.passedOver.filter(({ name }) => name === `judged-${cell}-off`).map((p) => p.why)
  // Unpaced heats repeat exactly, so no cell of them races the repeat.
  assert.deepEqual(why(`r2-unpaced-rising-wolf-${FROM}`), ['only its other arms: split trunks'])
  assert.deepEqual(why(`r3-30-rising-wolf-${FROM}`), ['only its other arms: repeat, split trunks'])
  assert.deepEqual(why(`r3-60-rising-wolf-${FROM}`), ['60 fps'])
  for (const start of starts.slice(1))
    assert.deepEqual(why(`r2-30-rising-wolf-${start}`), ['does not race the arm trunks'])
})

test('blocks with seeds of their own, and one that leaves out the arm of the plan', (t) => {
  const blocks = [
    { label: 'held-1', start: FROM, seeds: 60 },
    { label: 'held-2', start: FROM + 60, seeds: 40 },
    { label: 'held-3', start: FROM + 100, ablate: [] },
  ]
  const result = direct(planFolder(t, { ...plan, blocks, fps: ['unpaced', 30], ablate: ['trunks'] }))
  assert.equal(result.verdict, 'PASS')
  for (const { fps, sum } of result.pacings) assert.equal(sum, total(helps, fps))
})

test('the first block, as the judged run makes it, is read to a verdict', (t) => {
  const { plan, entry } = fillPlan('first', { id: 'judged', start: FROM, date: '2026-12-24', keys: keysOf })
  // Learning helps on Rising Wolf, not on Garden Wall, and changes nothing on Numa Woods. At 60 frames, on
  // the other courses and in the later blocks the falls would turn the verdict round.
  const falls = (heat) => {
    if (heat.fps === '60' || heat.seed >= FROM + 100) return { on: 30, off: 1 }
    if (heat.course === 'rising-wolf') return helps(heat)
    return heat.course === 'numa-woods' ? { on: 4, off: 4 } : { on: 12, off: 9 }
  }
  const folder = planFolder(t, plan, [entry], falls)
  const { status, stdout, stderr } = check(folder, '--json')
  assert.equal(status, 0, stderr)
  const result = JSON.parse(stdout)
  assert.equal(result.verdict, 'PASS')
  assert.deepEqual(
    result.also.map((p) => p.course),
    ['garden-wall', 'numa-woods'],
  )
  for (const { course, pacings } of [result, ...result.also])
    assert.deepEqual(
      pacings.map(({ fps, pairs, sum }) => [fps, pairs, sum]),
      ['unpaced', '30'].map((fps) => [fps, 200, total(falls, fps, course)]),
    )
  // 144 cells: 12 are read, 6 of the three courses are at 60 frames, 66 are of the eleven other courses, and
  // 60 in the later blocks have no arm, 24 of them of other courses.
  const reasons = {}
  for (const { name, why } of result.passedOver)
    if (name !== 'README.txt') {
      const key = why.replace(/^course .*/, 'course')
      reasons[key] = (reasons[key] ?? 0) + 1
    }
  assert.deepEqual(reasons, { course: 90, '60 fps': 6, 'does not race the arm trunks': 36 })
})

test('the second block and the 60-frame follow-up of the repository are refused by name', (t) => {
  const given = { date: '2026-12-24', keys: keysOf }
  const { entry } = fillPlan('first', { ...given, id: 'judged', start: FROM })
  const cells = [
    { course: 'rising-wolf', rules: 2, fps: 'unpaced' },
    { course: 'garden-wall', rules: 3, fps: 30 },
  ]
  const second = fillPlan('second', { ...given, id: 'again', of: 'judged', start: FROM + 400, cells })
  const sixty = fillPlan('sixty', { id: 'late', of: 'judged', ledger: [entry] })
  for (const [plan, ledger, message] of [
    [
      second.plan,
      [entry, second.entry],
      /cell again-r2-unpaced-rising-wolf-900401-off is of plan again, a second block,/,
    ],
    [sixty.plan, [entry], /cell late-r2-60-\S+ is of plan late, a 60-frame follow-up, which races no pair/],
  ])
    for (const from of [FROM, plan.blocks[0].start])
      refused(run(planFolder(t, plan, ledger), '--from', String(from)), message)
})

test('a rehearsal is read, and is information only', (t) => {
  // The first block's shape on fewer seeds. `rehearsal` is newer than the plan check these tests may stand
  // beside, so only the cells are made by the repository.
  const { plan } = fillPlan('first', { id: 'try', start: FROM, date: '2026-12-24', keys: keysOf })
  let start = FROM
  for (const [i, seeds] of [3, 3, 2, 2].entries()) {
    Object.assign(plan.blocks[i], { label: 'rehearsal-' + (i + 1), start, seeds })
    start += seeds
  }
  const folder = cellFolder(t, { ...plan, rehearsal: true })
  const { status, stdout, stderr } = check(folder, '--seeds', '3')
  assert.equal(status, 2, stderr)
  assert.match(
    stdout,
    /^INFORMATION ONLY, .*\n {2}3 seeds, .*\n {2}plan try is a rehearsal, which judges nothing\n/,
  )
  assert.match(stdout, /unpaced: 3 seeds, 6 pairs/)
  // The word alone is enough, whatever its size.
  const after = (files) => (files['measure.json'].plan.rehearsal = true)
  const { verdict, information } = direct(results(t, { after }))
  assert.deepEqual([verdict, information], [null, ['plan demo is a rehearsal, which judges nothing']])
})

test("a block's own pacings and courses come before the plan's", (t) => {
  const blocks = (own) => ({ blocks: [{ label: 'held-1', start: FROM, ...own }] })
  const wider = blocks({ fps: ['unpaced', 30], courses: ['rising-wolf'] })
  const planned = (edit) => ({ after: (files) => edit(files['measure.json'].plan) })
  // The plan leaves them out, and the block has them.
  const plan = planned((p) => Object.assign(p, { fps: [60], courses: ['logan-pass'] }))
  assert.equal(direct(results(t, { ...wider, ...plan })).verdict, 'PASS')
  // The plan has them, and the block leaves them out.
  for (const [own, message] of [
    [{ fps: ['unpaced', 60] }, /has no cell of rules 2, 30 fps, rising-wolf, block held-1 at 900001/],
    [{ courses: ['logan-pass'] }, /has no cell of rules 2, 30 fps, rising-wolf, block held-1 at 900001/],
  ])
    refused(check(results(t, blocks(own))), message)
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
  assert.match(over, /demo-r2-60-rising-wolf-900001-off: 60 fps/)
  assert.match(over, /demo-r2-30-logan-pass-900001-off: course logan-pass/)
  assert.match(over, /demo-r2-30-rising-wolf-900001-off: only its other arms: placebo/)
  assert.match(over, /\.part-x: hidden/)
  assert.match(over, /notes\.txt: not a folder/)
})

test('the judged course at 60 frames is not judged, but a fault in it leaves no verdict', (t) => {
  const given = { courses: ['rising-wolf', 'garden-wall'], count: 10, fps: ['unpaced', '60', '30'] }
  for (const rules of [2, 3]) {
    // `edit` gets what the cell holds, and `after` the files made from it.
    const ask = (course, edit, after = () => {}) => {
      const is = (cell) => cell.course === course && cell.rules === rules && cell.fps === '60'
      const change = (cell) => {
        if (is(cell)) edit(cell)
      }
      const made = (files, cell) => is(cell) && after(files)
      return check(results(t, { ...given, change, after: made }), '--seeds', '10')
    }
    const wrong = ({ 'report.json': r }) => (r.report[0].mind.fallsPerHeat = 2)
    const another = ({ 'measure.json': m }) => (m.plan.purpose = 'another')
    const none = () => {}
    // A control of other rules is refused at 60 frames too, whatever the course.
    for (const course of given.courses)
      refused(
        ask(course, none, ({ 'report.json': r }) => (r.control = 'v9')),
        new RegExp(`cell demo-r${rules}-60-${course}-900001-off raced rules ${rules} against the control v9`),
      )
    for (const [edit, after, message] of [
      [none, wrong, 'reports 2 falls a heat with learning on'],
      [none, another, 'hold different plans under the id demo'],
      [(cell) => (cell.commit = 'b'.repeat(40)), none, 'by commit b'],
      [(cell) => (cell.settings.knows = 'own'), none, 'raced --knows own'],
    ])
      refused(
        ask('rising-wolf', edit, after),
        new RegExp(`cell demo-r${rules}-60-rising-wolf-900001-off ${message}`),
      )
    // The falls of the other courses are not read at 60 frames.
    assert.match(ask('garden-wall', none, wrong).stdout, /^INFORMATION ONLY/)
  }
})

test('held-out seeds begin at 500001', (t) => {
  const at = (from) => direct(results(t, { from }), { from })
  assert.equal(at(500001).verdict, 'PASS')
  assert.equal(at(500000).verdict, null)
  assert.match(at(500000).information[0], /seed 500000 is below 500001/)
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

  // More seeds than the rule names are no better, however good they are.
  const long = check(results(t, { starts: [FROM, FROM + 100] }), '--seeds', '200')
  assert.equal(long.status, 2)
  assert.match(
    long.stdout,
    /^INFORMATION ONLY, NOT A REGISTERED BLOCK\n {2}200 seeds, and the rule is for 100\n/,
  )
  assert.match(long.stdout, /200 seeds, 400 pairs/)
  assert.doesNotMatch(long.stdout, /PASS|MISS/)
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
// Every setting that the rule fixes, and a value that compare.mjs would take in its place.
const elsewhere = {
  riders: '4',
  difficulty: 'none',
  senses: 'off',
  map: 'off',
  learning: 'on',
  candidate: 'on',
  mind: 'present',
  knows: 'own',
  teach: 'falls',
}
const other = (key, value) =>
  // Learning stands in the plan too, so it is changed in every cell.
  (key === 'learning' ? (change) => ({ change }) : only)((cell) => {
    cell.settings[key] = value
    // A cell is named for its learning. Its heats have the field it says.
    if (key === 'learning') cell.name = cell.name.replace(/off$/, value)
    if (key === 'riders')
      for (const { mind, trunks } of cell.rows) mind.riders = trunks.riders = Number(value)
  })
const refusals = [
  [
    'a seed under one rule set and not the other',
    {
      starts: [FROM, FROM + 50],
      count: 50,
      change: (cell) => !(first(cell) && cell.start > FROM),
    },
    /seed 900051 was raced under rules 3 and not under rules 2/,
  ],
  [
    'a seed left out of a cell',
    only((cell) => cell.rows.splice(4, 1)),
    /does not report the 100 seeds from 900001/,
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
  ['a seed twice', only((cell) => (cell.rows[1] = cell.rows[0])), /does not report the 100 seeds/],
  [
    'a seed that is none of the cell',
    only((cell) => (cell.rows[0].seed = 900500)),
    /does not report the 100 seeds from 900001/,
  ],
  ['seeds outside the block', { from: 900401 }, /seed 900401 is outside the block 900001 to 900100/],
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
  ['a commit cut short', { change: (cell) => (cell.commit = 'aaaaaaa') }, /not name its commit/],
  ['a course named twice', { courses: ['rising-wolf,rising-wolf'] }, /courses rising-wolf,rising-wolf, and/],
  ['a cell without a course', { courses: [''] }, /has --courses , and a cell of the judged run holds one/],
  [
    'a course and a comma',
    { courses: ['rising-wolf,'] },
    /has --courses rising-wolf,, and a cell of the judged run/,
  ],
  ...Object.entries(elsewhere).map(([key, value]) => [
    `another setting: ${key} ${value}`,
    other(key, value),
    new RegExp(`raced --${key} ${value}, and the rule is for ${key} `),
  ]),
  ['a setting the rule does not know', setting('payoffs', 'on'), /does not know: payoffs on/],
  [
    'a pair with two field sizes',
    only((cell) => (cell.rows[0].trunks.riders = 7)),
    /seed 900001, learning off: a field of 7, not 8/,
  ],
  ['another rule set', setting('rules', '4'), /raced rules 4: only rules 2 and 3 can be read/],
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
      new RegExp(`cannot read ${file} of cell demo-r2-unpaced-rising-wolf`),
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
  ...[0, -1, '900001', null].map((seed) => [
    `heats with the seed ${JSON.stringify(seed)}`,
    {
      after: (files, cell) => {
        if (first(cell)) files['baseline.json'].baseline[0][3].seed = seed
      },
    },
    /cell demo-r2-unpaced-.* has a heat without a seed/,
  ]),
  [
    'a report of other seeds',
    {
      after: (files, cell) => {
        if (first(cell)) files['report.json'].seeds.reverse()
      },
    },
    /does not report the 100 seeds from 900001/,
  ],
  [
    'heats of other seeds than the report',
    {
      after: (files, cell) => {
        if (first(cell)) files['baseline.json'].baseline[0][3].seed = 900500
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
test('no verdict on anything but the registered shape', async (t) => {
  for (const [name, options, message] of refusals)
    await t.test(name, (t) => refused(check(results(t, options)), message))
})

// Each fault that one heat or one cell can hold, planted in each of the four cells in turn. The last ones
// change the files that are made from the cell.
const sidesOf = (what, edit, message) => [
  [what + ', learning on', (cell) => edit(cell.rows[3], 'mind'), new RegExp(`learning on: ${message}`)],
  [what + ', learning off', (cell) => edit(cell.rows[3], 'trunks'), new RegExp(`learning off: ${message}`)],
]
const planted = [
  [
    'another commit',
    (cell) => (cell.commit = 'b'.repeat(40)),
    /raced by commit (a|b)+ and cell .* by commit/,
  ],
  [
    'another code key',
    (cell, { 'measure.json': m }) => (m.code = 'e'.repeat(64)),
    /are of one commit and have different code keys/,
    true,
  ],
  [
    'the mark of an experiment',
    (cell, { 'measure.json': m }) => (m.experiment = true),
    /is of an experiment, not of a comparison/,
    true,
  ],
  ['another mind', (cell) => (cell.settings.knows = 'own'), /raced --knows own/],
  ['a setting the rule does not know', (cell) => (cell.settings.payoffs = 'on'), /not know: payoffs on/],
  [
    'no heat with learning on',
    (cell) => delete cell.rows[3].mind,
    /no heat with learning on for seed 900004/,
  ],
  ['no heat with learning off', (cell) => delete cell.rows[3].trunks, /learning off for seed 900004/],
  ...sidesOf('a field of 7', (row, side) => (row[side].riders = 7), 'a field of 7, not 8'),
  ...sidesOf('falls as text', (row, side) => (row[side].falls = '9'), '"9" is not a count of falls'),
  ...sidesOf(
    'falls that their causes do not add up to',
    (row, side) => row[side].fallsByCause.tree.push(0),
    '(\\d+) falls, but (?!\\1 )\\d+ falls by cause',
  ),
  ...sidesOf('no falls by cause', (row, side) => delete row[side].fallsByCause, '\\d+ falls, but no falls'),
  ...sidesOf(
    'learning on and off by name alone',
    (row, side) => (row[side].trunksKnown = side === 'mind' ? null : {}),
    'trunksKnown is (null|{}),',
  ),
  [
    'a report of other falls with learning on',
    (cell, { 'report.json': r }) => (r.report[0].mind.fallsPerHeat = 2),
    /reports 2 falls a heat with learning on, but/,
    true,
  ],
  [
    'a report of other falls with learning off',
    (cell, { 'report.json': r }) => (r.report[0].ablations.trunks.off.fallsPerHeat = 99),
    /reports 99 falls a heat with learning off, but/,
    true,
  ],
  [
    'the key of the cell at the other pacing',
    ({ settings }, { 'baseline.json': b }) =>
      (b.key = keyOf({ ...settings, fps: settings.fps === '30' ? 'unpaced' : '30' })),
    /cell .* and cell .* raced different heats, but their baseline\.json have one key/,
    true,
  ],
  ['the control of other rules', (cell, { 'report.json': r }) => (r.control = 'v9'), /control v9/, true],
  [
    'a plan of other seeds',
    (cell, { 'measure.json': m }) => (m.plan.seeds = 5),
    /raced --seeds 10, not 5 as its plan says/,
    true,
  ],
  [
    'the name of another plan',
    (cell, { 'measure.json': m }) => (m.plan.id = 'other'),
    /holds what a cell named other-/,
    true,
  ],
  [
    'heats in another order than their seeds',
    (cell, { 'baseline.json': b }) => b.baseline[0].reverse(),
    /reports other seeds than it saved/,
    true,
  ],
  [
    'a cell of another plan',
    (cell, { 'measure.json': m }) => {
      m.plan.id = 'other'
      m.cell.name = cell.name = cell.name.replace('demo', 'other')
    },
    /cell .* is of plan (demo|other) and cell .* of plan (?!\1$)/m,
    true,
  ],
  [
    'another plan under one id',
    (cell, { 'measure.json': m }) => (m.plan.purpose = 'another'),
    /cell .* and cell .* hold different plans under the id demo/,
    true,
  ],
  ['no key', (cell, { 'baseline.json': b }) => delete b.key, /baseline\.json of cell .* has no key/, true],
]
test('a fault in any one cell, on either side, leaves no verdict', async (t) => {
  for (const [name, edit, message, made] of planted)
    for (const fps of ['unpaced', '30'])
      for (const rules of [2, 3])
        await t.test(`${name}, rules ${rules}, ${fps}`, (t) => {
          const plant = (cell, files) => {
            if (cell.rules === rules && cell.fps === fps) edit(cell, files)
          }
          const options = made
            ? { after: (files, cell) => plant(cell, files) }
            : { change: (cell) => plant(cell) }
          // Ten seeds are read as a hundred are, and sooner.
          const result = check(results(t, { count: 10, ...options }), '--seeds', '10')
          refused(result, message)
          assert.match(result.stderr, new RegExp(`cell (demo|other)-r${rules}-${fps}-rising-wolf-`))
        })
})

test('a seed raced by two cells has no verdict', (t) => {
  const twice = (fps) => () => {
    const change = (cell) => cell.fps === fps || cell.start === FROM
    return direct(results(t, { starts: [FROM, FROM + 99], fps: ['unpaced', '60', '30'], change }))
  }
  for (const fps of ['unpaced', '30', '60'])
    assert.throws(twice(fps), new RegExp(`${fps}.*, rules 2: seed 900100 is there twice`))
})

test('a baseline.json of another cell is known by its key, though its falls fit', (t) => {
  // The same falls in every cell, so nothing but the key tells one file from another.
  const falls = ({ i }) => ({ on: 9 + (i % 3), off: 11 })
  const swap = (from, to, options, name = (cell) => `r${cell.rules}-${cell.fps}`) => {
    const files = {}
    const after = (own, cell) => (files[name(cell)] = { own, cell })
    const folder = results(t, { count: 10, falls, after, ...options })
    const { cell } = files[to]
    writeFileSync(join(folder, cell.name, 'baseline.json'), JSON.stringify(files[from].own['baseline.json']))
    return () => direct(folder, { count: 10 })
  }
  const fault = /raced different heats, but their baseline\.json have one key/
  assert.throws(swap('r2-30', 'r3-30'), fault)
  assert.throws(swap('r3-unpaced', 'r3-30'), fault)
  // Heats of 60 frames equal the unpaced ones, and are passed over. Their file is not another's all the same.
  assert.throws(swap('r2-60', 'r2-unpaced', { fps: ['unpaced', '60', '30'] }), fault)
  // The courses of a plan stand side by side, and their falls may agree.
  const courses = ['rising-wolf', 'garden-wall']
  const name = (cell) => `r${cell.rules}-${cell.fps}-${cell.course}`
  assert.throws(swap('r2-30-garden-wall', 'r2-30-rising-wolf', { courses }, name), fault)
  assert.equal(swap('r2-30', 'r2-30')().pacings.length, 2)
})

test('the key of a baseline.json covers every setting of its heats', (t) => {
  for (const [key, usual, value] of [
    ['courses', 'rising-wolf', 'logan-pass'],
    ['riders', '8', '4'],
    ['difficulty', 'normal', 'none'],
    ['senses', 'on', 'off'],
    ['map', 'on', 'off'],
    ['learning', 'off', 'on'],
  ]) {
    // Beside the four cells, others that differ from them in this setting alone. No plan can hold both, so
    // the folder is refused for its two plans once the keys are found sound.
    const beside = (after) => {
      const folder = results(t, { count: 2 })
      const change = (cell) => {
        cell.settings[key] = value
        if (key === 'learning') cell.name = cell.name.replace(/off$/, value)
      }
      const courses = [key === 'courses' ? value : 'rising-wolf']
      results(t, { count: 2, folder, id: 'beside', ablate: 'placebo', courses, change, after })
      return () => direct(folder, { count: 2 })
    }
    assert.throws(beside(), /is of plan beside and cell demo-.* of plan demo/, key)
    assert.throws(
      beside(({ 'baseline.json': b }, { settings }) => (b.key = keyOf({ ...settings, [key]: usual }))),
      /cell beside-.* and cell demo-.* raced different heats, but their baseline\.json have one key/,
      key,
    )
  }
})

test('cells that raced the same heats beside other arms have one key', (t) => {
  const beside = (options) => {
    const folder = results(t, { count: 10 })
    results(t, { count: 10, folder, id: 'arms', ablate: 'placebo', ...options })
    return () => direct(folder, { count: 10 })
  }
  const odd = ({ 'baseline.json': b }) => (b.key = [...b.key].reverse().join(''))
  // One plan has no two such cells. Where the keys are sound, the two plans are what is refused.
  const sound = /is of plan arms and cell demo-.* of plan demo/
  assert.throws(beside(), sound)
  assert.throws(beside({ after: odd }), /raced the same heats, but their baseline\.json have two keys/)
  // What is in no key: a split, and what was written where.
  for (const [key, value] of [
    ['split', 'trunks'],
    ['json', false],
    ['save-baseline', 'other.json'],
  ]) {
    const change = ({ settings }) => {
      settings[key] = value
    }
    assert.throws(beside({ change }), sound)
    assert.throws(beside({ after: odd, change }), /raced the same heats, but their baseline\.json have two/)
  }
  // The key covers the seeds too.
  const stale = ({ 'baseline.json': b }, { settings }) =>
    (b.key = keyOf({ ...settings, 'seed-start': String(FROM) }))
  assert.throws(
    beside({ from: FROM + 10, after: stale }),
    /different heats, but their baseline\.json have one/,
  )
  // Other code makes another key.
  const change = (cell) => {
    cell.commit = 'b'.repeat(40)
  }
  assert.throws(beside({ after: odd, change }), /raced by commit b+ and cell demo-.* by commit a+/)
})

test('a report is rounded to a thousandth', (t) => {
  // 161 falls in 16 heats are 10.0625 a heat, which is reported as 10.063: as far off as rounding goes.
  const folder = results(t, { count: 16, falls: ({ i }) => ({ on: i ? 10 : 11, off: 12 }) })
  assert.equal(direct(folder, { count: 16 }).pacings[0].sum, -62)
})

// Every cell of a good folder says the same thing of itself in several places. One place is changed.
const measure =
  (edit) =>
  ({ 'measure.json': m }) =>
    edit(m)
const saved =
  (edit) =>
  ({ 'report.json': r }) =>
    edit(r)
const planOf = (edit) => measure(({ plan }) => edit(plan))
const without = (key) => measure(({ cell }) => cell.args.splice(cell.args.indexOf('--' + key), 2))
const both = (key, value) => (files, own) => {
  const { args } = files['measure.json'].cell
  args[args.indexOf('--' + key) + 1] = value
  files['report.json'].settings[key] = value
  if (key === 'seed-start') {
    files['measure.json'].plan.blocks[0].start = Number(value)
    files['measure.json'].cell.name = own.name = own.name.replace(String(FROM), value)
  } else files['measure.json'].plan[key] = Number(value)
}
const everywhere = (key, value) => (files, own) => {
  const { plan, cell } = files['measure.json']
  cell.args[cell.args.indexOf('--' + key) + 1] = value
  files['report.json'].settings[key] = value
  if (key === 'seeds') plan.seeds = value
  if (key === 'ablate') plan.ablate = value.split(',')
  if (key === 'seed-start') {
    plan.blocks[0].start = value
    cell.name = own.name = own.name.replace(String(FROM), value)
  }
}
const sides = (edit) => (files) => files['baseline.json'].baseline[0].forEach(edit)
const contradictions = [
  ['no arguments', measure(({ cell }) => (cell.args = [])), /does not say --courses/],
  ['an argument without a value', measure(({ cell }) => cell.args.push('--json')), /its arguments in pairs/],
  ...['courses', 'rules', 'fps', 'seeds', 'seed-start', 'ablate', 'learning'].map((key) => [
    `no --${key}`,
    without(key),
    new RegExp(`measure\\.json of cell .* does not say --${key}$`),
  ]),
  ['another first seed', both('seed-start', '5'), /the 100 seeds from 5 that/],
  ['another number of seeds', both('seeds', '12'), /the 12 seeds from 900001 that/],
  ['a report of 12 seeds', saved(({ report }) => (report[0].seeds = 12)), /does not report 100 seeds/],
  [
    'a report of another course',
    saved(({ report }) => (report[0].course = 'logan-pass')),
    /does not report 100 seeds of rising-wolf and/,
  ],
  [
    'a report of one course more',
    saved(({ report }) => report.push({ ...report[0], course: 'logan-pass' })),
    /does not report 100 seeds of rising-wolf and/,
  ],
  [
    'heats of one course more',
    ({ 'baseline.json': b }) => b.baseline.push(b.baseline[0]),
    /did not save the heats of one course/,
  ],
  [
    'the control of other rules',
    saved((r) => (r.control = r.control === 'v2' ? 'v3' : 'v2')),
    /the control v/,
  ],
  ['no settings', saved((r) => delete r.settings), /does not record its settings/],
  [
    'arguments without dashes',
    measure(({ cell }) => (cell.args[4] = 'rules')),
    /the argument rules where an/,
  ],
  ['seeds as 1e2', everywhere('seeds', '1e2'), /has --seeds 1e2, not a plain number/],
  ['a first seed as 9.00001e5', everywhere('seed-start', '9.00001e5'), /has --seed-start 9\.00001e5, not a/],
  ['an arm named twice', everywhere('ablate', 'trunks,trunks'), /names an arm twice: trunks,trunks/],
  ['no heat of the control', sides((row) => delete row.v2), /no heat of the control for seed 900001/],
  ...[String, (mean) => [mean], () => null].map((as) => [
    `a reported mean as ${JSON.stringify(as(9))}`,
    saved(({ report }) => (report[0].mind.fallsPerHeat = as(report[0].mind.fallsPerHeat))),
    /reports ("[\d.]+"|\[[\d.]+\]|null) falls a heat with learning on, but/,
  ]),
  ['no control', saved((r) => delete r.control), /against the control undefined/],
  ['no plan', measure((m) => delete m.plan), /the plan of cell .* has no cell of/],
  ['a plan of other rules', planOf((p) => (p.rules = [4])), /has no cell of rules 2/],
  ['a plan of other pacings', planOf((p) => (p.fps = [60])), /has no cell of rules 2, 30 fps/],
  ['a plan of another block', planOf((p) => (p.blocks[0].start = 1)), /has no cell of .* at 900001/],
  ['another label', measure(({ cell }) => (cell.label = 'tuning')), /has no cell of .*, block tuning/],
  [
    'held-out seeds labelled tuning',
    measure(({ cell, plan }) => (cell.label = plan.blocks[0].label = 'tuning')),
    /is labelled tuning, and its seeds/,
  ],
  [
    'a plan of another course',
    planOf((p) => (p.courses = ['logan-pass'])),
    /has no cell of rules 2, 30 fps, rising-wolf, block/,
  ],
  ['a plan of other seeds', planOf((p) => (p.seeds = 5)), /not 5 as its plan says/],
  ['a plan without the arm', planOf((p) => (p.ablate = [])), /raced --ablate trunks, not undefined as/],
  ['a plan with a split', planOf((p) => (p.split = ['trunks'])), /raced --split undefined, not trunks as/],
  ['a plan with learning on', planOf((p) => (p.flags.learning = 'on')), /--learning off, not on as its plan/],
  ['a plan of another name', planOf((p) => (p.id = 'other')), /what a cell named other-r2-30-/],
  [
    'learning on and off exchanged',
    (files) => {
      sides((row) => ([row.mind, row.trunks] = [row.trunks, row.mind]))(files)
      const [r] = files['report.json'].report
      ;[r.mind, r.ablations.trunks.off] = [r.ablations.trunks.off, r.mind]
    },
    /learning on: trunksKnown is null/,
  ],
  ['an off side that learns', sides((row) => (row.trunks.trunksKnown = {})), /learning off: trunksKnown is/],
  ['no word of what is known', sides((row) => delete row.trunks.trunksKnown), /trunksKnown is undefined/],
  [
    'a report of other falls with learning on',
    saved(({ report }) => (report[0].mind.fallsPerHeat += 0.001)),
    /falls a heat with learning on, but/,
  ],
]
test('no verdict on cells that contradict themselves', async (t) => {
  assert.equal(direct(results(t)).verdict, 'PASS')
  for (const [name, after, message] of contradictions)
    await t.test(name, (t) => assert.throws(() => direct(results(t, { after })), { message }))

  await t.test("cells under each other's names", (t) => {
    const after = ({ 'measure.json': { cell } }, own) => {
      if (own.rules === 2 && own.fps === 'unpaced')
        cell.name = own.name = own.name.replace('r2-unpaced', 'r3-30')
      else if (own.rules === 3 && own.fps === '30')
        cell.name = own.name = own.name.replace('r3-30', 'r2-unpaced')
    }
    assert.throws(
      () => direct(results(t, { after })),
      /-r2-unpaced-rising-wolf-900001-off holds what a cell named .*-r3-30-/,
    )
  })
})

test('a block labelled tuning ends at seed 100', (t) => {
  const at = (from) => {
    const after = ({ 'measure.json': m }) => (m.cell.label = m.plan.blocks[0].label = 'tuning')
    return () => direct(results(t, { from, after }), { from })
  }
  assert.equal(at(1)().verdict, null)
  assert.throws(at(2), /is labelled tuning, and its seeds from 2 are not/)
})

test('a course named twice in --also is printed once', (t) => {
  const { also } = json(check(results(t), '--also', 'garden-wall,garden-wall,rising-wolf', '--json'))
  assert.deepEqual(also, [{ course: 'garden-wall', absent: true }])
})

test('output that cannot be written is never a miss', { concurrency: true }, async (t) => {
  const from = ['--from', String(FROM)]
  const miss = results(t, { falls: () => ({ on: 11, off: 11 }) })
  // The exit code of the command with one of its outputs, 1 or 2, given another end.
  const ended = (argv, broken, end) => {
    const stdio = ['ignore', 'pipe', 'pipe']
    stdio[broken] = end
    const child = spawn(process.execPath, [script, ...argv], { stdio })
    // A pipe is closed here long before the child has started, so before it writes.
    if (end === 'pipe') child.stdio[broken].destroy()
    child.stdio[3 - broken].resume()
    return new Promise((resolve) => child.on('close', resolve))
  }
  const ends = [
    ['a pass', 1, results(t), ...from],
    ['a miss', 1, miss, ...from],
    ['a refusal', 2, miss],
  ]
  await Promise.all(
    ends.flatMap(([name, broken, ...argv]) => [
      t.test(name + ' into a closed pipe', async () => {
        assert.equal(await ended(argv, broken, 'pipe'), 2)
      }),
      t.test(name + ' onto a full disk', { skip: !existsSync('/dev/full') }, async () => {
        const full = openSync('/dev/full', 'w')
        const status = ended(argv, broken, full)
        closeSync(full)
        assert.equal(await status, 2)
      }),
    ]),
  )
})

test('no verdict: a command that is not complete', (t) => {
  const folder = results(t, { count: 2 })
  for (const [args, message] of [
    [[folder], /--from is not given/],
    [[folder, folder, '--from', '900001'], /name exactly one results folder/],
    [['--from', '900001'], /name exactly one results folder/],
    [[folder, '--from', '9e5'], /--from must be a whole number/],
    [[folder, '--from', '900001', '--seeds', '1'], /--seeds must be a whole number of 2 or more/],
    [[folder, '--from', '4294967296'], /--from must be a whole number/],
    ...['v2', 'mind', 'split', 'seed'].map((arm) => [
      [folder, '--from', '900001', '--arm', arm],
      new RegExp(`--arm ${arm} is not an arm`),
    ]),
    [[folder, '--from', '900001', '--form'], /--form/],
    [[join(folder, 'none'), '--from', '900001'], /cannot read the folder/],
  ]) {
    const { status, stderr } = run(...args)
    assert.equal(status, 2)
    assert.match(stderr, message)
  }
  const { status, stdout } = run(folder, '--json')
  assert.equal(status, 2)
  assert.deepEqual(JSON.parse(stdout), {
    verdict: null,
    fault: '--from is not given: name the first seed of the registered block',
  })
})
