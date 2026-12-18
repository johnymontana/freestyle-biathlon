// Builds the course graph (#39) for one lattice from src/lattice.js.
import * as course from '../../src/relate/statements/course.js'
import { run, script } from './engine.mjs'
import { latticeHash } from './lattice-hash.mjs'

const batches = (db, statement, key, items, size) => {
  for (let i = 0; i < items.length; i += size) run(db, statement, { [key]: items.slice(i, i + size) })
}

// `engine` is what loadEngine() resolves to. Returns the new RelateDb handle.
export function buildCourseGraph(engine, lattice) {
  const db = new engine.RelateDb()
  script(db, [course.cellIdUnique, course.cellStationIndex, course.cellPosIndex, course.featureDIndex])
  run(db, course.loadCourse, { ...lattice.meta, format: lattice.format, hash: latticeHash(lattice) })
  batches(db, course.loadCells, 'cells', lattice.cells, 1000)
  batches(db, course.loadGlides, 'edges', lattice.edges, 2000)
  run(db, course.loadFeatures, { features: lattice.features.map((f, id) => ({ id, ...f })) })
  run(db, course.loadTrees, { trees: lattice.trees })
  run(db, course.loadGlades, { glades: lattice.glades })
  run(db, course.linkFeatures)
  return db
}
