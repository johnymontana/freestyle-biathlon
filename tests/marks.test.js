// The verdict on the outcome marks, from small made-up result folders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { text } from 'node:stream/consumers'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lines } from '../src/geo.js'
import {
  COMPARISON_COURSES,
  DEFAULTS,
  LEDGER,
  PLAN,
  RACED,
  otherFirsts,
  planCells,
} from '../scripts/relate/measure-plan.mjs'
import { codeKeys } from '../scripts/relate/code-key.mjs'
import { judge, MARKS } from '../scripts/relate/marks.mjs'
import { fillPlan } from '../scripts/relate/fill-plan.mjs'
import { loaded, root } from './loaded.js'

const script = fileURLToPath(new URL('../scripts/relate/marks.mjs', import.meta.url))
const courses = ['logan-pass', 'rising-wolf']
const plan = {
  id: 'demo',
  blocks: [
    { label: 'tuning', start: 1 },
    { label: 'held-out-1', start: 940001, ablate: ['trunks'] },
    { label: 'held-out-2', start: 940003 },
  ],
  seeds: 2,
  rules: [2, 3],
  fps: ['unpaced', 30],
  courses,
  ablate: [],
}
const ledger = [{ start: 940001, seeds: 4, date: '2026-12-22', plan: 'demo', measured: 'A test' }]
// The registered shape, beside a tuning block. The first held-out block has the check of the 60 fps race,
// every course and the arm without tree learning.
const ALL = lines.map((line) => line.id)
const paced = { fps: ['unpaced', 60, 30], courses: ALL, ablate: ['trunks'] }
const full = {
  ...plan,
  blocks: [
    { label: 'tuning', start: 1, seeds: 2 },
    ...[1, 2, 3, 4].map((i) => ({
      label: 'held-out-' + i,
      start: 939901 + 100 * i,
      ...(i === 1 && paced),
    })),
  ],
  seeds: 100,
  courses: COMPARISON_COURSES,
}
const CODE = 'c'.repeat(64)
const RACE = 'e'.repeat(64)
const fullLedger = [{ ...ledger[0], seeds: 400, code: CODE, race: RACE }]
// What a mind leaves in its row, and one that learns of no tree.
const learning = { turns: 90, intents: 7, decided: [] }
// The rest of what its engine counted, in a heat where nothing went wrong.
const worked = { errors: 0, recordsUnread: 0, late: 0, missed: 0 }
const blind = { ...learning, ...worked, decided: null }
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const round = (v) => Math.round(v * 1000) / 1000

// Writes a folder as fetch-measure.mjs leaves it. By default every ratio is exactly at its mark.
// `change(cell)` edits what one cell saved, before its report is made from it.
function results(t, { change = () => {}, plan: p = plan, ledger: l = ledger } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'marks-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const cell of planCells(p)) {
    // compare.mjs records its defaults beside what it was given.
    const settings = {
      ...Object.fromEntries(Object.entries({ ...DEFAULTS, ...RACED }).map(([k, v]) => [k, String(v)])),
      json: true,
      'save-baseline': 'baseline.json',
      ...Object.fromEntries(
        Array.from({ length: cell.args.length / 2 }, (_, i) => [
          cell.args[2 * i].slice(2),
          cell.args[2 * i + 1],
        ]),
      ),
    }
    const seeds = Array.from({ length: +settings.seeds }, (_, i) => +settings['seed-start'] + i)
    const arms = Object.fromEntries(
      (settings.ablate?.split(',') ?? []).map((arm) => [arm, { falls: 22, overtakesPerKm: 9, ...blind }]),
    )
    const saved = {
      name: cell.name,
      settings,
      control: settings.rules === '3' ? 'v3' : 'v2',
      measure: { commit: 'a'.repeat(40), code: CODE, race: RACE, plan: structuredClone(p), cell },
      baseline: [
        seeds.map((seed) => ({
          seed,
          v2: { falls: 20, overtakesPerKm: 10, winner: 'rider-0' + (seed % 8), decided: null },
          mind: {
            falls: 21,
            overtakesPerKm: 9.5,
            quality: { closePasses: seed % 5 },
            ...worked,
            ...learning,
          },
          ...structuredClone(arms),
        })),
      ],
    }
    change(saved, settings)
    const side = (rows, key) => ({
      fallsPerHeat: round(mean(rows.map((r) => r[key].falls))),
      overtakesPerKm: round(mean(rows.map((r) => r[key].overtakesPerKm))),
    })
    const report = saved.baseline.map((rows) => ({
      course: settings.courses,
      v2: side(rows, 'v2'),
      mind: side(rows, 'mind'),
    }))
    mkdirSync(join(dir, cell.name))
    const write = (file, data) => writeFileSync(join(dir, cell.name, file), JSON.stringify(data))
    write('measure.json', saved.measure)
    write('baseline.json', { key: 'k', baseline: saved.baseline })
    write('report.json', {
      control: saved.control,
      settings,
      seeds: saved.baseline[0].map((r) => r.seed),
      report,
    })
  }
  writeFileSync(join(dir, 'ledger.json'), JSON.stringify(l))
  return dir
}

// With --ledger the tool says that it judges nothing, exits 10 for a pass and 11 for a miss, and says so again
// in its last line. The tests here read 0, 1 and the line without that, once it is seen to.
const untried = ({ status, stdout, stderr }, args) => {
  assert.ok(![0, 1].includes(status), `a trial exited ${status}`)
  if (args.includes('--json') && stdout) {
    const { trial, verdict } = JSON.parse(stdout)
    assert.deepEqual([trial, verdict], [true, null])
  } else if (stdout) assert.match(stdout, /^TRIAL, no verdict to report: /m)
  const judged = { 10: 'PASS', 11: 'MISS' }[status]
  if (judged && !args.includes('--json')) {
    const said = new RegExp(`^(\\*\\*)?TRIAL, not a verdict: (?=${judged}\\b.*\\n$)`, 'm')
    assert.match(stdout, said)
    return { status: status - 10, stdout: stdout.replace(said, '$1'), stderr }
  }
  return { status: judged ? status - 10 : status, stdout, stderr }
}
const run = (dir, ...args) =>
  untried(
    spawnSync(process.execPath, [script, dir, '--ledger', join(dir, 'ledger.json'), ...args], {
      encoding: 'utf8',
    }),
    args,
  )
// The same in each of the forms at once, as most of the time here goes into starting the tool.
const runForms = (dir, ...forms) =>
  Promise.all(
    forms.map(async (form) => {
      const args = [script, dir, '--ledger', join(dir, 'ledger.json'), ...form]
      const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
      const ended = once(child, 'close')
      const [stdout, stderr] = await Promise.all([text(child.stdout), text(child.stderr)])
      const [status] = await ended
      return untried({ status, stdout, stderr }, args)
    }),
  )
const refused = (dir, message, ...args) => {
  const { status, stdout, stderr } = run(dir, ...args)
  assert.equal(status, 2, stdout + stderr)
  assert.match(stderr, /^No verdict: /)
  assert.match(stderr, message)
  assert.equal(stdout, '')
}
// The last --ledger given counts.
const ledgerOf = (dir) => ['--ledger', join(dir, 'ledger.json')]
const reportOf = (dir, name) => JSON.parse(readFileSync(join(dir, name, 'report.json'), 'utf8'))
// Edits one cell by name.
const at = (name, edit) => ({ change: (cell) => cell.name === name && edit(cell) })
// Gives the mind other values on every seed of the held-out cells named "rules fps course".
const minds = (values) => (cell, settings) => {
  const value = values[`${settings.rules} ${settings.fps} ${settings.courses}`]
  if (value && settings['seed-start'] !== '1')
    for (const row of cell.baseline[0]) Object.assign(row.mind, value)
}
// The same for the unpaced race and the 60 fps race, which is the same race.
const unpaced = (rules, course, value) =>
  Object.fromEntries(['unpaced', 60].map((fps) => [`${rules} ${fps} ${course}`, value]))
