// compare.mjs races the minds its arms name, and saves what each of them learned.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../scripts/relate/compare.mjs', import.meta.url))

test('each arm of a comparison races its own mind, and the header says which one it is held against', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'compare-arms-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'baseline.json')
  // Tuning seed 3, on which riders strike trees early enough for others to meet them.
  const args = ['--courses', 'rising-wolf', '--seed-start', '3', '--seeds', '1', '--rules', '2']
  const text = execFileSync(
    process.execPath,
    [script, ...args, '--workers', '1', '--ablate', 'trunks,knows-marks', '--save-baseline', file],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  )
  assert.match(
    text,
    /mind built \(knows saw, teach strikes, routes off, hazards off, veto off, trials off, payoffs off\)/,
  )
  const [[row]] = JSON.parse(readFileSync(file, 'utf8')).baseline
  const { mind, trunks } = row
  const marks = row['knows-marks']
  // The mind learned of trees from its graph, was held for some, and saw no mark.
  assert.ok(mind.decided?.length > 0)
  assert.ok(mind.trunksKnown?.saw > 0)
  assert.equal(mind.trunksKnown.mark, 0)
  // The arm without learned trees has nothing to say of either, and the marks level read marks.
  assert.deepEqual([trunks.decided, trunks.trunksKnown], [null, null])
  assert.ok(marks.trunksKnown.mark > 0)
  for (const arm of [trunks, marks]) assert.notDeepEqual(arm.finishes, mind.finishes)
  assert.notDeepEqual(trunks.finishes, marks.finishes)
})
