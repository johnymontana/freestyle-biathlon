// The piste grid alone, with no game modules behind it: the race worker prices a rider's map with
// it (pricing.js) and must not load the course code that lattice.js needs.
export const LANES = [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10]
export const cellId = (station, lane) => station * LANES.length + lane // piste cells only