const fell = { falls: 21.2 }

test('a mind exactly at both marks passes every cell, over the held-out blocks alone', (t) => {
  // The tuning block would fail both marks if it were counted.
  const dir = results(t, {
    plan: full,
    ledger: fullLedger,
    change: (cell) => {
      if (cell.measure.cell.label === 'tuning')
        for (const row of cell.baseline.flat())
          row.mind = { falls: 99, overtakesPerKm: 1, ...learning, ...worked }
    },
  })
  const text = run(dir)
  assert.equal(text.status, 0, text.stderr)
  assert.match(text.stdout, /^PASS: all 40 checks/m)
  assert.match(text.stdout, /held-out seeds 940001-940400/)
  const result = JSON.parse(run(dir, '--json').stdout)
  assert.equal(result.pass, true)
  assert.deepEqual(result.gaps, [])
  assert.deepEqual([result.missed, result.next, result.second], [[], null, null])
  assert.equal(result.decidedBy, 'the first block')
  assert.equal(result.cells.length, 20)
  for (const cell of result.cells) {
    assert.equal(cell.seeds, 400)
    assert.equal(cell.falls.ratio, 1.05)
    assert.equal(cell.overtakes.ratio, 0.95)
  }
  const markdown = run(dir, '--markdown').stdout
  assert.match(markdown, /\| 3 \| 30 fps \| rising-wolf \| 400 \| 20\.000 \| 21\.000 \| 1\.0500 \|/)
  assert.match(markdown, /\*\*PASS: all 40 checks meet their mark\.\*\*$/m)
})

test('split arms and what they saved change nothing in the verdict', (t) => {
  // The first block races them, so here it is a held-out one.
  const blocks = full.blocks.slice(1)
  const verdict = (split, change) => {
    const { status, stdout } = run(
      results(t, { plan: { ...full, blocks, ...(split && { split }) }, ledger: fullLedger, change }),
      '--json',
    )
    return { status, ...JSON.parse(stdout) }
  }
  const raced = verdict(['trunks'], ({ baseline }) => {
    for (const row of baseline.flat()) row.split = { trunks: [] }
  })
  assert.equal(raced.status, 0)
  assert.deepEqual(raced, verdict())
})

test('one cell a hair past either mark fails the verdict and shows why', (t) => {
  for (const [mark, field, value, shown] of [
    ['falls', 'falls', 21.01, '1.050001'],
    ['overtakes', 'overtakesPerKm', 9.46, '0.94999'],
  ]) {
    const dir = results(t, {
      plan: full,
      ledger: fullLedger,
      ...at('demo-r3-30-rising-wolf-940101-off', (cell) => (cell.baseline[0][0].mind[field] = value)),
    })
    const text = run(dir)
    assert.equal(text.status, 1, text.stderr)
    assert.match(text.stdout, /^MISS: 1 of 40 checks/m)
    assert.ok(text.stdout.includes(shown), text.stdout)
    const missed = JSON.parse(run(dir, '--json').stdout).cells.filter((cell) => !cell[mark].pass)
    assert.deepEqual(
      missed.map(({ rules, fps, course }) => [rules, fps, course]),
      [[3, 30, 'rising-wolf']],
    )
  }
})

test('a plan short of the full shape gives its ratios and no verdict', async (t) => {
  const short = async (changes, missing, l = fullLedger) => {
    const p = { ...full, ...changes }
    const dir = results(t, { plan: p, ledger: l })
    const [{ status, stdout, stderr }, json, markdown] = await runForms(dir, [], ['--json'], ['--markdown'])
    assert.equal(status, 2, stdout + stderr)
    assert.match(stdout, /1\.0500/)
    assert.match(stdout, /These ratios are information only/)
    assert.match(stdout, /^No verdict: the marks also need /m)
    assert.ok(stdout.includes(missing), stdout)
    assert.doesNotMatch(stdout, /PASS|MISS/)
    assert.equal(json.status, 2)
    assert.equal(JSON.parse(json.stdout).pass, null)
    assert.equal(markdown.status, 2)
  }
  await short({ rules: [3] }, 'rules 2.')
  await short(
    { fps: ['unpaced'], blocks: full.blocks.map(({ fps, ...block }) => block) },
    '30 fps, 60 fps on the first 100 held-out seeds of',
  )
  for (const course of COMPARISON_COURSES) {
    const others = (courses) => courses.filter((c) => c !== course)
    const blocks = full.blocks.map((b) => ({ ...b, ...(b.courses && { courses: others(b.courses) }) }))
    await short({ courses: others(COMPARISON_COURSES), blocks }, `need ${course}.`)
  }
  await short({ flags: { riders: 4 } }, 'riders 8 (this plan sets 4)')
  await short({ flags: { map: 'off' } }, 'map on (this plan sets off)')
  await short({ flags: { senses: 'off' } }, 'senses on (this plan sets off)')
  await short({ flags: { difficulty: 'none' } }, 'difficulty normal (this plan sets none)')
  await short({ blocks: full.blocks.slice(0, 4) }, '400 held-out seeds (this plan has 300)', [
    { ...fullLedger[0], seeds: 300 },
  ])
  await short({}, 'one registered range (this plan has 2)', [
    { ...fullLedger[0], seeds: 200 },
    { ...fullLedger[0], start: 940201, seeds: 200 },
  ])
  // Everything it lacks is named at once.
  await short(
    {
      rules: [2],
      fps: [60],
      blocks: full.blocks.map(({ fps, courses, ...block }) => block),
      courses: ['logan-pass'],
      flags: { map: 'off', riders: 2 },
    },
    'rules 3, unpaced, 30 fps, rising-wolf',
  )
})

test('a setting the plan leaves out must have raced at its default', (t) => {
  for (const [key, value] of [
    ['riders', '4'],
    ['difficulty', 'none'],
    ['senses', 'off'],
    ['map', 'off'],
    ['learning', 'on'],
    ['riders', undefined],
    ['seed-list', '940001,940002'],
    ['baseline', 'other.json'],
    ['ablate', 'map,payoffs'],
    // Another mind than the one that is judged.
    ['mind', 'present'],
    ['mind', undefined],
    ['candidate', 'on'],
    ['knows', 'none'],
    ['knows', 'marks'],
    ['teach', 'falls'],
    ['payoffs', 'on'],
    ['late', 'on'],
  ])
    refused(
      results(
        t,
        at('demo-r2-30-logan-pass-940001-off', (cell) => (cell.settings[key] = value)),
      ),
      new RegExp(`raced --${key} `),
    )
})

test('the control must be the frozen policy of its ruleset', (t) => {
  for (const [rules, policy, other] of [
    [2, 'v2', 'v3'],
    [3, 'v3', 'v2'],
  ])
    for (const wrong of [other, 'baseline', undefined])
      refused(
        results(
          t,
          at(`demo-r${rules}-30-logan-pass-940001-off`, (cell) => (cell.control = wrong)),
        ),
        new RegExp(`raced the control ${wrong}, and under rules ${rules} the mind is held to ${policy}`),
      )
})

