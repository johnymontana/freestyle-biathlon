// Coordinates in the map's readout (#300): latitude and longitude, or UTM zone 12, the grid the
// maps are drawn on. Its north lines are not true north lines away from the zone's central
// meridian; convergence() is the difference.
import { coords, degrees, north, west } from '../terrain.js'

let utm = false
export const setCoordinates = (kind) => {
  utm = kind === 'utm'
}

const MERIDIAN = -111,
  RAD = Math.PI / 180

// "48.7000° N  113.7100° W", or "12U 300500 E 5398500 N" to the metre.
export function coordinates(x, z) {
  if (utm) return '12U ' + Math.round(west + x) + ' E ' + Math.round(north - z) + ' N'
  return coords(x, z)
}

// Degrees from true north to grid north at a point, clockwise positive (the spherical formula,
// within a hundredth of a degree in the park).
export function convergence(x, z) {
  const [lon, lat] = degrees(x, z)
  return Math.atan(Math.tan((lon - MERIDIAN) * RAD) * Math.sin(lat * RAD)) / RAD
}

// "Grid north here lies 2.1° west of true north."
export function convergenceNote(x, z) {
  const c = convergence(x, z)
  return (
    'Grid north here lies ' + Math.abs(c).toFixed(1) + '° ' + (c < 0 ? 'west' : 'east') + ' of true north.'
  )
}
