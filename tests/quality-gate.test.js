// Race-quality gate (#197): band file checks, pass and fail per band, and which fails stop CI.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkBands, derive, judge, label, readBands, verdicts } from '../scripts/relate/quality-gate.mjs'

const bandsPath = fileURLToPath(new URL('../scripts/relate/quality-bands.json', import.meta.url))
const quality = fileURLToPath(new URL('../scripts/relate/quality.mjs', import.meta.url))
const open = { m: { title: 'Race 1 · Rules', closed: false } }
const closed = { m: { title: 'Race 1 · Rules', closed: true } }

test('the committed band file is valid and every ranged band names a milestone', () => {
  const bands = readBands(bandsPath)
  assert.ok(bands.gate.courses.length >= 3, 'gate 1 runs three courses')
  assert.equal(bands.gate.seeds, 100)
  assert.equal(bands.gate.rules, '2')
  assert.equal(bands.gate.policy, 'v2', 'gate 1 races policy v2 (#152)')
  assert.equal(bands.gate.difficulty, 'normal', 'at Normal (#153)')
  for (const [name, b] of Object.entries(bands.heat))
    if (b.min !== undefined || b.max !== undefined) assert.ok(bands.milestones[b.milestone], name)
})

test('checkBands refuses unknown milestones, inverted ranges and unowned ranges', () => {
  assert.throws(
    () => checkBands({ milestones: {}, heat: { a: { min: 1, milestone: 'x' } } }),
    /unknown milestone/,
  )
  assert.throws(
    () => checkBands({ milestones: open, heat: { a: { min: 2, max: 1, milestone: 'm' } } }),
    /above max/,
  )
  assert.throws(() => checkBands({ milestones: open, heat: { a: { min: 1 } } }), /no milestone/)
  assert.throws(() => checkBands({ milestones: { m: { title: 't' } } }), /closed/)
  assert.throws(() => checkBands({ milestones: open, gate: { courses: [] } }), /missing riders/)
})

test('judge passes inside the band and enforces a fail only for a closed milestone under the gate', () => {
  const band = { min: 1, max: 3, milestone: 'm' }
  assert.equal(judge(2, band, open, true).status, 'pass')
  assert.equal(judge(1, band, open, true).status, 'pass', 'bounds are inclusive')
  assert.deepEqual(
    [
      judge(4, band, open, true).enforced,
      judge(4, band, closed, false).enforced,
      judge(4, band, closed, true).enforced,
    ],
    [false, false, true],
  )
  assert.equal(judge(null, band, closed, true).status, 'n/a')
  assert.equal(judge(5, {}, closed, true).status, 'no band')
})

test('label says why a fail does not stop the run', () => {
  const band = { max: 1, milestone: 'm' }
  assert.equal(label(judge(2, band, open, false), false), 'fail (report only)')
  assert.equal(label(judge(2, band, open, true), true), 'fail (warns until Race 1 closes)')
  assert.equal(label(judge(2, band, closed, true), true), 'fail')
  assert.equal(label(judge(0, band, closed, true), true), 'pass')
})

test('derive adds falls per rider and verdicts lists only enforced failures', () => {
  assert.equal(derive({ falls: 2, riders: 4 }).fallsPerRider, 0.5)
  const bands = {
    milestones: closed,
    heat: { fallsPerRider: { min: 0.3, max: 1, milestone: 'm' }, falls: {} },
    player: { average: { winRate: { min: 0.25, max: 0.4, milestone: 'm' } } },
  }
  const heat = [{ course: 'a', falls: 0, riders: 4 }]
  const players = [{ course: 'a', level: 'average', winRate: 0.5 }]
  assert.deepEqual(verdicts(heat, players, bands).failures, [])
  assert.deepEqual(verdicts(heat, players, bands, { gate: true }).failures, [
    'a fallsPerRider 0 outside 0.3 to 1',
    'a average winRate 0.5 outside 0.25 to 0.4',
  ])
})

test('pnpm relate:quality -- --gate exits 1 for a closed milestone and 0 while it is open', () => {
  const dir = mkdtempSync(join(tmpdir(), 'quality-gate-'))
  try {
    const run = (isClosed) => {
      const bands = readBands(bandsPath)
      bands.gate = { ...bands.gate, courses: ['logan-pass'], seeds: 1, player: [] }
      // A band no heat can meet, so the result does not depend on tuning.
      bands.heat.passesOnSnow = { min: 1000, milestone: 'race-1', source: 'test' }
      bands.milestones['race-1'].closed = isClosed
      const file = join(dir, `bands-${isClosed}.json`)
      writeFileSync(file, JSON.stringify(bands))
      return spawnSync(process.execPath, [quality, '--gate', '--bands', file], { encoding: 'utf8' })
    }
    const shut = run(true)
    assert.equal(shut.status, 1, shut.stderr)
    assert.match(shut.stderr, /passesOnSnow .* outside ≥ 1000/)
    const pending = run(false)
    assert.equal(pending.status, 0, pending.stderr)
    assert.match(pending.stdout, /fail \(warns until Race 1 closes\)/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('pnpm relate:quality -- --fields reports every difficulty and field size and never fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'quality-fields-'))
  try {
    const bands = readBands(bandsPath)
    assert.deepEqual(bands.fields.riders, [4, 6, 8], 'phones, desktop and the Quick Run maximum')
    assert.deepEqual(bands.fields.difficulties, ['easy', 'normal', 'hard'])
    bands.fields = { ...bands.fields, courses: ['logan-pass'], seeds: 1, riders: [4, 6] }
    // A closed milestone with a band no heat can meet: --fields still exits 0.
    bands.player.average.winRate = { min: 2, milestone: 'race-1', source: 'test' }
    bands.milestones['race-1'].closed = true
    const file = join(dir, 'bands.json')
    writeFileSync(file, JSON.stringify(bands))
    const out = spawnSync(process.execPath, [quality, '--fields', '--json', '--bands', file], {
      encoding: 'utf8',
    })
    assert.equal(out.status, 0, out.stderr)
    const rows = JSON.parse(out.stdout)
    assert.deepEqual(
      rows.map((r) => [r.difficulty, r.riders, r.level]),
      ['easy', 'normal', 'hard'].flatMap((d) => [4, 6].map((n) => [d, n, 'average'])),
    )
    for (const r of rows)
      for (const k of ['winRate', 'meanPlace', 'firstToSecond']) assert.equal(typeof r[k], 'number')
    // It runs its own matrix: never alongside the gate, whose verdicts it would skip.
    const both = spawnSync(process.execPath, [quality, '--fields', '--gate', '--bands', file], {
      encoding: 'utf8',
    })
    assert.notEqual(both.status, 0)
    assert.match(both.stderr, /takes no --gate, --heats or --format/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('verdicts refuses a band that names no measure, whatever the milestone', () => {
  const bands = { milestones: open, heat: { pasesOnSnow: { min: 3, milestone: 'm' } } }
  assert.deepEqual(verdicts([{ course: 'a', passesOnSnow: 4, falls: 0, riders: 4 }], [], bands).failures, [
    'band pasesOnSnow names no race-quality measure',
  ])
})
