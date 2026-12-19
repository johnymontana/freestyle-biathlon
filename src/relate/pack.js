// The world graph for the current course (#44): its read-only pack from pnpm relate:packs, or
// the course graph built in the page when the pack is missing or stale.
import { canonical, courseLattice } from '../lattice.js'
import * as catalog from './statements/course.js'

// Each pack is its own lazy URL; Node has no import.meta.glob, so there it finds none.
const files = import.meta.env
  ? import.meta.glob('../assets/packs/*.rl.gz', { query: '?url', import: 'default' })
  : {}

// Batch sizes that keep each load under 16 ms.
const CELLS = 250
const EDGES = 500

const nextFrame = () => new Promise((resolve) => (globalThis.requestAnimationFrame ?? setTimeout)(resolve))

async function hashOf(lattice) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(lattice)))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

// The pack bytes for a course, gunzipped unless the server already did it, or null when
// there is none or it fails to load.
async function fetchPack(course, found) {
  const load = found['../assets/packs/' + course.id + '.rl.gz']
  if (!load) return null
  try {
    const response = await fetch(await load())
    if (!response.ok) return null
    const bytes = new Uint8Array(await response.arrayBuffer())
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
  const [course] = (await engine.transaction(handle, (tx) => tx.call(catalog.readCourse))) ?? []
  if (course?.run === lattice.meta.run && course.format === lattice.format && course.hash === hash)
    return handle
  await engine.free(handle)
  return null
}

// Runs the course graph statements in the order scripts/relate/course-graph.mjs does, one
// statement or batch per frame. Returns the new handle, or null when the engine has failed.
async function buildGraph(engine, lattice, hash) {
  const handle = engine.create()
  if (!handle) return null
  const steps = [
    [catalog.cellIdUnique],
    [catalog.cellStationIndex],
    [catalog.cellPosIndex],
    [catalog.featureDIndex],
    [catalog.loadCourse, { ...lattice.meta, format: lattice.format, hash }],
  ]
  for (let i = 0; i < lattice.cells.length; i += CELLS)
    steps.push([catalog.loadCells, { cells: lattice.cells.slice(i, i + CELLS) }])
  for (let i = 0; i < lattice.edges.length; i += EDGES)
    steps.push([catalog.loadGlides, { edges: lattice.edges.slice(i, i + EDGES) }])
  steps.push(
    [catalog.loadFeatures, { features: lattice.features.map((f, id) => ({ id, ...f })) }],
    [catalog.loadTrees, { trees: lattice.trees }],
    [catalog.loadGlades, { glades: lattice.glades }],
    [catalog.linkFeatures],
  )
  for (const [statement, params] of steps) {
    const done = await engine.transaction(handle, (tx) => tx.call(statement, params))
    if (!done) return null
    await nextFrame()
  }
  return handle
}

// -> { handle, source: 'pack' | 'built', free() }, or null when Relate is off or has failed.
// `engine` is what loadRelate() resolves to; `found` maps pack paths to URL loaders for tests.
export async function openWorld(engine, course, found = files) {
  if (!engine) return null
  const lattice = courseLattice(course)
  const hash = await hashOf(lattice)
  const bytes = await fetchPack(course, found)
  let handle = bytes && (await openPack(engine, bytes, lattice, hash))
  const source = handle ? 'pack' : 'built'
  handle ??= await buildGraph(engine, lattice, hash)
  return handle && { handle, source, free: () => engine.free(handle) }
}
