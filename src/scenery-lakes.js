import { cellIndex } from './scenery-data.js'

// SCN1 stores signed half-metres (+ water, - bank or island), capped at
// ±63.5 m, and the whole-metre GLA1 level (0 on dry cells). The two bands
// use the same nearest tap so a sample never averages two lakes' levels.
// A shader can pack shore + 128 into a normalized byte, reserving 0 for
// missing coverage. Use the regional UVs with north in the first row.
export function lakeSample(layers, x, z) {
  const tile = layers?.lakes
  const k = cellIndex(tile, x, z)
  if (k < 0 || !tile.bands?.shore || !tile.bands.level) return null
  return { shore: tile.bands.shore[k] * 0.5, level: tile.bands.level[k] || null }
}

// Apply before terrain clearance. Pass the prepared-course mask for the
// finish and snow banks. Unmapped cells keep the DEM and land class.
export function lakeSurface(layers, x, z, height, kind, protectedCourse) {
  const lake = !protectedCourse && lakeSample(layers, x, z)
  if (!lake) return { height, kind, shore: null }
  if (lake.shore > 0) return { height: lake.level, kind: 3, shore: lake.shore }
  return { height, kind: kind === 3 ? 0 : kind, shore: lake.shore }
}
