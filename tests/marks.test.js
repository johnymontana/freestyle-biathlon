// The verdict on the outcome marks, from small made-up result folders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COMPARISON_COURSES, DEFAULTS, planCells } from '../scripts/relate/measure-plan.mjs'
import { judge, MARKS } from '../scripts/relate/marks.mjs'

const script = fileURLToPath(new URL('../scripts/relate/marks.mjs', import.meta.url))
const courses = ['logan-pass', 'rising-wolf']
const plan = {
  id: 'demo',
  blocks: [
    { label: 'tuning', start: 1 },
    { label: 'held-out-1', start: 940001, ablate: ['map'] },
    { label: 'held-out-2', start: 940003 },
  ],
  seeds: 2,
  rules: [2, 3],
  fps: ['unpaced', 60],
  courses,
  ablate: [],
}
const ledger = [{ start: 940001, seeds: 4, date: '2026-12-22', plan: 'demo', measured: 'A test' }]
// The smallest plan that carries a verdict.
const full = {
  ...plan,
  blocks: [
    { label: 'tuning', start: 1, seeds: 2 },
    ...[0, 1, 2, 3].map((i) => ({ label: 'held-out-' + i, start: 940001 + 100 * i })),
  ],
  seeds: 100,
  fps: ['unpaced', 60, 30],
  courses: COMPARISON_COURSES,
}
const fullLedger = [{ ...ledger[0], seeds: 400 }]
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const round = (v) => Math.round(v * 1000) / 1000

// Writes a folder as fetch-measure.mjs leaves it. By default every ratio is exactly at its mark.
// `change(cell)` edits what one cell saved, before its report is made from it.
function results(t, { change = () => {}, plan: p = plan, ledger: l = ledger } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'marks-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { courses } = p
  for (const cell of planCells(p)) {
    // compare.mjs records its defaults beside what it was given.
    const settings = {
      ...Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, String(v)])),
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
    const saved = {
      name: cell.name,
      settings,
      measure: { commit: 'a'.repeat(40), plan: structuredClone(p), cell },
      baseline: courses.map(() =>
        seeds.map((seed) => ({
          seed,
          v2: { falls: 20, overtakesPerKm: 10, winner: 'rider-0' + (seed % 8) },
          mind: { falls: 21, overtakesPerKm: 9.5 },
        })),
      ),
    }
    change(saved)
    const side = (rows, key) => ({
      fallsPerHeat: round(mean(rows.map((r) => r[key].falls))),
      overtakesPerKm: round(mean(rows.map((r) => r[key].overtakesPerKm))),
    })
    const report = saved.baseline.map((rows, i) => ({
      course: courses[i],
      v2: side(rows, 'v2'),
      mind: side(rows, 'mind'),
    }))
    mkdirSync(join(dir, cell.name))
    const write = (file, data) => writeFileSync(join(dir, cell.name, file), JSON.stringify(data))
    write('measure.json', saved.measure)
    write('baseline.json', { key: 'k', baseline: saved.baseline })
    write('report.json', { settings, seeds: saved.baseline[0].map((r) => r.seed), report })
  }
  writeFileSync(join(dir, 'ledger.json'), JSON.stringify(l))
  return dir
}

const run = (dir, ...args) =>
  spawnSync(process.execPath, [script, dir, '--ledger', join(dir, 'ledger.json'), ...args], {
    encoding: 'utf8',
  })
const refused = (dir, message) => {
  const { status, stdout, stderr } = run(dir)
  assert.equal(status, 2, stdout + stderr)
  assert.match(stderr, /^No verdict: /)
  assert.match(stderr, message)
  assert.equal(stdout, '')
}
// Edits one cell by name.
const at = (name, edit) => ({ change: (cell) => cell.name === name && edit(cell) })

test('a mind exactly at both marks passes every cell, over the held-out blocks alone', (t) => {
  // The tuning block would fail both marks if it were counted.
  const dir = results(t, {
    plan: full,
    ledger: fullLedger,
    change: (cell) => {
      if (cell.measure.cell.label === 'tuning')
        for (const row of cell.baseline.flat()) row.mind = { falls: 99, overtakesPerKm: 1 }
    },
  })
  const text = run(dir)
  assert.equal(text.status, 0, text.stderr)
  assert.match(text.stdout, /PASS: all 36 checks/)
  assert.match(text.stdout, /held-out seeds 940001-940400/)
  const result = JSON.parse(run(dir, '--json').stdout)
  assert.equal(result.pass, true)
  assert.deepEqual(result.gaps, [])
  assert.equal(result.cells.length, 18)
  for (const cell of result.cells) {
    assert.equal(cell.seeds, 400)
    assert.equal(cell.falls.ratio, 1.05)
    assert.equal(cell.overtakes.ratio, 0.95)
  }
  const markdown = run(dir, '--markdown').stdout
  assert.match(markdown, /\| 3 \| 60 fps \| rising-wolf \| 400 \| 20\.000 \| 21\.000 \| 1\.0500 \|/)
  assert.match(markdown, /\*\*PASS: all 36 checks meet their mark\.\*\*$/m)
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
  const raced = verdict(['map'], ({ baseline }) => {
    for (const row of baseline.flat()) row.split = { map: [] }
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
      ...at('demo-r3-60-940101-off', (cell) => (cell.baseline[1][0].mind[field] = value)),
    })
    const text = run(dir)
    assert.equal(text.status, 1, text.stderr)
    assert.match(text.stdout, /MISS: 1 of 36 checks/)
    assert.ok(text.stdout.includes(shown), text.stdout)
    const missed = JSON.parse(run(dir, '--json').stdout).cells.filter((cell) => !cell[mark].pass)
    assert.deepEqual(
      missed.map(({ rules, fps, course }) => [rules, fps, course]),
      [[3, 60, 'rising-wolf']],
    )
  }
})

