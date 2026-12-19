import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { buildCourseGraph } from '../scripts/relate/course-graph.mjs'
import { bakeLines } from '../scripts/relate/bake.mjs'
import { assertBudget, loadEngine, rows } from '../scripts/relate/engine.mjs'
import { latticeHash } from '../scripts/relate/lattice-hash.mjs'
import { lines, makeCourse } from '../src/geo.js'
import { courseLattice } from '../src/lattice.js'
import { grid } from './grid.js'

const dir = new URL('../src/assets/packs/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json', dir)))
const engine = await loadEngine()
const count = (db, query) => Object.values(rows(db, { name: 'count', text: query })[0])[0]
const regenerate = 'run pnpm relate:packs'

const packs = lines.map(({ id }) => {
  const entry = manifest.find((p) => p.id === id)
  assert.ok(entry, `${id} is missing from the manifest; ${regenerate}`)
  const file = readFileSync(new URL(id + '.rl.gz', dir))
  const raw = gunzipSync(file)
  return { id, entry, file, raw, lattice: courseLattice(makeCourse(grid, id)) }
})

test('the manifest lists the 13 courses, built by a CLI 1.6 or later', () => {
  assert.equal(manifest.length, 13)
  for (const { entry } of packs) assert.match(entry.cli, /^1\.(?:[6-9]|\d{2,})\./)
})

test('each pack opens with openBundle after gunzip, takes under 300 ms', () => {
  for (const { id, raw } of packs)
    assertBudget(id, () => engine.RelateDb.openBundle(raw).free(), 300, undefined, 3, 0)
})

test('each pack file and its gunzipped bytes match the manifest sizes', () => {
  for (const { id, entry, file, raw } of packs) {
    assert.equal(entry.raw, raw.length, id)
    assert.equal(entry.gzipped, file.length, id)
  }
})

test('the manifest SHA-256 matches each gzipped file', () => {
  for (const { id, entry, file } of packs)
    assert.equal(createHash('sha256').update(file).digest('hex'), entry.sha256, `${id}: ${regenerate}`)
})

test('the 13 gzipped packs total under 2.5 MB', () => {
  assert.ok(packs.reduce((sum, { file }) => sum + file.length, 0) < 2.5e6)
})

test('each :Course has the manifest id, run and a latticeHash equal to the current lattice', () => {
  for (const { id, entry, raw, lattice } of packs) {
    const db = engine.RelateDb.openBundle(raw)
    const [course, ...others] = rows(db, {
      name: 'course',
      text: 'MATCH (c:Course) RETURN c.id AS id, c.run AS run, c.format AS format, c.latticeHash AS hash',
    })
    assert.equal(others.length, 0, id)
    assert.deepEqual([course.id, course.run, course.format], [entry.id, entry.run, entry.format], id)
    assert.equal(course.hash, entry.latticeHash, id)
    assert.equal(
      course.hash,
      latticeHash(lattice),
      `${id}: the lattice changed since the pack was built; ${regenerate}`,
    )
    db.free()
  }
})

test('node and relationship counts equal the lattice arrays plus the baked lines', () => {
  for (const { id, raw, lattice } of packs) {
    const db = engine.RelateDb.openBundle(raw)
    const graph = buildCourseGraph(engine, lattice)
    bakeLines(graph, lattice)
    assert.equal(count(db, 'MATCH (c:Cell) RETURN count(c)'), lattice.cells.length, id)
    assert.equal(count(db, 'MATCH ()-[g:GLIDE]->() RETURN count(g)'), lattice.edges.length, id)
    assert.equal(count(db, 'MATCH (l:Line) RETURN count(l)'), 3, id)
    for (const query of ['MATCH (n) RETURN count(n)', 'MATCH ()-[r]->() RETURN count(r)'])
      assert.equal(count(db, query), count(graph, query), `${id}: ${query}; ${regenerate}`)
    db.free()
    graph.free()
  }
})

test('a write against an opened pack is refused with WriteOnReadOnlyAccessDatabase', () => {
  const db = engine.RelateDb.openBundle(packs[0].raw)
  const envelope = JSON.parse(db.execute('CREATE (:Probe)', null))
  assert.match(String(envelope.error) + JSON.stringify(envelope), /WriteOnReadOnlyAccessDatabase/)
  db.free()
})