test('rows whose sides changed places, or whose arm is missing, are refused', (t) => {
  const no = (edit, message) =>
    refused(
      results(
        t,
        at('demo-r3-30-rising-wolf-940001-off', (cell) => edit(cell.baseline[0][1])),
      ),
      message,
    )
  // The report is made from the swapped rows, as when the two columns were confused before it was written.
  no(
    (row) => ([row.v2, row.mind] = [row.mind, row.v2]),
    /turns of a mind in the control's heat of seed 940002/,
  )
  no((row) => (row.v2.decided = []), /turns of a mind in the control's heat/)
  no((row) => (row.v2.intents = 3), /turns of a mind in the control's heat/)
  const lacks = /lacks a learning mind's turns or decisions in its heat of seed 940002/
  for (const key of Object.keys(learning)) no((row) => delete row.mind[key], lacks)
  no((row) => (row.mind.turns = 0), lacks)
  // The mind that learns of no tree in the place of the one that does.
  no((row) => ([row.trunks, row.mind] = [row.mind, row.trunks]), lacks)

  const other = /has another heat than one of the arm trunks in its place on seed 940002/
  no((row) => (row.trunks = row.mind), other)
  no((row) => delete row.trunks.turns, other)
  no((row) => delete row.trunks, /has no falls for seed 940002, in the arm trunks/)
  no((row) => delete row.trunks.overtakesPerKm, /has no overtakesPerKm for seed 940002, in the arm trunks/)
})

test('a run whose engine failed gives no verdict, in any cell and either folder', (t) => {
  const failed = { errors: 700, missed: 700, recordsUnread: 700 }
  const every = (change) => ({
    change: (cell) => {
      for (const row of cell.baseline.flat())
        for (const heat of [row.mind, row.trunks]) if (heat) change(heat, row)
    },
  })
  const whole = { plan: full, ledger: fullLedger }
  refused(
    results(t, { ...whole, ...every((heat) => Object.assign(heat, failed)) }),
    /No verdict: demo-r2-30-\S+ counts 70000 errors and 70000 unread decisions in the heats of mind, the first on seed 940/,
  )
  // One heat of one column of one cell, in a judged cell, one that is only reported and the tuning block.
  for (const [name, column] of [
    ['demo-r3-30-numa-woods-940301-off', 'mind'],
    ['demo-r2-unpaced-iceberg-lake-940001-off', 'trunks'],
    ['demo-r2-unpaced-logan-pass-1-off', 'mind'],
  ]) {
    const no = (edit, message) =>
      refused(
        results(t, { ...whole, ...at(name, (cell) => edit(cell.baseline[0][1][column])) }),
        new RegExp(`${name} ${message}`),
      )
    no((heat) => (heat.errors = 1), `counts 1 errors and 0 unread decisions in the heats of ${column}`)
    no((heat) => delete heat.missed, `has nothing for missed in the heat of ${column} on seed`)
  }

  // Under 2% of the turns a loss is printed beside the verdict, and a cell at 2% has none.
  const lose = (late, missed) =>
    at('demo-r2-30-rising-wolf-940001-off', (cell) =>
      Object.assign(cell.baseline[0][4].mind, { late, missed }),
    )
  const dir = results(t, { ...whole, ...lose(100, 79) })
  const { status, stdout, stderr } = run(dir)
  assert.equal(status, 0, stderr)
  const { heats, turns } = JSON.parse(run(dir, '--json').stdout).engine
  assert.equal(turns, 90 * heats)
  assert.match(
    stdout,
    new RegExp(
      `^Engine of the minds, in all ${heats} heats that have them: ${turns} turns, 0 errors, 0 unread decisions, ` +
        '100 late and 79 missed decisions\\.\n\nJudged on the ratio alone.*\n\nPASS: ',
      'm',
    ),
  )
  refused(
    results(t, { ...whole, ...lose(100, 80) }),
    /rising-wolf-940001-off counts 100 late and 80 missed decisions in the 9000 turns of mind, and they must be under 2%/,
  )
})

test('the ratio is of the means over seeds, not the mean of the ratios', () => {
  const [falls] = MARKS
  const { ratio, interval } = judge(falls, [1, 3], [2, 3])
  assert.equal(ratio, 1.25)
  // Residuals 0.75 and -0.75 give a standard error of 0.75 on a control mean of 2.
  assert.deepEqual(interval, [1.25 - 1.96 * 0.375, 1.25 + 1.96 * 0.375])
  assert.equal(judge(falls, [2], [2]).interval, null)
  assert.throws(() => judge(falls, [0, 0], [1, 0]), /no ratio/)
})

test('incomplete results carry no verdict', (t) => {
  const missing = results(t)
  rmSync(join(missing, 'demo-r2-30-logan-pass-940003-off'), { recursive: true })
  refused(missing, /cells are missing: demo-r2-30-logan-pass-940003-off/)

  const short = results(
    t,
    at('demo-r2-30-logan-pass-940003-off', (cell) => cell.baseline.forEach((rows) => rows.pop())),
  )
  refused(short, /rules 2, 30 fps, logan-pass is missing seed 940004/)
  // The plan itself covers less than the range it registered.
  const blocks = [plan.blocks[0], plan.blocks[1], { ...plan.blocks[2], seeds: 1 }]
  refused(results(t, { plan: { ...plan, blocks } }), /no block covers seeds 940004-940004/)

  const twice = results(
    t,
    at('demo-r3-unpaced-logan-pass-940003-off', (cell) =>
      cell.baseline.forEach((rows) => (rows[1].seed = 940003)),
    ),
  )
  refused(twice, /has seed 940003 twice/)
  const outside = results(
    t,
    at('demo-r3-unpaced-logan-pass-940003-off', (cell) =>
      cell.baseline.forEach((rows) => (rows[1].seed = 940005)),
    ),
  )
  refused(outside, /seed 940005, which is outside/)
  refused(results(t, { ledger: [] }), /record block 940001-940002/)
  refused(results(t, { plan: { ...plan, blocks: [plan.blocks[0]] }, ledger: [] }), /no held-out block/)
})

test('results that do not belong together carry no verdict', (t) => {
  const name = 'demo-r2-30-rising-wolf-940001-off'
  const changed = (edit) => results(t, at(name, edit))
  refused(
    changed((cell) => (cell.measure.commit = 'b'.repeat(40))),
    /raced commit b+/,
  )
  refused(
    changed((cell) => (cell.measure.code = 'd'.repeat(64))),
    /raced different code/,
  )
  refused(
    changed((cell) => (cell.measure.race = 'd'.repeat(64))),
    /raced different code/,
  )
  refused(results(t, { change: (cell) => delete cell.measure.race }), /does not have the keys of its code/)
  refused(results(t, { change: (cell) => delete cell.measure.code }), /does not have the keys of its code/)
  refused(
    changed((cell) => (cell.measure.plan.id = 'other')),
    /plan other/,
  )
  refused(
    changed((cell) => (cell.measure.plan.purpose = 'Edited')),
    /different plans/,
  )
  refused(
    changed((cell) => (cell.baseline[0][0].v2.winner = 'rider-09')),
    /control differs between rules 2, unpaced, rising-wolf and rules 2, 30 fps, rising-wolf on seed 940001/,
  )
  refused(
    changed((cell) => cell.baseline.push(cell.baseline[0])),
    /did not report rising-wolf and it alone/,
  )

  const renamed = results(t)
  renameSync(join(renamed, 'demo-r2-30-logan-pass-1-off'), join(renamed, 'copy'))
  refused(renamed, /folder copy is not the cell/)
  const mixed = results(t)
  writeFileSync(
    join(mixed, name, 'baseline.json'),
    JSON.stringify({
      baseline: [
        [940001, 940002].map((seed) => ({
          seed,
          v2: { falls: 20, overtakesPerKm: 10, winner: 'rider-0' + (seed % 8) },
          mind: { falls: 1, overtakesPerKm: 30, ...learning },
          trunks: { falls: 22, overtakesPerKm: 9, ...blind },
        })),
      ],
    }),
  )
  refused(mixed, /reports another fallsPerHeat for the mind/)
  // The same values, saved for other seeds than the report names.
  const seeds = results(t)
  writeFileSync(join(seeds, name, 'report.json'), JSON.stringify({ ...reportOf(seeds, name), seeds: [1, 2] }))
  refused(seeds, /reports other seeds than it saved/)
  refused(
    changed((cell) => delete cell.baseline[0][1].mind.falls),
    /has no falls for seed 940002/,
  )
  refused(join(seeds, 'nowhere'), /nowhere does not exist/, ...ledgerOf(seeds))
  mkdirSync(join(seeds, 'empty', '.part-1'), { recursive: true })
  refused(join(seeds, 'empty'), /empty holds no cells/, ...ledgerOf(seeds))
  const wide = results(t)
  writeFileSync(join(wide, name, 'baseline.json'), JSON.stringify({ baseline: [[], []] }))
  refused(wide, /did not save the heats of rising-wolf and no others/)
  rmSync(join(wide, name, 'baseline.json'))
  refused(wide, /baseline\.json is missing/)
  refused(results(t, { change: (cell) => delete cell.measure.commit }), /does not name its commit/)
  refused(results(t), /usage: node/, '--json', '--markdown')
})

test('the 60 fps cells must equal the unpaced ones on every seed, in every saved field', (t) => {
  const one = (options) => results(t, { plan: full, ledger: fullLedger, ...options })
  const text = run(one({})).stdout
  assert.match(text, /60 fps cells equal the unpaced cells on 100 seeds.* all 28 pairs/)
  assert.equal(text.match(/60 fps/g).length, 1)

  // A field no mark reads, a nested one, and one of the control, each on one seed.
  const name = 'demo-r3-60-garden-wall-940001-off'
  for (const edit of [(row) => (row.mind.late = 1), (row) => (row.mind.quality.closePasses = 9)])
    refused(
      one(at(name, (cell) => edit(cell.baseline[0][41]))),
      new RegExp(
        `the 60 fps race is not the unpaced race: the mind differs on rules 3, garden-wall, seed 940042\\. ` +
          'The 60 fps cells must then be raced on all 400 seeds and judged like the others: push a plan with "sixty": {"of":"demo"} ',
      ),
    )
  // The control does not depend on the pacing, so no 60 fps race on more seeds could settle this.
  refused(
    one(at(name, (cell) => (cell.baseline[0][41].v2.winner = 'rider-09'))),
    /control differs between rules 3, unpaced, garden-wall and rules 3, 60 fps, garden-wall on seed 940042/,
  )
  // The first seed and the hundredth are compared like the others.
  for (const i of [0, 99])
    refused(
      one(at(name, (cell) => (cell.baseline[0][i].mind.late = 1))),
      new RegExp(`the mind differs on rules 3, garden-wall, seed ${940001 + i}\\.`),
    )
  // Its place in the plan is checked too.
  const late = { ...full, blocks: full.blocks.map(({ fps, ...block }) => block) }
  const { status, stdout } = run(one({ plan: late }))
  assert.equal(status, 2)
  assert.match(stdout, /60 fps on the first 100 held-out seeds of logan-pass \(this plan has 0 of them\)/)
})

test('a course outside the comparison set is reported and never judged', (t) => {
  const one = (values, more = () => {}) =>
    results(t, {
      plan: full,
      ledger: fullLedger,
      change: (cell, settings) => (minds(values)(cell, settings), more(cell, settings)),
    })
  const bad = { falls: 40, overtakesPerKm: 1 }
  const missing = one({ ...unpaced(2, 'iceberg-lake', bad), '3 30 iceberg-lake': bad })
  const { status, stdout } = run(missing)
  assert.equal(status, 0, stdout)
  assert.match(stdout, /^PASS: all 40 checks/m)
  const [judged, reported] = stdout.split('Reported, not judged. Falls per heat')
  assert.doesNotMatch(judged, /iceberg-lake/)
  assert.match(reported, /2 +unpaced +iceberg-lake +100 +20\.000 +40\.000 +2\.0000 .* outside/)
  assert.match(reported, /all 28 pairs/)
  const json = JSON.parse(run(missing, '--json').stdout)
  assert.deepEqual([json.cells.length, json.reported.length, json.missed], [20, 36, []])
  assert.match(run(missing, '--markdown').stdout, /\*\*Reported, not judged\. Overtakes per kilometre/)

  // Nor does its 60 fps race, or a control that never fell. Both are said.
  const odd = run(
    one({}, (cell, { fps, courses }) => {
      if (courses === 'iceberg-lake' && fps === '60') cell.baseline[0][3].mind.late = 1
      if (courses === 'bowman-lake') for (const row of cell.baseline[0]) row.v2.falls = 0
    }),
  )
  assert.equal(odd.status, 0, odd.stderr)
  assert.match(odd.stdout, /On iceberg-lake, which is not judged, the 60 fps race under rules 2 is not/)
  assert.match(odd.stdout, /60 fps +iceberg-lake/)
  assert.match(odd.stdout, /bowman-lake +100 +0\.000 +21\.000 +n\/a +n\/a +no ratio/)

  // A comparison course stays judged, on however few seeds.
  const demo = { ...plan, courses: ['garden-wall', 'iceberg-lake'] }
  const small = JSON.parse(run(results(t, { plan: demo }), '--json').stdout)
  assert.deepEqual(new Set(small.cells.map((c) => c.course)), new Set(['garden-wall']))
  assert.deepEqual(new Set(small.reported.map((c) => c.course)), new Set(['iceberg-lake']))
})

const wolf = { course: 'rising-wolf', rules: 2, fps: 'unpaced' }
const wall = { course: 'garden-wall', rules: 3, fps: 30 }
const woods = { course: 'numa-woods', rules: 3, fps: 30 }
const misses = {
  ...unpaced(2, 'rising-wolf', fell),
  '3 30 garden-wall': { overtakesPerKm: 9.4 },
}

test('one or two missed cells may have a second block, and three are a miss outright', (t) => {
  const one = (values) => results(t, { plan: full, ledger: fullLedger, change: minds(values) })
  const verdict = (dir) => {
    const { status, stdout } = run(dir)
    assert.equal(status, 1, stdout)
    return stdout.trimEnd().split('\n').at(-1)
  }
  const single = one(unpaced(2, 'rising-wolf', { ...fell, overtakesPerKm: 9 }))
  // Both marks of one cell are one missed cell.
  assert.equal(
    verdict(single),
    'MISS: 2 of 40 checks miss their mark, in 1 of 20 cells: rules 2, unpaced, rising-wolf. Decision 14 ' +
      'allows one second block of 400 fresh seeds for exactly these cells. Its plan has "second": ' +
      JSON.stringify({ of: 'demo', cells: [wolf] }),
  )
  const two = one(misses)
  assert.match(verdict(two), /in 2 of 20 cells: .* Decision 14 allows one second block/)
  assert.deepEqual(JSON.parse(run(two, '--json').stdout).next, { of: 'demo', cells: [wolf, wall] })
  const three = one({ ...misses, '3 30 numa-woods': fell })
  assert.match(verdict(three), /^MISS outright: 3 of 40 checks .* in 3 of 20 cells: .* so none applies\.$/)
  assert.equal(JSON.parse(run(three, '--json').stdout).next, null)
})

test('a second first block on the same racing code gets no verdict, unless the ledger says why', (t) => {
  const reason = 'The runners of p1-old lost 31 of 144 cells, so it has no verdict.'
  const old = { ...fullLedger[0], start: 930001, plan: 'p1-old' }
  const one = (...l) => results(t, { plan: full, ledger: l })
  const again = { ...fullLedger[0], after: 'p1-old', reason }
  const no = (message, ...l) => refused(one(...l), message)
  const retry =
    /plan demo is a new first block for racing code .* plan p1-old on seeds 930001-930400, race key e+\. .* "after", with a "reason"/
  no(retry, old, fullLedger[0])
  // Neither its place in the ledger nor another code key, from an edited document, hides it.
  no(retry, fullLedger[0], { ...old, code: 'd'.repeat(64) })
  no(/registered after plan nowhere, which has no first block/, old, { ...again, after: 'nowhere' })
  // Two were raced before, and only one is named.
  const older = { ...old, start: 920001, plan: 'p1-older' }
  no(/plan p1-older on seeds 920001-920400/, older, old, again)

  // With a reason there is a verdict, and every form of it begins with the block before and the reason.
  const told = one(old, again)
  const note = `SECOND FIRST BLOCK: plan p1-old, seeds 930001-930400, was registered before plan demo for the same racing code. Its code key is ${CODE} and its race key ${RACE}. The ledger's reason for plan demo: "${reason}"`
  const text = run(told)
  assert.equal(text.status, 0, text.stderr)
  assert.ok(text.stdout.startsWith(note + '\n'), text.stdout)
  assert.ok(text.stdout.includes(`Code key ${CODE}, race key ${RACE}.`))
  assert.ok(run(told, '--markdown').stdout.startsWith(`**${note}**\n`))
  const json = run(told, '--json').stdout
  assert.ok(json.startsWith('{\n  "notes": ['))
  const result = JSON.parse(json)
  assert.deepEqual([result.notes, result.reason, result.code, result.race], [[note], reason, CODE, RACE])
  assert.deepEqual([result.after, result.firsts[0].plan, result.firsts[0].same], ['p1-old', 'p1-old', true])
  // A chain names each block and each reason.
  const why = 'The runners went away half way through.'
  const chain = run(one(older, { ...old, after: 'p1-older', reason: why }, again)).stdout.split('\n\n')
  assert.ok(chain[0].includes('p1-older') && chain[1].includes('p1-old,') && chain[1].includes(why))

  // Judged again after a later block was registered, the first one says so.
  const later = run(one(fullLedger[0], { ...old, plan: 'p1-new', after: 'demo', reason }))
  assert.equal(later.status, 0, later.stderr)
  assert.match(
    later.stdout,
    /^RACED AGAIN LATER: plan p1-new, .* The ledger's reason for plan p1-new: "The runners/,
  )

  // Other racing code may have a block of its own. The earlier one is named.
  const other = run(one({ ...old, race: 'f'.repeat(64) }, fullLedger[0]))
  assert.equal(other.status, 0, other.stderr)
  assert.match(
    other.stdout,
    /^Earlier first block: plan p1-old, seeds 930001-930400, for other racing code .*f{64}/,
  )
  // A shorter block, and the second block of a plan, are not first blocks.
  const beside = [
    { ...old, seeds: 100 },
    { ...old, start: 920001, plan: 'x', secondOf: 'p1-older' },
  ]
  assert.deepEqual(JSON.parse(run(one(...beside, fullLedger[0]), '--json').stdout).firsts, [])
})

// What the guide says a rehearsal prints. Any other message there is a fault in the chain.
const REHEARSED =
  'No verdict: the marks also need 400 held-out seeds (this plan has 10), ' +
  COMPARISON_COURSES.map(
    (course) => `60 fps on the first 100 held-out seeds of ${course} (this plan has 3 of them), `,
  ).join('') +
  'the reported courses at all three pacings on the first 100 held-out seeds: hidden-lake and reynolds-creek and ' +
  'many-glacier and two-medicine and bowman-lake and piegan-shoulder and josephine-bowl and mount-brown and ' +
  'iceberg-lake, the arm trunks on the first 100 held-out seeds.'

test('a rehearsal judges nothing and lacks only seeds, and a later first block names it', (t) => {
  const keys = { code: CODE, race: RACE }
  const { plan: tried, entry } = fillPlan('rehearsal', { id: 'try', start: 930001, date: '2026-12-23', keys })
  const { status, stdout, stderr } = run(results(t, { plan: tried, ledger: [entry, ...fullLedger] }))
  assert.equal(status, 2, stderr)
  assert.equal(stdout.trimEnd().split('\n').at(-1), REHEARSED)
  assert.ok(readFileSync(join(root, 'CONTRIBUTING.md'), 'utf8').includes(REHEARSED))

  const one = (...entries) => run(results(t, { plan: full, ledger: [...entries, ...fullLedger] }))
  const line = `Rehearsal: plan try, seeds 930001 to 930010, on this racing code, code key ${CODE}`
  const told = one(entry)
  assert.equal(told.status, 0, told.stderr)
  assert.ok(told.stdout.startsWith(line + '\n'), told.stdout)
  const elsewhere = { ...entry, race: 'f'.repeat(64), code: 'f'.repeat(64) }
  assert.match(one(elsewhere).stdout, /^Rehearsal: plan try, .*, on other racing code, code key f{64}\n/)
  // A hundred seeds show the learned trees, so a plan of them is named as well, in every form.
  const look = { start: 920001, seeds: 100, date: '2026-12-23', plan: 'look', measured: 'Arms' }
  const looked = results(t, { plan: full, ledger: [look, ...fullLedger] })
  const lines = ['Held-out plan: plan look, seeds 920001 to 920100, its code not recorded']
  assert.ok(run(looked).stdout.startsWith(lines[0] + '\n'))
  assert.ok(run(looked, '--markdown').stdout.startsWith(`**${lines[0]}**\n`))
  assert.deepEqual(JSON.parse(run(looked, '--json').stdout).notes, lines)
  // One without a plan's id has nothing to be named by, and this plan's own second block needs no line.
  assert.deepEqual(
    JSON.parse(
      run(results(t, { plan: full, ledger: [{ ...look, plan: null }, ...bothRanges] }), '--json').stdout,
    ).notes,
    [],
  )
})

test('results must be of the code that their ledger entry names', (t) => {
  for (const [key, value] of [
    ['code', 'd'.repeat(64)],
    ['race', 'd'.repeat(64)],
  ])
    refused(
      results(t, { plan: full, ledger: [{ ...fullLedger[0], [key]: value }] }),
      /plan demo raced code c+ \(race key e+\), and its ledger entry is for code/,
    )
  const { code, ...without } = fullLedger[0]
  refused(results(t, { plan: full, ledger: [without] }), /needs the "code" and "race"/)
})

test('an entry taken out of the ledger still counts, by the history of the repository', () => {
  const run = (history) => () => otherFirsts(fullLedger[0], [...fullLedger, ...history])
  const old = { ...fullLedger[0], start: 930001, plan: 'p1-old' }
  assert.throws(run([old]), /plan p1-old on seeds 930001-930400/)
  // The entry was edited to name other code, or none.
  assert.throws(run([{ ...old, race: 'f'.repeat(64) }, old]), /plan p1-old on seeds/)
  const { race, ...bare } = old
  assert.throws(run([bare]), /plan p1-old on seeds .* race key not recorded/)
  assert.deepEqual(run([])(), [])
})

test('without --ledger the history of the checkout is read too', (t) => {
  // A checkout of its own that holds marks.mjs and what it loads.
  const cwd = mkdtempSync(join(tmpdir(), 'marks-checkout-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const file of loaded(['scripts/relate/marks.mjs'])) cpSync(join(root, file), join(cwd, file))
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'))
  writeFileSync(join(cwd, '.gitignore'), 'node_modules')
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd })
  const commit = (ledger) => {
    writeFileSync(join(cwd, LEDGER), JSON.stringify(ledger))
    git('add', '-A')
    git('commit', '--quiet', '--no-gpg-sign', '-m', 'c')
  }
  git('init', '--quiet')
  commit([])
  const keys = codeKeys(cwd)
  const listed = [{ ...fullLedger[0], ...keys }]
  const small = { ...full, rules: [2], fps: ['unpaced'], courses: ['rising-wolf'] }
  const dir = results(t, {
    plan: { ...small, blocks: full.blocks.slice(1).map(({ label, start }) => ({ label, start })) },
    ledger: listed,
    change: (cell) => Object.assign(cell.measure, keys),
  })
  rmSync(join(dir, 'ledger.json'))
  const judged = () =>
    spawnSync(process.execPath, [join(cwd, 'scripts/relate/marks.mjs'), dir], { cwd: dir, encoding: 'utf8' })
  // Registered before, and taken out again.
  const old = [{ ...listed[0], start: 930001, plan: 'p1-old' }]
  commit(listed)
  const alone = judged()
  assert.match(alone.stdout, /^No verdict: the marks also need rules 3/m, alone.stderr)
  assert.doesNotMatch(alone.stdout, /ledger file alone|TRIAL/)
  // With --ledger the same is a trial, in words and in the JSON.
  const file = join(cwd, 'trial.txt')
  writeFileSync(file, JSON.stringify(listed))
  const trial = (...args) =>
    spawnSync(process.execPath, [join(cwd, 'scripts/relate/marks.mjs'), dir, '--ledger', file, ...args], {
      encoding: 'utf8',
    }).stdout
  assert.match(trial(), /^TRIAL, no verdict to report: with --ledger, /m)
  const { trial: tried, verdict } = JSON.parse(trial('--json'))
  assert.deepEqual([tried, verdict], [true, null])
  rmSync(file)
  // A rehearsal and another plan that the ledger no longer lists are still named.
  const small10 = { start: 920001, seeds: 10, date: '2026-12-23', plan: 'try', measured: 'A try' }
  commit([{ ...small10, rehearsal: true }, { ...small10, start: 920101, plan: 'look' }, ...listed])
  commit(listed)
  const gone = judged().stdout.split('\n\n')
  assert.deepEqual(gone.slice(0, 2), [
    'Rehearsal: plan try, seeds 920001 to 920010, its code not recorded',
    'Held-out plan: plan look, seeds 920101 to 920110, its code not recorded',
  ])
  // One that history lists after this plan takes nothing from it. It is named.
  commit(old)
  commit(listed)
  const later = judged()
  assert.match(later.stdout, /^Registered later: plan p1-old, seeds 930001-930400/, later.stderr)
  assert.match(later.stdout, /^No verdict: the marks also need rules 3/m)
  // One that was there before it does.
  git('checkout', '--quiet', '--orphan', 'again')
  git(
    'branch',
    '--quiet',
    '-D',
    git('branch', '--format=%(refname:short)').toString().trim().split('\n').at(-1),
  )
  commit(old)
  commit(listed)
  const after = judged()
  assert.equal(after.status, 2)
  assert.match(after.stderr, /plan demo is a new first block .* plan p1-old on seeds 930001-930400/)
})

test('only the code that raced may judge, with nothing changed but the plan and the ledger', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'marks-judge-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const file of loaded(['scripts/relate/marks.mjs'])) cpSync(join(root, file), join(cwd, file))
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'))
  writeFileSync(join(cwd, '.gitignore'), 'node_modules')
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd })
  const commit = () => {
    git('add', '-A')
    git('commit', '--quiet', '--no-gpg-sign', '-m', 'c')
  }
  git('init', '--quiet')
  commit()
  const keys = codeKeys(cwd)
  const ledger = [{ ...fullLedger[0], ...keys }]
  const dir = results(t, {
    plan: full,
    ledger,
    change: (cell, settings) => {
      Object.assign(cell.measure, keys)
      minds(unpaced(2, 'rising-wolf', fell))(cell, settings)
    },
  })
  rmSync(join(dir, 'ledger.json'))
  const judged = () => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [join(cwd, 'scripts/relate/marks.mjs'), dir],
      { encoding: 'utf8' },
    )
    return [status, stdout + stderr]
  }
  // The ledger and the plan may be changed and not yet committed.
  writeFileSync(join(cwd, LEDGER), JSON.stringify(ledger))
  writeFileSync(join(cwd, PLAN), '{}')
  const [status, text] = judged()
  assert.equal(status, 1, text)
  assert.match(text, /^MISS: 1 of 40 checks/m)
  assert.doesNotMatch(text, /TRIAL/)
  const form = JSON.parse(
    spawnSync(process.execPath, [join(cwd, 'scripts/relate/marks.mjs'), dir, '--json'], { encoding: 'utf8' })
      .stdout,
  )
  assert.deepEqual([form.trial, form.verdict, form.pass], [false, 'miss', false])
  commit()

  // A softer mark would turn the miss into a pass.
  const marks = join(cwd, 'scripts/relate/marks.mjs')
  const source = readFileSync(marks, 'utf8')
  const softer = source.replace('most: 1.05', 'most: 1.2')
  assert.notEqual(softer, source)
  writeFileSync(marks, softer)
  // Not even a trial with it ends as a pass does.
  const lenient = spawnSync(process.execPath, [marks, dir, '--ledger', join(cwd, LEDGER)], {
    encoding: 'utf8',
  })
  assert.equal(lenient.status, 10, lenient.stderr)
  assert.match(lenient.stdout, /^TRIAL, no verdict to report: /m)
  assert.match(lenient.stdout, /\nTRIAL, not a verdict: PASS: all 40 checks meet their mark\.\n$/)
  assert.doesNotMatch(lenient.stdout, /^(PASS|MISS)/m)
  assert.match(
    judged().join(' '),
    /^2 No verdict: this checkout cannot judge: the checkout has changes that HEAD does not hold/,
  )
  commit()
  const [refusal, why] = judged()
  assert.equal(refusal, 2)
  assert.match(
    why,
    /^No verdict: this checkout is not the judge of plan demo\. Its keys are code [0-9a-f]{64} and race/,
  )
  assert.ok(
    why.includes(
      `the run recorded code ${keys.code} and race ${keys.race}. Check out commit ${'a'.repeat(40)}`,
    ),
  )
  // A document changes only the code key, and that is another checkout too.
  writeFileSync(marks, source)
  writeFileSync(join(cwd, 'notes.md'), 'x')
  commit()
  assert.match(judged().join(' '), /^2 No verdict: this checkout is not the judge/)
})

