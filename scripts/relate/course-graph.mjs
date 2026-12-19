// Builds the course graph (#39) for one lattice from src/lattice.js.
import { courseGraphSteps } from '../../src/relate/course-graph.js'
import { run } from './engine.mjs'
import { latticeHash } from './lattice-hash.mjs'

// `engine` is what loadEngine() resolves to. Returns the new RelateDb handle.
export function buildCourseGraph(engine, lattice) {
  const db = new engine.RelateDb()
  const steps = courseGraphSteps(lattice, latticeHash(lattice), { cells: 1000, edges: 2000 })
  for (const [statement, params] of steps) run(db, statement, params)
  return db
}
