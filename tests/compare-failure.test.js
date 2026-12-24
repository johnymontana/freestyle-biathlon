// A heat that fails ends compare.mjs with an error that names it, and leaves nothing that looks finished.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const script = fileURLToPath(new URL('../scripts/relate/compare.mjs', import.meta.url))

// Changes compare.mjs's own modules as they load, in its workers too: [end of a path, old text, new text].
const hook = (edits) => `import { registerHooks } from 'node:module'
const edits = ${JSON.stringify(edits)}
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context)
    let source
    for (const [path, old, text] of edits.filter(([path]) => url.endsWith(path))) {
      source ??= String(loaded.source)
      if (source.split(old).length !== 2) throw new Error('the test no longer fits ' + path)
      source = source.replace(old, () => text)
    }
    return source === undefined ? loaded : { ...loaded, source }
  },
})
`
const RUNNER = '/scripts/relate/minds-runner.mjs'
const COMPARE = '/scripts/relate/compare.mjs'
const throwsWhen = (when) => [
  [RUNNER, '  const paced = fps', `  if (${when}) throw new Error('made to fail')\n  const paced = fps`],
]
// The engine meets a trap in the middle of a heat, as a crash in the WebAssembly does.
const trapsWhen = (when) => [
  [RUNNER, 'isWasmTrap, timeoutMs', "isWasmTrap: (e) => e.message === 'made to trap', timeoutMs"],
  [
    RUNNER,
    '      each(heat, field)\n',
    `      each(heat, field)
      if (${when} && updates === 600)
        await engine.call(new Proxy({}, { get() { throw new Error('made to trap') } }), { text: '' }, {})\n`,
  ],
]

function compare(t, edits, args) {
  const dir = mkdtempSync(join(tmpdir(), 'compare-failure-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const [change, baseline] = ['change.mjs', 'baseline.json'].map((name) => join(dir, name))
  writeFileSync(change, hook(edits))
  const all = ['--import', pathToFileURL(change).href, script, '--courses', 'logan-pass', '--riders', '2']
  return new Promise((resolve) =>
    execFile(
      process.execPath,
      [...all, '--json', '--save-baseline', baseline, ...args],
      (error, stdout, stderr) =>
        resolve({ code: error?.code ?? 0, stdout, stderr, saved: existsSync(baseline) }),
    ),
  )
}

const stopped = 'Relate stopped, so the riders raced without their minds'
const ONE = ['--seeds', '1', '--workers', '1']
const CASES = [
  [
    'an arm, in one of two workers',
    throwsWhen("seed === 2 && knows === 'marks'"),
    ['--seeds', '2', '--ablate', 'trunks,knows-marks', '--workers', '2', '--fps', '30'],
    'the heat of logan-pass, seed 2, rules 2, 30 fps, arm knows-marks failed: made to fail',
  ],
  [
    'the mind column, under the graded range',
    throwsWhen('true'),
    [...ONE, '--rules', '3'],
    'the heat of logan-pass, seed 1, rules 3, unpaced, mind failed: made to fail',
  ],
  [
    'the control',
    [[COMPARE, 'policy: RULE_POLICY })', "policy: 'none' })"]],
    [...ONE],
    'the heat of logan-pass, seed 1, rules 2, unpaced, the control failed: ',
  ],
  [
    'half a field',
    throwsWhen('perRider'),
    [...ONE, '--split', 'trunks'],
    'the heat of logan-pass, seed 1, rules 2, unpaced, split trunks failed: made to fail',
  ],
  // Its riders ski on as the control does, and nothing is read from their graphs afterwards.
  [
    'an arm whose engine stopped halfway',
    trapsWhen("knows === 'none'"),
    [...ONE, '--ablate', 'trunks'],
    'the heat of logan-pass, seed 1, rules 2, unpaced, arm trunks failed: ' + stopped,
  ],
  [
    'half a field whose engine stopped halfway',
    trapsWhen('perRider'),
    [...ONE, '--split', 'trunks'],
    'the heat of logan-pass, seed 1, rules 2, unpaced, split trunks failed: ' + stopped,
  ],
  [
    'a course whose world did not open, so that no rider would see the snow',
    [[RUNNER, '=> openWorld(engine, course, {})', '=> null']],
    [...ONE],
    'the world of logan-pass did not open',
  ],
  [
    'a seed that a worker left out',
    [[COMPARE, '        rows.push(row)\n', '        if (seed !== 2) rows.push(row)\n']],
    ['--seeds', '2', '--workers', '1'],
    'logan-pass, seed 2: no heat of v2, mind',
  ],
]

test('learning across heats is refused before a heat is raced', async (t) => {
  // Any heat, the control's too, would end with another message.
  const edits = [...throwsWhen('true'), [COMPARE, 'policy: RULE_POLICY })', "policy: 'none' })"]]
  const { code, stdout, stderr, saved } = await compare(t, edits, [...ONE, '--learning', 'on'])
  assert.match(stderr, /Error: --learning on cannot race: no mind in this build keeps/)
  assert.deepEqual([code, stdout, saved], [1, '', false])
})

test('a heat that fails ends the job, names itself and leaves no report and no baseline', async (t) => {
  const cases = [...CASES]
  const next = async () => {
    for (let it; (it = cases.shift());) {
      const [name, edits, args, message] = it
      await t.test(name, async (t) => {
        const { code, stdout, stderr, saved } = await compare(t, edits, args)
        assert.ok(stderr.includes(message), stderr)
        assert.deepEqual([code, stdout, saved], [1, '', false])
      })
    }
  }
  await Promise.all([next(), next(), next()])
})