test('a plan short of the full shape gives its ratios and no verdict', (t) => {
  const short = (changes, missing, l = fullLedger) => {
    const p = { ...full, ...changes }
    const dir = results(t, { plan: p, ledger: l })
    const { status, stdout, stderr } = run(dir)
    assert.equal(status, 2, stdout + stderr)
    assert.match(stdout, /1\.0500/)
    assert.match(stdout, /These ratios are information only/)
    assert.match(stdout, /^No verdict: the marks also need /m)
    assert.ok(stdout.includes(missing), stdout)
    assert.doesNotMatch(stdout, /PASS|MISS/)
    const json = run(dir, '--json')
    assert.equal(json.status, 2)
    assert.equal(JSON.parse(json.stdout).pass, null)
    assert.equal(run(dir, '--markdown').status, 2)
  }
  short({ rules: [3] }, 'rules 2.')
  short({ fps: ['unpaced', 60] }, '30 fps.')
  short({ courses: COMPARISON_COURSES.slice(0, 2) }, COMPARISON_COURSES[2] + '.')
  short({ flags: { riders: 4 } }, 'riders 8 (this plan sets 4)')
  short({ flags: { map: 'off' } }, 'map on (this plan sets off)')
  short({ flags: { senses: 'off' } }, 'senses on (this plan sets off)')
  short({ flags: { difficulty: 'none' } }, 'difficulty normal (this plan sets none)')
  short({ blocks: full.blocks.slice(0, 4) }, '400 held-out seeds (this plan has 300)', [
    { ...fullLedger[0], seeds: 300 },
  ])
  short({}, 'one registered range (this plan has 2)', [
    { ...fullLedger[0], seeds: 200 },
    { ...fullLedger[0], start: 940201, seeds: 200 },
  ])
  // Everything it lacks is named at once.
  short(
    { rules: [2], fps: [60], courses: ['logan-pass'], flags: { map: 'off', riders: 2 } },
    'rules 3, unpaced',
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
  ])
    refused(
      results(
        t,
        at('demo-r2-60-940001-off', (cell) => (cell.settings[key] = value)),
      ),
      new RegExp(`raced --${key} `),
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
  rmSync(join(missing, 'demo-r2-60-940003-off'), { recursive: true })
  refused(missing, /cells are missing: demo-r2-60-940003-off/)

  const short = results(
    t,
    at('demo-r2-60-940003-off', (cell) => cell.baseline.forEach((rows) => rows.pop())),
  )
  refused(short, /rules 2, 60 fps, logan-pass is missing seed 940004/)
  // The plan itself covers less than the range it registered.
  const blocks = [plan.blocks[0], plan.blocks[1], { ...plan.blocks[2], seeds: 1 }]
  refused(results(t, { plan: { ...plan, blocks } }), /no block covers seeds 940004-940004/)

  const twice = results(
    t,
    at('demo-r3-unpaced-940003-off', (cell) => cell.baseline.forEach((rows) => (rows[1].seed = 940003))),
  )
  refused(twice, /has seed 940003 twice/)
  const outside = results(
    t,
    at('demo-r3-unpaced-940003-off', (cell) => cell.baseline.forEach((rows) => (rows[1].seed = 940005))),
  )
  refused(outside, /seed 940005, which is outside/)
  refused(results(t, { ledger: [] }), /record block 940001-940002/)
  refused(results(t, { plan: { ...plan, blocks: [plan.blocks[0]] }, ledger: [] }), /no held-out block/)
})

test('results that do not belong together carry no verdict', (t) => {
  const name = 'demo-r2-60-940001-off'
  const changed = (edit) => results(t, at(name, edit))
  refused(
    changed((cell) => (cell.measure.commit = 'b'.repeat(40))),
    /raced commit b+/,
  )
  refused(
    changed((cell) => (cell.measure.plan.id = 'other')),
    /plan other/,
  )
  refused(
    changed((cell) => (cell.measure.plan.purpose = 'Edited')),
    /different plans/,
  )
  refused(
    changed((cell) => (cell.baseline[1][0].v2.winner = 'rider-09')),
    /control differs between rules 2, unpaced, rising-wolf and rules 2, 60 fps, rising-wolf on seed 940001/,
  )
  refused(
    changed((cell) => cell.baseline.pop()),
    /did not report the plan's courses/,
  )

  const renamed = results(t)
  renameSync(join(renamed, 'demo-r2-60-1-off'), join(renamed, 'copy'))
  refused(renamed, /folder copy is not the cell/)
  const mixed = results(t)
  writeFileSync(
    join(mixed, name, 'baseline.json'),
    JSON.stringify({
      baseline: courses.map(() =>
        [940001, 940002].map((seed) => ({
          seed,
          v2: { falls: 20, overtakesPerKm: 10, winner: 'rider-0' + (seed % 8) },
          mind: { falls: 1, overtakesPerKm: 30 },
        })),
      ),
    }),
  )
  refused(mixed, /reports another fallsPerHeat for the mind/)
})
