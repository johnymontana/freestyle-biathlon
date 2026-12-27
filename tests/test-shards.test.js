import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { SECONDS, shards, testFiles } from '../scripts/test-shards.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const { jobs } = parse(readFileSync(root + '.github/workflows/ci.yml', 'utf8'))
const { scripts } = JSON.parse(readFileSync(root + 'package.json', 'utf8'))
const SUITES = { unit: 'unit', coverage: 'coverage-tests' }
const count = (suite) => jobs[SUITES[suite]].strategy.matrix.shard.length

// A shard's limit in minutes, from the workflow: a number, or one number for a single shard and
// another for the rest.
function minutes(value, shard) {
  if (typeof value === 'number') return value
  const match = /^\$\{\{ matrix\.shard == (\d+) && (\d+) \|\| (\d+) \}\}$/.exec(value)
  assert.ok(match, 'cannot read the limit ' + value)
  const [, one, longer, usual] = match.map(Number)
  return shard === one ? longer : usual
}
const limit = (suite, shard) => minutes(jobs[SUITES[suite]]['timeout-minutes'], shard)

// Runs a shard's step as the workflow has it, with a pnpm that runs the package script and a node
// that prints the test files it is given instead of testing them.
function runStep(suite, shard, bin, env) {
  const step = jobs[SUITES[suite]].steps.find((s) => s.env?.SHARD)
  assert.equal(step.env.SHARD, '${{ matrix.shard }}/${{ strategy.job-total }}')
  const { LIMIT } = step.env
  return execFileSync('bash', ['-e', '-c', step.run], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PATH: bin + ':' + process.env.PATH,
      SHARD: shard + '/' + count(suite),
      ...(LIMIT && { LIMIT: String(minutes(LIMIT, shard)) }),
      ...env,
    },
  })
}
const selected = (suite, shard, bin) =>
  runStep(suite, shard, bin)
    .split('\n')
    .filter((line) => line.endsWith('.test.js'))

test('the CI jobs run every test file exactly once, plain and under coverage', () => {
  const bin = mkdtempSync(join(tmpdir(), 'shards-'))
  try {
    const script = (name, text) => writeFileSync(join(bin, name), '#!/bin/bash\n' + text, { mode: 0o755 })
    script(
      'pnpm',
      `case "$1" in\ntest) sh -c '${scripts.test}' ;;\ntest:coverage) sh -c '${scripts['test:coverage']}' ;;\n*) exit 1 ;;\nesac\n`,
    )
    script(
      'node',
      `case "$1" in\n--test) [[ " $* " == *" --test-concurrency=1 "* ]] && printf '%s\\n' "$@" ;;\nscripts/test-shards.mjs) exec '${process.execPath}' "$@" ;;\nesac\n`,
    )
    // tests/circuit has its own job, mind-memory.
    const all = readdirSync(root + 'tests', { recursive: true })
      .map((name) => 'tests/' + name.replaceAll('\\', '/'))
      .filter((name) => name.endsWith('.test.js') && !name.startsWith('tests/circuit/'))
      .sort()
    const expected = { unit: all, coverage: all.filter((name) => !name.startsWith('tests/timing/')) }
    for (const suite in SUITES) {
      const run = jobs[SUITES[suite]].strategy.matrix.shard.map((shard) => selected(suite, shard, bin))
      assert.ok(run.every((files) => files.length))
      assert.deepEqual(run.flat().sort(), expected[suite], suite)
    }
  } finally {
    rmSync(bin, { recursive: true, force: true })
  }
})

test('the shards number from one, and the coverage job merges the report of each', () => {
  for (const suite in SUITES)
    assert.deepEqual(
      jobs[SUITES[suite]].strategy.matrix.shard,
      Array.from({ length: count(suite) }, (_, i) => i + 1),
    )
  const merge = jobs.coverage.steps.find((step) => step.run).run
  assert.equal(merge.match(/coverage-\{(.*)\}/)[1], jobs['coverage-tests'].strategy.matrix.shard.join())
})

