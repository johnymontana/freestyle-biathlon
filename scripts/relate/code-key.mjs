// One key for the code a commit holds: every tracked file except the measurement plan and the ledger of
// held-out blocks, which change between two runs of the same code.
//   node scripts/relate/code-key.mjs            the files checked out here, which must be a clean HEAD
//   node scripts/relate/code-key.mjs <commit>   any commit
// Each comparison runner writes its key into measure.json, and marks.mjs pools two runs only when their
// keys are equal. So a change to any other file between them, even to a document, parts them.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { LEDGER, PLAN } from './measure-plan.mjs'

export function codeKey(cwd, commit) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 2 ** 28 })
  // What runs is what is on disk, so without a commit nothing may differ from HEAD or be added to it.
  if (commit === undefined && git('status', '--porcelain', '--untracked-files=all'))
    throw new Error('the checkout has changes that HEAD does not hold')
  const id = git('rev-parse', '--verify', '--end-of-options', (commit ?? 'HEAD') + '^{commit}').trim()
  // One entry a file: its mode, its type and the hash of its content, then a tab and its path.
  const files = git('ls-tree', '-r', '-z', '--full-tree', id)
    .split('\0')
    .filter((entry) => entry && ![PLAN, LEDGER].includes(entry.slice(entry.indexOf('\t') + 1)))
  return createHash('sha256').update(files.join('\0')).digest('hex')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(codeKey(process.cwd(), process.argv[2]))
  } catch (error) {
    console.error('No code key: ' + error.message)
    process.exitCode = 1
  }
}
