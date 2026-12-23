// marks.mjs reads what compare.mjs really writes. One heat a ruleset is raced here, on tuning seed 1, and
// its rows are given a made-up seed. The other tests of marks.mjs make their rows up.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { comparisonArms } from '../scripts/relate/comparison-plan.mjs'
import { DEFAULTS, RACED, planCells } from '../scripts/relate/measure-plan.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const START = 999000001
const plan = {
  id: 'real',
  blocks: [{ label: 'held-out', start: START }],
  seeds: 1,
  rules: [2, 3],
  fps: ['unpaced'],
  courses: ['rising-wolf'],
  ablate: ['trunks'],
}
const ledger = [{ start: START, seeds: 1, date: '2026-12-23', plan: 'real', measured: 'A test' }]

// Runs a cell as the workflow does, but on seed 1: nothing may race a held-out seed here.
async function race(dir, cell) {
  const to = join(dir, cell.name)
  mkdirSync(to)
  const args = cell.args.map((arg) => (arg === String(START) ? '1' : arg))
  assert.equal(args[args.indexOf('--seed-start') + 1], '1')
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      join(root, 'scripts/relate/compare.mjs'),
      ...args,
      ...['--workers', '1', '--save-baseline', join(to, 'baseline.json'), '--json'],
    ],
    { cwd: root, maxBuffer: 2 ** 26 },
  )
  const report = JSON.parse(stdout)
  const raced = structuredClone(report)
  report.settings['seed-start'] = String(START)
  report.seeds = [START]
  const saved = JSON.parse(readFileSync(join(to, 'baseline.json'), 'utf8'))
  saved.baseline[0][0].seed = START
  const measure = { commit: 'a'.repeat(40), code: 'c'.repeat(64), race: 'e'.repeat(64), plan, cell }
  for (const [file, data] of Object.entries({ report, measure, baseline: saved }))
    writeFileSync(join(to, file + '.json'), JSON.stringify(data))
  return raced
}

test('a report that compare.mjs wrote is read, and lacks only seeds, courses and pacings', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'marks-real-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const reports = await Promise.all(planCells(plan).map((cell) => race(dir, cell)))
  assert.equal(reports.length, 2)

  // What a plan does not say is raced as DEFAULTS and RACED say. If this fails because the mind that the
  // game opens has changed, the marks no longer judge the mind that was registered: decide which mind is
  // judged before changing RACED.
  const said = ['seeds', 'seed-start', 'courses', 'rules', 'fps', 'ablate', 'json', 'save-baseline']
  for (const { settings } of reports)
    assert.deepEqual(Object.fromEntries(Object.entries(settings).filter(([key]) => !said.includes(key))), {
      ...Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, String(v)])),
      ...RACED,
    })

  writeFileSync(join(dir, 'ledger.txt'), JSON.stringify(ledger))
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [join(root, 'scripts/relate/marks.mjs'), dir, '--ledger', join(dir, 'ledger.txt')],
    { encoding: 'utf8' },
  )
  assert.equal(stderr, '')
  assert.equal(status, 2)
  assert.match(stdout, /^2 +unpaced +rising-wolf +1 +\d/m)
  assert.match(stdout, /^3 +unpaced +rising-wolf +1 +\d/m)
  assert.match(stdout, /^No verdict: the marks also need 400 held-out seeds \(this plan has 1\), 30 fps/m)
})

test('the mind that is judged is the registered one, switch by switch', () => {
  assert.deepEqual(RACED, { candidate: 'off', mind: 'built', knows: 'saw', teach: 'strikes' })
  // compare.mjs records only the name of the mind, so what the name stands for is held here.
  const { candidate, ...flags } = RACED
  assert.deepEqual(comparisonArms({ learning: 'off', map: 'on', candidate, ...flags }).mind, {
    map: true,
    learning: null,
    knows: 'saw',
    teach: 'strikes',
    routes: false,
    payoffs: false,
    trials: false,
    hazards: false,
    veto: false,
    trunks: null,
    entry: null,
  }) // The game passes none of these to openMinds, so its defaults are what a player meets.
  const game = readFileSync(join(root, 'src/relate/minds.js'), 'utf8')
  for (const [name, value] of Object.entries({ knows: "'saw'", teach: "'strikes'" }))
    assert.ok(game.includes(`\n    ${name} = ${value},\n`), name)
  for (const name of ['routes', 'payoffs', 'trials', 'hazards', 'veto'])
    assert.ok(game.includes(`\n    ${name} = false,\n`), name)
})
