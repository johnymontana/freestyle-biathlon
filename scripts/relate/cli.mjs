// The native-CLI path: runs the relate binary on PATH for what the WebAssembly build cannot do
// (on-disk databases and clones). Reach it through engine.mjs, which re-exports it.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MIN_VERSION = [1, 6, 0]

// Whether version `v` ([major, minor, patch]) is `min` or later.
export const atLeast = (v, min) => {
  const i = v.findIndex((n, j) => n !== min[j])
  return i < 0 || v[i] > min[i]
}

const relate = (args, input) => execFileSync('relate', args, { input, stdio: ['pipe', 'ignore', 'inherit'] })

// The CLI's version, e.g. "1.6.0". Throws when relate 1.6+ is not on PATH.
export function cliVersion() {
  const out = spawnSync('relate', ['--version'], { encoding: 'utf8' })
  const version = /v(\d+)\.(\d+)\.(\d+)/.exec(out.stdout ?? '')
  if (!version || !atLeast(version.slice(1).map(Number), MIN_VERSION)) {
    throw new Error(
      `the relate CLI ${MIN_VERSION.join('.')} or later is needed on PATH ` +
        `(${version ? 'found ' + version[0] : 'not found'}). Install it from https://github.com/relatedb/relate.`,
    )
  }
  return version.slice(1).join('.')
}

// Runs `text` against the database directory `database`. Scalar params go as --param; list
// params are written to a temporary file and read with --fetch-params.
export function cliQuery(database, text, params = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'relate-params-'))
  try {
    const args = Object.entries(params).flatMap(([name, value]) => {
      if (!Array.isArray(value)) return ['--param', `${name}=${JSON.stringify(value)}`]
      const file = join(dir, name + '.json')
      writeFileSync(file, JSON.stringify(value))
      return ['--fetch-params', `${name}=${file}`]
    })
    relate(['query', '--database', database, ...args], text)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Clones the database directory `database` to a JSON-checkpoint bundle at `to`.
export function cliClone(database, to) {
  relate(['clone', '--to-snapshot-format', 'json', database, to])
}
