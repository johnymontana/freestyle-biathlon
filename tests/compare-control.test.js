// The control of a comparison: the frozen policy that a ruleset's rivals race in the game.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { heatSetup, runHeat } from '../scripts/relate/heat-runner.mjs'
import { finishTimes } from '../scripts/relate/mind-measures.mjs'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'

const script = fileURLToPath(new URL('../scripts/relate/compare.mjs', import.meta.url))
const course = makeCourse(grid, 'logan-pass')

// What the heat of a policy comes to, raced here without compare.mjs.
function raced(policy, rules) {
  const setup = heatSetup(course, { seed: 1, riders: 2, rules, difficulty: 'normal', policy })
  const { heat } = runHeat(course, setup.make(), { seed: 1, rules, start: setup.start, ...setup.options })
  return finishTimes(heat.riders)
}

for (const [rules, control, other] of [
  ['2', 'v2', 'v3'],
  ['3', 'v3', 'v2'],
])
  test(`under rules ${rules} the control races as ${control}, and the report says so`, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'compare-control-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const file = join(dir, 'baseline.json')
    const { stdout } = await promisify(execFile)(process.execPath, [
      ...[script, '--courses', 'logan-pass', '--seeds', '1', '--riders', '2', '--rules', rules],
      ...['--workers', '1', '--save-baseline', file, '--json'],
    ])
    assert.equal(JSON.parse(stdout).control, control)
    const [[{ v2 }]] = JSON.parse(readFileSync(file, 'utf8')).baseline
    const expected = raced(control, rules)
    // Without this the test would pass where both policies race one heat.
    if (rules === '3') assert.notDeepEqual(raced(other, rules), expected)
    assert.deepEqual(v2.finishes, expected)
  })
