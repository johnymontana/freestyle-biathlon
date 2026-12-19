// Builds one read-only course pack per course (#43) with the native Relate CLI and writes
// src/assets/packs/<id>.rl.gz and manifest.json. Normal builds use the tracked files and need no CLI:
//   pnpm relate:packs
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { lines, makeCourse } from '../../src/geo.js'
import { courseLattice, latticeHash } from '../../src/relate/lattice.js'
import { courseGraphSteps, lineSteps } from '../../src/relate/course-graph.js'
import { cliClone, cliQuery, cliVersion } from './engine.mjs'
import { grid } from './heat-runner.mjs'

// Builds one pack in `tmp` and returns the gzipped bytes and the raw size. The course graph loads
// in one query, then each line step runs in its own.
function buildPack(lattice, hash, tmp) {
  const db = join(tmp, lattice.meta.id)
  const query = (steps) =>
    cliQuery(db, steps.map(([s]) => s.text + ';').join('\n'), Object.assign({}, ...steps.map(([, p]) => p)))

  query(courseGraphSteps(lattice, hash, { cells: Infinity, edges: Infinity }))
  for (const step of lineSteps(lattice)) query([step])

  const pack = join(tmp, lattice.meta.id + '.json.rl')
  cliClone(db, pack)
  const raw = readFileSync(pack)
  return { raw: raw.length, gz: gzipSync(raw, { level: 9 }) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let version
  try {
    version = cliVersion()
  } catch (error) {
    console.error(`pnpm relate:packs: ${error.message} Normal builds use the tracked packs and need no CLI.`)
    process.exit(1)
  }
  const dir = new URL('../../src/assets/packs/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  const tmp = mkdtempSync(join(tmpdir(), 'packs-'))
  try {
    const manifest = []
    for (const { id } of lines.toSorted((a, b) => a.run - b.run)) {
      const lattice = courseLattice(makeCourse(grid, id))
      const hash = await latticeHash(lattice)
      const { raw, gz } = buildPack(lattice, hash, tmp)
      writeFileSync(new URL(id + '.rl.gz', dir), gz)
      manifest.push({
        id,
        run: lattice.meta.run,
        format: lattice.format,
        latticeHash: hash,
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
