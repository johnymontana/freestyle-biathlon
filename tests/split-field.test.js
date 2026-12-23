// The split field: one feature on for half the riders of a heat and off for the other half.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { comparisonArms, racedSwitches, splitArms } from '../scripts/relate/comparison-plan.mjs'
import { excludesZero, readEffects, render } from '../scripts/relate/effects.mjs'
import {
  estimate,
  gridHalves,
  splitDifference,
  student95,
  studentWithin,
} from '../scripts/relate/split-field.mjs'
import { off, raceAll } from './split-heats.js'

const script = (name) => fileURLToPath(new URL('../scripts/relate/' + name, import.meta.url))
// A seed under each ruleset with minds.
const HEATS = [
  { seed: 4, rules: '2' },
  { seed: 5, rules: '3' },
]
// The switches of every arm, each named as the field already has it.
const same = { map: true, routes: true, payoffs: true, trials: true, luck: 0 }
const names = Object.keys(off)
const split = [
  { ...HEATS[0], split: 'map', swap: 0 },
  { ...HEATS[0], split: 'payoffs', swap: 1 },
]
const jobs = {
  full: HEATS,
  none: HEATS.map((at) => ({ ...at, every: same })),
  // The repeat arm switches nothing off, so its heats are the full minds'.
  whole: names.filter((arm) => arm !== 'repeat').flatMap((arm) => HEATS.map((at) => ({ ...at, arm }))),
  all: names.flatMap((name) => HEATS.map((at) => ({ ...at, every: off[name] }))),
  split,
  logan: [{}, { every: same }, { arm: 'map' }, { every: off.map }].map((at) => ({
    ...HEATS[1],
    ...at,
    logan: true,
  })),
}
const raced = await raceAll(Object.values(jobs).flat())
const heats = Object.fromEntries(
  Object.entries(jobs).map(([kind, list]) => [kind, raced.splice(0, list.length)]),
)
heats.whole.splice(2 * names.indexOf('repeat'), 0, ...heats.full)

test('a split field with nobody’s feature off is the full minds’ heat, event for event', () => {
  for (const arm of Object.values(off)) for (const key of Object.keys(arm)) assert.ok(key in same, key)
  for (const i of HEATS.keys()) assert.deepEqual(heats.none[i].story, heats.full[i].story)
})

test('a split field with everyone’s feature off is that arm’s heat, event for event', () => {
  for (const [n, name] of names.entries()) {
    let changed = 0
    for (const [i, { seed }] of HEATS.entries()) {
      const { story } = heats.whole[2 * n + i]
      assert.deepEqual(heats.all[2 * n + i].story, story, `${name}, seed ${seed}`)
      if (!isDeepStrictEqual(story, heats.full[i].story)) changed++
    }
    // Without this the test would pass on switches that do nothing.
    assert.equal(changed > 0, name !== 'repeat', name)
  }
})

test('both hold on Logan Pass with the engine compare.mjs uses', () => {
  const [full, none, whole, all] = heats.logan.map((h) => h.story)
  assert.deepEqual(none, full)
  assert.deepEqual(all, whole)
  assert.notDeepEqual(whole, full)
})

test('only the riders with a feature use it, and the swap gives it to the others', () => {
  const [first, second] = heats.full[0].halves
  const reasons = { map: 'map', payoffs: 'payoff' }
  for (const [i, { split: name, swap }] of split.entries()) {
    const { story, sides } = heats.split[i]
    assert.deepEqual([sides.on.riders, sides.off.riders], swap ? [second, first] : [first, second])
    const used = new Set(story.intents.filter((it) => it.reason === reasons[name]).map((it) => it.rider))
    assert.ok(used.size > 0, name)
    for (const id of used) assert.ok(sides.on.riders.includes(id), `${id} used ${name} while off`)
  }
})

