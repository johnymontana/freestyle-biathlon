// marks.mjs and learning-mark.mjs take the same block for the first of a racing code, whatever the ledger's
// history looks like. The rows are made up, and no heat is raced on their seeds.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { codeKeys } from '../scripts/relate/code-key.mjs'
import { fillPlan } from '../scripts/relate/fill-plan.mjs'
import { readLearning } from '../scripts/relate/learning-mark.mjs'
import { readMarks } from '../scripts/relate/marks.mjs'
import {
  DEFAULTS,
  LEDGER,
  PLAN,
  RACED,
  firstBlock,
  ledgerHistory,
  openRepo,
  planCells,
} from '../scripts/relate/measure-plan.mjs'
import { loaded, root } from './loaded.js'

const KEYS = { code: 'c'.repeat(64), race: 'e'.repeat(64) }
const date = '2026-12-23'
const temporary = (t, name) => {
  const dir = mkdtempSync(join(tmpdir(), name))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

// A folder that both tools read to the end, and pass: every heat level with the control, and one fall fewer
// than without tree learning.
function results(t, plan, keys = KEYS) {
  const dir = temporary(t, 'first-block-')
  for (const cell of planCells(plan)) {
    const pairs = cell.args.flatMap((a, i) => (i % 2 ? [] : [[a.slice(2), cell.args[i + 1]]]))
    const given = { ...DEFAULTS, ...RACED, ...Object.fromEntries(pairs) }
    const settings = Object.fromEntries(Object.entries(given).map(([k, v]) => [k, String(v)]))
    const worked = { errors: 0, recordsUnread: 0, late: 0, missed: 0 }
    const mind = { falls: 20, overtakesPerKm: 10, turns: 90, intents: 7, ...worked }
    const rows = Array.from({ length: Number(settings.seeds) }, (_, k) => ({
      seed: Number(settings['seed-start']) + k,
      v2: { falls: 20, overtakesPerKm: 10, decided: null, trunksKnown: null },
      mind: { ...mind, decided: [], trunksKnown: { saw: 1 } },
      ...(settings.ablate && { trunks: { ...mind, falls: 21, decided: null, trunksKnown: null } }),
    }))
    const side = (falls) => ({ fallsPerHeat: falls, overtakesPerKm: 10 })
    const report = { course: settings.courses, v2: side(20), mind: side(20) }
    if (settings.ablate) report.ablations = { trunks: { off: side(21) } }
    mkdirSync(join(dir, cell.name))
    const write = (file, data) => writeFileSync(join(dir, cell.name, file), JSON.stringify(data))
    write('measure.json', { commit: 'a'.repeat(40), ...keys, plan, cell })
    write('baseline.json', { baseline: [rows] })
    write('report.json', {
      control: settings.rules === '3' ? 'v3' : 'v2',
      settings,
      switches: { mind: { knows: 'saw' }, arms: { trunks: { knows: 'none' } } },
      seeds: rows.map((row) => row.seed),
      report: [report],
    })
  }
  return dir
}

const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim()

// A repository that holds a ledger and nothing else.
function register(t) {
  const cwd = temporary(t, 'first-block-ledger-')
  mkdirSync(join(cwd, dirname(LEDGER)), { recursive: true })
  git(cwd, 'init', '--quiet', '-b', 'main')
  let ledger = []
  return {
    git: (...args) => git(cwd, ...args),
    list(...entries) {
      ledger = entries
      writeFileSync(join(cwd, LEDGER), JSON.stringify(entries))
      git(cwd, 'add', '-A')
      git(cwd, 'commit', '--quiet', '--no-gpg-sign', '--allow-empty', '-m', 'c')
      return git(cwd, 'rev-parse', 'HEAD')
    },
    known: () => ({ ledger, history: ledgerHistory(openRepo(cwd)) }),
  }
}
const attempt = (read) => {
  try {
    return { pass: read().pass }
  } catch (error) {
    return { why: error.message }
  }
}

test('both tools give their verdict to the same first block, or to none', (t) => {
  const fill = (kind, id, start) => fillPlan(kind, { id, start, date, keys: KEYS })
  const [one, two] = [fill('first', 'one', 999000001), fill('first', 'two', 999001001)]
  const folders = { one: results(t, one.plan), two: results(t, two.plan) }
  // Which of the two folders gets a verdict from each tool, and what the shared rule calls the first block.
  const judged = (repo, expected, retry) => {
    const { ledger, history } = repo.known()
    const said = Object.entries(folders).map(([id, dir]) => {
      const marks = attempt(() => readMarks(dir, ledger, { history }))
      const learning = attempt(() => readLearning(dir, ledger, history))
      return { id, marks, learning }
    })
    assert.equal(firstBlock(KEYS.race, ledger, history)?.plan ?? null, expected)
    for (const { id, marks, learning } of said) {
      const why = JSON.stringify({ id, marks, learning })
      assert.equal(learning.pass, id === expected ? true : undefined, why)
      if (id === expected) assert.equal(marks.pass, true, why)
      // A retry with a reason is judged on falls and overtakes against the control. Learned trees are judged once.
      else if (id === retry) {
        assert.equal(marks.pass, true, why)
        assert.match(
          learning.why,
          new RegExp(`is a retry after plan ${expected}\\..* first block .* is plan ${expected},`),
        )
      } else
        for (const { why: text } of [marks, learning]) assert.match(text, /already had one|record block/, why)
    }
  }
  const again = { after: 'one', reason: 'The gate refused it, so it never raced.' }

  // The order of history, with a retry that was refused, and with one entry or the other taken out since.
  const later = register(t)
  later.list(one.entry)
  later.list(one.entry, two.entry)
  judged(later, 'one')
  later.list(one.entry)
  judged(later, 'one')
  // The place in the file says nothing.
  later.list(two.entry, one.entry)
  judged(later, 'one')
  // A retry that names the first block and says why.
  later.list(one.entry, { ...two.entry, ...again })
  judged(later, 'one', 'two')

  // Both listed in one commit: neither is the first.
  const together = register(t)
  together.list(one.entry, two.entry)
  judged(together, null)
  // Listed on two branches that know nothing of each other.
  const apart = register(t)
  apart.list()
  apart.git('branch', '--quiet', 'side')
  apart.list(one.entry)
  apart.git('checkout', '--quiet', 'side')
  apart.list(two.entry)
  // As a clone has them.
  for (const name of ['main', 'side']) apart.git('update-ref', 'refs/remotes/origin/' + name, name)
  judged(apart, null)

  // The first block's entry was lost and put back after the retry. The reason mends it.
  const restored = register(t)
  restored.list(two.entry)
  restored.list(two.entry, one.entry)
  judged(restored, 'two')
  restored.list({ ...two.entry, ...again }, one.entry)
  judged(restored, 'one', 'two')

  // A first block of other racing code stands beside it.
  const other = register(t)
  other.list({ ...two.entry, race: 'f'.repeat(64) })
  other.list({ ...two.entry, race: 'f'.repeat(64) }, one.entry)
  const { ledger, history } = other.known()
  assert.equal(firstBlock(KEYS.race, ledger, history).plan, 'one')
  assert.ok(
    readMarks(folders.one, ledger, { history }).pass && readLearning(folders.one, ledger, history).pass,
  )
})

test('a rehearsal gets no verdict from either tool and is never the first block', (t) => {
  const [tried, one] = ['rehearsal', 'first'].map((kind, i) =>
    fillPlan(kind, { id: kind, start: 999000001 + 1000 * i, date, keys: KEYS }),
  )
  const repo = register(t)
  const folder = results(t, tried.plan)
  repo.list(tried.entry)
  for (const first of [false, true]) {
    if (first) repo.list(tried.entry, one.entry)
    const { ledger, history } = repo.known()
    assert.equal(firstBlock(KEYS.race, ledger, history)?.plan, first ? 'first' : undefined)
    assert.equal(readMarks(folder, ledger, { history }).pass, null)
    assert.throws(
      () => readLearning(folder, ledger, history),
      /^Error: plan rehearsal has no registered range of 400 seeds\./,
    )
  }
  // It names the block that history listed first, beside a retry that the gate refused.
  const late = fillPlan('first', { id: 'late', start: 999003001, date, keys: KEYS })
  repo.list(tried.entry, late.entry, one.entry)
  const { ledger, history } = repo.known()
  assert.throws(
    () => readLearning(folder, ledger, history),
    /The first block of this racing code is plan first, /,
  )
  // What the guide says it prints.
  assert.match(
    readFileSync(join(root, 'CONTRIBUTING.md'), 'utf8'),
    /No verdict: plan p1-rehearsal has no registered range of 400 seeds\. Learned trees are judged once, on the first block\. /,
  )
})

// A checkout of its own with both tools, whose ledger lists one first block.
function checkout(t) {
  const cwd = temporary(t, 'first-block-checkout-')
  const tools = ['marks', 'learning-mark'].map((name) => `scripts/relate/${name}.mjs`)
  for (const file of loaded(tools)) cpSync(join(root, file), join(cwd, file))
  symlinkSync(join(root, 'node_modules'), join(cwd, 'node_modules'))
  writeFileSync(join(cwd, '.gitignore'), 'node_modules')
  git(cwd, 'init', '--quiet')
  const commit = () => {
    git(cwd, 'add', '-A')
    git(cwd, 'commit', '--quiet', '--no-gpg-sign', '-m', 'c')
  }
  commit()
  const keys = codeKeys(cwd)
  const { plan, entry } = fillPlan('first', { id: 'one', start: 999000001, date, keys })
  writeFileSync(join(cwd, LEDGER), JSON.stringify([entry]))
  commit()
  const folder = results(t, plan, keys)
  const run = (name, ...args) =>
    spawnSync(process.execPath, [join(cwd, `scripts/relate/${name}.mjs`), folder, ...args], {
      encoding: 'utf8',
    })
  return { cwd, run, commit, keys }
}

test('only the code that raced judges the learned trees, as for the other marks', (t) => {
  const { cwd, run, commit, keys } = checkout(t)
  const judged = (...args) => {
    const { status, stdout, stderr } = run('learning-mark', ...args)
    return [status, stdout + stderr]
  }
  // The plan and the ledger may differ from HEAD.
  writeFileSync(join(cwd, PLAN), '{}')
  const { trial, verdict, pass } = JSON.parse(judged('--json')[1])
  assert.deepEqual([judged()[0], trial, verdict, pass], [0, false, 'pass', true])
  // A judge that asks for another result, not committed and then committed. A trial with it is no verdict.
  const path = join(cwd, 'scripts/relate/learning-mark.mjs')
  const source = readFileSync(path, 'utf8')
  const edited = source.replace('range[1] < 0', 'range[1] < -9')
  assert.notEqual(edited, source)
  writeFileSync(path, edited)
  assert.deepEqual(judged(), [
    2,
    'No verdict: this checkout cannot judge: the checkout has changes that HEAD does not hold\n',
  ])
  const [status, text] = judged('--ledger', join(cwd, LEDGER))
  assert.equal(status, 11, text)
  assert.match(text, /^TRIAL, no verdict to report: /m)
  assert.match(text, /\nTRIAL, not a verdict: MISS: an interval on rising-wolf is not wholly below zero\.\n$/)
  assert.doesNotMatch(text, /^(PASS|MISS)/m)
  commit()
  const [refusal, why] = judged()
  assert.equal(refusal, 2)
  assert.match(
    why,
    /^No verdict: this checkout is not the judge of plan one\. Its keys are code [0-9a-f]{64} and/,
  )
  assert.ok(why.includes(`the run recorded code ${keys.code} and race ${keys.race}. Check out commit aaaa`))
  // A document changes only the code key, and that is another checkout too.
  writeFileSync(path, source)
  writeFileSync(join(cwd, 'notes.md'), 'x')
  commit()
  assert.match(judged().join(' '), /^2 No verdict: this checkout is not the judge/)
})

test('both tools run without --ledger, and a tool that cannot start reports no miss', (t) => {
  const { cwd, run } = checkout(t)
  for (const [name, line] of [
    ['marks', /^PASS: all 40 checks/m],
    ['learning-mark', /^PASS: learned trees lower falls/m],
  ]) {
    const { status, stdout, stderr } = run(name)
    assert.equal(status, 0, stderr)
    assert.match(stdout, line)
    assert.doesNotMatch(stdout, /given ledger file alone|TRIAL/)
  }
  // What it needs of measure-plan.mjs has another name, that file is broken, or one that it loads is gone.
  const path = join(cwd, 'scripts/relate/measure-plan.mjs')
  const source = readFileSync(path, 'utf8')
  const refused = (why) => {
    const { status, stdout, stderr } = run('learning-mark')
    assert.deepEqual([status, stdout], [2, ''], stderr)
    assert.match(stderr, why)
  }
  const start = '^No verdict: this tool cannot start: '
  writeFileSync(path, source.replace('export function ledgerHistory(', 'function ledgerHistory('))
  refused(new RegExp(start + 'measure-plan\\.mjs has no ledgerHistory$', 'm'))
  writeFileSync(path, source + '\n)')
  refused(new RegExp(start))
  writeFileSync(path, source)
  rmSync(join(cwd, 'scripts/relate/held-out.mjs'))
  refused(new RegExp(start + '.*held-out\\.mjs'))
})
