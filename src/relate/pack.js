// The world graph for the current course (#44): its read-only pack from pnpm relate:packs, or
// the course graph built in the page when the pack is missing or stale.
import { courseLattice, latticeHash } from '../lattice.js'
import { courseGraphSteps } from './course-graph.js'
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
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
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

// The pack's handle when its :Course matches the lattice; otherwise frees it and returns null.
async function openPack(engine, bytes, lattice, hash) {
  let handle
  try {
    handle = engine.openBundle(bytes)
  } catch (error) {
    console.warn('Course pack unreadable', error)
  }
  if (!handle) return null
  // Loading work runs in a transaction, which lifts the race timeout: the first read is cold.
  const rows = await engine
    .transaction(handle, (tx) => tx.call(catalog.readCourse))
    .catch((error) => console.warn('Course pack read failed', error))
  if (rows === null) console.warn('Course pack read failed: Relate has stopped')
  const [course] = rows ?? []
  if (course?.run === lattice.meta.run && course.format === lattice.format && course.hash === hash)
    return handle
  await engine.free(handle)
  return null
}

// Runs the course graph steps one statement or batch per macrotask. Returns the new handle, or frees
// it and returns null when a step fails.
async function buildGraph(engine, lattice, hash) {
  const handle = engine.create()
  if (!handle) return null
  let built = true
  try {
    for (const [statement, params] of courseGraphSteps(lattice, hash, { cells: CELLS, edges: EDGES })) {
      built = await engine.transaction(handle, (tx) => tx.call(statement, params))
      if (!built) break
      await nextStep()
    }
  } catch (error) {
    console.warn('Course graph build failed', error)
    built = false
  }
  if (built) return handle
  await engine.free(handle)
  return null
}

// -> { handle, source: 'pack' | 'built', free() }, or null when Relate is off or has failed.
// `engine` is what loadRelate() resolves to; `found` maps pack paths to URL loaders for tests.
export async function openWorld(engine, course, found = files) {
  if (!engine) return null
  const lattice = courseLattice(course)
  const hash = await latticeHash(lattice)
  const bytes = await fetchPack(course, found)
  let handle = bytes && (await openPack(engine, bytes, lattice, hash))
  const source = handle ? 'pack' : 'built'
  handle ??= await buildGraph(engine, lattice, hash)
  return handle && { handle, source, free: () => engine.free(handle) }
}

async function release(world) {
  try {
    await world?.free()
  } catch (error) {
    console.warn('Relate world free failed', error)
  }
}

// Holds the one world in use. An open that settles after free() or a later open() is freed, not
// kept. `opener(course)` resolves to a world from openWorld, or null.
export function worldSlot() {
  let current = null
  let opens = 0
  function free() {
    opens++
    const world = current
    current = null
    return release(world)
  }
  return {
    get current() {
      return current
    },
    free,
    async open(course, opener) {
      const freeing = free()
      const ticket = opens
      await freeing
      const world = await opener(course)
      if (ticket === opens) return (current = world)
      await release(world)
      return null
    },
  }
}