test('each half holds every other slot of the start grid', () => {
  const riders = [2.5, -2.5, 0, 5, -5].map((lane, i) => ({ id: 'r' + i, lane }))
  assert.deepEqual(gridHalves(riders), [
    ['r4', 'r2', 'r3'],
    ['r1', 'r0'],
  ])
  const { lanes, halves } = heats.full[0]
  const [a, b] = halves
  const slot = (id) => lanes.filter((r) => r.lane < lanes.find((o) => o.id === id).lane).length
  assert.deepEqual(
    [a.map(slot), b.map(slot)],
    [
      [0, 2, 4, 6],
      [1, 3, 5, 7],
    ],
  )
})

test('the halves add up to what the heat measures', () => {
  for (const { sides, quality, story } of heats.full) {
    const { on, off } = sides
    const total = (key) => 4 * (on[key] + off[key])
    const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} and ${b}`)
    near(total('falls'), quality.falls)
    near(total('passesOnSnow'), quality.passesOnSnow)
    near(total('overtakesMade'), quality.passesOnSnow + quality.rangePasses)
    near(total('overtakesSuffered'), total('overtakesMade'))
    near(total('position'), 36)
    near(total('gateMisses'), story.events.filter((e) => e.kind === 'gate-miss').length)
    assert.equal(on.unfinished + off.unfinished, 0)
  }
})

test('a seed’s difference is on minus off over both heats, and an unknown half leaves it out', () => {
  const side = (v, more) => ({ position: v, finishTime: v, falls: v, ...more })
  const heats = [
    { on: side(5), off: side(4) },
    { on: side(2), off: side(5, { finishTime: null }) },
  ]
  const { position, finishTime } = splitDifference(heats)
  assert.deepEqual([position, finishTime], [-1, null])
})

test('the interval is Student’s t over seeds', () => {
  // From published tables.
  for (const [df, t] of [
    [1, 12.7062],
    [2, 4.3027],
    [3, 3.1824],
    [4, 2.7764],
    [9, 2.2622],
    [30, 2.0423],
    [99, 1.9842],
  ])
    assert.ok(Math.abs(student95(df) - t) < 1e-4, `${df}: ${student95(df)}`)
  assert.ok(Math.abs(studentWithin(1, 1) - 0.5) < 1e-12)
  const { mean, error, interval, seeds } = estimate([1, 2, 3, null, 4, 5])
  assert.deepEqual([mean, seeds], [3, 5])
  assert.ok(Math.abs(error - Math.SQRT1_2) < 1e-12)
  assert.ok(Math.abs(interval[1] - 3 - 2.7764 * Math.SQRT1_2) < 1e-4)
  assert.deepEqual(estimate([2]), { mean: 2, error: null, interval: null, seeds: 1 })
  assert.equal(estimate([null]), null)
  assert.deepEqual(estimate([0, 0, 0]).interval, [0, 0])
})

test('--split takes the arms that can differ by rider', () => {
  const plan = { learning: 'off', map: 'on' }
  assert.deepEqual(splitArms(plan), {})
  assert.deepEqual(splitArms({ ...plan, split: 'map,what-if' }), {
    map: { routes: false },
    'what-if': { trials: false },
  })
  // The placebo switches nothing off: the minds only draw from another stream.
  const { placebo } = splitArms({ ...plan, split: 'placebo' })
  assert.deepEqual(Object.keys(placebo), ['luck'])
  assert.ok(placebo.luck)
  for (const split of ['', 'learning', 'nothing', 'map,map'])
    assert.throws(() => splitArms({ ...plan, split }), /--split expects distinct names from map,/)
  assert.throws(() => splitArms({ ...plan, split: 'map', map: 'off' }), /--split map requires --map on/)
  assert.throws(() => splitArms({ ...plan, split: 'map', learning: 'on' }), /requires --learning off/)
})

test('the game never sets a rider’s own switches', () => {
  const src = new URL('../src/', import.meta.url)
  const files = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js'))
  const named = files.filter((f) => readFileSync(new URL(f, src), 'utf8').includes('perRider'))
  assert.deepEqual(
    named.map((f) => f.replaceAll('\\', '/')),
    ['relate/minds.js'],
  )
})

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'split-field-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('compare.mjs reports the split heats it races, and effects.mjs reads them', (t) => {
  const dir = folder(t)
  const text = execFileSync(
    process.execPath,
    [
      script('compare.mjs'),
      ...['--courses', 'rising-wolf', '--seeds', '1', '--riders', '2', '--fps', '30', '--workers', '1'],
      ...['--mind', 'present', '--split', 'payoffs', '--save-baseline', join(dir, 'baseline.json'), '--json'],
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  )
  const { settings, switches, report } = JSON.parse(text)
  assert.equal(settings.split, 'payoffs')
  const halved = splitArms(settings)
  assert.deepEqual(switches, racedSwitches(comparisonArms(settings), halved))
  assert.deepEqual([switches.mind.routes, switches.splitChanges], [true, { payoffs: { payoffs: false } }])
  const { seeds, effects, interval } = report[0].split.payoffs
  assert.match(interval, /t interval/)
  assert.deepEqual(
    seeds.map((s) => s.seed),
    [1],
  )
  for (const { heats } of seeds) {
    assert.deepEqual(heats[0].on.riders, heats[1].off.riders)
    assert.deepEqual(heats[0].off.riders, heats[1].on.riders)
  }
  for (const side of [report[0].v2, report[0].mind]) {
    assert.ok(side.winnerTime > 0 && side.finishTime > side.winnerTime)
    assert.equal(side.unfinishedPerHeat, 0)
  }
  writeFileSync(join(dir, 'report.json'), text)
  const [read] = readEffects(dir).effects
  assert.deepEqual(read.split.falls, effects.falls)
  assert.equal(read.whole.falls, null)
})

// Made-up cells, as fetch-measure.mjs leaves them.
const heat = (falls, more) => ({
  riders: 8,
  falls,
  finishTime: 100 + falls,
  shortcuts: ['a@1'],
  quality: { passesOnSnow: 16, rangePasses: 8 },
  reasons: { payoff: 12345 },
  ...more,
})
const side = (falls) => ({ position: 4.5, finishTime: 100, falls, overtakesMade: 1, overtakesSuffered: 1 })
function cell(dir, name, start, change = () => {}) {
  const rows = [0, 1, 2].map((k) => ({
    seed: start + k,
    v2: heat(1),
    mind: heat(16 + 0.1 * k),
    map: heat(8),
    split: { map: [0, 1].map(() => ({ on: side(2), off: side(2 + (k - 1)) })) },
  }))
  const saved = {
    report: {
      settings: { rules: '3', fps: '30', courses: 'logan-pass', seeds: '3', ablate: 'map', split: 'map' },
      report: [{ course: 'logan-pass' }],
    },
    baseline: { baseline: [rows] },
    measure: { commit: 'a'.repeat(40), plan: { id: 'demo' } },
  }
  change(saved)
  mkdirSync(join(dir, name))
  for (const [file, data] of Object.entries(saved))
    writeFileSync(join(dir, name, file + '.json'), JSON.stringify(data))
}

test('effects.mjs pools the blocks of a plan, marks what excludes zero and judges nothing', (t) => {
  const dir = folder(t)
  cell(dir, 'one', 1)
  // Only the first block has split arms.
  cell(dir, 'two', 4, ({ report, baseline }) => {
    delete report.settings.split
    for (const row of baseline.baseline[0]) delete row.split
  })
  mkdirSync(join(dir, 'frames'))
  writeFileSync(join(dir, 'frames', 'frames.log'), '')
  const { effects, plan } = readEffects(dir)
  assert.equal(plan, 'demo')
  assert.equal(effects.length, 1)
  const [{ whole, split }] = effects
  assert.equal(whole.falls.seeds, 6)
  assert.ok(Math.abs(whole.falls.mean - 8.1 / 8) < 1e-12)
  assert.ok(excludesZero(whole.falls))
  assert.deepEqual([split.falls.seeds, split.falls.mean], [3, 0])
  assert.ok(!excludesZero(split.falls))
  assert.equal(whole.position, null)
  assert.equal(whole.overtakesMade.mean, 0)

  const { status, stdout } = spawnSync(process.execPath, [script('effects.mjs'), dir], { encoding: 'utf8' })
  assert.equal(status, 0)
  assert.equal(stdout.trim(), render(readEffects(dir)))
  assert.match(stdout, /\| 3 \| 30 fps \| logan-pass \| falls \| \+1\.01[23] \[[^\]]+\] \* \| 6 \| 0\.000 \[/)
  assert.match(stdout, /\| position \| n\/a \|  \| 0\.000 \[0\.000, 0\.000\] \| 3 \|/)
  // Counts of intents are no evidence, so none is shown.
  assert.doesNotMatch(stdout, /NaN|12345|payoff|intent|PASS|MISS/)
})

test('effects.mjs reads a folder whose cells race one course each', (t) => {
  const dir = folder(t)
  const course = (name) => (saved) => {
    saved.report.settings.courses = name
    saved.report.report[0].course = name
  }
  cell(dir, 'a', 1, course('rising-wolf'))
  cell(dir, 'b', 1, course('logan-pass'))
  cell(dir, 'c', 4, course('rising-wolf'))
  const { effects } = readEffects(dir)
  assert.deepEqual(
    effects.map((e) => [e.course, e.whole.falls.seeds]),
    [
      ['rising-wolf', 6],
      ['logan-pass', 3],
    ],
  )
  // The same seed of the same course, ruleset and pacing in two cells, whatever arms they raced.
  cell(dir, 'd', 3, (saved) => {
    course('logan-pass')(saved)
    saved.report.settings.ablate = 'placebo'
    delete saved.report.settings.split
    for (const row of saved.baseline.baseline[0]) row.placebo = row.map
  })
  assert.throws(() => readEffects(dir), /seed 3 was raced twice for rules 3, 30, logan-pass/)
})

test('effects.mjs leaves an interval without width unmarked and sets the placebo apart', (t) => {
  assert.ok(!excludesZero(estimate([-0.125, -0.125, -0.125])))
  assert.ok(!excludesZero(estimate([0.1, 0.1, 0.1, 0.1, 0.1, 0.1])))
  assert.ok(excludesZero(estimate([-0.125, -0.126, -0.125])))
  const dir = folder(t)
  cell(dir, 'one', 1, ({ report, baseline }) => {
    report.settings.ablate = report.settings.split = 'map,placebo'
    for (const row of baseline.baseline[0]) {
      // The placebo moves falls and finish time on every seed. The feature moves nothing.
      row.map = row.mind
      row.placebo = heat(8)
      row.split.placebo = row.split.map
    }
  })
  const text = render(readEffects(dir))
  assert.match(text, /## placebo\n\nNothing is off\./)
  assert.match(text, /\n0 of 10 intervals of the features exclude zero\. 2 of 10 of the placebo do\./)
})

test('effects.mjs refuses results that do not belong together', (t) => {
  const refuse = (message, ...cells) => {
    const dir = folder(t)
    cells.forEach(([start, change], i) => cell(dir, 'c' + i, start, change))
    const { status, stderr } = spawnSync(process.execPath, [script('effects.mjs'), dir], { encoding: 'utf8' })
    assert.equal(status, 2)
    assert.match(stderr, message)
  }
  refuse(/holds no races/)
  refuse(/seed 3 was raced twice/, [1], [3])
  refuse(/different commit/, [1], [4, ({ measure }) => (measure.commit = 'b'.repeat(40))])
  refuse(/different settings/, [1], [4, ({ report }) => (report.settings.senses = 'off')])
  refuse(/lacks map on logan-pass, seed 1/, [1, ({ baseline }) => delete baseline.baseline[0][0].map])
})
