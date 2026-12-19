// Builds the course graph (#39) for one lattice from src/relate/lattice.js.
import { latticeHash } from '../../src/relate/lattice.js'
import { courseGraphSteps } from '../../src/relate/course-graph.js'
import { buildDb } from './engine.mjs'

// `engine` is what loadEngine() resolves to. Resolves to the new RelateDb handle.
export async function buildCourseGraph(engine, lattice) {
  return buildDb(engine, courseGraphSteps(lattice, await latticeHash(lattice), { cells: 1000, edges: 2000 }))
}
