import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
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

// Runs a shard's step as the workflow has it, with a pnpm that runs the package script and a node
// that prints the test files it is given instead of testing them.
function selected(suite, shard, bin) {
  const step = jobs[SUITES[suite]].steps.find((s) => s.env?.SHARD)
  assert.equal(step.env.SHARD, '${{ matrix.shard }}/${{ strategy.job-total }}')
  const out = execFileSync('bash', ['-e', '-c', step.run], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PATH: bin + ':' + process.env.PATH, SHARD: shard + '/' + count(suite) },
  })
  return out.split('\n').filter((line) => line.endsWith('.test.js'))
}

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

test('each shard is expected to finish in half its limit on a typical runner', () => {
  // Checkout, install and the upload take about 15 s.
  for (const suite in SUITES)
    for (const { seconds } of shards(suite, count(suite)))
      assert.ok(seconds + 15 <= jobs[SUITES[suite]]['timeout-minutes'] * 30, `${suite}: ${seconds} s`)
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
