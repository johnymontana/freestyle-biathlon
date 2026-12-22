// The 3D scout's geometry (#294), apart from the DOM and the renderer so node
// tests can check it: the orbit camera, the opening bearing, the compass and
// the 500 m scale bar on the ground. Grid north is -z. A bearing places the
// camera at (sin, cos) from the course centre: 0 puts it south of the centre
// facing north, a quarter turn east of it facing west.
import { heightUnit, usUnits } from './carto/units.js'

// The opening view looks up the fall line from below the finish, turned this
// far to one side, as a classic ski area panorama does.
export const SIDE = 0.62
// Courses where the automatic bearing hides part of the line behind a ridge
// or a shoulder, with the bearing that shows it. Checked by tests/scout.test.js.
export const BEARINGS = Object.freeze({})
export const TILT = 0.58

/** The opening bearing for a course, from its end points or the table above. */
export function openingBearing(line) {
  if (line.id in BEARINGS) return BEARINGS[line.id]
  const a = line.at(0),
    b = line.at(line.length)
  return Math.atan2(b.x - a.x, b.z - a.z) + SIDE
}

/** The middle of a course's end points, where the orbit camera looks. */
export function orbitCentre(line) {
  const a = line.at(0),
    b = line.at(line.length)
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }
}

/** The camera's distance from the centre for a view's aspect and zoom. */
export const orbitRadius = (line, aspect, scale = 1) => Math.max(1.34, 1.68 / aspect) * line.length * scale

/** The camera position for a bearing and tilt, kept 265 m clear of the ground. */
export function orbitEye(centre, bearing, tilt, radius, height) {
  const d = radius * Math.cos(tilt)
  const x = centre.x + Math.sin(bearing) * d,
    z = centre.z + Math.cos(bearing) * d
  return { x, y: Math.max(centre.y + radius * Math.sin(tilt), height(x, z) + 265), z }
}

/**
 * Where grid north points on the screen, in radians clockwise from up, from
 * two projected points: the centre and a point `reach` metres north of it.
 * `project(x, y, z)` returns [screen x, screen y].
 */
export function northOnScreen(project, centre, reach = 200) {
  const [ax, ay] = project(centre.x, centre.y, centre.z)
  const [bx, by] = project(centre.x, centre.y, centre.z - reach)
  return Math.atan2(bx - ax, ay - by)
}

/** The bearing nearest to `bearing` that faces north: a whole number of turns. */
export const northBearing = (bearing) => Math.round(bearing / (2 * Math.PI)) * 2 * Math.PI

/** Whether the ground blocks the sight line from the eye to a point. */
export function hidden(height, eye, x, y, z, clearance = 18) {
  for (let i = 0.025; i < 0.98; i += 0.025)
    if (height(x + (eye.x - x) * i, z + (eye.z - z) * i) > y + clearance + (eye.y - y) * i) return true
  return false
}

/** The share of a course's line the opening view sees, sampled every `step` metres. */
export function lineSeen(line, height, eye, step = 20) {
  let seen = 0,
    all = 0
  for (let s = 0; s <= line.length; s += step) {
    const p = line.at(s)
    all++
    if (!hidden(height, eye, p.x, height(p.x, p.z) + 8, p.z, 6)) seen++
  }
  return seen / all
}

// The scale bar: 500 m in five 100 m blocks, or 1,500 ft in five of 300 ft (#300), set this far beside the course's
// chord on the side the opening camera looks from.
export const SCALE = Object.freeze({ length: 500, blocks: 5, offset: 220 })
export const scaleLength = () => (usUnits() ? 1500 * heightUnit() : SCALE.length)

/**
 * The scale bar's points on the ground: `blocks` + 1 ends as [x, z], running
 * parallel to the course's chord and centred beside its middle, on the side
 * of the bearing.
 */
export function scaleBarEnds(line, bearing) {
  const a = line.at(0),
    b = line.at(line.length)
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
  let ux = (b.x - a.x) / len,
    uz = (b.z - a.z) / len
  // Read left to right from the opening view: east of the camera's right hand.
  const rx = Math.cos(bearing),
    rz = -Math.sin(bearing)
  if (ux * rx + uz * rz < 0) {
    ux = -ux
    uz = -uz
  }
  // The side facing the camera.
  let nx = -uz,
    nz = ux
  if (nx * Math.sin(bearing) + nz * Math.cos(bearing) < 0) {
    nx = -nx
    nz = -nz
  }
  const cx = (a.x + b.x) / 2 + nx * SCALE.offset,
    cz = (a.z + b.z) / 2 + nz * SCALE.offset
  const ends = []
  for (let i = 0; i <= SCALE.blocks; i++) {
    const t = (i / SCALE.blocks - 0.5) * scaleLength()
    ends.push([cx + ux * t, cz + uz * t])
  }
  return ends
}