test('the required check verify always runs, and passes only when the checks, every unit shard, relate and quick-run did', () => {
  const { needs, if: condition, steps, strategy } = jobs.verify
  // A job that is skipped because one it needs failed would count as passed.
  assert.equal(condition, 'always()')
  assert.deepEqual(needs, ['checks', 'unit', 'relate', 'quick-run'])
  assert.equal(strategy, undefined)
  // Nothing in the jobs it reads may turn a failure into a success, and the shards wait for nothing.
  for (const name of needs) {
    assert.ok(!JSON.stringify(jobs[name]).includes('continue-on-error'), name)
    assert.deepEqual([jobs[name].needs, jobs[name].if], [undefined, undefined], name)
  }
  assert.equal(steps.length, 1)
  const [{ run, if: stops }] = steps
  // The condition reads the same in JavaScript. Without a status function in it a first step still runs.
  assert.equal(
    stops,
    needs
      .map((name) => `needs${/-/.test(name) ? `['${name}']` : '.' + name}.result != 'success'`)
      .join(' || '),
  )
  const stopped = new Function('needs', 'return ' + stops)
  const results = ['success', 'failure', 'cancelled', 'skipped', '']
  // Every result of each job with every result of the others.
  const rows = needs.reduce((rows) => rows.flatMap((row) => results.map((result) => [...row, result])), [[]])
  for (const row of rows)
    assert.equal(
      stopped(Object.fromEntries(needs.map((name, i) => [name, { result: row[i] }]))),
      row.some((result) => result !== 'success'),
      row.join(),
    )
  const { status, stdout } = spawnSync('bash', ['-e', '-c', run.replace(/\$\{\{.*?\}\}/g, 'failure')], {
    encoding: 'utf8',
  })
  assert.equal(status, 1)
  assert.match(
    stdout,
    /^::error::checks: failure, unit shards: failure, relate: failure, quick-run: failure\./,
  )
})

test('the two halves of the relate job run each of its browser tests once', () => {
  const { strategy, steps } = jobs.relate
  assert.deepEqual(strategy, { 'fail-fast': false, matrix: { half: ['name', 'skip'] } })
  // The same files and the same words for both, so that a test is in one half or in the other.
  const files = ['relate', 'finish'].map((name) => `tests/e2e/${name}.e2e.js`)
  const { run, env } = steps.at(-1)
  assert.equal(
    run,
    'node --test --test-concurrency=1 --test-${{ matrix.half }}-pattern="$LINE" ' + files.join(' '),
  )
  const line = new RegExp(env.LINE)
  const names = files.flatMap((file) =>
    [...readFileSync(root + file, 'utf8').matchAll(/^ *test\((['`])(.*)\1, async/gm)].map(
      ([, , name]) => name,
    ),
  )
  assert.ok(names.length > 20)
  const first = names.filter((name) => line.test(name)).length
  assert.ok(first > 5 && names.length - first > 5, `${first} of ${names.length} in the first half`)
})

test('each shard is expected to finish in half its limit on a typical runner', () => {
  // Checkout, install and the upload take about 15 s.
  for (const suite in SUITES)
    for (const [i, { seconds }] of shards(suite, count(suite)).entries())
      assert.ok(seconds + 15 <= limit(suite, i + 1) * 30, `${suite} ${i + 1}: ${seconds} s`)
})

test('only the shard that holds the tile cache alone has more than ten minutes', () => {
  for (const suite in SUITES)
    for (const [i, { files }] of shards(suite, count(suite)).entries())
      if (suite === 'coverage' && i === 0) {
        assert.equal(limit(suite, 1), 15)
        assert.deepEqual(files, ['tests/map-cache.test.js'])
      } else assert.equal(limit(suite, i + 1), 10, `${suite} ${i + 1}`)
})

test('a shard warns once its tests pass half its own limit', () => {
  const bin = mkdtempSync(join(tmpdir(), 'shards-'))
  try {
    for (const name of ['node', 'pnpm']) writeFileSync(join(bin, name), '#!/bin/bash\n', { mode: 0o755 })
    for (const suite in SUITES)
      for (const shard of jobs[SUITES[suite]].strategy.matrix.shard) {
        const half = limit(suite, shard) * 30
        // Bash counts on from the SECONDS it is given. The margin is for a slow machine.
        const at = (seconds) => runStep(suite, shard, bin, { SECONDS: String(seconds) })
        assert.doesNotMatch(at(half - 30), /::warning::/, `${suite} ${shard}`)
        assert.match(
          at(half + 1),
          /::warning::Tests took \d+ s, over half the job limit/,
          `${suite} ${shard}`,
        )
      }
  } finally {
    rmSync(bin, { recursive: true, force: true })
  }
})

test('a file without a time is placed once, and every time belongs to a file', () => {
  const files = [...testFiles('unit'), 'new.test.js']
  assert.deepEqual(
    shards('unit', 3, files)
      .flatMap((shard) => shard.files)
      .sort(),
    files.map((file) => 'tests/' + file).sort(),
  )
  for (const file in SECONDS) assert.ok(files.includes(file), file)
})
