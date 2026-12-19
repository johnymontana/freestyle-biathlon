// Builds one read-only course pack per course (#43) with the native Relate CLI and writes
// src/assets/packs/<id>.rl.gz and manifest.json. Normal builds use the tracked files and need no CLI:
//   pnpm relate:packs
import { createHash } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { lines, makeCourse } from '../../src/geo.js'
import { courseLattice } from '../../src/lattice.js'
import { courseGraphSteps, lineSteps } from '../../src/relate/course-graph.js'
import { grid } from './heat-runner.mjs'
import { latticeHash } from './lattice-hash.mjs'

const MIN_VERSION = [1, 6]

// The CLI's version, e.g. "1.6.0". Exits with a message when relate 1.6+ is not on PATH.
export function cliVersion() {
  const out = spawnSync('relate', ['--version'], { encoding: 'utf8' })
  const version = /v(\d+)\.(\d+)\.(\d+)/.exec(out.stdout ?? '')
  const [major, minor] = version ? version.slice(1).map(Number) : []
  if (!version || major < MIN_VERSION[0] || (major === MIN_VERSION[0] && minor < MIN_VERSION[1])) {
    console.error(
      `pnpm relate:packs needs the relate CLI ${MIN_VERSION.join('.')} or later on PATH ` +
        `(${version ? 'found ' + version[0] : 'not found'}). Install it from https://github.com/relatedb/relate. ` +
        'Normal builds use the tracked packs and need no CLI.',
    )
    process.exit(1)
  }
  return version.slice(1).join('.')
}

const relate = (args, input) => execFileSync('relate', args, { input, stdio: ['pipe', 'ignore', 'inherit'] })

// Builds one pack in `tmp` and returns the gzipped bytes and the raw size. The course graph loads
// in one query, then each line step runs in its own; list params are read from files.
function buildPack(lattice, tmp) {
  const { id } = lattice.meta
  const db = join(tmp, id)
  const query = (steps) => {
    const params = Object.assign({}, ...steps.map(([, p]) => p))
    const args = Object.entries(params).flatMap(([name, value]) => {
      if (!Array.isArray(value)) return ['--param', `${name}=${JSON.stringify(value)}`]
      const file = join(tmp, `${id}-${name}.json`)
      writeFileSync(file, JSON.stringify(value))
      return ['--fetch-params', `${name}=${file}`]
    })
    relate(['query', '--database', db, ...args], steps.map(([s]) => s.text + ';').join('\n'))
  }

  query(courseGraphSteps(lattice, latticeHash(lattice), { cells: Infinity, edges: Infinity }))
  for (const step of lineSteps(lattice)) query([step])

  const pack = join(tmp, id + '.json.rl')
  relate(['clone', '--to-snapshot-format', 'json', db, pack])
  const raw = readFileSync(pack)
  return { raw: raw.length, gz: gzipSync(raw, { level: 9 }) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = cliVersion()
  const dir = new URL('../../src/assets/packs/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  const tmp = mkdtempSync(join(tmpdir(), 'packs-'))
  try {
    const manifest = []
    for (const { id } of lines.toSorted((a, b) => a.run - b.run)) {
      const lattice = courseLattice(makeCourse(grid, id))
      const { raw, gz } = buildPack(lattice, tmp)
      writeFileSync(new URL(id + '.rl.gz', dir), gz)
      manifest.push({
        id,
        run: lattice.meta.run,
        format: lattice.format,
        latticeHash: latticeHash(lattice),
        raw,
        gzipped: gz.length,
        sha256: createHash('sha256').update(gz).digest('hex'),
        cli: version,
      })
      console.log(`${lattice.meta.run} ${id}: ${raw} B raw, ${gz.length} B gzipped`)
    }
    writeFileSync(new URL('manifest.json', dir), JSON.stringify(manifest, null, 2) + '\n')
    console.log(`${manifest.reduce((sum, p) => sum + p.gzipped, 0)} B gzipped in total (relate ${version})`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