const secondPlan = (cells, changes) => ({
  id: 'demo-second',
  second: { of: 'demo', cells },
  blocks: [1, 2, 3, 4].map((i) => ({ label: 'second-' + i, start: 949901 + 100 * i })),
  seeds: 100,
  ...changes,
})
const bothRanges = [...fullLedger, { ...fullLedger[0], start: 950001, plan: 'demo-second', secondOf: 'demo' }]
// The first run and its second block, judged together.
function pair(t, { values = misses, cells = [wolf, wall], again = {}, change, keys, ...changes } = {}) {
  // `keys` are those of the second run's code, in its results and its ledger entry.
  const ledger = [bothRanges[0], { ...bothRanges[1], ...keys }]
  const first = results(t, { plan: full, ledger, change: minds(values) })
  const second = results(t, {
    plan: secondPlan(cells, changes),
    ledger,
    change: (cell, settings) => {
      Object.assign(cell.measure, { commit: 'b'.repeat(40), ...keys })
      minds(again)(cell, settings)
      change?.(cell, settings)
    },
  })
  return [first, '--second', second]
}

test('a second block settles the missed cells on all 800 seeds', (t) => {
  // The first 400 seeds have 21.2 falls and 9.4 overtakes, so these bring both exactly to their mark.
  const level = { '2 unpaced rising-wolf': { falls: 20.8 }, '3 30 garden-wall': { overtakesPerKm: 9.6 } }
  const good = pair(t, { again: level })
  const { status, stdout, stderr } = run(...good)
  assert.equal(status, 0, stdout + stderr)
  assert.match(stdout, /^PASS under decision 14: the 18 cells that passed on the first block stand/m)
  assert.match(stdout, /Second block: plan demo-second, commit b{40}, the same code, .*950001-950400/)
  assert.match(
    stdout,
    /rising-wolf +Falls per heat, at most 1\.05 +1\.0600 \(21\.200 \/ 20\.000\) +1\.0400 \(20\.800 \/ 20\.000\) +1\.0500 \(21\.000 \/ 20\.000\) .* pass/,
  )
  assert.match(run(...good, '--markdown').stdout, /\| first 400 \| second 400 \| all 800 \|/)
  const json = JSON.parse(run(...good, '--json').stdout)
  assert.deepEqual([json.pass, json.next, json.second.missed], [true, null, []])
  assert.match(json.decidedBy, /decision 14/)
  for (const cell of json.second.cells)
    assert.deepEqual([cell.first.seeds, cell.second.seeds, cell.pooled.seeds], [400, 400, 800])

  // A hair either way, for each mark. The other mark of a cell counts on the 800 as well.
  for (const [cell, value, pass] of [
    ['2 unpaced rising-wolf', { falls: 20.79999 }, true],
    ['2 unpaced rising-wolf', { falls: 20.80001 }, false],
    ['3 30 garden-wall', { overtakesPerKm: 9.60001 }, true],
    ['3 30 garden-wall', { overtakesPerKm: 9.59999 }, false],
    ['2 unpaced rising-wolf', { falls: 20, overtakesPerKm: 9.49999 }, false],
  ]) {
    const { status, stdout } = run(...pair(t, { again: { ...level, [cell]: value } }))
    assert.equal(status, pass ? 0 : 1, stdout)
    const verdict = stdout.trimEnd().split('\n').at(-1)
    if (pass) assert.match(verdict, /^PASS under decision 14/)
    else {
      const [rules, , course] = cell.split(' ')
      assert.match(verdict, new RegExp(`^MISS under decision 14: .*rules ${rules}, .*${course} still misses`))
      assert.match(verdict, /There is no third block/)
    }
  }
})

