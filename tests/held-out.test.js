// Held-out seeds are refused before a heat is built. No heat is raced here: whatever a runner would build
// one from throws when it is touched.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { GATE, HELD_OUT, guardSeed } from '../scripts/relate/held-out.mjs'
import { open } from '../scripts/relate/grudge.mjs'
import { runHeat, startFor } from '../scripts/relate/heat-runner.mjs'
import { dispatchPlan, planCells } from '../scripts/relate/measure-plan.mjs'
import { runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { raceStrategy } from '../scripts/relate/strategies.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const load = (path) => readFileSync(join(root, path), 'utf8')
const trap = new Proxy(
  {},
  {
    get() {
      throw new Error('something was built')
    },
  },
)
const refused = (seed) => new RegExp(`^Error: seed ${seed} is held out, so .* may not race it\\.`)

test('seeds from 500001 up are refused, and none below', () => {
  assert.equal(HELD_OUT, 500001)
  // A heat keeps 32 bits of a seed, so the last two stand for held-out seeds too.
  for (const seed of [500001, '500001', 1200001, 0xffffffff, 2 ** 32 + 1, Infinity, -1, 1200001 - 2 ** 32])
    assert.throws(() => guardSeed(seed, 'x', {}), refused(seed), String(seed))
  // The seeds that the repository's own tests and pursuits race, and none given.
  for (const seed of [0, 1, 100, 20001, 100001, 100030, 102026, 500000, undefined]) guardSeed(seed, 'x', {})
  assert.throws(
    () => guardSeed(700001, 'runHeat', {}),
    /so runHeat may not race it\. Seeds from 500001 up are raced only by the gated workflow \(\S+mind-frames\.yml\), on a registered plan\. .* The rule is in scripts\/relate\/held-out\.mjs$/,
  )
  // Every block spent so far is above it.
  for (const { start } of JSON.parse(load('scripts/relate/held-out-blocks.json')))
    assert.ok(start >= HELD_OUT)
})

test('the gate and the interval tool take the line from held-out.mjs, and no tool has one of its own', () => {
  const from = /^import \{ HELD_OUT \} from '\.\/held-out\.mjs'$/m
  for (const name of ['measure-plan', 'paired-check'])
    assert.match(load(`scripts/relate/${name}.mjs`), from, name)
  // 500000 or 500001 in digits, as an exponent or in hexadecimal.
  const number = /\b(5(_?0){4}_?[01]n?|5(\.0*)?e\+?0*5|50e4|500e3|5000e2|0x7a12[01]n?)\b|\.50*e\+?0*6\b/i
  const own = readdirSync(join(root, 'scripts/relate'))
    .filter((file) => file.endsWith('.mjs') && file !== 'held-out.mjs')
    .filter((file) => {
      const text = load('scripts/relate/' + file)
      return number.test(text) || /\bHELD_OUT\s*=[^=]/.test(text)
    })
  assert.deepEqual(own, [])
})

test('only the id of the run that GitHub names opens them', () => {
  const run = '51356130541'
  guardSeed(HELD_OUT, 'x', { [GATE]: run, GITHUB_RUN_ID: run })
  for (const env of [
    { [GATE]: run },
    { GITHUB_RUN_ID: run },
    { [GATE]: '1', GITHUB_RUN_ID: run },
    { [GATE]: '', GITHUB_RUN_ID: '' },
    { [GATE]: 'true', GITHUB_RUN_ID: 'true' },
  ])
    assert.throws(() => guardSeed(HELD_OUT, 'x', env), refused(HELD_OUT), JSON.stringify(env))
})

test('runHeat builds nothing for a held-out seed', () => {
  assert.throws(() => runHeat(trap, trap, { seed: HELD_OUT }), refused(HELD_OUT))
  assert.throws(() => runHeat(trap, trap, { seed: HELD_OUT - 1 }), /something was built/)
})

test('runMindHeat builds nothing for a held-out seed', async () => {
  const race = (seed) => runMindHeat(trap, trap, { seed, engine: trap })
  await assert.rejects(race(HELD_OUT), refused(HELD_OUT))
  await assert.rejects(race(HELD_OUT - 1), /something was built/)
})

test('grudge.mjs opens nothing for a held-out seed', async () => {
  await assert.rejects(open(trap, { seed: HELD_OUT }, trap), refused(HELD_OUT))
  await assert.rejects(open(trap, { seed: HELD_OUT - 1 }, trap), /something was built/)
})

test('raceStrategy builds nothing for a held-out seed', () => {
  const race = (seed) => () => raceStrategy(trap, 'none', { seed, rules: '2' })
  assert.throws(race(HELD_OUT), refused(HELD_OUT))
  assert.throws(race(HELD_OUT - 1), /something was built/)
})

test('a pursuit is refused when the heat before it would be on a held-out seed', () => {
  // That heat is on the seed 100000 further.
  const start = (seed) => () => startFor('pursuit', trap, () => trap, { seed, rules: '2' })
  assert.throws(start(400001), refused(500001))
  assert.throws(start(400000), /something was built/)
})

test('every tool that builds a heat is known', () => {
  const builds = readdirSync(join(root, 'scripts'), { recursive: true })
    .map((file) => 'scripts/' + file.replaceAll('\\', '/'))
    .filter((file) => /\.m?js$/.test(file) && /new Heat\(|startHeat\(/.test(load(file)))
  // Calls of the guard in each.
  const guarded = {
    'scripts/relate/explore-store.js': 2,
    'scripts/relate/frozen-policies.mjs': 1,
    'scripts/relate/grudge.mjs': 1,
    'scripts/relate/heat-runner.mjs': 1,
    'scripts/relate/minds-runner.mjs': 1,
    'scripts/relate/strategies.mjs': 1,
  }
  // perf.mjs races seed 6. circuit.mjs draws its seeds at random, as the game does, and is given none.
  assert.deepEqual(builds.sort(), ['scripts/circuit.mjs', 'scripts/perf.mjs', ...Object.keys(guarded)])
  // bench.mjs has the page build one, from a seed it is given.
  for (const [file, calls] of Object.entries({ ...guarded, 'scripts/bench.mjs': 1 }))
    assert.equal(load(file).match(/\bguardSeed\(/g)?.length, calls, file)
})

test('the workflow opens them for a held-out block alone', () => {
  const { jobs } = parse(load('.github/workflows/mind-frames.yml'))
  const setting = Object.entries(jobs).flatMap(([name, job]) =>
    job.steps.filter((step) => JSON.stringify(step).includes(GATE)).map((step) => [name, step.run]),
  )
  assert.equal(setting.length, 1)
  const [[job, run]] = setting
  assert.equal(job, 'compare')
  // The lines that decide, run as the runner runs them, on cells that the gate wrote.
  const lines = /^if jq [^]*?^fi$/m.exec(run)
  assert.ok(lines && lines.index < run.indexOf('node scripts/relate/compare.mjs'))
  const cells = planCells(dispatchPlan('940001', '51', []))
  const told = (label) => {
    const { [GATE]: _, ...rest } = process.env
    const cell = JSON.stringify(cells.find((c) => c.label === label))
    const { status, stdout, stderr } = spawnSync(
      'bash',
      ['--noprofile', '--norc', '-eo', 'pipefail', '-c', `${lines[0]}\nnode -p 'process.env.${GATE}'`],
      { env: { ...rest, GITHUB_RUN_ID: '777', cell }, encoding: 'utf8' },
    )
    assert.equal(status, 0, stderr)
    return stdout.trim()
  }
  assert.equal(told('held-out'), '777')
  assert.equal(told('tuning'), 'undefined')
})
