// Heats that compare.mjs saved are taken up again only for the same heats, and its two files know each other.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { codeDigest } from '../scripts/relate/comparison-plan.mjs'
import { readEffects } from '../scripts/relate/effects.mjs'

const script = fileURLToPath(new URL('../scripts/relate/compare.mjs', import.meta.url))
const run = (args) =>
  new Promise((resolve) =>
    execFile(process.execPath, [script, ...args, '--workers', '1', '--json'], (error, stdout, stderr) =>
      resolve({ code: error?.code ?? 0, stdout, stderr }),
    ),
  )
const TINY = { courses: 'logan-pass', riders: '2', rules: '2', fps: 'unpaced', seeds: '1' }
const args = (over) => Object.entries({ ...TINY, ...over }).flatMap(([name, value]) => ['--' + name, value])

test('saved heats are refused for any other heats, and taken for the same with another arm', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'compare-baseline-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'baseline.json')
  const first = await run(args({ ablate: 'repeat', 'save-baseline': file }))
  assert.equal(first.code, 0, first.stderr)
  const report = JSON.parse(first.stdout)
  const saved = JSON.parse(readFileSync(file, 'utf8'))

  // The file names what it holds, as the report of the same run does.
  assert.deepEqual(Object.keys(saved).sort(), ['baseline', 'code', 'control', 'key', 'settings', 'switches'])
  for (const key of ['key', 'control', 'settings', 'switches', 'code'])
    assert.deepEqual(saved[key], report[key], key)
  assert.deepEqual([saved.control, saved.settings.rules, saved.settings.fps], ['v2', '2', 'unpaced'])
  assert.equal(saved.code, codeDigest())

  const again = (over) => run(args({ ablate: 'repeat', baseline: file, ...over }))
  const others = [
    { rules: '3' },
    { riders: '3' },
    { difficulty: 'none' },
    { courses: 'lake-mcdonald' },
    { senses: 'off' },
    { map: 'off' },
    { fps: '30' },
    { mind: 'present' },
    { knows: 'marks' },
    { teach: 'falls' },
    { candidate: 'on' },
    { 'seed-start': '2' },
    { seeds: '2' },
  ]
  // Heats of other code have another key.
  const elsewhere = join(dir, 'elsewhere.json')
  writeFileSync(elsewhere, JSON.stringify({ ...saved, key: 'f'.repeat(64) }))
  others.push({ baseline: elsewhere })
  const next = async () => {
    for (let over; (over = others.shift());) {
      const name = JSON.stringify(over)
      const { code, stdout, stderr } = await again(over)
      assert.match(stderr, /Error: baseline code, settings or ordered seeds differ/, name)
      assert.deepEqual([code, stdout, /finished seed/.test(stderr)], [1, '', false], name)
    }
  }
  await Promise.all([next(), next(), next()])
  const same = await again({})
  assert.equal(same.code, 0, same.stderr)
  const later = JSON.parse(same.stdout)
  assert.deepEqual([later.key, later.code, later.report], [report.key, report.code, report.report])

  // effects.mjs reads the two files of the run, and not one of them beside another run's.
  const pair = (name, files) => {
    mkdirSync(join(dir, name))
    for (const [as, data] of Object.entries(files)) writeFileSync(join(dir, name, as), JSON.stringify(data))
    return join(dir, name)
  }
  const [{ whole }] = readEffects(pair('own', { 'report.json': report, 'baseline.json': saved })).effects
  assert.deepEqual([whole.falls.seeds, whole.falls.mean], [1, 0])
  const paced = join(dir, 'paced.json')
  assert.equal((await run(args({ ablate: 'repeat', fps: '30', 'save-baseline': paced }))).code, 0)
  assert.ok(existsSync(paced))
  const mixed = pair('mixed', { 'report.json': report, 'baseline.json': JSON.parse(readFileSync(paced)) })
  assert.throws(() => readEffects(mixed), /mixed are not of one run, with a different key/)
})