test('the ratio on 800 seeds is of the means over both blocks, not the mean of two ratios', (t) => {
  // The control falls 20 times a heat in the first block. In a second with other falls the blocks weigh
  // differently.
  const change = (control, falls) => (cell) => {
    for (const row of cell.baseline[0]) {
      row.v2.falls = control
      row.mind.falls = falls
    }
  }
  const one = { values: unpaced(2, 'rising-wolf', fell), cells: [wolf] }
  const status = (...falls) => run(...pair(t, { ...one, change: change(...falls) })).status
  // 63 falls to 60, exactly at the mark. The two ratios, 1.06 and 1.045, have the mean 1.0525.
  assert.equal(status(40, 41.8), 0)
  assert.equal(status(40, 41.81), 1)
  // 31.6 falls to 30, which is 1.0533. The two ratios, 1.06 and 1.04, have the mean 1.05.
  assert.equal(status(10, 10.4), 1)
})

test('a second block counts only as the one decision 14 allows', (t) => {
  const no = (options, message) => {
    const [first, ...rest] = pair(t, options)
    refused(first, message, ...rest)
  }
  no({ values: {} }, /no cell of plan demo missed/)
  no({ values: { ...misses, '3 30 numa-woods': fell } }, /3 cells of plan demo missed, .* miss outright/)
  no({ cells: [wolf, woods] }, /raced rules 3, 30 fps, numa-woods, which did not miss in plan demo/)
  no({ cells: [wolf] }, /left out rules 3, 30 fps, garden-wall, which missed/)
  no({ cells: [wolf, wall, woods] }, /second\.cells must list 1 to 2 cells/)
  no({ keys: { code: 'd'.repeat(64) } }, /raced different code: demo at a+ has key c+/)
  no({ flags: { senses: 'off' } }, /plan demo raced --senses on and plan demo-second off/)
  no({ flags: { difficulty: 'none' } }, /raced --difficulty normal and plan demo-second none/)

  const name = 'demo-second-r2-unpaced-rising-wolf-950101-off'
  no(
    at(name, (cell) => cell.baseline[0].pop()),
    /rules 2, unpaced, rising-wolf is missing seed 950200/,
  )
  no(
    at(name, (cell) => (cell.baseline[0][5].seed = 950101)),
    /has seed 950101 twice/,
  )
  const [first, , second] = pair(t)
  const refusedPair = (message, ...args) => refused(args[0], message, ...args.slice(1))
  refusedPair(/--second is given once/, first, '--second', second, '--second', second)
  refusedPair(/plan demo-second is the second block of plan demo: give that/, second)
  refusedPair(/plan demo-second is the second block of plan demo: give that/, second, '--second', second)
  refusedPair(/plan demo is not a second block/, first, '--second', first)
  rmSync(join(second, name), { recursive: true })
  refusedPair(new RegExp('cells are missing: ' + name), first, '--second', second)

  // The control may not depend on the pacing in the second block either.
  no(
    {
      values: { ...unpaced(3, 'garden-wall', fell), '3 30 garden-wall': fell },
      cells: [wall, { ...wall, fps: 'unpaced' }],
      ...at('demo-second-r3-30-garden-wall-950001-off', (cell) => (cell.baseline[0][0].v2.winner = 'x')),
    },
    /control differs between rules 3, .* garden-wall on seed 950001/,
  )

  // A second block of another plan, and of a plan without the full shape.
  const other = [{ ...fullLedger[0], start: 960001, plan: 'other', race: 'f'.repeat(64) }]
  const strange = results(t, {
    plan: secondPlan([wolf], { second: { of: 'other', cells: [wolf] } }),
    ledger: [...fullLedger, ...other, { ...bothRanges[1], secondOf: 'other' }],
  })
  refusedPair(/second block of another plan than demo/, first, '--second', strange, ...ledgerOf(strange))
  const short = results(t, {
    plan: { ...full, rules: [2] },
    ledger: bothRanges,
    change: minds(misses),
  })
  const [, , again] = pair(t, { cells: [wolf] })
  refusedPair(/plan demo gives no verdict, as it lacks rules 3/, short, '--second', again)
})

