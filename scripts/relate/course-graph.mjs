// Builds the course graph (#39) for one lattice from src/relate/lattice.js.
import { latticeHash } from '../../src/relate/lattice.js'
import { courseGraphSteps } from '../../src/relate/course-graph.js'
import { buildDb } from './engine.mjs'

// `engine` is what loadEngine() resolves to. `hash` is the lattice's latticeHash, computed here
// when the caller has none. Resolves to the new RelateDb handle.
export async function buildCourseGraph(engine, lattice, hash) {
  hash ??= await latticeHash(lattice)
  return buildDb(engine, courseGraphSteps(lattice, hash, { cells: 1000, edges: 2000 }))
}
