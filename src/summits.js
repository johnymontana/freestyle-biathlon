import { Vector3 } from 'three'
import { elevation } from './terrain.js'

// Snap the map location to the local high vertex on the *rendered* DEM.
// Distant patches have wider samples so the full-resolution height can
// otherwise leave an annotation floating above a decimated ridge.
export function summit(tiles, east, south) {
  let best = -Infinity,
    point
  for (const m of tiles) {
    const { x, z, step, n, cols = n, rows = n, vertex, top } = m.userData.dem
    const radius = 1.5 * step
    if (
      east < x - radius ||
      east > x + cols * step + radius ||
      south < z - radius ||
      south > z + rows * step + radius
    )
      continue
    const attr = m.geometry.attributes.position
    function consider(k) {
      const dx = attr.getX(k) - east,
        dz = attr.getZ(k) - south
      if (Math.abs(dx) > radius || Math.abs(dz) > radius) return
      const score = attr.getY(k) - 0.28 * Math.hypot(dx, dz)
      if (score <= best) return
      best = score
      point = new Vector3().fromBufferAttribute(attr, k)
    }
    // Course tiles include extra ridge samples before the skirt vertices.
    if (!vertex) {
      for (let k = 0; k < (top ?? (n + 1) ** 2); k++) consider(k)
      continue
    }
    // Flight patches are regular grids with collapsed edge indices.
    const col = Math.round((east - x) / step),
      row = Math.round((south - z) / step)
    for (let j = Math.max(0, row - 1); j <= Math.min(rows, row + 1); j++)
      for (let i = Math.max(0, col - 1); i <= Math.min(cols, col + 1); i++) {
        const k = j * (n + 1) + i
        if (vertex(i, j) === k) consider(k)
      }
  }
  return point
}

export function summits(scene, places) {
  const tiles = scene.children.filter((m) => m.userData.dem)
  const points = []
  for (const {
    name,
    xy: [east, south],
    type,
    feet,
  } of places) {
    if (type !== 'peak') continue
    const point = summit(tiles, east, south)
    if (point)
      points.push({
        point,
        name,
        altitude: Math.round(feet ? feet * 0.3048 : point.y),
        screen: new Vector3(),
      })
  }
  return points
}

export function sightline(grid, eye, point, height = (x, z) => elevation(grid, x, z)) {
  const dx = point.x - eye.x,
    dz = point.z - eye.z,
    dy = point.y - eye.y
  const distance = Math.hypot(dx, dz)
  // Offset by a fraction of one cell to account for raster quantization.
  for (let s = 35; s < distance - 30; s += s < 280 ? 12 : 36) {
    const t = s / distance
    if (height(eye.x + t * dx, eye.z + t * dz) > eye.y + dy * t + 5 + t * 12) return false
  }
  return true
}
