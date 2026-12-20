// The graded range's target bank (#318, ADR 0050): where each lane's target plate stands 50 m
// beyond the firing line, how big it is drawn, and how high it must stand for the shooter to see
// it, prone and standing. No three, DOM or audio, so a test in Node places the same bank the game
// draws. Hits stay in target units (src/marksmanship.js); only the drawing scale is here.
//
// Rules 2's lane banks (#264), 10 m ahead under the plain range, follow at the end.
import { laneGap, laneSpan, lanes } from './heat.js'
import { SPACING, targetX } from './marksmanship.js'
import { snowHeight } from './snowpack.js'

// Metres from the firing line to the targets, as in the sport.
export const BANK_DISTANCE = 50
// Metres per target unit on the 50 m bank. Grade 13's prone hit radius, 0.2 units, is the real
// 22.5 mm prone radius scaled up 1.5 times, so its standing 0.5 units is 84 mm, 1.47 times the
// real 57.5 mm (the grade table's prone-to-standing ratio is 0.4, the sport's 0.39). At 1.5 times
// the widest plate, grade 1 standing, is 1.94 m, inside the narrowest lane gap of 2.5 m.
export const UNIT = 0.16875
// The white plate around the five discs: RIM target units beyond the outer discs' edge each side,
// and as much above and below with BELOW more under the discs for the paddles' hinge.
export const RIM = 0.35
export const BELOW = 0.25
// Eye heights above the mat in metres, for the camera and the line of sight.
export const EYE = Object.freeze({ prone: 0.4, standing: 1.6 })
// Metres from the middle of a range mat (src/assets/models/venue.glb, 2.4 m long) to its front edge.
export const MAT_FRONT = 1.2
// The plate's lower edge stands at least LIFT metres above the snow under it, and every line of
// sight keeps CLEAR metres above the snow and the trees.
export const LIFT = 0.8
export const CLEAR = 0.15
// Metres along each line of sight between samples.
const STEP = 0.5

// A stage's plate in target units: wide enough for the five discs of its hit radius and the rim.
export function plateSize(radius) {
  return { width: 4 * SPACING + 2 * (radius + RIM), height: 2 * (radius + RIM) + BELOW }
}
// The plate's centre above the discs' row, in target units: the extra rim below lowers it.
export const plateOffset = () => -BELOW / 2
// A disc's drawn radius in metres: its stage's hit radius, so the drawn disc is the hit disc.
export const discRadius = (setup) => setup.radius * UNIT

// Every lane a field of one to eight riders can shoot from (src/heat.js), so the bank's height
// does not depend on the field.
export const ALL_LANES = Object.freeze(
  [...new Set(Array.from({ length: 8 }, (_, n) => lanes(n + 1, 0)).flat())].toSorted((a, b) => a - b),
)

// The lanes a field of riders shoots from, left to right: the venue's mat offsets (src/venue.js),
// where the bank stands a plate for each (#318, #264).
export const bankLanes = (field) => lanes(Math.max(1, field), 0).toSorted((a, b) => a - b)

// Range i's frame: the stop d along the course; its point; the firing direction toward the
// course 50 m on, level and of unit length, and its right; the bank's centre on the map, exactly
// BANK_DISTANCE from the stop; and its yaw, as course.at gives yaw.
export function rangeFrame(course, i) {
  const d = course.ranges[i]
  const p = course.at(d)
  const q = course.at(d + BANK_DISTANCE)
  const len = Math.hypot(q.x - p.x, q.z - p.z) || 1
  const dir = { x: (q.x - p.x) / len, z: (q.z - p.z) / len }
  return {
    d,
    p,
    dir,
    right: { x: -dir.z, z: dir.x },
    bank: { x: p.x + dir.x * BANK_DISTANCE, z: p.z + dir.z * BANK_DISTANCE },
    yaw: Math.atan2(-dir.x, -dir.z),
  }
}

// The point on the mat of lane x: across the course at the stop, as src/venue.js lays the mats.
export const matPoint = (frame, x) => ({ x: frame.p.x - frame.p.dz * x, z: frame.p.z + frame.p.dx * x })
// The point under lane x's plate: across the firing direction from the bank's centre.
export const bankPoint = (frame, x) => ({
  x: frame.bank.x + frame.right.x * x,
  z: frame.bank.z + frame.right.z * x,
})

// A map point as distance along the course and metres across it, near guess d.
export function toCourse(course, point, d) {
  for (let k = 0; k < 4; k++) {
    const p = course.at(d)
    d += (point.x - p.x) * p.dx + (point.z - p.z) * p.dz
  }
  const p = course.at(d)
  return { d, x: (point.x - p.x) * -p.dz + (point.z - p.z) * p.dx }
}

// The snow's height at d along and x across, as the world draws it on the main line: the groomed
// strip joined into the terrain, and the snowpack's relief.
export function surfaceAt(course, d, x) {
  const p = course.at(d)
  return p.y + snowHeight(course, p, x, d) + (course.snow?.sample(d, x).height ?? 0)
}

