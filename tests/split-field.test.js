// The split field: one feature on for half the riders of a heat and off for the other half.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { comparisonArms, splitArms } from '../scripts/relate/comparison-plan.mjs'
import { excludesZero, readEffects, render } from '../scripts/relate/effects.mjs'
import { heatSetup } from '../scripts/relate/heat-runner.mjs'
import { runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { qualityObserver } from '../scripts/relate/race-quality.mjs'
import {
  estimate,
  gridHalves,
  passObserver,
  splitDifference,
  splitHeat,
  splitSwitches,
  student95,
  studentWithin,
} from '../scripts/relate/split-field.mjs'
import { course, engine, lattice, world } from './minds.js'

const script = (name) => fileURLToPath(new URL('../scripts/relate/' + name, import.meta.url))
const NAMES = 'map,knowledge,payoffs,what-if,repeat'
const plan = { learning: 'off', map: 'on' }
const off = splitArms({ ...plan, split: NAMES })
const arms = comparisonArms({ ...plan, ablate: NAMES })
// A seed under each ruleset with minds.
const HEATS = [
  { seed: 4, rules: '2' },
  { seed: 5, rules: '3' },
]

async function race({ seed, rules }, options) {
  const setup = heatSetup(course, { seed, riders: 8, rules, difficulty: 'normal', policy: 'mind' })
  const entries = setup.make()
  const quality = qualityObserver()
  const passes = passObserver()
  const { heat } = await runMindHeat(course, entries, {
    seed,
    rules,
    start: setup.start,
    engine,
    world,
    lattice,
    lines: setup.lines,
    brains: entries.brains,
    each: (h) => (quality.each(h), passes.each(h)),
    ...setup.options,
    ...options,
  })
  return { heat, passes: passes.made, quality: quality.result(heat) }
}
// Everything that happened, and what every rider meant and when.
const story = ({ heat }) => ({
  events: heat.events,
  intents: heat.intents,
  splits: heat.splits,
  finish: heat.standings().map((r) => [r.id, r.finishedAt, r.race.score, r.towSeconds]),
})
const full = []
for (const at of HEATS) full.push(await race(at, arms.mind))

test('a split field with nobody’s feature off is the full minds’ heat, event for event', async () => {
  // The switches of every arm, each named as the field already has it.
  const same = { map: true, routes: true, payoffs: true, trials: true }
  for (const arm of Object.values(off)) for (const key of Object.keys(arm)) assert.ok(key in same, key)
  for (const [i, at] of HEATS.entries()) {
    const none = await race(at, { ...arms.mind, perRider: () => same })
    assert.deepEqual(story(none), story(full[i]))
  }
})

test('a split field with everyone’s feature off is that arm’s heat, event for event', async () => {
  for (const name of Object.keys(off)) {
    let changed = 0
    for (const [i, at] of HEATS.entries()) {
      // The repeat arm switches nothing off, so its heat is the full minds'.
      const whole = name === 'repeat' ? full[i] : await race(at, arms[name])
      const all = await race(at, { ...arms.mind, perRider: () => off[name] })
      assert.deepEqual(story(all), story(whole), `${name}, seed ${at.seed}`)
      if (!isDeepStrictEqual(story(whole), story(full[i]))) changed++
    }
    // Without this the test would pass on switches that do nothing.
    assert.equal(changed > 0, name !== 'repeat', name)
  }
})

test('only the riders with a feature use it, and the swap gives it to the others', async () => {
  const [first, second] = gridHalves(full[0].heat.riders)
  for (const [name, reason, swap] of [
    ['map', 'map', 0],
    ['payoffs', 'payoff', 1],
  ]) {
    const { heat, passes } = await race(HEATS[0], {
      ...arms.mind,
      perRider: splitSwitches(off[name], swap),
    })
    const { on, off: without } = splitHeat(heat, passes, swap)
    assert.deepEqual([on.riders, without.riders], swap ? [second, first] : [first, second])
    const used = new Set(heat.intents.filter((it) => it.reason === reason).map((it) => it.rider))
    assert.ok(used.size > 0, name)
    for (const id of used) assert.ok(on.riders.includes(id), `${id} used ${name} while off`)
  }
})

test('each half holds every other slot of the start grid', () => {
  const riders = [2.5, -2.5, 0, 5, -5].map((lane, i) => ({ id: 'r' + i, lane }))
  assert.deepEqual(gridHalves(riders), [
    ['r4', 'r2', 'r3'],
    ['r1', 'r0'],
  ])
  const { heat } = full[0]
  const [a, b] = gridHalves(heat.riders)
  const slot = (id) =>
    heat.riders.map((r) => r.lane).filter((l) => l < heat.riders.find((r) => r.id === id).lane).length
  assert.deepEqual(
    [a.map(slot), b.map(slot)],
    [
      [0, 2, 4, 6],
      [1, 3, 5, 7],
    ],
  )
})

test('the halves add up to what the heat measures', () => {
  for (const { heat, passes, quality } of full) {
    const { on, off } = splitHeat(heat, passes, 0)
    const total = (key) => 4 * (on[key] + off[key])
    const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} and ${b}`)
    near(total('falls'), quality.falls)
    near(total('passesOnSnow'), quality.passesOnSnow)
    near(total('overtakesMade'), quality.passesOnSnow + quality.rangePasses)
    near(total('overtakesSuffered'), total('overtakesMade'))
    near(total('position'), 36)
    near(total('gateMisses'), heat.events.filter((e) => e.kind === 'gate-miss').length)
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
  assert.deepEqual(splitArms(plan), {})
  assert.deepEqual(splitArms({ ...plan, split: 'map,what-if' }), {
    map: { routes: false },
    'what-if': { trials: false },
  })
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

test('compare.mjs races the same split heats twice, and effects.mjs reads them', (t) => {
  const dir = folder(t)
  const run = () =>
    execFileSync(
      process.execPath,
      [
        script('compare.mjs'),
        ...['--courses', 'rising-wolf', '--seeds', '1', '--rules', '2', '--fps', '30', '--workers', '1'],
        ...['--split', 'payoffs', '--save-baseline', join(dir, 'baseline.json'), '--json'],
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    )
  const text = run()
  assert.equal(run(), text)
  const { settings, report } = JSON.parse(text)
  assert.equal(settings.split, 'payoffs')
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
