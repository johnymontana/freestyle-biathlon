// What the race key covers: every file that a comparison or its verdict loads, and no document.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LEDGER, PLAN, RACE, isRaced } from '../scripts/relate/code-key.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
// Everything that these load, by import or by a URL beside them, however far down.
const entries = ['compare', 'marks', 'measure-plan', 'code-key']
function loaded() {
  const found = new Set()
  const next = entries.map((name) => resolve(root, `scripts/relate/${name}.mjs`))
  while (next.length) {
    const file = next.pop()
    if (found.has(file) || statSync(file).isDirectory()) continue
    found.add(file)
    if (!/\.m?js$/.test(file)) continue
    const text = readFileSync(file, 'utf8')
    const beside = /(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]|new URL\(\s*['"](\.[^'"]*)['"]/g
    for (const [, module, url] of text.matchAll(beside))
      next.push(resolve(dirname(file), (module ?? url).split('?')[0]))
  }
  return [...found].map((file) => relative(root, file))
}

test('every file that the runners and the verdict load is in the race key', () => {
  const files = loaded()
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
  for (const file of ['src/assets/lines/rising-wolf.json', ...RACE.files]) assert.ok(isRaced(file), file)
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
