// The course graph (#39) and baked-line (#40) statements for one lattice, as [statement, params]
// pairs, shared by scripts/relate/course-graph.mjs, bake.mjs, packs.mjs and the page (pack.js).
import { STEP, cellId } from '../lattice.js'
import * as course from './statements/course.js'

export const PROFILES = ['fast', 'safe', 'show']

// `hash` is the lattice hash from the caller; `batchSizes` is { cells, edges }, the most
// cells and edges per load (Infinity for one load each).
export function courseGraphSteps(lattice, hash, batchSizes) {
  const batches = (statement, key, items, size) => {
    const steps = []
    for (let i = 0; i < items.length; i += size) steps.push([statement, { [key]: items.slice(i, i + size) }])
    return steps
  }
  return [
    [course.cellIdUnique],
    [course.cellStationIndex],
    [course.cellPosIndex],
    [course.featureDIndex],
    [course.loadCourse, { ...lattice.meta, format: lattice.format, hash }],
    ...batches(course.loadCells, 'cells', lattice.cells, batchSizes.cells),
    ...batches(course.loadGlides, 'edges', lattice.edges, batchSizes.edges),
    [course.loadFeatures, { features: lattice.features.map((f, id) => ({ id, ...f })) }],
    [course.loadTrees, { trees: lattice.trees }],
    [course.loadGlades, { glades: lattice.glades }],
    [course.linkFeatures, { step: STEP }],
  ]
}

// The fast, safe and show lines from the centre lane at the start to the centre lane at the finish.
export function lineSteps(lattice) {
  const { stations } = lattice.meta
  return [
    [course.lineProfileIndex],
    ...PROFILES.map((profile) => [
      course.bakeLine,
      { profile, from: cellId(0, 4), to: cellId(stations - 1, 4) },
    ]),
    [course.linkLineJumps],
  ]
}
