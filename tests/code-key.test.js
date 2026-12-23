// What the race key covers: every file that a comparison or its verdict loads, and no document.
import test from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { resolve } from 'node:path'
import { LEDGER, PLAN, RACE, isRaced } from '../scripts/relate/code-key.mjs'
import { loaded, root } from './loaded.js'

test('every file that the runners and the verdict load is in the race key', () => {
  const files = loaded(
    ['compare', 'marks', 'measure-plan', 'code-key'].map((name) => `scripts/relate/${name}.mjs`),
  )
  assert.deepEqual(
    files.filter((file) => !isRaced(file)),
    [],
  )
  // The walk reached the race, the engine, the terrain and the runners.
  for (const file of [
    'src/race.js',
    'src/relate/minds.js',
    'src/assets/geo/glacier.bin',
    'scripts/relate/minds-runner.mjs',
    'scripts/relate/marks.mjs',
  ])
    assert.ok(files.includes(file), file)
  assert.ok(files.length > 80)
  // The pars and lines are read by a folder, and the packages by the lockfile.
  for (const file of [
    'src/assets/lines/rising-wolf.json',
    'package.json',
    'pnpm-lock.yaml',
    '.github/workflows/mind-frames.yml',
  ])
    assert.ok(isRaced(file), file)
  for (const file of RACE.files) assert.ok(statSync(resolve(root, file)).isFile(), file)
})

test('no plan, ledger, document or style is in the race key', () => {
  for (const file of [
    PLAN,
    LEDGER,
    'scripts/relate/experiment-plan.json',
    'scripts/relate/memory-probe/README.md',
    'scripts/relate/bench.html',
    'src/style.css',
    'docs/adr/README.md',
    'CONTRIBUTING.md',
    'tests/marks.test.js',
    '.github/workflows/ci.yml',
    'scripts/skier.py',
    'srcs/race.js',
  ])
    assert.ok(!isRaced(file), file)
})