const sixtyPlan = (changes) => ({
  id: 'demo-sixty',
  sixty: { of: 'demo' },
  blocks: [1, 2, 3, 4].map((i) => ({ label: 'sixty-' + i, start: 939901 + 100 * i })),
  seeds: 100,
  ...changes,
})
// What a paced heat may differ in without moving a mark.
const parted = { '2 60 rising-wolf': { late: 1 } }
// The first run, with 60 fps on its first 100 seeds, and its follow-up on all 400.
function followed(t, { values = {}, first = {}, again = {}, change, ...changes } = {}) {
  const all = { ...parted, ...values }
  const one = results(t, { plan: full, ledger: bothRanges, change: minds({ ...all, ...first }) })
  const sixty = results(t, {
    plan: sixtyPlan(changes),
    ledger: bothRanges,
    change: (cell, settings) => {
      cell.measure.commit = 'd'.repeat(40)
      minds({ ...all, ...again })(cell, settings)
      change?.(cell, settings)
    },
  })
  return [one, '--sixty', sixty]
}

test('60 fps heats that differ are judged as ten more cells once all 400 seeds were raced', (t) => {
  const good = followed(t)
  refused(good[0], /the mind differs on rules 2, rising-wolf, seed 940001/)
  const { status, stdout, stderr } = run(...good)
  assert.equal(status, 0, stdout + stderr)
  assert.match(stdout, /^PASS: all 60 checks/m)
  assert.match(
    stdout,
    /not the unpaced race in 1 of the 10 judged pairs .* first on rules 2, rising-wolf, seed 940001\. So all 10 are judged like the others, on 400 seeds that plan demo-sixty raced at commit d{40}/,
  )
  assert.equal(stdout.match(/^[23] +60 fps +\S+ +400 .* pass$/gm).length, 20)
  // The reported courses still race the same at both.
  assert.match(stdout, /equal the unpaced cells on 100 seeds.* all 18 pairs .* They are not listed again/)
  const json = JSON.parse(run(...good, '--json').stdout)
  assert.deepEqual([json.cells.length, json.sixtyJudged, json.followUp.plan], [30, true, 'demo-sixty'])
  assert.match(run(...good, '--markdown').stdout, /\| 2 \| 60 fps \| rising-wolf \| 400 \|/)

  // A 60 fps cell passes or misses by its own ratio, and counts among the misses of all 30.
  const slow = { '3 60 numa-woods': { falls: 21.01 } }
  const missed = run(...followed(t, { values: slow }))
  assert.equal(missed.status, 1, missed.stderr)
  assert.match(missed.stdout, /1 of 60 checks miss their mark, in 1 of 30 cells: rules 3, 60 fps, numa-woods/)
  assert.match(missed.stdout, /"cells":\[\{"course":"numa-woods","rules":3,"fps":60\}\]\}$/m)
  const both = { '2 30 garden-wall': fell, '3 30 garden-wall': fell }
  const three = run(...followed(t, { values: { ...slow, ...both } }))
  assert.equal(three.status, 1)
  assert.match(three.stdout, /^MISS outright: 3 of 60 checks .* in 3 of 30 cells/m)

  // One plan may race 60 fps on all seeds itself. Heats that are equal there need no verdict of their own.
  const whole = { ...full, blocks: full.blocks.map((b) => ({ ...b, fps: ['unpaced', 60, 30] })) }
  const own = (values) => run(results(t, { plan: whole, ledger: fullLedger, change: minds(values) }))
  assert.match(own(parted).stdout, /^PASS: all 60 checks/m)
  assert.equal(own({ ...parted, ...slow }).status, 1)
  assert.match(own({}).stdout, /^PASS: all 40 checks/m)
})

