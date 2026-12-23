// Two keys for the code a commit holds.
//   node scripts/relate/code-key.mjs [--json]            the files checked out here, which must be a clean HEAD
//   node scripts/relate/code-key.mjs [--json] <commit>   any commit
// `code` covers every tracked file except the measurement plan and the ledger of held-out blocks, which
// change between two runs of the same code. marks.mjs pools two runs only when their code is equal, so a
// change to any other file between them, even to a document, parts them.
// `race` covers only what can change a raced heat or how it is judged (RACE). It says whether a new
// first block would race the code of an earlier one again, which an edit to a document must not hide.
// Each comparison runner writes both into measure.json, and the ledger entry of a block of 400 seeds
// names both.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

export const PLAN = 'scripts/relate/measure-plan.json'
export const LEDGER = 'scripts/relate/held-out-blocks.json'

// The files of the race key. compare.mjs, marks.mjs and what they import and read lie in the two folders
// (tests/code-key.test.js follows them). package.json and the lockfile set the packages, and the workflow
// how a cell is raced. Left out are the plans and the ledger, which no heat reads, and the pages, styles
// and documents in those folders, which nothing that races or judges opens.
export const RACE = {
  folders: ['src/', 'scripts/relate/'],
  files: ['package.json', 'pnpm-lock.yaml', '.github/workflows/mind-frames.yml'],
  except: [PLAN, LEDGER, 'scripts/relate/experiment-plan.json'],
  unread: /\.(?:css|html|md)$/,
}
export const isRaced = (path) =>
  RACE.files.includes(path) ||
  (RACE.folders.some((folder) => path.startsWith(folder)) &&
    !RACE.except.includes(path) &&
    !RACE.unread.test(path))

// `aside` are files that may differ from HEAD here, for a caller that needs none of them to be committed.
export function codeKeys(cwd, commit, aside = []) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 2 ** 28 })
  // What runs is what is on disk, so without a commit nothing may differ from HEAD or be added to it.
  const changed = () =>
    git('status', '--porcelain', '-z', '--no-renames', '--untracked-files=all')
      .split('\0')
      .filter((entry) => entry && !aside.includes(entry.slice(3)))
  if (commit === undefined && changed().length)
    throw new Error('the checkout has changes that HEAD does not hold')
  const id = git('rev-parse', '--verify', '--end-of-options', (commit ?? 'HEAD') + '^{commit}').trim()
  // One entry a file: its mode, its type and the hash of its content, then a tab and its path.
  const files = git('ls-tree', '-r', '-z', '--full-tree', id)
    .split('\0')
    .filter(Boolean)
    .map((entry) => ({ entry, path: entry.slice(entry.indexOf('\t') + 1) }))
  const key = (has) =>
    createHash('sha256')
      .update(
        files
          .filter(({ path }) => has(path))
          .map(({ entry }) => entry)
          .join('\0'),
      )
      .digest('hex')
  return { code: key((path) => ![PLAN, LEDGER].includes(path)), race: key(isRaced) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { json: { type: 'boolean' } },
    })
    const keys = codeKeys(process.cwd(), positionals[0])
    console.log(values.json ? JSON.stringify(keys) : `code ${keys.code}\nrace ${keys.race}`)
  } catch (error) {
    console.error('No code key: ' + error.message)
    process.exitCode = 1
  }
}
