// The world graph for the current course (#44): its read-only pack from pnpm relate:packs, or
// the course graph built in the page when the pack is missing or stale.
import { courseLattice, latticeHash } from './lattice.js'
import { courseGraphSteps } from './course-graph.js'
import { snow } from './statements/senses.js'
import * as catalog from './statements/course.js'

// Each pack is its own lazy URL; Node has no import.meta.glob, so there it finds none.
const files = import.meta.env
  ? import.meta.glob('../assets/packs/*.rl.gz', { query: '?url', import: 'default' })
  : {}

// Batch sizes that keep each load under 16 ms.
const CELLS = 250
const EDGES = 500

// A macrotask, not a frame: requestAnimationFrame pauses in a hidden tab and would stall the build.
const nextStep = () => new Promise((resolve) => setTimeout(resolve))

// The pack bytes for a course, gunzipped unless the server already did it, or null when
// there is none or it fails to load.
async function fetchPack(course, found) {
  const load = found['../assets/packs/' + course.id + '.rl.gz']
  if (!load) return null
  try {
    const response = await fetch(await load())
    if (!response.ok) {
      console.warn('Course pack unavailable', `HTTP ${response.status}`)
      return null
    }
    const bytes = new Uint8Array(await response.arrayBuffer())
    // vite preview and static hosts may serve the .gz with Content-Encoding: gzip, so the bytes can arrive already decompressed.
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes
    const body = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(body).arrayBuffer())
  } catch (error) {
    console.warn('Course pack unavailable', error)
    return null
  }
}

// The pack's :Course row, or null after one warning when the read fails or Relate has stopped.
async function readCourse(engine, handle) {
  try {
    // Loading work runs in a transaction, which lifts the race timeout: the first read is cold.
    const rows = await engine.transaction(handle, (tx) => tx.call(catalog.readCourse))
    if (rows === null) throw new Error('Relate has stopped')
    return rows[0] ?? null
  } catch (error) {
    console.warn('Course pack read failed', error)
    return null
  }
}

// The pack's handle when its :Course matches the lattice; otherwise frees it and returns null.
async function openPack(engine, bytes, lattice, hash) {
  let handle
  try {
    handle = engine.openBundle(bytes)
  } catch (error) {
    console.warn('Course pack unreadable', error)
  }
  if (!handle) return null
  const course = await readCourse(engine, handle)
  if (course?.run === lattice.meta.run && course.format === lattice.format && course.hash === hash)
    return handle
  await engine.free(handle)
  return null
}

// Runs the course graph steps one statement or batch per macrotask. Returns the new handle, or
// frees it, warns and returns null when a step throws or Relate stops.
async function buildGraph(engine, lattice, hash) {
  const handle = engine.create()
  if (!handle) return null
  try {
    for (const [statement, params] of courseGraphSteps(lattice, hash, { cells: CELLS, edges: EDGES })) {
      if (!(await engine.transaction(handle, (tx) => tx.call(statement, params))))
        throw new Error('Relate has stopped')
      await nextStep()
    }
    return handle
  } catch (error) {
    console.warn('Course graph build failed', error)
    await engine.free(handle)
    return null
  }
}

// -> { handle, source: 'pack' | 'built', ms, free() }, or null when Relate is off or has failed.
// `ms` is how long the open took. `engine` is what loadRelate() resolves to; `found` maps pack
// paths to URL loaders for tests.
export async function openWorld(engine, course, found = files) {
  if (!engine) return null
  const start = performance.now()
  const lattice = courseLattice(course)
  const hash = await latticeHash(lattice)
  const bytes = await fetchPack(course, found)
  let handle = bytes && (await openPack(engine, bytes, lattice, hash))
  const source = handle ? 'pack' : 'built'
  handle ??= await buildGraph(engine, lattice, hash)
  if (!handle) return null
  try {
    const hazards = await engine.transaction(handle, (tx) => tx.call(snow))
    return { handle, source, hazards, ms: performance.now() - start, free: () => engine.free(handle) }
  } catch (error) {
    await engine.free(handle)
    throw error
  }
}
