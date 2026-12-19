// The course graph (#39) and baked-line (#40) statements for one lattice, as [statement, params]
// pairs, shared by scripts/relate/course-graph.mjs, bake.mjs, packs.mjs and the page (pack.js).
import { CENTRE_LANE, PROFILES, cellId } from './lattice.js'
import { STEP } from '../terrain.js'
import { batches } from './execute.js'
import * as course from './statements/course.js'

// `hash` is the lattice hash from the caller; `batchSizes` is { cells, edges }, the most
// cells and edges per load. Without it, cells and edges load in one step each.
export function courseGraphSteps(lattice, hash, batchSizes = { cells: Infinity, edges: Infinity }) {
  return [
    [course.cellIdUnique],
    [course.cellStationIndex],
    [course.cellPosIndex],
    [course.featureDIndex],
    [
      course.loadCourse,
      { ...lattice.meta, format: lattice.format, hash, step: STEP, centreLane: CENTRE_LANE },
    ],
    ...batches(course.loadCells, 'cells', lattice.cells, batchSizes.cells),
    ...batches(course.loadGlides, 'edges', lattice.edges, batchSizes.edges),
    [course.loadFeatures, { features: lattice.features.map((f, id) => ({ id, ...f })) }],
    [course.loadTrees, { trees: lattice.trees }],
    [course.loadGlades, { glades: lattice.glades }],
    [course.linkFeatures],
  ]
}

// The fast, safe and show lines from the centre lane at the start to the centre lane at the finish.
export function lineSteps(lattice) {
  const { stations } = lattice.meta
  return [
    [course.lineProfileIndex],
    ...PROFILES.map((profile) => [
      course.bakeLine,
      { profile, from: cellId(0, CENTRE_LANE), to: cellId(stations - 1, CENTRE_LANE) },
    ]),
    [course.linkLineJumps],
  ]
}