// The obstacle height at a course point: the snow, or the top of a tree island's crown over it.
function obstacleAt(course, d, x) {
  let top = surfaceAt(course, d, x)
  for (const t of course.snow?.trees ?? []) {
    if (Math.abs(t.d - d) > 8) continue
    const crown = 0.226 * t.h * (t.width ?? 1) + 0.3
    if (Math.hypot(t.d - d, t.x - x) < crown) top = Math.max(top, surfaceAt(course, t.d, t.x) + t.h)
  }
  return top
}

// The samples of a line of sight from an eye to a bank point, as [t, obstacle height, metres
// across], every STEP metres from half a metre past the eye to the bank.
function sightSamples(course, frame, from, to) {
  const len = Math.hypot(to.x - from.x, to.z - from.z)
  const out = []
  let guess = frame.d
  for (let s = 0.5; s < len; s += STEP) {
    const t = s / len
    const at = toCourse(course, { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }, guess)
    guess = at.d
    out.push([t, obstacleAt(course, at.d, at.x), at.x])
  }
  return out
}

// Where each stage's eye is in lane x, on the map and its height: standing over the middle of the
// mat, prone at its front edge, MAT_FRONT metres down the firing line, so the mat, laid level on a
// slope, never stands in the sight. floor: the mat's height, the snow under its middle.
export function eyes(frame, x, floor) {
  const mat = matPoint(frame, x)
  return {
    standing: { x: mat.x, y: floor + EYE.standing, z: mat.z },
    prone: { x: mat.x + frame.dir.x * MAT_FRONT, y: floor + EYE.prone, z: mat.z + frame.dir.z * MAT_FRONT },
  }
}

// Lane x's bank at range i: { bottom, ground, eye, across, under } where bottom is the height of
// its plate's lower edge, ground the snow under it, eye each stage's eye (eyes above), across the
// farthest any of its lines of sight strays from the course's centre line and under the point
// under its plate. The plate stands LIFT over the snow, higher on posts wherever a line of sight
// from either eye to either end of the widest plate would pass within CLEAR of the snow or a tree.
export function laneBank(course, i, x, frame = rangeFrame(course, i)) {
  const under = bankPoint(frame, x)
  const at = toCourse(course, under, frame.d + BANK_DISTANCE)
  const ground = surfaceAt(course, at.d, at.x)
  const eye = eyes(frame, x, surfaceAt(course, frame.d, x))
  const half = (plateSize(1).width / 2) * UNIT
  let bottom = ground + LIFT,
    across = 0
  for (const side of [-1, 0, 1]) {
    const to = { x: under.x + frame.right.x * half * side, z: under.z + frame.right.z * half * side }
    for (const e of [eye.prone, eye.standing])
      for (const [t, top, a] of sightSamples(course, frame, e, to)) {
        across = Math.max(across, Math.abs(a))
        bottom = Math.max(bottom, e.y + (top + CLEAR - e.y) / t)
      }
  }
  return { bottom, ground, eye, across, under }
}

// Target banks at the plain range (#264): world.js draws what this lays out, and venue.js places
// the mats and shelter from the same lanes. The graded range (rules 3) draws its own plate per lane
// 50 m out, above.
//
// Under rules 1 one bank stands on the course line, BANK_WIDTH across. Under rules 2's lanes
// every rider shoots at a bank of its own in its own lane, so a lane's bank is scaled down by
// LANE_BANK to fit between its neighbours, and the range camera zooms by RANGE_ZOOM: the
// player's own targets keep LANE_BANK / RANGE_ZOOM of their rules 1 size on screen, and the
// neighbours' nearest targets show at the edges.
export const BANK_WIDTH = 9.6
// Half the width of a target disc, as world.js draws it.
export const TARGET_RADIUS = 0.774
export const LANE_BANK = (0.92 * laneGap) / BANK_WIDTH
export const RANGE_ZOOM = LANE_BANK / 0.8

// The most riders a range lays banks out for: the player and up to seven rivals (MAX_RIVALS in
// src/rivals/field.js and src/frame-trial-heat.js). world.js sizes its instance buffers by it,
// and tests/venue.test.js checks the two agree.
export const MAX_FIELD = 8

// The lane offsets of a field of n riders, left to right: the range mats and, under lanes, the
// banks. Every heat's lanes are a seeded order of these. The same lanes as bankLanes.
export const rangeLanes = bankLanes

// The frame posts stand clear of the outermost lane's bank, and with a field the target shelter
// is widened until the inner faces of its side boards, SHELTER_INNER from its middle in
// scripts/venue.py, clear it too.
export const POST_X = laneSpan + 1
export const SHELTER_INNER = 5.05
export const shelterWidth = (n) =>
  n > 1 ? (laneSpan + (LANE_BANK * BANK_WIDTH) / 2 + 0.3) / SHELTER_INNER : 1

// Where a lane's targets stand across the course: target i of the bank at lane x.
export const laneTargetX = (x, i) => x + targetX(i) * LANE_BANK

// The lane a rider at x shoots from: the nearest of the field's lanes.
export const laneOf = (lanes, x) =>
  lanes.reduce((best, lane) => (Math.abs(lane - x) < Math.abs(best - x) ? lane : best), lanes[0])

// The range a rider is shooting at or has just left, or -1 off a range: targets stand again once
// the rider skis on.
export const shootingAt = (r) => (r.phase === 'range' ? r.next : r.phase === 'leaving' ? r.next - 1 : -1)