test('a 60 fps cell that missed may use the second block', (t) => {
  const cell = { course: 'numa-woods', rules: 3, fps: 60 }
  const slow = { '3 60 numa-woods': fell }
  const [first, ...sixty] = followed(t, { values: slow })
  const second = (falls) => pair(t, { cells: [cell], again: { '3 60 numa-woods': { falls } } })[2]
  const good = run(first, ...sixty, '--second', second(20.8))
  assert.equal(good.status, 0, good.stdout + good.stderr)
  assert.match(good.stdout, /^PASS under decision 14: the 29 cells that passed on the first block stand/m)
  assert.equal(run(first, ...sixty, '--second', second(20.9)).status, 1)
})

test('a 60 fps follow-up counts only for the run it follows', (t) => {
  const no = (options, message) => {
    const [first, ...rest] = followed(t, options)
    refused(first, message, ...rest)
  }
  const equal = { '2 60 rising-wolf': {} }
  no({ values: equal }, /every judged 60 fps heat of plan demo equals the unpaced one/)
  no(
    { again: { '2 60 rising-wolf': { intents: 8 } } },
    /the 60 fps race does not repeat: rules 2, 60 fps, rising-wolf differs on seed 940001 between plans demo/,
  )
  no(
    { change: (cell) => cell.baseline[0].forEach((row) => (row.v2.winner = 'x')) },
    /the 60 fps race does not repeat: rules 2, 60 fps, logan-pass differs on seed 940001 between plans demo/,
  )
  no({ flags: { senses: 'off' } }, /plan demo raced --senses on and plan demo-sixty off/)
  no(
    { change: (cell) => (cell.measure.code = 'd'.repeat(64)) },
    /plan demo-sixty raced code d+ .* and its ledger entry is for code c/,
  )
  const name = 'demo-sixty-r3-60-logan-pass-940301-off'
  no(
    at(name, (cell) => cell.baseline[0].pop()),
    /rules 3, 60 fps, logan-pass is missing seed 940400/,
  )
  no(
    at(name, (cell) => (cell.baseline[0][3].v2.winner = 'x')),
    /control differs between rules 3, .* logan-pass on seed 940304/,
  )

  const [first, , sixty] = followed(t)
  const say = (message, ...args) => refused(args[0], message, ...args.slice(1))
  say(/plan demo-sixty is the 60 fps follow-up of plan demo: give that plan's folder first/, sixty)
  say(/--sixty is given once/, first, '--sixty', sixty, '--sixty', sixty)
  say(/plan demo is not a 60 fps follow-up/, first, '--sixty', first)
  say(/plan demo-sixty is not a second block/, first, '--sixty', sixty, '--second', sixty)
  rmSync(join(sixty, name), { recursive: true })
  say(new RegExp('cells are missing: ' + name), first, '--sixty', sixty)
  // Of another plan, of a plan without the full shape, and of one that raced them itself.
  const other = [{ ...fullLedger[0], start: 960001, plan: 'other', race: 'f'.repeat(64), code: CODE }]
  const strange = results(t, {
    plan: sixtyPlan({
      sixty: { of: 'other' },
      blocks: [0, 1, 2, 3].map((i) => ({ label: 'x' + i, start: 960001 + 100 * i })),
    }),
    ledger: [...fullLedger, ...other],
    change: (cell) => (cell.measure.race = 'f'.repeat(64)),
  })
  say(/60 fps follow-up of another plan than demo/, first, '--sixty', strange, ...ledgerOf(strange))
  const [, , again] = followed(t)
  const short = results(t, { plan: { ...full, rules: [2] }, ledger: bothRanges, change: minds(parted) })
  say(/plan demo gives no verdict, as it lacks rules 3/, short, '--sixty', again)
  const whole = { ...full, blocks: full.blocks.map((b) => ({ ...b, fps: ['unpaced', 60, 30] })) }
  const own = results(t, { plan: whole, ledger: bothRanges, change: minds(parted) })
  say(/plan demo raced 60 fps on all 400 seeds already/, own, '--sixty', again)
})
